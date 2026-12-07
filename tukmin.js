// Tukmin 角色：屬性資料、頭頂花、2D 骨架 SVG
export const TYPES = {
  earth: { name: '本體', flower: '鬱金香', body: '#9a6b43', belly: '#c9a07a', petal: '#f2b134', petal2: '#e08a1e', center: null, shape: 'tulip' },
  fire:  { name: '爆發型', flower: '罌粟', body: '#d9483b', belly: '#f08a74', petal: '#e0302a', petal2: '#b51f1a', center: '#2b1b17', shape: 'round', n: 4 },
  sky:   { name: '飛行型', flower: '向日葵', body: '#e8b830', belly: '#f6dc8a', petal: '#f6c343', petal2: '#e0a21a', center: '#6b3e1c', shape: 'pointy', n: 10 },
  water: { name: '水生型', flower: '繡球花', body: '#4a86c8', belly: '#9cc3ea', petal: '#8fb8f0', petal2: '#6c93dd', center: null, shape: 'cluster' },
  power: { name: '大力型', flower: '紫羅蘭', body: '#7b4fa8', belly: '#b293d6', petal: '#9c6ade', petal2: '#6f3fb5', center: '#f6d54a', shape: 'round', n: 5 },
  heal:  { name: '治癒型', flower: '百合', body: '#ede6da', belly: '#fffaf2', petal: '#ffffff', petal2: '#e9e2f0', center: '#f2c94c', shape: 'pointy', n: 6 },
};
export const TYPE_KEYS = Object.keys(TYPES);

export const STAGES = ['花苞', '半開', '盛開'];
export const STAGE_NEED = [0, 2, 5]; // 累計花精華達到即進入該階段
export const stageOf = (fed) => (fed >= STAGE_NEED[2] ? 2 : fed >= STAGE_NEED[1] ? 1 : 0);

const DARK = '#2e1e14';

// 頭頂花：中心在 (0,0)，底部貼頭頂；stage 0 花苞、1 半開、2 盛開
export function flowerSVG(t, stage) {
  const T = TYPES[t];
  if (stage === 0) {
    return `<path d="M0 2 C-5 0 -5 -7 0 -12 C5 -7 5 0 0 2Z" fill="${T.petal}" stroke="${DARK}" stroke-width="1.2"/>
            <path d="M0 2 C-2 -2 -2 -6 0 -10" fill="none" stroke="${T.petal2}" stroke-width="1.2"/>`;
  }
  const open = stage === 1 ? 0.6 : 1;
  if (T.shape === 'tulip') {
    const w = 6 + 3 * open;
    return `<path d="M${-w} -12 C${-w} -2 ${-w + 2} 2 0 2 C${w - 2} 2 ${w} -2 ${w} -12 L${w * 0.5} -7 L0 -13 L${-w * 0.5} -7Z" fill="${T.petal}" stroke="${DARK}" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M0 -13 C-2 -6 -2 -2 0 2" fill="none" stroke="${T.petal2}" stroke-width="1.2"/>`;
  }
  if (T.shape === 'cluster') {
    const pts = stage === 1 ? [[0, -6], [-4, -3], [4, -3]] : [[0, -8], [-5, -5], [5, -5], [-6, 0], [6, 0], [0, -2], [-2, -11], [3, -11]];
    return pts.map(([x, y], i) => `<g transform="translate(${x} ${y})"><path d="M0 -3.5 L3.5 0 L0 3.5 L-3.5 0Z" fill="${i % 2 ? T.petal2 : T.petal}" stroke="${DARK}" stroke-width="1"/><circle r="0.8" fill="#fff"/></g>`).join('');
  }
  const n = T.n || 5;
  const len = (T.shape === 'pointy' ? 9 : 7) * (0.55 + 0.45 * open);
  const wid = T.shape === 'pointy' ? 3 : 5;
  const spread = stage === 1 ? 0.55 : 1; // 半開時花瓣往上收攏
  let petals = '';
  for (let i = 0; i < n; i++) {
    const a = -90 + (i - (n - 1) / 2) * (360 / n) * spread;
    const d = T.shape === 'pointy'
      ? `M0 0 C${wid} ${-len * 0.4} ${wid * 0.6} ${-len * 0.8} 0 ${-len} C${-wid * 0.6} ${-len * 0.8} ${-wid} ${-len * 0.4} 0 0Z`
      : `M0 0 C${wid} ${-len * 0.3} ${wid} ${-len} 0 ${-len} C${-wid} ${-len} ${-wid} ${-len * 0.3} 0 0Z`;
    petals += `<path d="${d}" transform="rotate(${a + 90})" fill="${i % 2 ? T.petal2 : T.petal}" stroke="${DARK}" stroke-width="1.1" stroke-linejoin="round"/>`;
  }
  const c = T.center ? `<circle r="${stage === 2 ? 3.2 : 2.4}" fill="${T.center}" stroke="${DARK}" stroke-width="1"/>` : '';
  return `<g transform="translate(0 -4)">${petals}${c}</g>`;
}

