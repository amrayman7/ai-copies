// نسخي v0.3 world: the floor plan (static art), props, the walking graph. World units = px at zoom 1.
const WORLD = { W: 1600, H: 1160 };
const DESK = { w: 150, h: 172 };
const SLOTS = [[670, 84], [460, 84], [250, 84], [40, 84], [670, 362], [460, 362], [250, 362], [40, 362]];
window.SLOTS = SLOTS;
const WALKY = 620;
const PLACES = {
  desk: 'مكتبها', meeting: 'غرفة الاجتماعات', screen: 'شاشة الاجتماعات', pantry: 'المطبخ', cafeteria: 'الكافتيريا', cooler: 'مبرّد المياه', manager: 'مكتب المدير', dept: 'مدير الإدارة', reception: 'الاستقبال', security: 'غرفة الأمن', lounge: 'ركن الاستراحة', bathroom: 'دورة المياه', printer: 'الطابعة', counter: 'كاونتر الكافتيريا',
};
const LABELS = [
  ['المساحة المفتوحة', 28, 22], ['مكتب المدير', 915, 22], ['غرفة الاجتماعات', 1265, 22], ['الممر', 28, 568],
  ['الاستقبال', 24, 694], ['المطبخ', 475, 694], ['دورة المياه', 1115, 694], ['ركن الاستراحة', 1345, 694], ['الجامعة', 1130, 1642], ['الكافتيريا', 1625, 22], ['دورة المياه ٢', 1625, 694], ['غرفة الأمن', 1845, 694], ['مدير الإدارة', 2110, 694],
];

// ---------- walking graph ----------
const NODES = {}; const EDGES = {};
const node = (id, x, y) => { NODES[id] = [x, y]; EDGES[id] = EDGES[id] || []; };
const link = (a, b) => { EDGES[a].push(b); EDGES[b].push(a); };
const chain = (...ids) => { for (let i = 0; i < ids.length - 1; i++) link(ids[i], ids[i + 1]); };
[220, 370, 430, 640, 770, 850, 1075, 1425].forEach(x => node('c' + x, x, WALKY));
chain('c220', 'c370', 'c430', 'c640', 'c770', 'c850', 'c1075', 'c1425');
const cols = {};
SLOTS.forEach(([x, y], i) => {
  node('s' + i, x + 96, y + 118); node('g' + i, x + 180, y + 118);
  link('s' + i, 'g' + i); (cols[x + 180] = cols[x + 180] || []).push('g' + i);
});
for (const [gx, ids] of Object.entries(cols)) chain(...ids, 'c' + gx);
// reception + street
node('r1', 370, 700); node('r2', 370, 930); node('r3', 225, 1010); node('st1', 225, 1085); node('st', 225, 1140);
node('rS0', 310, 930); node('rS1', 428, 930);
chain('c370', 'r1', 'r2', 'r3', 'st1', 'st'); link('r2', 'rS0'); link('r2', 'rS1');
// pantry
node('p1', 770, 700); node('pS0', 860, 950); node('pS1', 800, 950); node('pS2', 700, 950);
chain('c770', 'p1', 'pS1'); link('pS1', 'pS0'); link('pS1', 'pS2');
// manager
node('m1', 1075, 540); node('m2', 1075, 440); node('mS0', 1013, 355); node('mS1', 1137, 355);
chain('c1075', 'm1', 'm2'); link('m2', 'mS0'); link('m2', 'mS1');
// meeting
node('t1', 1425, 540); node('t2', 1425, 440); node('t3', 1274, 440); node('tL', 1274, 310); node('t4', 1274, 268);
node('tS0', 1350, 268); node('tS1', 1420, 268); node('tS2', 1490, 268); node('t5', 1555, 268); node('tS3', 1555, 312); node('tS4', 1290, 312);
chain('c1425', 't1', 't2', 't3', 'tL', 't4', 'tS0', 'tS1', 'tS2', 't5', 'tS3'); link('tL', 'tS4');

