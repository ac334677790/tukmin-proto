import { TYPES, TYPE_KEYS, STAGES, STAGE_NEED, stageOf, tukminSVG, flowerSVG } from './tukmin.js';

// ===== 原型用數值（正式版再實測調整） =====
const CFG = {
  stepLen: 0.7,        // 一步幾公尺
  moundNeed: 300,      // 土丘長大要幾步
  petalEvery: 6,       // 每走幾公尺種一朵花
  essenceEvery: 120,   // 每幾步撿到一份花精華（代替探險）
  bloomPetalEvery: 20, // 盛開的 Tukmin 每幾步產一片花瓣
  simSpeed: 1.4 * 4,   // 模擬散步速度（公尺/秒，四倍速方便測試）
  gpsMaxSpeed: 10,     // 超過這速度（公尺/秒）不算步數：防開車、飛人
  followGap: 7,        // 隊伍間距（公尺）
};
const NAMES = ['麻糬', '豆豆', '阿土', '芋圓', '栗子', '米粒', '布丁', '湯圓', '花生', '小卷', '饅頭', '粿粿'];
const START = [25.0300, 121.5360]; // 大安森林公園
const SAVE_KEY = 'tukmin-proto-v1';

// ===== 狀態 =====
const fresh = () => ({
  steps: 0, petals: 80, essence: 3, mound: 0, pos: START, trail: [],
  tukmins: [{ id: 1, type: 'earth', fed: 0, name: '麻糬' }], nextId: 2, seenHint: false,
});
let S;
try { S = { ...fresh(), ...JSON.parse(localStorage.getItem(SAVE_KEY)) }; } catch { S = fresh(); }
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(S));

// ===== 地圖 =====
const map = L.map('map', { zoomControl: false, attributionControl: true }).setView(S.pos, 19);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '© OpenStreetMap',
}).addTo(map);

const meMarker = L.marker(S.pos, {
  icon: L.divIcon({ className: 'me-marker', html: '<div class="me-dot"></div>', iconSize: [22, 22] }),
  zIndexOffset: 1000, keyboard: false,
}).addTo(map);

// 花徑
const trailLayer = L.layerGroup().addTo(map);
const flowerIcon = (type) => L.divIcon({
  className: 'trail-flower', iconSize: [22, 22], iconAnchor: [11, 18],
  html: `<svg viewBox="-14 -20 28 26">${flowerSVG(type, 2)}</svg>`,
});
const addTrailFlower = (lat, lng, type) => L.marker([lat, lng], { icon: flowerIcon(type), interactive: false, keyboard: false }).addTo(trailLayer);
S.trail.forEach(([a, b, t]) => addTrailFlower(a, b, t));