// 骨架：每個零件一個 <g class="p-xxx">，軸心用 transform-origin 指定（座標系 viewBox 0 0 100 110）
export function tukminSVG(t, stage, cls = '') {
  const T = TYPES[t];
  return `<svg class="tk ${cls}" viewBox="0 -6 100 116" aria-hidden="true">
  <ellipse class="shadow" cx="50" cy="106" rx="24" ry="4" fill="#00000030"/>
  <g class="rig">
    <g class="p-tail"><ellipse cx="78" cy="90" rx="9" ry="6" fill="${T.body}" stroke="${DARK}" stroke-width="2.2"/></g>
    <g class="p-legL"><ellipse cx="38" cy="100" rx="8" ry="6" fill="${T.body}" stroke="${DARK}" stroke-width="2.2"/></g>
    <g class="p-legR"><ellipse cx="62" cy="100" rx="8" ry="6" fill="${T.body}" stroke="${DARK}" stroke-width="2.2"/></g>
    <g class="p-body">
      <path d="M50 30 C76 30 80 58 78 78 C76 96 64 102 50 102 C36 102 24 96 22 78 C20 58 24 30 50 30Z" fill="${T.body}" stroke="${DARK}" stroke-width="2.4"/>
      <ellipse cx="50" cy="80" rx="15" ry="16" fill="${T.belly}"/>
    </g>
    <g class="p-armL"><ellipse cx="25" cy="72" rx="6" ry="9" fill="${T.body}" stroke="${DARK}" stroke-width="2.2"/></g>
    <g class="p-armR"><ellipse cx="75" cy="72" rx="6" ry="9" fill="${T.body}" stroke="${DARK}" stroke-width="2.2"/></g>
    <g class="p-head">
      <g class="p-earL"><circle cx="31" cy="33" r="7" fill="${T.body}" stroke="${DARK}" stroke-width="2.2"/><circle cx="31" cy="33" r="3.4" fill="${T.belly}"/></g>
      <g class="p-earR"><circle cx="69" cy="33" r="7" fill="${T.body}" stroke="${DARK}" stroke-width="2.2"/><circle cx="69" cy="33" r="3.4" fill="${T.belly}"/></g>
      <path d="M50 26 C70 26 76 38 76 48 C76 60 64 64 50 64 C36 64 24 60 24 48 C24 38 30 26 50 26Z" fill="${T.body}" stroke="${DARK}" stroke-width="2.4"/>
      <ellipse cx="50" cy="54" rx="12" ry="8" fill="${T.belly}"/>
      <g class="face">
        <g class="eyes-open"><ellipse cx="40" cy="45" rx="2.8" ry="3.6" fill="${DARK}"/><ellipse cx="60" cy="45" rx="2.8" ry="3.6" fill="${DARK}"/><circle cx="41" cy="43.6" r="1" fill="#fff"/><circle cx="61" cy="43.6" r="1" fill="#fff"/></g>
        <g class="eyes-shut"><path d="M36 46 Q40 49 44 46M56 46 Q60 49 64 46" fill="none" stroke="${DARK}" stroke-width="2" stroke-linecap="round"/></g>
        <ellipse cx="50" cy="51" rx="3" ry="2" fill="${DARK}"/>
        <rect x="47" y="54" width="6" height="5" rx="1" fill="#fff" stroke="${DARK}" stroke-width="1.4"/>
        <path d="M50 54 V59" stroke="${DARK}" stroke-width="1"/>
        <ellipse class="blush" cx="33" cy="53" rx="4" ry="2.2" fill="#f27ba655"/><ellipse class="blush" cx="67" cy="53" rx="4" ry="2.2" fill="#f27ba655"/>
      </g>
      <g transform="translate(50 27)"><g class="p-flower">${flowerSVG(t, stage)}</g></g>
    </g>
  </g>
  <g class="fx-dirt"><circle cx="30" cy="100" r="3" fill="#94643c"/><circle cx="70" cy="98" r="2.4" fill="#7a4e2d"/><circle cx="50" cy="102" r="2" fill="#94643c"/></g>
  <text class="fx-z" x="72" y="18" font-size="14" fill="${DARK}">z</text>
</svg>`;
}
