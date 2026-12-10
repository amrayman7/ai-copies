// نسخي v0.2: 2D office. Floor of desks (one per copy) + a panel (side drawer / bottom sheet).
const $app = document.getElementById('app');
const STATE = { ready: 'جاهزة', working: 'تعمل الآن', paused: 'متوقفة' };
const STATE_HELP = { ready: 'تنتظر رسالتك', working: 'تفكر أو تكتب ردًا', paused: 'نائمة حتى توقظها من الإعدادات' };
let me = null, copies = [], selectedId = null, panel = null, poll = null;
const thinking = new Set();
const newIds = new Set(JSON.parse(sessionStorage.getItem('newIds') || '[]'));

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'حدث خطأ'); e.status = r.status; e.detail = d.detail; throw e; }
  return d;
}
const go = (hash) => { location.hash = hash; };

// ---------- character + desk art (SVG; only palette values are interpolated, never user text) ----------
const hashOf = (s) => { let x = 7; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };
const SKIN = ['#f0d2b6', '#e3b995', '#c99572', '#9c6b4c', '#7a5039'];
const HAIR = ['#2a211c', '#4a3426', '#6b4a2f', '#1d1d22', '#8a6a4a'];
const SHIRT = ['#3f6b58', '#6f8796', '#b0765a', '#5a5f86', '#8b9a6b', '#c19a5b'];
const HIJAB = ['#d9cfc0', '#6d7d74', '#a9857a'];
function look(id) {
  const k = hashOf(id);
  return { skin: SKIN[k % 5], hair: HAIR[(k >>> 3) % 5], shirt: SHIRT[(k >>> 5) % 6], hijab: HIJAB[(k >>> 7) % 3], style: (k >>> 9) % 3, delay: -((k % 50) / 10).toFixed(1) };
}
function headArt(L) {
  const face = L.style === 2 ? `<path d="M-24 6 A24 26 0 0 1 24 6 L26 28 Q0 38 -26 28Z" fill="${L.hijab}"/><ellipse rx="15" ry="17" cy="3" fill="${L.skin}"/>` :
    (L.style === 1 ? `<path d="M-19 -2 A19 19 0 0 1 19 -2 L20 20 Q15 22 14 4 Q0 -8 -14 4 Q-15 22 -20 20Z" fill="${L.hair}"/>` : '') + `<circle r="18" fill="${L.skin}"/>`;
  const fringe = L.style === 2 ? '' : `<path d="M-17 -4 A17 17 0 0 1 17 -4 Q8 -11 0 -9 Q-8 -11 -17 -4Z" fill="${L.hair}"/>`;
  return `${face}${fringe}<g class="eyes"><circle cx="-7" cy="3" r="1.9" fill="#2a2420"/><circle cx="5" cy="3" r="1.9" fill="#2a2420"/></g>` +
    `<path class="eyes-closed" d="M-10 4 Q-7 6 -4 4 M2 4 Q5 6 8 4" stroke="#2a2420" stroke-width="1.6" fill="none" stroke-linecap="round"/>` +
    `<path d="M-4 11 Q-1 13 3 11" stroke="#7a4a3a" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
}

// ---------- sprites: Kenney RPG Urban Pack characters (CC0). 4 columns = left, front, back, right. 3 rows per character = idle, step A, step B.
const SPR = 6, DIRS = { left: 0, down: 1, up: 2, right: 3 }, WALK = [0, 1, 0, 2];
const chOf = (id) => { const c = copies.find(x => x.id === id); return c ? c.slot % 6 : hashOf(id) % 6; };
const sprPos = (ch, dir, f) => `${-DIRS[dir] * 16 * SPR}px ${-(ch * 3 + f) * 16 * SPR}px`;
function setFrame(a, dir, f) { a.dir = dir; a.spr.style.backgroundPosition = sprPos(a.ch, dir, f); }
const sprSvg = (ch, f, x, y, s, cls) => `<svg class="${cls}" x="${x}" y="${y}" width="${16 * s}" height="${16 * s}" viewBox="16 ${(ch * 3 + f) * 16} 16 16" aria-hidden="true"><image href="/assets/chars.png" width="64" height="288" style="image-rendering:pixelated"/></svg>`;
function deskSVG(id) {
  const L = look(id), ch = chOf(id);
  const lines = [0, 1, 2, 3, 4, 5].map(i => `<rect x="${24 + (i % 3) * 3}" y="${66 + i * 4}" width="${14 + ((i * 17) % 22)}" height="2"/>`).join('');
  return `<svg class="art" viewBox="0 0 150 172" shape-rendering="crispEdges" aria-hidden="true" focusable="false" style="--d:${L.delay}s">
<rect x="8" y="158" width="134" height="12" fill="rgba(60,40,20,.2)"/>
<ellipse class="glow" cx="42" cy="84" rx="50" ry="36" fill="rgba(255,226,160,.35)"/>
<rect x="42" y="56" width="66" height="70" fill="#5b3d2e"/><rect x="48" y="62" width="54" height="64" fill="#7a7f84"/>
<g class="person seat">${sprSvg(ch, 0, 27, 22, 6, 'spr0')}${sprSvg(ch, 1, 27, 22, 6, 'spr1')}${sprSvg(ch, 2, 27, 22, 6, 'spr2')}</g>
<rect x="4" y="100" width="142" height="62" fill="#5b3d2e"/><rect x="10" y="104" width="130" height="18" fill="#e0b982"/><rect x="10" y="104" width="130" height="3" fill="#f0d3a4"/><rect x="10" y="119" width="130" height="3" fill="#c9a271"/>
<rect x="2" y="122" width="146" height="6" fill="#8a6136"/><rect x="10" y="128" width="130" height="28" fill="#c79a66"/><rect x="10" y="128" width="130" height="4" fill="#d8ab74"/><rect x="10" y="150" width="130" height="6" fill="#a67a4a"/>
<rect x="20" y="132" width="50" height="17" fill="#8f6a44"/><rect x="21" y="133" width="48" height="15" fill="#b88a58"/><rect x="21" y="133" width="48" height="2" fill="#cfa173"/><rect x="80" y="132" width="50" height="17" fill="#8f6a44"/><rect x="81" y="133" width="48" height="15" fill="#b88a58"/><rect x="81" y="133" width="48" height="2" fill="#cfa173"/>
<rect x="42" y="136" width="8" height="4" fill="#5b3d2e"/><rect x="102" y="136" width="8" height="4" fill="#5b3d2e"/><rect x="40" y="135" width="12" height="1" fill="#d8ab74"/><rect x="100" y="135" width="12" height="1" fill="#d8ab74"/>
<rect x="4" y="156" width="142" height="4" fill="rgba(60,40,20,.18)"/>
<g class="monitor"><rect x="8" y="78" width="58" height="34" fill="#5b3d2e"/><rect x="12" y="82" width="50" height="26" fill="#6b6f73"/><rect class="scr" x="12" y="82" width="50" height="5"/><rect x="30" y="112" width="14" height="6" fill="#55595a"/><rect class="led" x="54" y="98" width="4" height="4"/><g class="code" style="display:none"><rect width="0" height="0"/></g></g><rect x="36" y="102" width="16" height="6" fill="#55595a"/><rect class="led" x="64" y="97" width="4" height="3"/><rect x="66" y="50" width="12" height="12" fill="#f3d36b"/></g>
<rect x="92" y="108" width="40" height="8" fill="#5b3d2e"/><rect x="94" y="110" width="36" height="4" fill="#f4eee0"/>
<rect x="22" y="108" width="24" height="12" fill="#f7f2e8"/><rect x="26" y="112" width="14" height="2" fill="#c9c1b2"/>
<g class="mug"><rect x="118" y="90" width="16" height="16" fill="#5b3d2e"/><rect x="120" y="92" width="12" height="12" fill="#f7f2e8"/><rect x="134" y="94" width="4" height="8" fill="#5b3d2e"/><path class="steam" d="M124 86 q-4 -6 0 -10 q4 -4 0 -10" fill="none" stroke="#b9b2a5" stroke-width="3"/></g>
<g class="bubble"><rect x="38" y="2" width="60" height="30" fill="#5b3d2e"/><rect x="42" y="6" width="52" height="22" fill="#fffdf9"/><rect class="d1" x="50" y="14" width="6" height="6"/><rect class="d2" x="64" y="14" width="6" height="6"/><rect class="d3" x="78" y="14" width="6" height="6"/><rect x="62" y="32" width="6" height="6" fill="#5b3d2e"/></g>
<g class="zz" font-family="sans-serif" fill="#5b7a99" font-weight="700"><text class="z1" x="104" y="40" font-size="18">Z</text><text class="z2" x="118" y="26" font-size="14">Z</text><text class="z3" x="130" y="14" font-size="10">z</text></g>
</svg>`;
}

// ---------- shell ----------
function topbar(active) {
  const owner = me.role === 'owner';
  return h('header', { class: 'top' },
    h('a', { class: 'brand', href: '#/', title: 'الذهاب إلى المكتب' }, h('i'), 'نسخي'),
    h('div', { class: 'sp' }),
    owner && active === 'office' && h('button', { class: 'btn sm', onclick: newDialog, title: 'أضف نسخة جديدة لتجلس على مكتب' }, '+ نسخة جديدة'),
    owner && h('a', { class: 'tlink' + (active === 'settings' ? ' on' : ''), href: '#/settings', title: 'الإعدادات العامة' }, 'الإعدادات'),
    h('span', { class: 'role', title: owner ? 'أنت المالك وترى كل المكاتب' : 'أنت داخل بمفتاح نسخة، ترى مكتبك فقط' }, owner ? 'المالك' : 'دخول نسخة'),
    h('button', { class: 'link', title: 'تسجيل الخروج', onclick: async () => { await api('/logout', 'POST'); me = null; copies = []; render(); } }, 'خروج'));
}

// ---------- login ----------
function loginView() {
  let kind = 'owner';
  const err = h('div', { class: 'hint bad' });
  const input = h('input', { type: 'password', class: 'ltr', placeholder: 'كلمة مرور المالك', autocomplete: 'off', 'aria-label': 'كلمة المرور أو المفتاح' });
  const tabs = h('div', { class: 'tabs' });
  const set = (k) => { kind = k; input.placeholder = k === 'owner' ? 'كلمة مرور المالك' : 'مفتاح دخول النسخة (cp-…)'; [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.k === k)); };
  tabs.append(h('button', { type: 'button', 'data-k': 'owner', class: 'on', onclick: () => set('owner') }, 'المالك'), h('button', { type: 'button', 'data-k': 'copy', onclick: () => set('copy') }, 'نسخة'));
  const form = h('form', { class: 'panel', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    try { const r = await api('/login', 'POST', { kind, secret: input.value }); me = r; go(r.role === 'copy' ? '#/copy/' + r.copyId : '#/'); render(); }
    catch (x) { err.textContent = x.message; }
  } }, tabs, input, h('div', { class: 'row' }, h('button', { class: 'btn', style: 'width:100%' }, 'دخول')), err,
  h('div', { class: 'hint' }, 'المالك يرى كل المكاتب. كل نسخة تدخل بمفتاحها الخاص إلى مكتبها فقط.'));
  return h('div', { class: 'login' }, h('h1', {}, 'نسخي'), h('p', { class: 'sub', style: 'text-align:center' }, 'مكتب صغير لنسخ الذكاء الاصطناعي'), form);
}

// ---------- walker art (standing figure used while a copy is away from its desk) ----------
function walkerSVG(L, ch) { return `<span class="spr" style="background-position:${sprPos(ch, 'down', 0)}"></span><span class="hand"></span>`; }

// ---------- poses: what a figure is doing at a piece of furniture ----------
const POSES = ['sit', 'stand', 'drink', 'fill', 'read', 'print', 'eat', 'wash', 'mop', 'badge'];
const POSEART = {
  drink: '<svg viewBox="0 0 24 24"><rect x="6" y="8" width="10" height="13" fill="#4a3226"/><rect x="7" y="9" width="8" height="11" fill="#f7f2e8"/><rect x="16" y="11" width="3" height="6" fill="#4a3226"/><rect x="8" y="3" width="2" height="5" fill="#cfd4d3"/><rect x="12" y="1" width="2" height="7" fill="#cfd4d3"/></svg>',
  fill: '<svg viewBox="0 0 24 24"><rect x="4" y="12" width="10" height="10" fill="#4a3226"/><rect x="5" y="13" width="8" height="8" fill="#fffdf9"/><rect x="8" y="5" width="4" height="7" fill="#9aa3a2"/><rect x="6" y="2" width="8" height="4" fill="#4a3226"/><rect x="7" y="3" width="6" height="2" fill="#cfd4d3"/></svg>',
  read: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="#4a3226"/><rect x="5" y="5" width="14" height="14" fill="#f7f2e8"/><rect x="7" y="8" width="10" height="2" fill="#b9b2a5"/><rect x="7" y="11" width="8" height="2" fill="#b9b2a5"/><rect x="7" y="14" width="11" height="2" fill="#b9b2a5"/></svg>',
  print: '<svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" fill="#4a3226"/><rect x="6" y="3" width="12" height="18" fill="#f7f2e8"/><rect x="8" y="7" width="8" height="2" fill="#b9b2a5"/><rect x="8" y="11" width="6" height="2" fill="#b9b2a5"/><rect x="8" y="15" width="9" height="2" fill="#b9b2a5"/></svg>',
  eat: '<svg viewBox="0 0 24 24"><rect x="2" y="10" width="20" height="11" fill="#4a3226"/><rect x="3" y="11" width="18" height="9" fill="#9aa3a2"/><rect x="6" y="6" width="8" height="5" fill="#f7f2e8"/><rect x="15" y="5" width="4" height="6" fill="#8b9a6b"/></svg>',
  wash: '<svg viewBox="0 0 24 24"><circle cx="8" cy="7" r="3" fill="#eaf6f4" stroke="#9fc3bd" stroke-width="1"/><circle cx="15" cy="4" r="2" fill="#eaf6f4" stroke="#9fc3bd" stroke-width="1"/><circle cx="17" cy="11" r="2.6" fill="#eaf6f4" stroke="#9fc3bd" stroke-width="1"/><circle cx="6" cy="14" r="2" fill="#eaf6f4" stroke="#9fc3bd" stroke-width="1"/></svg>',
  mop: '<svg viewBox="0 0 24 24"><rect x="11" y="1" width="2" height="14" fill="#a67a4a"/><rect x="6" y="14" width="12" height="4" fill="#4a3226"/><rect x="7" y="15" width="10" height="2" fill="#cfd4d3"/><rect x="5" y="18" width="14" height="4" fill="#8fb0a4"/><rect x="7" y="22" width="10" height="2" fill="#6f8f86"/></svg>',
  badge: '<svg viewBox="0 0 24 24"><rect x="5" y="6" width="14" height="12" fill="#4a3226"/><rect x="6" y="7" width="12" height="10" fill="#f7f2e8"/><rect x="8" y="9" width="5" height="5" fill="#6f8fa6"/><rect x="14" y="9" width="3" height="2" fill="#b9b2a5"/><rect x="14" y="12" width="3" height="2" fill="#b9b2a5"/></svg>',
};
function applyPose(el, pose) {
  for (const p of POSES) el.classList.remove('pose-' + p);
  const hand = el.querySelector('.hand');
  if (!pose) { el.classList.remove('posed'); if (hand) hand.innerHTML = ''; return; }
  el.classList.add('posed', 'pose-' + pose);
  if (hand) hand.innerHTML = POSEART[pose] || '';
}

// ---------- world / map ----------
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPEED = 170; // world units per second
let cam = { k: 1, x: 0, y: 0 }, mapEl = null, worldEl = null, deskLayer = null, actorLayer = null, io = null, slotEl = null;
let desks = new Map(), actors = new Map(), spotOf = new Map();
let follow = null, tweenTok = 0, userMoved = false, pumping = false;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
const stateOf = (c) => (thinking.has(c.id) ? 'working' : c.status);

const view$ = () => [mapEl.clientWidth, mapEl.clientHeight];
const FIT = { x: -40, y: -48, w: 2500, h: 1200 };
const fitK = () => { const [w, h] = view$(); return Math.min(w / FIT.w, h / FIT.h); };
function applyCam() {
  worldEl.style.transform = `translate3d(${cam.x}px,${cam.y}px,0) scale(${cam.k})`;
  // the plates and the talk bubbles are sized in screen type: at the zoomed-out street camera they have to
  // come down a size or they cover the people they name
  const far = cam.k < 1.05;
  if (far !== document.body.classList.contains('zoomout')) document.body.classList.toggle('zoomout', far);
}
function clampCam() {
  const [w, h] = view$(), k = cam.k, sw = EXT.w * k, sh = EXT.h * k, m = 50;
  cam.x = sw + 2 * m <= w ? (w - sw) / 2 - EXT.x * k : clampN(cam.x, w - (EXT.x + EXT.w) * k - m, -EXT.x * k + m);
  cam.y = sh + 2 * m <= h ? (h - sh) / 2 - EXT.y * k : clampN(cam.y, h - (EXT.y + EXT.h) * k - m, -EXT.y * k + m);
}
function setCam(k, x, y) { cam.k = k; cam.x = x; cam.y = y; clampCam(); applyCam(); }
const camFor = (wx, wy, k, sx, sy) => ({ k, x: sx - wx * k, y: sy - wy * k });
function tweenCam(to, ms = 650) {
  const tok = ++tweenTok, from = { ...cam }, t0 = performance.now();
  if (REDUCED) { setCam(to.k, to.x, to.y); return; }
  const step = (now) => {
    if (tok !== tweenTok) return;
    const p = clampN((now - t0) / ms, 0, 1), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    cam.k = from.k + (to.k - from.k) * e; cam.x = from.x + (to.x - from.x) * e; cam.y = from.y + (to.y - from.y) * e; clampCam(); applyCam();
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function zoomAt(f, sx, sy) {
  const lo = fitK() * 0.7, nk = clampN(cam.k * f, lo, 1.7), r = nk / cam.k;
  cam.x = sx - (sx - cam.x) * r; cam.y = sy - (sy - cam.y) * r; cam.k = nk; clampCam(); applyCam();
}
// the street zoom, in one place: at 1.5 the frame held three people and one wall, which is a room, not a
// street. Half of that shows a whole building with its roof, the pavement, the road and everyone on it.
// (a function declaration, not a const: initCam can run before a const would be initialised)
function streetK() { return Math.max(0.78, fitK() * 0.6); }
const goFit = () => { const [w, h] = view$(); if (w < 700) return tweenCam(camFor(1050, 560, .42, w / 2, h / 2)); const k = fitK(); tweenCam({ k, x: (w - FIT.w * k) / 2 - FIT.x * k, y: (h - FIT.h * k) / 2 - FIT.y * k }); };
const goOwner = () => { const [w, h] = view$(); tweenCam(camFor(1075, 300, w < 700 ? .9 : Math.max(.95, fitK()), w / 2, h / 2)); };
function initCam() {
  const [w, h] = view$();
  const k = streetK();
  if (w < 700) { const c = camFor(780, 330, k, w / 2, h / 2); setCam(c.k, c.x, c.y); } else { const c = camFor(900, 400, k, w / 2, h / 2); setCam(k, c.x, c.y); }
}
function stopFollow() { follow = null; }
function camFollow(x, y) {
  const [w, h] = view$(), tx = w / 2 - x * cam.k, ty = h / 2 - (y - 50) * cam.k;
  cam.x += (tx - cam.x) * .12; cam.y += (ty - cam.y) * .12; clampCam(); applyCam();
}

function buildMap() {
  desks = new Map(); actors = new Map(); spotOf = new Map(); slotEl = null;
  const ctl = (label, title, fn, cls = '') => h('button', { type: 'button', class: 'cbtn ' + cls, title, 'aria-label': title, onclick: fn }, label);
  worldEl = h('div', { class: 'world', style: 'width:1px;height:1px' });
  // the ground is five canvases now, not one: the town and one per region
  worldEl.append(...makePlan());
  // The office floor labels used to be painted into the same .world the city draws on, so a player
  // standing on the street read «غرفة الاجتماعات، الاستقبال، الممر، المطبخ» over the pavement as rooms
  // he could walk into. There is no office door in the city: those rooms are the old office map, not
  // places in this world. The data stays in world.js; the promise comes off the screen.
  // for (const [t, x, y] of LABELS) worldEl.append(h('span', { class: 'rlabel', style: `left:${x}px;top:${y}px` }, t));

  deskLayer = h('div', { class: 'layer desks' }); actorLayer = h('div', { class: 'layer actors' }); worldEl.append(deskLayer, actorLayer);
  initStaff();
  const hint = h('div', { class: 'maphint' }, matchMedia('(pointer:coarse)').matches ? 'اسحب للتنقل، وافتح إصبعين للتكبير' : 'اسحب للتنقل، وعجلة الفأرة للتكبير');
  setTimeout(() => { hint.classList.add('gone'); document.querySelector('.map .tip')?.classList.add('gone'); }, 7000);
  mapEl = h('div', { class: 'map', role: 'application', 'aria-label': 'خريطة المكتب' }, worldEl, hint,
    h('div', { class: 'ctrls' }, ctl('+', 'تكبير', () => { const [w, hh] = view$(); zoomAt(1.3, w / 2, hh / 2); }), ctl('−', 'تصغير', () => { const [w, hh] = view$(); zoomAt(1 / 1.3, w / 2, hh / 2); }),
      ctl('عرض الكل', 'عرض المكتب كله', goFit, 'txt'), ctl('مكتب المدير', 'الانتقال إلى مكتب المدير', goOwner, 'txt')));
  io = new IntersectionObserver((es) => { for (const e of es) e.target.classList.toggle('off', !e.isIntersecting); }, { root: mapEl, rootMargin: '120px' });
  // gestures: drag to pan, pinch / wheel to zoom. Taps on desks still work (click is suppressed only after a real drag).
  const pts = new Map(); let moved = false, lastD = 0, startPt = null;
  const rect = () => mapEl.getBoundingClientRect();
  mapEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.ctrls,.tip')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); tweenTok++; stopFollow(); userMoved = true; hint.classList.add('gone');
    if (pts.size === 1) { moved = false; startPt = { x: e.clientX, y: e.clientY }; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; lastD = Math.hypot(a.x - b.x, a.y - b.y); moved = true; }
    worldEl.classList.add('gest');
  });
  addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) {
      if (!moved && Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y) > 7) moved = true;
      if (moved) { cam.x += dx; cam.y += dy; clampCam(); applyCam(); }
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = rect();
      if (lastD) zoomAt(d / lastD, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      lastD = d; cam.x += dx / 2; cam.y += dy / 2; clampCam(); applyCam();
    }
  });
  const up = (e) => { if (!pts.delete(e.pointerId)) return; lastD = 0; if (!pts.size) { worldEl.classList.remove('gest'); setTimeout(() => { moved = false; }, 0); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  mapEl.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  mapEl.addEventListener('wheel', (e) => { e.preventDefault(); const r = rect(); stopFollow(); userMoved = true; hint.classList.add('gone'); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  new ResizeObserver(() => { if (!mapEl.isConnected) return; if (!userMoved) initCam(); else { clampCam(); applyCam(); } }).observe(mapEl);
  return mapEl;
}

// ----- desks -----
function buildDesk(c) {
  const [sx, sy] = SLOTS[c.slot] || SLOTS[0];
  const el = h('div', { class: 'desk', 'data-id': c.id, style: `left:${sx}px;top:${sy}px;z-index:${sy + DESK.h}` },
    h('button', { class: 'deskbtn', type: 'button', onclick: () => go('#/copy/' + c.id) }, h('span', { class: 'stage' }), h('span', { class: 'nm' }), h('span', { class: 'meta' }, h('span', { class: 'rl' }), h('span', { class: 'pill' }))));
  el.querySelector('.stage').innerHTML = deskSVG(c.id);
  deskLayer.append(el); io.observe(el); return el;
}
function paintDesk(el, c) {
  const a = actors.get(c.id), s = stateOf(c), away = a && a.loc !== 'desk';
  el.dataset.state = s; el.classList.toggle('sel', c.id === selectedId); el.classList.toggle('away', !!away);
  el.querySelector('.nm').textContent = c.name;
  el.querySelector('.rl').textContent = (c.role || 'بدون دور') + (away && PLACES[a.loc] ? ' · في ' + PLACES[a.loc] : (away ? ' · في الطريق' : ''));
  const p = el.querySelector('.pill'); p.textContent = STATE[s]; p.className = 'pill ' + s;
  const b = el.querySelector('.deskbtn');
  b.title = `افتح مكتب «${c.name}» للمحادثة وتعديل المهمة`;
  b.setAttribute('aria-label', `${c.name}، ${c.role || 'بدون دور'}، ${STATE[s]}. اضغط لفتح المكتب`);
}
function paintSlot() {
  const used = new Set(copies.map(c => c.slot)); let free = -1; for (let i = 0; i < SLOTS.length; i++) if (!used.has(i)) { free = i; break; }
  if (me.role !== 'owner' || free < 0) { slotEl?.remove(); slotEl = null; return; }
  if (!slotEl) { slotEl = h('div', { class: 'desk slot' }, h('button', { type: 'button', class: 'deskbtn', title: 'أضف نسخة جديدة', 'aria-label': 'مكتب شاغر، أضف نسخة جديدة', onclick: newDialog }, h('span', { class: 'nm ghost' }, 'مكتب شاغر'), h('span', { class: 'stage emptydesk' }, h('b', {}, '+')))); deskLayer.append(slotEl); }
  const [sx, sy] = SLOTS[free]; slotEl.style.left = sx + 'px'; slotEl.style.top = sy + 'px'; slotEl.style.zIndex = sy + 100;
}

// ----- actors (the standing figure of a copy when it is away from its desk) -----
// keep desk role labels out of the way while a walking copy passes in front of them
function syncLabels() {
  const metas = [...worldEl.querySelectorAll('.desk .meta')];
  const boxes = [...actorLayer.querySelectorAll('.wlk')].filter((w) => !w.hidden && w.getBoundingClientRect().width)
    .map((w) => w.getBoundingClientRect());
  for (const m of metas) {
    const b = m.getBoundingClientRect();
    m.classList.toggle('covered', boxes.some((w) => !(w.right < b.left - 6 || w.left > b.right + 6 || w.bottom < b.top - 6 || w.top > b.bottom + 6)));
  }
  requestAnimationFrame(syncLabels);
}
function setAt(a, x, y, z) { a.x = x; a.y = y; a.el.style.transform = `translate3d(${x - 48}px,${y - 96}px,0)`; if (z != null) a.el.style.zIndex = z; }
function allocSpot(id, room) {
  const taken = new Set([...spotOf].filter(([k]) => k !== id).map(([, v]) => v));
  const f = SPOTS[room].find(([n]) => !taken.has(n)) || SPOTS[room][0]; spotOf.set(id, f[0]); return f;
}
function makeActor(c) {
  const el = h('div', { class: 'wlk', 'data-id': c.id, hidden: true }, h('button', { class: 'wbtn', type: 'button', onclick: () => go('#/copy/' + c.id) }, h('span', { class: 'wnm' }), h('span', { class: 'wfig' })));
  const ch = chOf(c.id); el.querySelector('.wfig').innerHTML = walkerSVG(look(c.id), ch); actorLayer.append(el);
  const a = { el, x: 0, y: 0, loc: 'desk', node: 's' + c.slot, ch, dir: 'down', spr: el.querySelector('.spr') };
  const want = c.location || 'desk';
  if (newIds.has(c.id)) { a.loc = 'street'; a.node = 'st'; setAt(a, ...NODES.st, 2000); el.hidden = false; }
  else if (want !== 'desk' && SPOTS[want]) { const [n, pose] = allocSpot(c.id, want); a.loc = want; a.node = n; setAt(a, ...NODES[n], Math.round(NODES[n][1])); el.hidden = false; el.classList.add(pose); applyPose(el, pose); }
  return a;
}
function paintActor(a, c) { a.el.querySelector('.wnm').textContent = c.name; a.el.classList.toggle('sel', c.id === selectedId); const b = a.el.querySelector('.wbtn'); b.title = `افتح مكتب «${c.name}»`; b.setAttribute('aria-label', `${c.name}، ${PLACES[a.loc] ? 'في ' + PLACES[a.loc] : 'تمشي'}. اضغط لفتح المكتب`); }

function glide(a, id, x0, y0, x1, y1) {
  const dist = Math.hypot(x1 - x0, y1 - y0), dur = dist / SPEED * 1000; let t0 = null;
  return new Promise((done) => {
    const step = (now) => {
      if (!actors.has(id)) return done();
      if (t0 === null) t0 = now;
      const p = Math.min(1, (now - t0) / dur), x = x0 + (x1 - x0) * p, y = y0 + (y1 - y0) * p;
      setAt(a, x, y); const dx = x1 - x0, dy = y1 - y0; setFrame(a, Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'), WALK[Math.floor(p * dist / 16) % 4]); if (follow === id) camFollow(x, y);
      p < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  });
}
async function moveActor(c) {
  const a = actors.get(c.id); if (!a) return;
  const want = c.location || 'desk', fromDesk = a.loc === 'desk', deskEl = desks.get(c.id);
  let dest, pose = null;
  if (want === 'desk') { dest = 's' + c.slot; spotOf.delete(c.id); } else { [dest, pose] = allocSpot(c.id, want); }
  let start = a.node;
  for (const p of POSES) a.el.classList.remove(p); applyPose(a.el, null);
  if (fromDesk) { start = 's' + c.slot; setAt(a, ...NODES[start], 5); a.loc = 'leaving'; a.el.hidden = false; deskEl?.classList.add('away'); if (!REDUCED) await sleep(350); }
  const path = findPath(start, dest);
  if (REDUCED) setAt(a, ...NODES[dest]);
  else {
    a.el.classList.add('moving');
    for (let i = 1; i < path.length; i++) {
      if (!actors.has(c.id)) return;
      const [x0, y0] = NODES[path[i - 1]], [x1, y1] = NODES[path[i]];
      const low = (fromDesk && i === 1) || (want === 'desk' && i === path.length - 1);
      a.el.style.zIndex = low ? 5 : 2000;
      a.el.firstChild.firstChild; a.el.style.setProperty('--lean', x1 > x0 ? '3deg' : x1 < x0 ? '-3deg' : '0deg');
      await glide(a, c.id, x0, y0, x1, y1);
    }
    a.el.classList.remove('moving'); setFrame(a, 'down', 0);
  }
  a.node = dest; a.loc = want;
  if (want === 'desk') { a.el.hidden = true; deskEl?.classList.remove('away'); newIds.delete(c.id); sessionStorage.setItem('newIds', JSON.stringify([...newIds])); }
  else { a.el.classList.add(pose); applyPose(a.el, pose); setAt(a, ...NODES[dest], Math.round(NODES[dest][1])); }
  const cur = copies.find(x => x.id === c.id); if (cur) { paintDesk(deskEl, cur); paintActor(a, cur); }
  if (follow === c.id) setTimeout(() => { if (follow === c.id) stopFollow(); }, 1200);
}
async function pump() {
  if (pumping) return; pumping = true;
  try {
    for (let guard = 0; guard < 50; guard++) {
      const c = copies.find(x => { const a = actors.get(x.id); return a && a.loc !== (x.location || 'desk') && (a.loc !== 'desk' || desks.has(x.id)); });
      if (!c) break;
      try { await moveActor(c); } catch (e) { console.error(e); const a = actors.get(c.id); if (a) a.loc = c.location || 'desk'; }
    }
  } finally { pumping = false; }
}
function syncWorld() {
  if (!worldEl || !worldEl.isConnected) return;
  const seen = new Set();
  for (const c of copies) {
    seen.add(c.id);
    let el = desks.get(c.id); if (!el) { el = buildDesk(c); desks.set(c.id, el); }
    let a = actors.get(c.id); if (!a) { a = makeActor(c); actors.set(c.id, a); }
    paintDesk(el, c); paintActor(a, c);
  }
  for (const [id, el] of [...desks]) if (!seen.has(id)) { el.remove(); io.unobserve(el); desks.delete(id); actors.get(id)?.el.remove(); actors.delete(id); spotOf.delete(id); }
  paintSlot();
  const n = document.querySelector('.count'); if (n) n.textContent = copies.length ? `${copies.length} ${copies.length === 1 ? 'نسخة' : copies.length === 2 ? 'نسختان' : copies.length <= 10 ? 'نسخ' : 'نسخة'} في المكتب` : 'المكتب فارغ';
  pump();
}
function focusCopy(id) {
  const c = copies.find(x => x.id === id); if (!c || !mapEl) return;
  const a = actors.get(id), [dx, dy] = SLOTS[c.slot] || SLOTS[0];
  const [wx, wy] = a && a.loc !== 'desk' ? [a.x, a.y - 50] : [dx + 75, dy + 70];
  const [w, h2] = view$(), r = mapEl.getBoundingClientRect(); let sx = w / 2, sy = h2 / 2;
  if (matchMedia('(max-width:700px)').matches) { const vis = Math.max(120, innerHeight * .42 - r.top); sy = vis / 2 + 10; }
  else { const free0 = Math.max(0, 470 - r.left); sx = (free0 + w) / 2; }
  userMoved = true; tweenCam(camFor(wx, wy, Math.max(cam.k, matchMedia('(max-width:700px)').matches ? .85 : .8), sx, sy));
}
function startFollow(id) {
  const a = actors.get(id); if (!a) return; follow = id;
  const [w, h2] = view$(); userMoved = true;
  const wx = a.loc === 'desk' ? SLOTS[copies.find(c => c.id === id).slot][0] + 96 : a.x, wy = a.loc === 'desk' ? SLOTS[copies.find(c => c.id === id).slot][1] + 70 : a.y - 50;
  tweenCam(camFor(wx, wy, Math.max(cam.k, .8), w / 2, h2 / 2), 500);
}
addEventListener('visibilitychange', () => document.body.classList.toggle('bg', document.hidden));

// ---------- ordinary staff: not copies, their own small routines ----------
const staffEls = [];
function staffAt(el, x, y) { el.style.transform = `translate3d(${x - 48}px,${y - 96}px,0)`; el.style.zIndex = Math.max(1, Math.round(y)); }
function staffFrame(el, ch, dir, f) { el.querySelector('.spr').style.backgroundPosition = sprPos(ch, dir, f); }
function staffGlide(el, ch, x0, y0, x1, y1) {
  const dist = Math.hypot(x1 - x0, y1 - y0), dur = Math.max(280, dist / (SPEED * .55) * 1000);
  let t0 = null;
  return new Promise((done) => {
    const step = (now) => {
      if (!el.isConnected) return done();
      if (t0 === null) t0 = now;
      const p = Math.min(1, (now - t0) / dur), x = x0 + (x1 - x0) * p, y = y0 + (y1 - y0) * p;
      staffAt(el, x, y);
      const dx = x1 - x0, dy = y1 - y0;
      staffFrame(el, ch, Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'), WALK[Math.floor(p * dist / 16) % 4]);
      p < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  });
}
// a timetable, not a treadmill: where they stop, what they do there, how long they stay
const TIMETABLE = {
  gd: [9000, 'stand'], smoke: [12000, null],
  aq0: [9000, 'eat'], aq1: [11000, 'eat'], aq2: [8000, 'eat'],
  ca: [6000, null], c1425: [3000, null], c1850: [2500, null], wc: [3500, null],
  c220: [5000, 'mop'], c430: [3000, null], c640: [3500, null], c850: [5000, 'mop'],
  c1075: [2500, null], c1700: [5000, 'mop'], c1945: [3000, null], c2170: [4000, null],
};
async function staffLoop(s, el) {
  if (!s.route) return;
  let i = 0;
  for (;;) {
    if (!el.isConnected) return;
    const from = s.route[i], to = s.route[(i + 1) % s.route.length];
    await staffGlide(el, s.ch, ...NODES[from], ...NODES[to]);
    i = (i + 1) % s.route.length;
    if (!el.isConnected) return;
    const [dwell, pose] = TIMETABLE[to] || [2500, null];
    el.dataset.stop = to;
    if (pose) applyPose(el, pose);
    if (s.mopAt && s.mopAt.includes(to)) el.classList.add('mopping');
    await sleep(dwell);
    if (!el.isConnected) return;
    el.classList.remove('mopping');
    if (pose) applyPose(el, null);
    delete el.dataset.stop;
    await sleep(400);
  }
}
function initStaff() {
  if (staffEls.length) return;
  for (const s of STAFF) {
    const el = h('div', { class: 'wlk amb', 'data-staff': s.id, 'data-ch': String(s.ch) },
      h('span', { class: 'wfig' }, h('span', { class: 'spr', style: `background-position:${sprPos(s.ch, 'down', 0)}` }), h('span', { class: 'hand' })),
      h('span', { class: 'wnm amb' }, h('span', { class: 'nmx' }, s.name), h('span', { class: 'tag' }, s.tag)));
    const [x, y] = NODES[s.node] || NODES[s.route ? s.route[0] : 'c370'];
    staffAt(el, x, y); applyPose(el, s.pose); el._staff = s; actorLayer.append(el); staffEls.push(el);
    if (s.route) startStaff(s, el);
  }
}
// a routine that stops is worse than no routine: keep every staff loop alive and say why if one dies
function startStaff(s, el) {
  if (!s || !s.route) return;
  el.dataset.loop = '1';
  const p = staffLoop(s, el);
  if (p && p.catch) p.catch((e) => { el.dataset.loopErr = String((e && e.message) || e).slice(0, 120); el.dataset.loop = '0'; });
}
setInterval(() => {
  if (!staffEls.length) return;
  for (const el of staffEls) {
    if (!el.isConnected || !el._staff) continue;
    const t = el.style.transform || '';
    if (t !== el._lastT) { el._lastT = t; el._lastTAt = Date.now(); continue; }
    const stuck = el.dataset.loop !== '1' || (Date.now() - (el._lastTAt || 0) > 22000);
    if (stuck && el.dataset.loop !== '1') startStaff(el._staff, el);
    else if (stuck) { el.dataset.loop = '0'; startStaff(el._staff, el); }
  }
}, 2000);

// ---------- the twelve staff, handed to the character layer ----------
// Slice 2's one call site. The staff keep their own routes, timetable and poses; the layer only borrows
// them: it reads where a body is on every tick and never writes to one that is mid-glide, so the two
// systems never write the same transform.
const STAFF_VOICE = {
  'أمن': ['الطريق من هنا.', 'لو محتاج حاجة قولي.'],
  'موظفة': ['أنا في الشغل دلوقتي.', 'خير؟', 'محتاج حاجة؟'],
  'موظف': ['أنا ورا الشغل، خير؟', 'قول.'],
  'مغسلة': ['الغسيل جاهز بكرة.', 'استلم إيصالك.'],
  'شرطة': ['كل حاجة تمام.', 'محتاج حاجة؟'],
  'تمريض': ['الدور على الثانية.', 'استنى شوية.'],
  'طبيب': ['الكشف بعد شوية.', 'خير؟'],
  'أستاذة': ['الحصة لسه شغالة.', 'أيوه؟'],
  'طالب': ['أنا في المحاضرة.', 'سلام.'],
  'طالبة': ['رايحة الكلاس.', 'أهلاً.'],
  'نظافة': ['معلش، أكن هنا.', 'خد بالك من البلل.'],
};
const staffXY = (el) => { const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(el.style.transform || ''); return m ? { x: +m[1] + 48, y: +m[2] + 96 } : null; };
// the office page has no walking player yet, and says so instead of handing the layer the city's player
window.__office = {
  // the office page stays in the DOM behind the room overlay, so "the office is the surface" needs both:
  // the page is there and the room is not covering it
  mounted: () => !!document.querySelector('.office-page') && !document.querySelector('.rfull'),
  player: () => null,
};
(function staffToNpc() {
  // npc.js loads after this file, so nothing here may look at NPC until it is actually there
  const ready = () => !!(window.NPC && window.NPC.spawn && window.NPC.tick);
  let spawned = false, running = false, last = 0;
  const spawnAll = () => {
    if (spawned || !ready() || !staffEls.length) return;
    spawned = true;
    for (const el of staffEls) {
      const s = el._staff; if (!s) continue;
      const p = staffXY(el); if (!p) continue;
      NPC.spawn({ id: s.id, name: s.name, job: s.tag, el: el, x: p.x, y: p.y, r: 20, kind: 'staff', scene: 'office', lines: STAFF_VOICE[s.tag] || null });
    }
  };
  const loop = (now) => {
    if (!window.__office.mounted() || !ready()) { running = false; return; }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    try { NPC.tick(dt); } catch (e) {}
    requestAnimationFrame(loop);
  };
  const start = () => { if (running || !window.__office.mounted() || !ready()) return; running = true; last = 0; requestAnimationFrame(loop); };
  setInterval(() => { if (window.__office.mounted()) { spawnAll(); start(); } }, 1000);
})();

// ---------- office page ----------
function officeView() {
  const owner = me.role === 'owner';
  const hint = localStorage.getItem('hint-off3') ? null : h('div', { class: 'tip' },
    h('div', {}, h('b', {}, 'كيف يعمل المكتب؟ '), 'هذا مكتب بغرف حقيقية: مساحة مفتوحة، مكتب المدير، غرفة اجتماعات، مطبخ، استقبال. كل نسخة على مكتبها. اضغط على أي نسخة لتفتح لوحتها: تحادثها، تغيّر مهمتها، تضع مفتاحها' + (owner ? '، تغيّر اسمها، وتُرسلها إلى غرفة.' : '.')),
    h('button', { class: 'link', 'aria-label': 'إغلاق التلميح', title: 'إغلاق', onclick: (e) => { localStorage.setItem('hint-off3', '1'); e.target.closest('.tip').remove(); } }, '✕'));
  userMoved = false;
  const page = h('div', { class: 'wrap' }, topbar('office'),
    h('div', { class: 'bar' }, h('h1', {}, 'المكتب'), h('p', { class: 'sub count' }, '')),
    buildMap(),
    h('div', { class: 'legend', 'aria-label': 'شرح الحالات' }, ...['ready', 'working', 'paused'].map(s => h('span', {}, h('span', { class: 'pill ' + s }, STATE[s]), ' ' + STATE_HELP[s]))));
  if (hint) mapEl.append(hint);
  requestAnimationFrame(syncLabels);
  return page;
}
// ---------- panel ----------
function closePanel(fromHash) {
  if (!panel) return;
  const p = panel; panel = null; selectedId = null;
  p.sheet.classList.remove('open'); p.back.classList.remove('open'); document.body.classList.remove('lock');
  setTimeout(() => { p.sheet.remove(); p.back.remove(); }, 260);
  syncWorld();
  if (!fromHash && location.hash.startsWith('#/copy/') && me?.role === 'owner') history.replaceState(null, '', '#/');
}
async function openPanel(id) {
  if (panel && panel.id === id) return;
  if (panel) closePanel(true);
  selectedId = id; syncWorld();
  let copy, msgs;
  try { copy = (await api('/copies/' + id)).copy; msgs = (await api(`/copies/${id}/messages`)).messages; }
  catch (e) { selectedId = null; syncWorld(); if (e.status === 401) { me = null; return render(); } return go('#/'); }
  const owner = me.role === 'owner';
  const known = () => copies.find(c => c.id === id) || copy;
  const sync = (patch) => { Object.assign(copy, patch); const c = copies.find(x => x.id === id); if (c) Object.assign(c, patch); syncWorld(); };

  // header with inline rename
  const titleBox = h('div', { class: 'ptitle' });
  const sub = h('div', { class: 'role' });
  const pillEl = h('span', { class: 'pill' });
  const paintHead = () => {
    const c = known(); const s = stateOf(c); pillEl.textContent = STATE[s]; pillEl.className = 'pill ' + s;
    sub.textContent = `${copy.role || 'بدون دور'} · ${copy.model}` + ((c.location || 'desk') !== 'desk' ? ' · في ' + PLACES[c.location] : '');
    if (titleBox.dataset.editing) return;
    titleBox.replaceChildren(owner
      ? h('button', { class: 'rename', title: 'اضغط لتغيير الاسم', 'aria-label': `تغيير اسم ${copy.name}`, onclick: startRename }, h('h2', {}, copy.name), h('span', { class: 'pen' }, '✎ تغيير الاسم'))
      : h('h2', {}, copy.name));
  };
  async function startRename() {
    titleBox.dataset.editing = '1';
    const inp = h('input', { class: 'rename-in', value: copy.name, maxlength: 40, 'aria-label': 'الاسم الجديد' });
    const msg = h('div', { class: 'hint' }, 'اضغط Enter للحفظ أو Esc للإلغاء.');
    let done = false;
    const finish = async (save) => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (save && v && v !== copy.name) {
        try { const r = await api('/copies/' + id, 'PATCH', { name: v }); sync({ name: r.copy.name }); } catch (e) { done = false; msg.className = 'hint bad'; msg.textContent = e.message; return; }
      }
      delete titleBox.dataset.editing; paintHead();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } if (e.key === 'Escape') finish(false); });
    titleBox.replaceChildren(h('div', { class: 'row', style: 'margin:0' }, inp, h('button', { class: 'btn sm', type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => finish(true) }, 'حفظ')), msg);
    inp.focus(); inp.select();
  }

  // tabs
  const body = h('div', { class: 'pbody' });
  const tabsBar = h('div', { class: 'ptabs', role: 'tablist' });
  const tabs = [['chat', 'المحادثة'], ['task', 'المهمة'], ['place', 'الأماكن'], ['key', 'المفتاح']]; if (owner) tabs.push(['set', 'الإعدادات']);
  const views = {};
  const show = (k) => { [...tabsBar.children].forEach(b => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-selected', b.dataset.k === k); }); body.replaceChildren(views[k]()); if (k === 'chat') { const l = body.querySelector('.log'); if (l) l.scrollTop = l.scrollHeight; } };
  tabs.forEach(([k, t]) => tabsBar.append(h('button', { 'data-k': k, role: 'tab', type: 'button', onclick: () => show(k) }, t)));

  // chat (state kept across tab switches)
  const log = h('div', { class: 'log', 'aria-live': 'polite' });
  const bubble = (m) => h('div', { class: 'msg ' + m.role }, m.demo ? h('span', { class: 'tag' }, 'رد تجريبي، لم يتصل بنموذج') : null, m.content);
  const paintLog = () => { log.replaceChildren(...(msgs.length ? msgs.map(bubble) : [h('div', { class: 'empty' }, `ابدأ المحادثة مع «${copy.name}». سيعمل على مهمته ويرد عليك هنا.`)])); log.scrollTop = log.scrollHeight; };
  const chatErr = h('div', { class: 'hint bad cerr' });
  const ta = h('textarea', { placeholder: 'اكتب رسالتك…', rows: 1, 'aria-label': 'رسالتك' });
  const send = h('button', { class: 'btn', title: 'أرسل الرسالة' }, 'إرسال');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); const text = ta.value.trim(); if (!text) return;
    ta.value = ''; chatErr.textContent = ''; send.disabled = true; thinking.add(id); syncWorld(); paintHead();
    msgs.push({ role: 'user', content: text }); paintLog();
    log.append(h('div', { class: 'msg assistant' }, h('span', { class: 'dots', 'aria-label': 'يكتب الرد' }, h('span'), h('span'), h('span')))); log.scrollTop = log.scrollHeight;
    try { const r = await api(`/copies/${id}/chat`, 'POST', { message: text }); msgs.push(r.message); }
    catch (x) { chatErr.textContent = x.message + (x.detail ? ' (' + x.detail + ')' : ''); }
    thinking.delete(id); send.disabled = false; syncWorld(); paintHead(); paintLog();
  } }, ta, send);
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  const chatView = h('div', { class: 'chatv' }, log, chatErr, form);
  views.chat = () => { paintLog(); return chatView; };

  views.task = () => {
    const box = h('textarea', { 'aria-label': 'المهمة' }); box.value = copy.task;
    const m = h('span', { class: 'hint ok' });
    return h('div', { class: 'pad' }, h('p', { class: 'explain' }, 'المهمة هي ما تعمل عليه هذه النسخة الآن. تُرسل إليها مع كل رسالة لتبقى على الموضوع.'), box,
      h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: async () => { await api('/copies/' + id, 'PATCH', { task: box.value }); sync({ task: box.value }); m.textContent = 'تم حفظ المهمة'; setTimeout(() => m.textContent = '', 2000); } }, 'حفظ المهمة'), m));
  };
  views.place = () => {
    const cur = known().location || 'desk', paused = known().status === 'paused', m = h('div', { class: 'hint' });
    const go2 = async (k) => {
      if (k === cur || paused) return;
      try { await api('/copies/' + id, 'PATCH', { location: k }); sync({ location: k }); closePanel(); startFollow(id); }
      catch (x) { m.className = 'hint bad'; m.textContent = x.message; }
    };
    return h('div', { class: 'pad' }, h('p', { class: 'explain' }, `أرسل «${copy.name}» إلى مكان في المكتب. ستمشي في الممرات وتصل وتبقى هناك حتى تعيدها إلى مكتبها. تتحرك نسخة واحدة في كل مرة.`),
      h('div', { class: 'places' }, ...Object.entries(PLACES).map(([k, t]) => h('button', { type: 'button', class: 'place' + (k === cur ? ' on' : ''), disabled: paused || k === cur, onclick: () => go2(k) }, t, k === cur ? h('small', {}, 'هي هنا الآن') : null))),
      paused ? h('div', { class: 'hint bad' }, 'هذه النسخة نائمة. أيقظها من تبويب الإعدادات أولًا.') : null, m);
  };
  views.key = () => {
    const keyIn = h('input', { type: 'password', class: 'ltr', placeholder: 'AIza… أو AQ.…', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'مفتاح Gemini' });
    const km = h('div', { class: 'hint' });
    const paint = () => {
      if (copy.ownKey) { km.className = 'hint ok'; km.textContent = `مفتاح خاص بهذه النسخة محفوظ ${copy.keyHint}. لا يمكن عرضه مرة أخرى.`; }
      else if (copy.keySource === 'global') { km.className = 'hint'; km.textContent = `لا مفتاح خاص: تستخدم مفتاح المكتب ${copy.keyHint || ''} من صفحة الإعدادات.`; }
      else { km.className = 'hint bad'; km.textContent = 'لا يوجد أي مفتاح بعد، فالمحادثة تعطي ردودًا تجريبية. أضف مفتاحًا هنا أو مفتاحًا للمكتب من الإعدادات.'; }
    };
    paint();
    const out = h('div');
    const save = h('button', { class: 'btn sm', onclick: async () => {
      try {
        const r = await api(`/copies/${id}/key`, 'PUT', { apiKey: keyIn.value });
        keyIn.value = ''; Object.assign(copy, r); sync(r); paint();
        out.replaceChildren(h('span', { class: 'hint ok' }, r.ownKey ? 'تم حفظ المفتاح ' + r.keyHint : 'تم حذف المفتاح الخاص. النسخة تعود لمفتاح المكتب إن وُجد.'));
      } catch (x) { out.replaceChildren(h('span', { class: 'hint bad' }, x.message)); }
    } }, 'حفظ المفتاح');
    const test = h('button', { class: 'btn sm ghost', onclick: async () => {
      test.disabled = true; const t = test.textContent; test.textContent = 'أجرّب…';
      out.replaceChildren(h('span', { class: 'hint' }, 'أجري اتصالًا حقيقيًا بـ Gemini…'));
      try {
        const r = await api(`/copies/${id}/test`, 'POST', { apiKey: keyIn.value || undefined });
        out.replaceChildren(h('span', { class: 'hint ok' }, `المفتاح يعمل. «${copy.name}» على ${r.model} رد في ${r.ms} مللي ثانية.`),
          r.sample ? h('div', { class: 'sample' }, r.sample) : null);
      } catch (x) {
        out.replaceChildren(h('span', { class: 'hint bad' }, x.message), x.detail ? h('div', { class: 'sample' }, x.detail) : null);
      } finally { test.disabled = false; test.textContent = t; }
    } }, 'اختبر المفتاح');
    const del = copy.ownKey ? h('button', { class: 'btn sm ghost', onclick: async () => {
      const r = await api(`/copies/${id}/key`, 'PUT', { apiKey: '' }); Object.assign(copy, r); sync(r); paint(); show('key');
    } }, 'حذف المفتاح الخاص') : null;
    return h('div', { class: 'pad' },
      h('p', { class: 'explain' }, 'مفتاح Gemini الخاص بهذه النسخة وحدها. يُحفظ مشفرًا على الخادم ولا يصل إلى المتصفح أبدًا، ولا تقرأه نسخة أخرى. اتركه فارغًا لتستخدم مفتاح المكتب من صفحة الإعدادات.'),
      keyIn, h('div', { class: 'row' }, save, test, del), km, out,
      h('p', { class: 'explain' }, 'تحتاج مفتاحًا؟ أنشئ واحدًا مجانًا من ',
        h('a', { class: 'link', href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, 'Google AI Studio ↗')));
  };
  views.set = () => {
    const f = { role: h('input', { value: copy.role }), model: h('input', { class: 'ltr', value: copy.usesDefaultModel ? '' : copy.model, placeholder: copy.model + ' (الافتراضي)' }), ins: h('textarea', {}), st: h('select', {}, h('option', { value: 'ready' }, 'جاهزة'), h('option', { value: 'paused' }, 'متوقفة (نائمة)')) };
    f.ins.value = copy.instructions || ''; f.st.value = copy.status === 'paused' ? 'paused' : 'ready';
    const acc = h('div', {}); const sm = h('span', { class: 'hint ok' });
    return h('div', { class: 'pad' },
      h('label', {}, 'الدور'), f.role, h('label', {}, 'النموذج (اتركه فارغًا لاستخدام الافتراضي)'), f.model,
      h('label', {}, 'تعليمات ثابتة تلتزم بها النسخة دائمًا'), f.ins, h('label', {}, 'الحالة'), f.st,
      h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: async () => { const r = await api('/copies/' + id, 'PATCH', { role: f.role.value, model: f.model.value, instructions: f.ins.value, status: f.st.value }); Object.assign(copy, r.copy); sync(r.copy); paintHead(); sm.textContent = 'تم الحفظ'; setTimeout(() => sm.textContent = '', 2000); } }, 'حفظ'), sm),
      h('label', {}, 'مفتاح دخول النسخة إلى مكتبها'), h('p', { class: 'explain' }, 'بهذا المفتاح تدخل النسخة إلى صفحتها فقط. يظهر مرة واحدة عند إنشائه.'),
      h('div', { class: 'row', style: 'margin-top:0' },
        h('button', { class: 'btn sm ghost', onclick: async () => { if (!confirm('سيتوقف المفتاح القديم عن العمل. متابعة؟')) return; const r = await api(`/copies/${id}/access-key`, 'POST'); acc.replaceChildren(keyReveal('المفتاح الجديد (يظهر مرة واحدة):', r.accessKey)); } }, 'إنشاء مفتاح دخول جديد'),
        h('button', { class: 'btn sm ghost danger', onclick: async () => { if (!confirm('حذف هذه النسخة ومحادثتها نهائيًا؟')) return; await api('/copies/' + id, 'DELETE'); copies = copies.filter(c => c.id !== id); closePanel(); syncWorld(); } }, 'حذف النسخة')), acc);
  };

  const back = h('div', { class: 'backdrop', onclick: () => closePanel() });
  const sheet = h('aside', { class: 'sheet', role: 'dialog', 'aria-label': `مكتب ${copy.name}` },
    h('div', { class: 'grab', 'aria-hidden': 'true' }),
    h('div', { class: 'phead' }, h('div', { class: 'av' }, h('span', { class: 'avl' })), h('div', { class: 'pmid' }, titleBox, sub), pillEl,
      h('button', { class: 'x', title: 'إغلاق', 'aria-label': 'إغلاق', onclick: () => closePanel() }, '✕')),
    tabsBar, body);
  sheet.querySelector('.avl').textContent = [...copy.name][0];
  document.body.append(back, sheet);
  panel = { id, sheet, back, paintHead };
  paintHead(); show('chat');
  document.body.classList.add('lock');
  requestAnimationFrame(() => { sheet.classList.add('open'); back.classList.add('open'); });
  setTimeout(() => focusCopy(id), 60);
}
function keyReveal(label, key) {
  return h('div', { class: 'reveal' }, label, h('code', {}, key), h('button', { class: 'btn sm ghost', style: 'margin-top:8px', onclick: (e) => { navigator.clipboard?.writeText(key); e.target.textContent = 'تم النسخ'; } }, 'نسخ المفتاح'));
}

// ---------- new copy ----------
function newDialog() {
  const name = h('input', { maxlength: 40, placeholder: 'مثال: سَنَد', 'aria-label': 'اسم النسخة' });
  const role = h('input', { maxlength: 60, placeholder: 'مثال: مساعد بحث', 'aria-label': 'دور النسخة' });
  const task = h('textarea', { placeholder: 'ما الذي ستعمل عليه؟ (يمكنك تركه الآن)', 'aria-label': 'المهمة' });
  const err = h('div', { class: 'hint bad' });
  const close = () => { m.remove(); };
  const m = h('div', { class: 'modal', onclick: (e) => { if (e.target === m) close(); } }, h('form', { class: 'panel dlg', onsubmit: async (e) => {
    e.preventDefault(); if (!name.value.trim()) { err.textContent = 'اكتب اسمًا للنسخة'; return; }
    try {
      const r = await api('/copies', 'POST', { name: name.value, role: role.value, task: task.value });
      newIds.add(r.id); sessionStorage.setItem('newIds', JSON.stringify([...newIds]));
      copies = (await api('/copies')).copies; close(); syncWorld(); toast(r.accessKey, name.value.trim());
    } catch (x) { err.textContent = x.message; }
  } }, h('h3', {}, 'نسخة جديدة'), h('p', { class: 'explain' }, 'ستدخل من الباب وتجلس على مكتبها. بعد ذلك ضع لها مفتاح Gemini من لوحتها.'),
  h('label', {}, 'الاسم'), name, h('label', {}, 'الدور'), role, h('label', {}, 'المهمة'), task,
  h('div', { class: 'row' }, h('button', { class: 'btn' }, 'إضافة إلى المكتب'), h('button', { type: 'button', class: 'btn ghost', onclick: close }, 'إلغاء')), err));
  document.body.append(m); name.focus();
}
function toast(key, who) {
  const t = h('div', { class: 'toast' }, h('b', {}, `«${who}» وصلت إلى المكتب.`), keyReveal('مفتاح دخولها إلى مكتبها (يظهر الآن فقط، احفظه):', key), h('button', { class: 'link', onclick: () => t.remove() }, 'تم، أغلق'));
  document.body.append(t);
}

// ---------- settings ----------
async function settingsView() {
  const s = await api('/settings');
  const models = s.models || [];
  const msg = h('span', { class: 'hint ok' });

  // ---- office-wide Gemini key ----
  const keyIn = h('input', { type: 'password', class: 'ltr', placeholder: 'AIza… أو AQ.…', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'مفتاح Gemini' });
  const state = h('div', { class: 'kstat' });
  const out = h('div');
  const paintKey = (hasKey, hint) => state.replaceChildren(
    h('span', { class: 'pill' + (hasKey ? ' on' : '') }, hasKey ? 'متصل ' + (hint || '') : 'غير متصل'),
    h('span', { class: 'hint' }, hasKey ? (s.fromEnv ? 'المفتاح يأتي من متغيّر بيئة على الخادم (GEMINI_API_KEY).' : 'كل نسخة بلا مفتاح خاص تستخدم هذا المفتاح.') : 'بدون مفتاح، كل النسخ ترد ردودًا تجريبية.'));
  paintKey(s.hasKey, s.keyHint);

  const sel = h('select', { class: 'ltr', 'aria-label': 'النموذج الافتراضي' },
    ...models.map(m => h('option', { value: m.id }, `${m.label} — ${m.note || ''}`)));
  if (![...sel.options].some(o => o.value === s.defaultModel)) sel.append(h('option', { value: s.defaultModel }, s.defaultModel));
  sel.value = s.defaultModel;
  const custom = h('input', { class: 'ltr', placeholder: 'أو اسم نموذج آخر، مثل gemini-3.8-flash', 'aria-label': 'اسم نموذج آخر' });

  const saveKey = h('button', { class: 'btn sm', onclick: async () => {
    try {
      const r = await api('/settings', 'PUT', { geminiApiKey: keyIn.value });
      keyIn.value = ''; paintKey(r.hasKey, r.keyHint);
      out.replaceChildren(h('span', { class: 'hint ok' }, r.hasKey ? 'تم حفظ المفتاح على الخادم. اضغط «اختبر المفتاح» للتأكد أنه يعمل.' : 'تم حذف مفتاح المكتب، والنسخ بلا مفتاح خاص تعود للردود التجريبية.'));
      refresh();
    } catch (x) { out.replaceChildren(h('span', { class: 'hint bad' }, x.message)); }
  } }, 'حفظ المفتاح');

  const testKey = h('button', { class: 'btn sm ghost', onclick: async () => {
    testKey.disabled = true; const t = testKey.textContent; testKey.textContent = 'أجرّب…';
    out.replaceChildren(h('span', { class: 'hint' }, 'أجري اتصالًا حقيقيًا بـ Gemini…'));
    try {
      const r = await api('/settings/test', 'POST', { apiKey: keyIn.value || undefined, model: (custom.value.trim() || sel.value) });
      out.replaceChildren(
        h('span', { class: 'hint ok' }, `المفتاح يعمل. النموذج ${r.model} رد في ${r.ms} مللي ثانية.`),
        r.sample ? h('div', { class: 'sample' }, 'رد النموذج: ' + r.sample) : null,
        r.available && r.available.length ? h('div', { class: 'hint' }, 'نماذج متاحة لهذا المفتاح: ' + r.available.slice(0, 8).join('، ')) : null);
    } catch (x) {
      out.replaceChildren(h('span', { class: 'hint bad' }, x.message), x.detail ? h('div', { class: 'sample' }, x.detail) : null);
    } finally { testKey.disabled = false; testKey.textContent = t; }
  } }, 'اختبر المفتاح');

  const delKey = s.hasKey ? h('button', { class: 'btn sm ghost', onclick: async () => {
    if (!confirm('حذف مفتاح المكتب؟ النسخ التي لا مفتاح خاص لها ستعود للردود التجريبية.')) return;
    const r = await api('/settings', 'PUT', { geminiApiKey: '' });
    paintKey(r.hasKey, r.keyHint); out.replaceChildren(); refresh();
  } }, 'حذف المفتاح') : null;

  return h('div', { class: 'wrap' }, topbar('settings'), h('a', { class: 'back', href: '#/' }, '→ العودة إلى المكتب'),
    h('h1', {}, 'الإعدادات'),
    h('p', { class: 'sub' }, 'اربط المكتب بمفتاح Gemini حقيقي، واختر النموذج الذي تعمل به النسخ.'),
    h('div', { class: 'panel', style: 'max-width:560px' },
      h('h4', {}, 'مفتاح Gemini'),
      h('p', { class: 'explain' }, 'المفتاح مجاني من Google AI Studio: افتح الصفحة، اضغط Create API key، وانسخ المفتاح كما هو (يبدأ بـ AIza أو AQ.). الصقه هنا مرة واحدة.'),
      h('a', { class: 'btn sm ghost', href: s.keyUrl || 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, 'افتح Google AI Studio واستخرج مفتاحًا ↗'),
      state, keyIn,
      h('div', { class: 'row' }, saveKey, testKey, delKey),
      out,
      h('p', { class: 'explain' }, 'يُحفظ المفتاح مشفرًا في مجلد بيانات الموقع على هذا الجهاز، ولا يظهر في الصفحة مرة أخرى ولا يصل إلى المتصفح.')),
    h('div', { class: 'panel', style: 'max-width:560px;margin-top:14px' },
      h('h4', {}, 'النموذج الافتراضي'), sel, custom,
      h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: async () => {
        const model = (custom.value.trim() || sel.value);
        try { await api('/settings', 'PUT', { defaultModel: model }); msg.className = 'hint ok'; msg.textContent = 'تم الحفظ: ' + model; refresh(); setTimeout(() => { msg.textContent = ''; }, 2500); }
        catch (x) { msg.className = 'hint bad'; msg.textContent = x.message; }
      } }, 'حفظ'), msg),
      h('p', { class: 'explain' }, 'النماذج المعلّمة «طبقة مجانية» تعمل على الحصة المجانية. أي نسخة لها مفتاح خاص بها تستخدم النموذج نفسه ما لم تحدد لها غيره من تبويب الإعدادات داخل النسخة.')));
}

// ---------- routing ----------
async function refresh() { try { copies = (await api('/copies')).copies; syncWorld(); if (panel) panel.paintHead(); } catch (e) { if (e.status === 401) { me = null; render(); } } }
async function render() {
  { const b = document.getElementById('boot'); if (b) b.remove(); }
  clearInterval(poll);
  try {
    if (!me) { try { me = await api('/me'); } catch { me = null; } }
    if (!me) { closePanel(true); return $app.replaceChildren(loginView()); }
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    if (parts[0] === 'settings' && me.role === 'owner') { closePanel(true); return $app.replaceChildren(await settingsView()); }
    if (!document.querySelector('.office-page')) { copies = (await api('/copies')).copies; const v = officeView(); v.classList.add('office-page'); $app.replaceChildren(v); initCam(); syncWorld(); }
    else await refresh();
    poll = setInterval(() => { if (!document.hidden && document.querySelector('.office-page')) refresh(); }, 6000);
    const want = parts[0] === 'copy' ? parts[1] : (me.role === 'copy' ? me.copyId : null);
    if (want) await openPanel(want); else closePanel(true);
  } catch (e) {
    if (e.status === 401) { me = null; return render(); }
    $app.replaceChildren(h('div', { class: 'wrap' }, h('p', { class: 'bad' }, e.message), h('a', { href: '#/' }, 'رجوع')));
  }
}
addEventListener('hashchange', render);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel && !document.querySelector('.modal') && !e.target.closest?.('.ptitle')) closePanel(); });
render();