// wing: cafeteria (top right), second bathroom, security room; water cooler; meeting-room screen
node('c1700', 1700, WALKY); node('c1850', 1850, WALKY); node('c1945', 1945, WALKY); chain('c1425', 'c1700', 'c1850', 'c1945');
node('cd', 1850, 566); node('ca', 1790, 520); node('a1', 1790, 300);
node('q0', 1700, 262); node('q1', 1880, 262); node('q2', 1700, 462); node('q3', 1880, 462);
chain('c1850', 'cd', 'ca', 'a1'); link('a1', 'q0'); link('a1', 'q1'); link('ca', 'q2'); link('ca', 'q3');
node('sg', 1945, 740); node('se0', 1870, 846); node('se1', 1950, 846); chain('c1945', 'sg'); link('sg', 'se0'); link('sg', 'se1');
node('wc', 850, 568); link('c850', 'wc');
node('pr0', 852, 412); link('c850', 'pr0');
node('c1215', 1215, WALKY); link('c1075', 'c1215'); link('c1215', 'c1425');
node('bs0', 1170, 800); node('bs1', 1250, 800); chain('c1215', 'bs0'); link('bs0', 'bs1');
node('l1', 1460, 700); node('lS0', 1450, 866); node('lS1', 1540, 866); chain('c1425', 'l1', 'lS0'); link('lS0', 'lS1');
node('ct0', 1800, 470); node('ct1', 1800, 150); chain('c1850', 'ct0', 'ct1');
node('c2170', 2170, WALKY); link('c1945', 'c2170');
// university: a lobby, the lecture hall, the classroom
node('mDoor', -690, 620); node('mIn', -690, 820); node('mCounter', -640, 800); node('mMach', -880, 880);
chain('mDoor', 'mIn', 'mCounter'); link('mIn', 'mMach'); link('mMach', 'mCounter');
node('pDoor', -400, 220); node('pIn', -600, 220); node('pDesk', -900, 120); node('pCell', -1200, 480);
node('pRow', -1150, 140);
chain('pDoor', 'pIn', 'pDesk'); link('pDesk', 'pRow'); link('pDesk', 'pCell'); link('pRow', 'pCell');
node('hDoor', 3340, -400); node('hCorr', 3340, -560); node('hRecep', 2990, -660); node('hWait', 2900, -580);
node('hBed', 3400, -760); node('hRoom', 3300, -660);
chain('hDoor', 'hCorr', 'hRoom', 'hBed'); link('hCorr', 'hRecep'); link('hRecep', 'hWait'); link('hRoom', 'hRecep');
node('uIn', 2740, 630); node('uLob', 2860, 630); node('uHall', 3150, 660); node('uRow1', 3350, 400);
node('uRow2', 3350, 640); node('uTeach', 3300, 880); node('uClass', 3900, 620); node('uCorr', 3450, 620);
chain('uIn', 'uLob', 'uHall', 'uCorr', 'uClass');
link('uHall', 'uRow1'); link('uHall', 'uRow2'); link('uCorr', 'uRow2'); link('uTeach', 'uRow2'); link('uTeach', 'uCorr');
node('d1', 2170, 600); node('d2', 2170, 720); node('d3', 2170, 1040); node('dS0', 2250, 878); node('dS1', 2200, 1030);
chain('c2170', 'd1', 'd2', 'd3', 'dS1'); link('d3', 'dS0');
node('aq0', 1630, 196); node('aq1', 1770, 196); node('aq2', 2100, 196); node('aq3', 2300, 196);
node('aq4', 1630, 416); node('aq5', 1770, 416);
node('sc2', 1274, 175); node('sc0', 1380, 175); node('sc1', 1470, 175); chain('t4', 'sc2', 'sc0', 'sc1');
const SPOTS = {
  meeting: [['tS0', 'sit'], ['tS1', 'sit'], ['tS2', 'sit'], ['tS3', 'sit'], ['tS4', 'sit']],
  manager: [['mS0', 'sit'], ['mS1', 'sit']],
  pantry: [['pS0', 'fill'], ['pS1', 'fill'], ['pS2', 'stand']],
  reception: [['rS0', 'badge'], ['rS1', 'stand']],
  cooler: [['wc', 'drink']],
  screen: [['sc0', 'read'], ['sc1', 'read'], ['sc2', 'read']],
  cafeteria: [['q0', 'eat'], ['q1', 'eat'], ['q2', 'eat'], ['q3', 'eat']],
  counter: [['ct1', 'fill']],
  security: [['se0', 'read'], ['se1', 'stand']],
  printer: [['pr0', 'print']],
  lounge: [['lS0', 'sit'], ['lS1', 'sit']],
  bathroom: [['bs0', 'wash'], ['bs1', 'wash']],
  dept: [['dS0', 'sit'], ['dS1', 'stand']],
};
// ordinary staff, not AI copies: their own small routines
const STAFF = [
  { id: 'sf-guard', name: 'عم فتحي', tag: 'أمن', ch: 4, node: 'gd', pose: 'stand', route: ['gd', 'smoke', 'gd'] },
  { id: 'sf-eat1', name: 'هالة', tag: 'موظفة', ch: 5, node: 'aq0', route: ['aq0', 'ca', 'c1850', 'c1425', 'tS1', 't4', 'tL', 't3', 't2', 'c1425', 'c1850', 'ca', 'aq0'] },
  { id: 'sf-eat2', name: 'منى', tag: 'موظفة', ch: 0, node: 'aq1', pose: 'eat' },
  { id: 'sf-eat3', name: 'سامي', tag: 'موظف', ch: 2, node: 'aq2', route: ['aq2', 'ca', 'c1850', 'c1700', 'c1425', 'c1075', 'c850', 'wc', 'c850', 'c1075', 'c1425', 'c1700', 'c1850', 'ca', 'aq2'] },
  { id: 'sf-wash', name: 'عم مجدي', tag: 'مغسلة', ch: 13, node: 'mCounter', pose: 'stand', route: ['mCounter', 'mMach', 'mCounter', 'mIn', 'mDoor', 'mIn', 'mCounter'] },
  { id: 'sf-cop', name: 'ظابط حسام', tag: 'شرطة', ch: 12, node: 'pDesk', pose: 'stand', route: ['pDesk', 'pRow', 'pDesk', 'pCell', 'pDesk', 'pIn', 'pDoor', 'pIn', 'pDesk'] },
  { id: 'sf-nurse', name: 'أ. سلمى', tag: 'تمريض', ch: 10, node: 'hRecep', pose: 'stand', route: ['hRecep', 'hWait', 'hRecep', 'hRoom', 'hBed', 'hRoom', 'hRecep'] },
  { id: 'sf-doc', name: 'د. كريم', tag: 'طبيب', ch: 11, node: 'hBed', route: ['hBed', 'hRoom', 'hCorr', 'hDoor', 'hCorr', 'hRoom', 'hBed'] },
  { id: 'sf-teach', name: 'د. ليلى', tag: 'أستاذة', ch: 7, node: 'uTeach', pose: 'stand', route: ['uTeach', 'uRow2', 'uRow1', 'uHall', 'uRow2', 'uTeach'] },
  { id: 'sf-stud1', name: 'يوسف', tag: 'طالب', ch: 8, node: 'uRow1', route: ['uRow1', 'uHall', 'uCorr', 'uClass', 'uCorr', 'uHall', 'uLob', 'uHall', 'uRow1'] },
  { id: 'sf-stud2', name: 'نور', tag: 'طالبة', ch: 9, node: 'uClass', route: ['uClass', 'uCorr', 'uHall', 'uRow2', 'uHall', 'uCorr', 'uClass'] },
  { id: 'sf-clean', name: 'عم صابر', tag: 'نظافة', ch: 3, pose: 'mop', route: ['c220', 'c430', 'c640', 'c850', 'c1075', 'c1425', 'c1700', 'c1945', 'c2170', 'c1945', 'c1700', 'c1425', 'c1075', 'c850', 'c640', 'c430'], mopAt: ['c850', 'c1700'] },
];
node('gd', 330, 1000);
node('smoke', 225, 1245);