// ===== 幾何 =====
const R = 6371000, rad = Math.PI / 180;
function dist(a, b) {
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const x = dLng * Math.cos(((a[0] + b[0]) / 2) * rad);
  return Math.sqrt(x * x + dLat * dLat) * R;
}
function moveToward(a, b, meters) {
  const d = dist(a, b);
  if (d <= meters) return [...b];
  const f = meters / d;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

// ===== Tukmin 跟隨 =====
let crumbs = [S.pos]; // 玩家走過的點，新的在前
const followers = new Map(); // id -> { marker, el, pos, action, until, facing }

function makeFollower(t, i) {
  const pos = moveToward(S.pos, [S.pos[0] - 0.00003 * (i + 1), S.pos[1]], 999);
  const marker = L.marker(pos, {
    icon: L.divIcon({ className: 'tk-marker', html: tukminSVG(t.type, stageOf(t.fed), 'act-idle'), iconSize: [56, 64], iconAnchor: [28, 60] }),
    keyboard: true, title: t.name,
  }).addTo(map);
  marker.on('click', (e) => { L.DomEvent.stopPropagation(e); tapTukmin(t.id); });
  const f = { marker, pos, action: 'idle', until: 0, facing: 1 };
  f.el = () => marker.getElement()?.querySelector('.tk');
  setTimeout(() => f.el()?.style.setProperty('--d', `${-Math.random()}s`));
  followers.set(t.id, f);
}
function refreshFollower(id) {
  const t = S.tukmins.find((x) => x.id === id), f = followers.get(id);
  if (!t || !f) return;
  f.marker.setIcon(L.divIcon({ className: 'tk-marker', html: tukminSVG(t.type, stageOf(t.fed), `act-${f.action}`), iconSize: [56, 64], iconAnchor: [28, 60] }));
}
S.tukmins.forEach(makeFollower);

function setAction(f, action, ms = 0) {
  f.until = ms ? performance.now() + ms : 0;
  if (f.action === action) return;
  f.action = action;
  const el = f.el();
  if (el) el.setAttribute('class', `tk act-${action}`);
}

// 在麵包屑路徑上往回找 back 公尺的位置
function pointBehind(back) {
  let acc = 0;
  for (let i = 1; i < crumbs.length; i++) {
    const d = dist(crumbs[i - 1], crumbs[i]);
    if (acc + d >= back) return moveToward(crumbs[i - 1], crumbs[i], back - acc);
    acc += d;
  }
  return crumbs[crumbs.length - 1];
}

// ===== 走路 → 步數、土丘、花徑 =====
let sinceFlower = 0, stepBank = 0, lastMoveAt = 0, petalTurn = 0;
function walked(meters) {
  if (meters <= 0) return;
  lastMoveAt = performance.now();
  const steps = meters / CFG.stepLen;
  const before = Math.floor(S.steps);
  S.steps += steps;
  const whole = Math.floor(S.steps) - before;
  if (S.mound < CFG.moundNeed) S.mound = Math.min(CFG.moundNeed, S.mound + steps);

  stepBank += whole;
  for (let k = 0; k < whole; k++) {
    const n = Math.floor(S.steps) - whole + k + 1;
    if (n % CFG.essenceEvery === 0) { S.essence++; toast('撿到 1 份花精華'); }
    if (n % CFG.bloomPetalEvery === 0) S.petals += S.tukmins.filter((t) => stageOf(t.fed) === 2).length;
  }

  sinceFlower += meters;
  while (sinceFlower >= CFG.petalEvery) {
    sinceFlower -= CFG.petalEvery;
    if (S.petals <= 0) continue;
    const t = S.tukmins[petalTurn++ % S.tukmins.length];
    const back = pointBehind(CFG.followGap * 0.5);
    S.trail.push([back[0], back[1], t.type]);
    if (S.trail.length > 600) S.trail.shift();
    addTrailFlower(back[0], back[1], t.type);
    S.petals--;
  }
  updateHud();
}

function pushPos(p) {
  if (dist(crumbs[0], p) > 0.6) {
    crumbs.unshift(p);
    if (crumbs.length > 300) crumbs.pop();
  }
  S.pos = p;
  meMarker.setLatLng(p);
}

// ===== 模擬散步（點地圖走過去）與真實定位 =====
let target = null, gpsWatch = null;
map.on('click', (e) => {
  if (gpsWatch !== null) return;
  target = [e.latlng.lat, e.latlng.lng];
});

const gpsBtn = document.getElementById('gpsBtn');
gpsBtn.addEventListener('click', () => {
  if (gpsWatch !== null) {
    navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null;
    gpsBtn.setAttribute('aria-pressed', 'false');
    toast('改回模擬散步：點地圖就會走過去');
    return;
  }
  if (!navigator.geolocation) { toast('這個瀏覽器不能定位'); return; }
  let last = null;
  gpsWatch = navigator.geolocation.watchPosition((p) => {
    const here = [p.coords.latitude, p.coords.longitude];
    if (!last) { crumbs = [here]; pushPos(here); map.setView(here, 19); last = { here, t: p.timestamp }; gpsBtn.setAttribute('aria-pressed', 'true'); toast('用真實定位中，走路就會長步數'); return; }
    if (p.coords.accuracy > 40) return; // 訊號太差先不算
    const d = dist(last.here, here), dt = Math.max(1, (p.timestamp - last.t) / 1000);
    if (d < 3) return; // GPS 飄動
    if (d / dt <= CFG.gpsMaxSpeed) walked(d);
    last = { here, t: p.timestamp };
    pushPos(here);
  }, (err) => {
    navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null;
    gpsBtn.setAttribute('aria-pressed', 'false');
    toast(err.code === 1 ? '沒拿到定位：請在瀏覽器設定允許使用位置' : '暫時抓不到定位，先用模擬散步');
  }, { enableHighAccuracy: true, maximumAge: 2000 });
});

// ===== 主迴圈 =====
let lastT = performance.now(), saveAt = 0;
function frame(now) {
  const dt = Math.min(1, (now - lastT) / 1000); lastT = now;

  if (target) {
    const next = moveToward(S.pos, target, CFG.simSpeed * dt);
    const d = dist(S.pos, next);
    pushPos(next);
    walked(d);
    if (dist(next, target) < 0.3) target = null;
    map.panTo(next, { animate: false });
  }

  const moving = now - lastMoveAt < 400;
  const idleFor = now - lastMoveAt;
  let i = 0;
  for (const t of S.tukmins) {
    const f = followers.get(t.id);
    if (!f) continue;
    const side = (i % 2 ? 1 : -1) * 0.00003;
    const goal = pointBehind(CFG.followGap * (i + 1));
    const g = [goal[0] + side * 0.4, goal[1] + side];
    const prev = f.pos;
    f.pos = lerp(f.pos, g, Math.min(1, dt * 4));
    f.marker.setLatLng(f.pos);
    const dx = f.pos[1] - prev[1];
    if (Math.abs(dx) > 1e-8) {
      const face = dx > 0 ? -1 : 1;
      if (face !== f.facing) { f.facing = face; const el = f.el(); if (el) el.style.transform = `scaleX(${face})`; }
    }
    if (f.until && now < f.until) { i++; continue; }
    if (moving) setAction(f, 'walk');
    else if (idleFor > 25000) setAction(f, 'sleep');
    else if (f.action === 'walk' || (f.until && now >= f.until) || (f.action === 'idle' && Math.random() < dt / 4)) {
      const r = Math.random();
      setAction(f, r < 0.45 ? 'idle' : r < 0.75 ? 'lookout' : 'dig', 2500 + Math.random() * 3000);
    }
    i++;
  }

  if (now > saveAt) { save(); saveAt = now + 2000; }

}

// ===== HUD =====
const $ = (id) => document.getElementById(id);
function updateHud() {
  $('stepCount').textContent = Math.floor(S.steps).toLocaleString('zh-TW');
  $('petalCount').textContent = S.petals;
  $('essenceCount').textContent = S.essence;
  const p = S.mound / CFG.moundNeed, ready = p >= 1;
  const h = 6 + 34 * p;
  $('moundPath').setAttribute('d', `M4 64 C30 64 36 ${64 - h} 60 ${64 - h} C84 ${64 - h} 90 64 116 64Z`);
  $('moundTop').setAttribute('d', `M30 ${64 - h * 0.55} C40 ${64 - h} 80 ${64 - h} 90 ${64 - h * 0.55} C76 ${64 - h * 0.8} 44 ${64 - h * 0.8} 30 ${64 - h * 0.55}Z`);
  $('moundHole').setAttribute('cy', 64 - h + 4);
  $('moundHole').style.display = ready ? '' : 'none';
  document.querySelector('.mound-art').classList.toggle('ready', ready);
  $('moundBar').style.width = `${p * 100}%`;
  $('moundLabel').textContent = ready ? '土丘裡有動靜了' : `土丘 ${Math.floor(S.mound)} / ${CFG.moundNeed} 步`;
  $('digBtn').disabled = !ready;
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

// ===== 面板 =====
const sheet = $('sheet'), body = $('sheetBody');
const fullName = (t) => `${TYPES[t.type].flower}${TYPES[t.type].name}`;
function openSheet(html) { body.innerHTML = html; if (!sheet.open) sheet.showModal(); }

function tapTukmin(id) {
  const f = followers.get(id);
  if (f) setAction(f, 'jump', 1100);
  setTimeout(() => showDetail(id), 450);
}

function showDetail(id) {
  const t = S.tukmins.find((x) => x.id === id);
  const st = stageOf(t.fed);
  const next = STAGE_NEED[st + 1];
  openSheet(`
    ${tukminSVG(t.type, st, 'hero act-wave')}
    <h2>${t.name}</h2>
    <p class="sub">${fullName(t)}・頭頂花${STAGES[st]}</p>
    <div class="stage">${STAGES.map((s, i) => `<span class="${i <= st ? 'on' : ''}">${s}</span>`).join('')}</div>
    <p class="sub">${next ? `再餵 ${next - t.fed} 份花精華就會${STAGES[st + 1]}` : '已經盛開，散步時會多產花瓣'}</p>
    <button class="big" id="feedBtn" ${!next || S.essence <= 0 ? 'disabled' : ''}>${S.essence > 0 ? `餵 1 份花精華（剩 ${S.essence} 份）` : '花精華用完了，散步會撿到'}</button>`);
  $('feedBtn').onclick = () => {
    const was = stageOf(t.fed);
    t.fed++; S.essence--;
    const now = stageOf(t.fed);
    refreshFollower(t.id); updateHud(); save();
    showDetail(id);
    const hero = body.querySelector('.tk');
    if (now > was) { hero.setAttribute('class', 'tk hero act-jump'); toast(`${t.name}的花${STAGES[now]}了`); }
  };
}

$('partyBtn').addEventListener('click', () => {
  openSheet(`<h2>我的 Tukmin</h2><p class="sub">共 ${S.tukmins.length} 隻，全部跟著你散步</p>
    <ul class="party">${S.tukmins.map((t) => `<li><button data-id="${t.id}">${tukminSVG(t.type, stageOf(t.fed), 'act-idle')}${t.name}</button></li>`).join('')}</ul>`);
  body.querySelectorAll('.party button').forEach((b) => b.onclick = () => showDetail(+b.dataset.id));
});

$('digBtn').addEventListener('click', () => {
  if (S.mound < CFG.moundNeed) return;
  const r = Math.random();
  const type = r < 0.3 ? 'earth' : TYPE_KEYS[1 + Math.floor(Math.random() * (TYPE_KEYS.length - 1))];
  const t = { id: S.nextId++, type, fed: 0, name: NAMES[(S.nextId - 2) % NAMES.length] };
  S.tukmins.push(t); S.mound = 0; save(); updateHud();
  openSheet(`<div class="pop-stage"><div class="hole"></div>${tukminSVG(type, 0, 'act-pop')}<div class="hole front"></div></div>
    <h2>${t.name}從洞口冒出來了</h2><p class="sub">${fullName(t)}，頭頂還是花苞，餵花精華會開花</p>
    <button class="big" id="okBtn">帶著一起散步</button>`);
  setTimeout(() => body.querySelector('.tk')?.setAttribute('class', 'tk act-wave'), 1100);
  $('okBtn').onclick = () => { sheet.close(); makeFollower(t, S.tukmins.length - 1); };
});

updateHud();
setInterval(() => frame(performance.now()), 1000 / 30);
if (!S.seenHint) { toast('點地圖，就會走過去'); S.seenHint = true; }