function findPath(from, to) {
  const dist = { [from]: 0 }, prev = {}, todo = new Set(Object.keys(NODES));
  while (todo.size) {
    let u = null; for (const n of todo) if (dist[n] !== undefined && (u === null || dist[n] < dist[u])) u = n;
    if (u === null || u === to) break; todo.delete(u);
    for (const v of EDGES[u]) { const d = dist[u] + Math.hypot(NODES[u][0] - NODES[v][0], NODES[u][1] - NODES[v][1]); if (dist[v] === undefined || d < dist[v]) { dist[v] = d; prev[v] = u; } }
  }
  const out = [to]; while (out[0] !== from) { if (!prev[out[0]]) return [from, to]; out.unshift(prev[out[0]]); }
  return out;
}

// ---------- static plan art ----------
function planSVG() {
  const T = 14, WC = '#c4b595';
  const H = (y, x1, x2) => `<rect x="${x1}" y="${y - T / 2}" width="${x2 - x1}" height="${T}" fill="${WC}"/>`;
  const V = (x, y1, y2) => `<rect x="${x - T / 2}" y="${y1}" width="${T}" height="${y2 - y1}" fill="${WC}"/>`;
  const chair = (x, y, w = 40, h = 30, c = '#6a7f74') => `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="9" fill="${c}"/><rect x="${x - w / 2 + 4}" y="${y - h / 2 + 3}" width="${w - 8}" height="5" rx="2.5" fill="rgba(255,255,255,.22)"/>`;
  const plant = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="2" rx="22" ry="5" fill="rgba(70,50,25,.15)"/><path d="M-14 0 H14 L10 -34 H-10Z" fill="#b0765a"/><path d="M0 -30 Q-26 -50 -22 -84 Q-4 -66 0 -30Z" fill="#6f8a73"/><path d="M0 -30 Q26 -52 22 -90 Q4 -66 0 -30Z" fill="#5d7a63"/><path d="M0 -32 Q-4 -66 0 -98 Q10 -64 0 -32Z" fill="#7d9a86"/></g>`;
  const win = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fffdf9"/><rect x="${x + 5}" y="${y + 5}" width="${w / 2 - 7}" height="${h - 10}" fill="url(#sky)"/><rect x="${x + w / 2 + 2}" y="${y + 5}" width="${w / 2 - 7}" height="${h - 10}" fill="url(#sky)"/>`;
  let s = `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe2ec"/><stop offset="1" stop-color="#f1f4ee"/></linearGradient>
<pattern id="wood" width="120" height="40" patternUnits="userSpaceOnUse"><rect width="120" height="40" fill="#dccaa8"/><path d="M0 0H120M0 20H120" stroke="rgba(120,90,50,.10)" stroke-width="2"/><path d="M40 0V20M100 20V40" stroke="rgba(120,90,50,.10)" stroke-width="2"/></pattern>
<pattern id="tile" width="50" height="50" patternUnits="userSpaceOnUse"><rect width="50" height="50" fill="#ebe4d6"/><path d="M0 0H50V50" fill="none" stroke="rgba(120,100,70,.10)" stroke-width="2"/></pattern>
<pattern id="tilec" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" fill="#e0e9e6"/><path d="M0 0H44V44" fill="none" stroke="rgba(80,120,120,.16)" stroke-width="2"/></pattern>
<pattern id="check" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#ece5d6"/><rect width="30" height="30" fill="#e3dac7"/><rect x="30" y="30" width="30" height="30" fill="#e3dac7"/></pattern>
<filter id="wsh" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#46321a" flood-opacity=".25"/></filter></defs>`;
  // street + floors
  s += `<rect x="0" y="1100" width="1600" height="60" fill="#cdc7b9"/><path d="M0 1148H1600" stroke="#e8e3d6" stroke-width="3" stroke-dasharray="40 30"/><rect x="0" y="1100" width="1600" height="12" fill="#bdb6a6"/>`;
  s += `<rect x="16" y="16" width="884" height="544" fill="url(#wood)"/>`;
  s += `<rect x="907" y="16" width="336" height="544" fill="#dacdb4"/><rect x="940" y="250" width="270" height="250" rx="14" fill="#c9b894"/><rect x="952" y="262" width="246" height="226" rx="8" fill="none" stroke="#b9a67e" stroke-width="3" stroke-dasharray="10 8"/>`;
  s += `<rect x="1257" y="16" width="327" height="544" fill="#dfd8c8"/><rect x="1280" y="190" width="280" height="250" rx="16" fill="#cfc6b2"/>`;
  s += `<rect x="16" y="560" width="1568" height="120" fill="url(#tile)"/><path d="M16 620H1584" stroke="rgba(150,125,90,.18)" stroke-width="2" stroke-dasharray="14 12"/>`;
  s += `<rect x="16" y="687" width="437" height="413" fill="url(#wood)"/><rect x="150" y="1000" width="150" height="96" rx="10" fill="#c9b894"/>`;
  s += `<rect x="467" y="687" width="626" height="413" fill="url(#check)"/>`;
  s += `<rect x="1107" y="687" width="216" height="413" fill="url(#tilec)"/>`;
  s += `<rect x="1337" y="687" width="247" height="413" fill="#d9d1bd"/><rect x="1370" y="790" width="190" height="190" rx="14" fill="#c7bb9c"/>`;
  // wall decor (top wall windows, clock, shelf, boards)
  s += win(110, 22, 130, 62) + win(400, 22, 130, 62) + win(690, 22, 130, 62);
  s += `<g transform="translate(300 52)"><circle r="20" fill="#fffdf9" stroke="#cfc6b6" stroke-width="3"/><path d="M0 0V-12M0 0L9 5" stroke="#3b3f3e" stroke-width="2.4" stroke-linecap="round"/></g>`;
  s += win(940, 22, 110, 62) + `<rect x="1180" y="26" width="50" height="230" rx="3" fill="#a98763"/>` + [0, 1, 2, 3, 4, 5].map(i => `<rect x="1184" y="${32 + i * 38}" width="42" height="4" fill="#8d6c4b"/><rect x="${1186 + (i % 3) * 3}" y="${12 + 32 + i * 38 - 0}" width="${6 + (i % 2) * 2}" height="${24}" fill="${['#6f8796', '#b0765a', '#8b9a6b', '#c19a5b'][i % 4]}"/>`).join('');
  s += `<rect x="1330" y="24" width="190" height="86" rx="6" fill="#3b3f3e"/><rect x="1337" y="31" width="176" height="72" rx="3" fill="#e9f0ee"/>` + [0, 1, 2, 3, 4].map(i => `<rect x="${1352 + i * 30}" y="${96 - (20 + i * 9)}" width="18" height="${20 + i * 9}" fill="${i === 4 ? '#2f4b40' : '#9bb3a6'}"/>`).join('') + `<path d="M1350 60 L1385 50 L1420 56 L1470 38" fill="none" stroke="#c0924a" stroke-width="3"/>`;
  // chairs / furniture on floor
  s += chair(1350, 232) + chair(1420, 232) + chair(1490, 232) + chair(1350, 362) + chair(1420, 362) + chair(1490, 362) + chair(1281, 312, 34, 44) + chair(1559, 312, 34, 44);
  s += chair(1013, 325, 52, 40, '#6f8796') + chair(1137, 325, 52, 40, '#6f8796');
  s += plant(932, 540) + plant(1224, 540) + plant(1560, 540) + plant(40, 600, .9) + plant(1556, 604, .9) + plant(438, 1070) + plant(1590 - 30, 1070, 1) + plant(1360, 735, .9);
  // pantry fridge + table + stools
  s += `<rect x="1010" y="760" width="70" height="170" rx="8" fill="#e9ece9" stroke="#cfd4d0" stroke-width="2"/><rect x="1014" y="838" width="62" height="3" fill="#cfd4d0"/><rect x="1068" y="790" width="4" height="34" rx="2" fill="#9aa19c"/><rect x="1068" y="860" width="4" height="40" rx="2" fill="#9aa19c"/>`;
  s += `<ellipse cx="590" cy="840" rx="60" ry="46" fill="rgba(70,50,25,.15)"/><circle cx="590" cy="830" r="52" fill="#d2b185"/><circle cx="590" cy="830" r="44" fill="#dcbf97"/><circle cx="548" cy="792" r="14" fill="#6f8796"/><circle cx="632" cy="792" r="14" fill="#6f8796"/><circle cx="590" cy="884" r="14" fill="#6f8796"/>`;
  // lounge sofa + coffee table
  s += `<rect x="1400" y="826" width="170" height="64" rx="16" fill="#8b9a6b"/><rect x="1408" y="834" width="154" height="22" rx="10" fill="#9eac7f"/><rect x="1430" y="920" width="110" height="46" rx="8" fill="#b98f63"/><rect x="1352" y="800" width="40" height="150" rx="14" fill="#7d8c5f"/>`;
  // reception sofa
  s += `<rect x="30" y="940" width="116" height="58" rx="14" fill="#6f8796"/><rect x="38" y="948" width="100" height="20" rx="9" fill="#849aa8"/>`;
  s += `<rect x="150" y="1060" width="150" height="34" rx="6" fill="#8c7a58" opacity=".35"/>`;
  // bathroom interior (abstract, no people)
  s += `<rect x="1125" y="700" width="180" height="36" rx="4" fill="#cfdcd9"/>` + [0, 1, 2].map(i => `<rect x="${1128 + i * 62}" y="${960}" width="52" height="124" rx="3" fill="#c3d2cf" stroke="#aebfbb" stroke-width="2"/>`).join('') + `<ellipse cx="1170" cy="745" rx="22" ry="8" fill="#e9f0ee"/><ellipse cx="1250" cy="745" rx="22" ry="8" fill="#e9f0ee"/>`;
  // walls
  s += `<g filter="url(#wsh)">`;
  s += `<rect x="0" y="0" width="1600" height="16" fill="${WC}"/><rect x="0" y="0" width="16" height="1100" fill="${WC}"/><rect x="1584" y="0" width="16" height="1100" fill="${WC}"/>`;
  s += H(560, 893, 1030) + H(560, 1120, 1380) + H(560, 1470, 1600);
  s += H(680, 0, 300) + H(680, 440, 680) + H(680, 860, 1400) + H(680, 1560, 1600);
  s += H(1100, 0, 150) + H(1100, 300, 1600);
  s += V(1250, 0, 560) + V(460, 680, 1100) + V(1100, 680, 1100) + V(1330, 680, 1100);
  s += `</g>`;
  // glass partition (manager)
  s += `<rect x="893" y="16" width="14" height="544" fill="rgba(186,214,224,.55)" stroke="#8fb0bb" stroke-width="2"/>` + [90, 190, 290, 390, 490].map(y => `<rect x="891" y="${y}" width="18" height="5" fill="#9fb7bf"/>`).join('');
  // doors: manager + meeting (open leaves), bathroom closed leaf + sign, street door
  s += `<rect x="1030" y="556" width="6" height="52" rx="2" fill="#a98763" transform="rotate(-18 1033 556)"/><rect x="1380" y="556" width="6" height="52" rx="2" fill="#a98763" transform="rotate(-18 1383 556)"/>`;
  s += `<rect x="1180" y="672" width="70" height="16" rx="3" fill="#a98763"/><circle cx="1240" cy="680" r="3" fill="#e9dcc2"/>`;
  s += `<rect x="1160" y="636" width="110" height="26" rx="6" fill="#fffdf9" stroke="#d6cdbe"/><circle cx="1178" cy="643" r="3.4" fill="#3b3f3e"/><path d="M1173 648 H1183 L1182 656 H1174Z" fill="#3b3f3e"/><circle cx="1255" cy="643" r="3.4" fill="#3b3f3e"/><path d="M1250 648 H1260 L1262 657 H1248Z" fill="#3b3f3e"/><text x="1216" y="654" font-size="13" text-anchor="middle" fill="#3b3f3e" font-weight="700">دورة المياه</text>`;
  s += `<rect x="150" y="1094" width="150" height="12" fill="#e8dfc9" stroke="#bfb29a"/><text x="225" y="1138" font-size="13" text-anchor="middle" fill="#7a735f">المدخل</text>`;
  return s;
}
function deskArt(w, h, inner) { return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false">${inner}</svg>`; }
const PROPS = [
  // [x, y, w, h, z, title, svg inner]
  [950, 60, 250, 170, 230, 'كرسي المالك ومكتبه', `<ellipse cx="125" cy="150" rx="116" ry="8" fill="rgba(70,50,25,.16)"/>
   <rect x="92" y="6" width="66" height="76" rx="26" fill="#3d3935"/><rect x="100" y="14" width="50" height="22" rx="10" fill="rgba(255,255,255,.12)"/>
   <rect x="8" y="76" width="234" height="62" rx="9" fill="#7b5a3d"/><rect x="12" y="79" width="226" height="4" rx="2" fill="rgba(255,255,255,.22)"/><rect x="16" y="138" width="218" height="26" rx="4" fill="#6a4c33"/>
   <rect x="84" y="28" width="82" height="52" rx="5" fill="#2f3332"/><rect x="89" y="33" width="72" height="40" rx="3" fill="#cfe0e6"/><path d="M96 62 L112 50 L126 58 L152 40" fill="none" stroke="#2f4b40" stroke-width="3"/><rect x="120" y="80" width="10" height="6" fill="#55595a"/>
   <rect x="96" y="104" width="58" height="9" rx="3" fill="#ebe6dc"/><rect x="24" y="96" width="46" height="18" rx="3" fill="#d9b861"/><text x="47" y="109" font-size="11" text-anchor="middle" fill="#4a3a14" font-weight="700">المدير</text>
   <rect x="196" y="84" width="14" height="14" rx="3" fill="#f6f1e8" stroke="#d6cdbe"/><rect x="214" y="88" width="20" height="6" rx="2" fill="#fbf8f1" stroke="#e0d8c9"/>`],
  [1305, 235, 230, 112, 345, 'طاولة الاجتماعات', `<ellipse cx="115" cy="104" rx="112" ry="8" fill="rgba(70,50,25,.16)"/><rect x="0" y="0" width="230" height="100" rx="46" fill="#a97f55"/><rect x="6" y="4" width="218" height="88" rx="42" fill="#bd936a"/><rect x="26" y="14" width="40" height="26" rx="3" fill="#fbf8f1" stroke="#e0d8c9"/><rect x="100" y="12" width="42" height="28" rx="3" fill="#3b3f3e"/><rect x="166" y="16" width="36" height="24" rx="3" fill="#fbf8f1" stroke="#e0d8c9"/><circle cx="84" cy="64" r="8" fill="#f6f1e8" stroke="#d6cdbe"/><circle cx="150" cy="62" r="8" fill="#f6f1e8" stroke="#d6cdbe"/><circle cx="116" cy="70" r="12" fill="#7d9a86"/>`],
  [560, 960, 470, 134, 1092, 'مطبخ صغير', `<rect x="0" y="48" width="470" height="86" rx="7" fill="#cdbb9a"/><rect x="0" y="48" width="470" height="14" rx="6" fill="#ddcdae"/><rect x="0" y="62" width="470" height="72" fill="#bda987"/><path d="M118 80V134M236 80V134M354 80V134" stroke="#a89572" stroke-width="2"/>
   <rect x="302" y="32" width="46" height="16" rx="6" fill="#e9f0ee" stroke="#c3d0cd"/><path d="M325 4V32" stroke="#9aa19c" stroke-width="4"/><path d="M325 4 q12 0 12 10" fill="none" stroke="#9aa19c" stroke-width="4"/>
   <rect x="320" y="14" width="46" height="34" rx="5" fill="#3b3f3e" transform="translate(0 -2)"/><rect x="318" y="0" width="50" height="14" rx="5" fill="#55595a"/><circle cx="332" cy="26" r="3" fill="#e0793f"/><rect x="342" y="38" width="16" height="10" rx="2" fill="#f6f1e8"/>
   <rect x="60" y="30" width="18" height="18" rx="4" fill="#f6f1e8" stroke="#d6cdbe"/><rect x="90" y="30" width="18" height="18" rx="4" fill="#c88b6a"/><rect x="396" y="26" width="30" height="22" rx="5" fill="#8b9a6b"/>`],
  [40, 750, 240, 110, 860, 'مكتب الاستقبال', `<ellipse cx="120" cy="104" rx="116" ry="7" fill="rgba(70,50,25,.16)"/><rect x="0" y="40" width="240" height="64" rx="8" fill="#a98763"/><rect x="0" y="40" width="240" height="14" rx="7" fill="#c2a07a"/><rect x="60" y="62" width="120" height="30" rx="5" fill="#fffdf9"/><text x="120" y="83" font-size="17" text-anchor="middle" fill="#2f4b40" font-weight="700">الاستقبال</text><rect x="26" y="12" width="52" height="34" rx="4" fill="#2f3332"/><rect x="48" y="44" width="8" height="6" fill="#55595a"/><circle cx="196" cy="34" r="8" fill="#d9b861"/><rect x="186" y="42" width="20" height="4" rx="2" fill="#b89843"/>`],
];
