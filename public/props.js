// props.js — the object layer. Every item is drawn here at the same art scale as the world
// (1 art pixel = 6 world px), so a bottle on a shelf is a bottle and not a coloured square.
(function () {
  'use strict';
  const ART = 6;
  const K = {                                  // named colours, the palette the street already uses
    glass: '#bcd9e4', glassD: '#8fb6c4', water: '#7cc0da', waterD: '#4e93b0', cap: '#c0503f',
    red: '#c0503f', redD: '#8e3628', green: '#5f9a63', greenD: '#42724a', yellow: '#e0b64a',
    amber: '#e0793f', cream: '#f2e7cf', white: '#f7f2e8', milk: '#f2ece0', bg: 'rgba(0,0,0,0)',
    brown: '#a67a4a', brownD: '#6d4a2c', crust: '#c98b46', crustD: '#8f5c2c',
    bread: '#e8cfa0', breadD: '#c9a86f', meat: '#b4634a', cheese: '#e8c766', leaf: '#6aa45c',
    metal: '#cfd4d3', metalD: '#8d9797', metalL: '#eef2f0', steel: '#a8b2b3',
    dark: '#3b3f3e', darkL: '#55595a', paper: '#fbf6e8', ink: '#2f3a44', blue: '#4f6c82',
    blueL: '#8aa8bb', cloth: '#8b9a6b', leather: '#8a5a3c', leatherD: '#5e3b26',
    skin: '#e3b995', wood: '#c79a66', woodD: '#8f6636', black: '#2a2420', orange: '#e08a3c', out: '#3d2b1e',
  };
  // ---- a tiny drawing surface at art-pixel scale ----
  function Sheet(w, h) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const api = {
      cv: cv, g: g, w: w, h: h,
      r: (x, y, ww, hh, c) => { g.fillStyle = K[c] || c; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); },
      px: (x, y, c) => { g.fillStyle = K[c] || c; g.fillRect(Math.round(x), Math.round(y), 1, 1); },
      el: (cx, cy, rx, ry, c) => {
        g.fillStyle = K[c] || c;
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
          if (u * u + v * v <= 1) g.fillRect(x, y, 1, 1);
        }
      },
      line: (x0, y0, x1, y1, c) => {
        g.fillStyle = K[c] || c;
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
        for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1);
      },
      // a 1px outline around whatever has been drawn, in the world's dark brown
      out: (c) => {
        const src = g.getImageData(0, 0, w, h), d = src.data, o = new Uint8ClampedArray(d);
        const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[(y * w + x) * 4 + 3];
        const col = K[c || 'black'] || c || K.black;
        g.fillStyle = col;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (at(x, y)) continue;
          if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) g.fillRect(x, y, 1, 1);
        }
        return api;
      },
    };
    return api;
  }

  // ---- the catalogue: one drawn sprite per item, at the world's art scale ----
  // each entry draws itself into a w x h sheet; the sheet is cached and blitted at 6x
  const ITEMS = {
    'مياه': { w: 3, h: 7, d: (S) => { S.r(1, 0, 1, 1, 'cap'); S.r(1, 1, 1, 1, 'glassD'); S.r(0, 2, 3, 5, 'glass'); S.r(0, 4, 3, 2, 'water'); S.px(0, 2, 'white'); S.out('out'); } },
    'عصير': { w: 4, h: 7, d: (S) => { S.r(1, 0, 2, 1, 'white'); S.r(0, 1, 4, 6, 'orange'); S.r(0, 3, 4, 2, 'cream'); S.px(1, 4, 'red'); S.px(2, 4, 'red'); S.out('out'); } },
    'كوباية': { w: 3, h: 4, d: (S) => { S.r(0, 0, 3, 4, 'glass'); S.r(0, 0, 3, 1, 'water'); S.px(0, 1, 'white'); S.out('out'); } },
    'قهوة': { w: 3, h: 3, d: (S) => { S.r(0, 0, 3, 2, 'white'); S.r(0, 1, 3, 1, 'brownD'); S.px(2, 0, 'white'); S.out('out'); } },
    'شاي': { w: 2, h: 3, d: (S) => { S.r(0, 0, 2, 3, 'glass'); S.r(0, 1, 2, 1, 'amber'); S.out('out'); } },
    'لبن': { w: 3, h: 6, d: (S) => { S.r(0, 1, 3, 5, 'milk'); S.r(1, 0, 1, 1, 'blue'); S.r(0, 3, 3, 1, 'blue'); S.out('out'); } },
    'عيش': { w: 7, h: 4, d: (S) => { S.el(3.5, 2.2, 3.4, 1.9, 'bread'); S.r(1, 0, 5, 1, 'crust'); S.px(2, 1, 'breadD'); S.px(4, 1, 'breadD'); S.px(3, 2, 'breadD'); S.out('out'); } },
    'كحك': { w: 7, h: 7, d: (S) => { S.el(3.5, 3.5, 3.4, 3.4, 'crust'); S.el(3.5, 3.5, 1.6, 1.6, 'cream'); S.el(3.5, 3.5, 1.0, 1.0, 'bg'); S.px(1, 3, 'white'); S.px(5, 3, 'white'); S.px(3, 1, 'white'); S.px(3, 5, 'white'); S.out('out'); } },
    'بسكوتة': { w: 5, h: 4, d: (S) => { S.el(2.5, 2, 2.5, 2, 'crust'); S.px(1, 1, 'brownD'); S.px(3, 2, 'brownD'); S.px(2, 3, 'brownD'); S.out('out'); } },
    'ساندويتش': { w: 6, h: 5, d: (S) => { S.r(0, 0, 6, 2, 'bread'); S.r(0, 2, 6, 1, 'meat'); S.r(1, 3, 4, 1, 'leaf'); S.r(0, 4, 6, 1, 'bread'); S.out('out'); } },
    'تفاحة': { w: 4, h: 4, d: (S) => { S.el(2, 2.4, 2, 1.9, 'red'); S.px(2, 0, 'greenD'); S.px(1, 1, 'redD'); S.px(2, 1, 'white'); S.out('out'); } },
    'موزة': { w: 5, h: 4, d: (S) => { S.line(0, 3, 2, 1, 'yellow'); S.line(2, 1, 4, 1, 'yellow'); S.line(1, 3, 3, 2, 'yellow'); S.px(4, 0, 'brownD'); S.out('out'); } },
    'بيضة': { w: 3, h: 4, d: (S) => { S.el(1.5, 2, 1.4, 1.9, 'cream'); S.px(1, 1, 'white'); S.out('out'); } },
    'طماطم': { w: 3, h: 3, d: (S) => { S.el(1.5, 1.8, 1.5, 1.4, 'red'); S.px(1, 0, 'green'); S.px(2, 0, 'green'); S.out('out'); } },
    'جبنة': { w: 4, h: 4, d: (S) => { S.r(0, 1, 4, 3, 'cheese'); S.r(0, 1, 4, 1, 'cream'); S.px(2, 2, 'cheese'); S.px(1, 3, 'yellow'); S.out('out'); } },
    'طبق': { w: 6, h: 3, d: (S) => { S.el(3, 1.6, 3, 1.4, 'white'); S.el(3, 1.5, 1.8, 0.8, 'cream'); S.out('out'); } },
    'معلقة': { w: 2, h: 6, d: (S) => { S.el(1, 1, 0.9, 1.2, 'metal'); S.r(0.6, 2, 1, 4, 'metal'); S.out('out'); } },
    'سكينة': { w: 2, h: 6, d: (S) => { S.r(0, 0, 1, 4, 'metalL'); S.r(0, 4, 2, 2, 'brownD'); S.out('out'); } },
    'حلة': { w: 6, h: 5, d: (S) => { S.r(0, 1, 6, 4, 'metalD'); S.r(1, 0, 4, 1, 'metal'); S.r(0, 1, 6, 1, 'metalL'); S.px(6, 2, 'metalD'); S.out('out'); } },
    'طاسة': { w: 7, h: 4, d: (S) => { S.r(0, 0, 6, 3, 'darkL'); S.r(0, 0, 6, 1, 'metalD'); S.r(6, 1, 1, 1, 'brownD'); S.out('out'); } },
    'دوا': { w: 3, h: 5, d: (S) => { S.r(0, 1, 3, 4, 'white'); S.r(1, 0, 1, 1, 'red'); S.r(0, 3, 3, 1, 'red'); S.px(1, 2, 'red'); S.out('out'); } },
    'مفتاح': { w: 6, h: 3, d: (S) => { S.el(1.2, 1.5, 1.2, 1.2, 'yellow'); S.r(2, 1, 4, 1, 'yellow'); S.px(4, 2, 'yellow'); S.px(5, 2, 'yellow'); S.px(1, 1, 'white'); S.out('out'); } },
    'محفظة': { w: 5, h: 4, d: (S) => { S.r(0, 0, 5, 4, 'leather'); S.r(0, 2, 5, 1, 'leatherD'); S.px(2, 2, 'yellow'); S.out('out'); } },
    'تليفون': { w: 3, h: 5, d: (S) => { S.r(0, 0, 3, 5, 'black'); S.r(0, 0, 3, 1, 'darkL'); S.px(1, 1, 'blueL'); S.px(1, 2, 'blueL'); S.out('out'); } },
    'كتاب': { w: 5, h: 6, d: (S) => { S.r(0, 0, 5, 6, 'blue'); S.r(0, 0, 1, 6, 'blueL'); S.r(1, 2, 3, 1, 'cream'); S.r(1, 4, 2, 1, 'cream'); S.out('out'); } },
    'ورقة': { w: 4, h: 5, d: (S) => { S.r(0, 0, 4, 5, 'paper'); S.r(1, 1, 2, 1, 'ink'); S.r(1, 2, 2, 1, 'ink'); S.r(1, 3, 1, 1, 'ink'); S.out('out'); } },
    'قلم': { w: 5, h: 2, d: (S) => { S.r(0, 0, 4, 1, 'blue'); S.r(4, 0, 1, 1, 'dark'); S.px(0, 0, 'blueL'); S.out('out'); } },
    'شنطة': { w: 6, h: 6, d: (S) => { S.r(0, 2, 6, 4, 'leather'); S.r(1, 0, 4, 2, 'leatherD'); S.r(2, 3, 2, 2, 'leatherD'); S.px(2, 4, 'yellow'); S.out('out'); } },
    'كرتونة': { w: 6, h: 5, d: (S) => { S.r(0, 0, 6, 5, 'brown'); S.r(0, 0, 6, 1, 'crust'); S.r(2, 0, 1, 5, 'brownD'); S.px(4, 2, 'ink'); S.out('out'); } },
    'كورة': { w: 8, h: 8, d: (S) => { S.el(4, 4, 3.9, 3.9, 'white'); S.el(4, 4, 3.2, 3.2, 'cream'); S.el(4, 4, 1.2, 1.2, 'black'); S.px(1, 3, 'black'); S.px(6, 3, 'black'); S.px(3, 1, 'black'); S.px(4, 6, 'black'); S.px(2, 5, 'darkL'); S.out('out'); } },
    'شاكوش': { w: 5, h: 6, d: (S) => { S.r(0, 0, 4, 2, 'metalD'); S.r(4, 0, 1, 1, 'metal'); S.r(1, 2, 1, 4, 'wood'); S.out('out'); } },
    'مفك': { w: 2, h: 6, d: (S) => { S.r(0, 0, 1, 3, 'metalL'); S.r(0, 3, 2, 3, 'red'); S.out('out'); } },
    'جرنال': { w: 6, h: 5, d: (S) => { S.r(0, 0, 6, 5, 'paper'); S.r(0, 0, 6, 1, 'ink'); S.r(1, 2, 2, 1, 'darkL'); S.r(1, 3, 4, 1, 'darkL'); S.r(1, 4, 3, 1, 'darkL'); S.out('out'); } },
    'بطاقة صعود': { w: 6, h: 3, d: (S) => { S.r(0, 0, 6, 3, 'white'); S.r(0, 0, 2, 3, 'blue'); S.r(3, 1, 2, 1, 'ink'); S.out('out'); } },
    'لبان': { w: 3, h: 2, d: (S) => { S.r(0, 0, 3, 2, 'white'); S.px(1, 1, 'red'); S.out('out'); } },
    'قميص نضيف': { w: 5, h: 5, d: (S) => { S.r(1, 0, 3, 4, 'white'); S.r(0, 0, 1, 2, 'white'); S.r(4, 0, 1, 2, 'white'); S.px(2, 1, 'blueL'); S.out('out'); } },
    'ختم': { w: 4, h: 4, d: (S) => { S.r(1, 0, 2, 1, 'wood'); S.r(0, 1, 4, 2, 'red'); S.r(0, 3, 4, 1, 'redD'); S.out('out'); } },
    'ملف': { w: 5, h: 6, d: (S) => { S.r(0, 1, 5, 5, 'yellow'); S.r(0, 0, 2, 1, 'yellow'); S.r(1, 3, 3, 1, 'cream'); S.out('out'); } },
    'مشبك ورق': { w: 3, h: 4, d: (S) => { S.r(0, 0, 1, 4, 'metal'); S.r(2, 0, 1, 4, 'metal'); S.r(0, 0, 3, 1, 'metal'); S.r(1, 3, 1, 1, 'metalD'); S.out('out'); } },
    'فلوس': { w: 5, h: 4, d: (S) => { S.r(0, 1, 5, 2, 'green'); S.r(1, 0, 3, 4, 'greenD'); S.px(2, 2, 'yellow'); S.out('out'); } },
    'شوكة': { w: 3, h: 6, d: (S) => { S.r(0, 0, 3, 1, 'metal'); S.px(0, 1, 'metal'); S.px(2, 1, 'metal'); S.r(1, 1, 1, 5, 'metal'); S.out('out'); } },
  };
  const sheetCache = new Map();
  function sheet(id) {
    if (sheetCache.has(id)) return sheetCache.get(id);
    const it = ITEMS[id] || ITEMS['كرتونة'];
    const S = Sheet(it.w, it.h);
    it.d(S);
    sheetCache.set(id, S);
    return S;
  }

  // ---- items in the world: a drawn sprite standing where it was put down ----
  const WORLD = new Map();          // id -> {id, item, x, y, z, vx, vy, vz, el, cv, layer}
  let seq = 0;
  const layerFor = (el) => (typeof actorLayer !== 'undefined' && actorLayer) ? actorLayer : (document.querySelector('.layer.actors') || document.body);

  function makeEl(item, x, y) {
    const S = sheet(item);
    const cv = document.createElement('canvas');
    cv.width = S.w * ART; cv.height = S.h * ART;
    cv.className = 'propcv';
    cv.style.width = (S.w * ART) + 'px'; cv.style.height = (S.h * ART) + 'px';
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(S.cv, 0, 0, cv.width, cv.height);
    const el = document.createElement('div');
    el.className = 'prop'; el.dataset.prop = item;
    el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
    el.append(cv);
    el.style.transform = 'translate3d(' + Math.round(x - (S.w * ART) / 2) + 'px,' + Math.round(y - S.h * ART) + 'px,0)';
    el.style.zIndex = Math.max(1, Math.round(y));
    return el;
  }

  function spawn(item, x, y, opts) {
    opts = opts || {};
    const id = 'p' + (++seq) + Math.random().toString(36).slice(2, 6);
    const el = makeEl(item, x, y);
    const layer = opts.layer || layerFor();
    layer.append(el);
    const o = { id: id, item: item, x: x, y: y, z: opts.z || 0, vx: 0, vy: 0, vz: 0, el: el, layer: layer, resting: true, owner: opts.owner || null, surface: opts.surface || null };
    WORLD.set(id, o);
    place(o);
    return id;
  }
  function place(o) {
    const S = sheet(o.item);
    o.el.style.transform = 'translate3d(' + Math.round(o.x - (S.w * ART) / 2) + 'px,' + Math.round(o.y - S.h * ART - o.z) + 'px,0)';
    o.el.style.zIndex = Math.max(1, Math.round(o.y));
  }
  function take(id) {
    const o = WORLD.get(id); if (!o) return null;
    o.el.remove(); WORLD.delete(id);
    return o.item;
  }
  function drop(item, x, y, opts) {
    opts = opts || {};
    // the frozen seam calls drop(instanceId, x, y): a thing already in the world just moves
    if (WORLD.has(item)) {
      const o = WORLD.get(item);
      o.x = x; o.y = y; o.z = opts.height || 30; o.resting = false;
      o.vx = opts.vx || 0; o.vy = opts.vy || 0; o.vz = 0;
      o.roll = /كورة|مياه|كانز|عصير/.test(o.item);
      place(o);
      return item;
    }
    const id = spawn(item, x, y, opts);
    const o = WORLD.get(id);
    o.resting = false; o.z = opts.height || 30;
    o.vx = opts.vx || 0; o.vy = opts.vy || 0; o.vz = 0;
    o.roll = /كورة|مياه|كانز|عصير/.test(item);
    return id;
  }
  // a cheap simulation, one step per frame: gravity, a bounce, rolling friction, walls
  function tick(dt) {
    for (const o of WORLD.values()) {
      if (o.resting) continue;
      o.vz -= 900 * dt;
      o.z += o.vz * dt;
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.z <= 0) {
        o.z = 0;
        if (Math.abs(o.vz) > 90) { o.vz = -o.vz * 0.35; if (o.roll) { o.vx *= 0.8; o.vy *= 0.8; } else { o.vx *= 0.4; o.vy *= 0.4; } }
        else { o.vz = 0; o.resting = true; }
      }
      if (o.roll) { const f = Math.pow(0.12, dt); o.vx *= f; o.vy *= f; }
      else { const f = Math.pow(0.001, dt); o.vx *= f; o.vy *= f; }
      const W2 = window.WorldAPI;
      if (W2 && W2.at && W2.at(o.x, o.y)) { o.x -= o.vx * dt; o.y -= o.vy * dt; o.vx *= -0.4; o.vy *= -0.4; }
      place(o);
    }
  }

  // ---- containers: the door opens, and what is inside is drawn inside ----
  // one overlay canvas per open container, drawn at art scale over the furniture the world already drew
  let OPEN = null;   // {id, el, cv, g, rect, kind, items, p, t0, hits}
  function openContainer(rect, opts) {
    closeContainer();
    opts = opts || {};
    const kind = rect.kind || opts.kind || 'cupboard';
    const items = (opts.items || rect.items || []).slice();
    const el = document.createElement('div');
    el.className = 'propbox';
    // the open box is above every body in the room, not level with the floor: a customer standing at the
    // fridge used to sit on top of its own contents, so every tap landed on him and the fridge read as
    // broken. The panel is only ever open while the player is pressing it, so nothing is hidden by it
    el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:auto;z-index:20000;';
    const W = Math.max(6, Math.round(rect.w)), H = Math.max(6, Math.round(rect.h));
    const DW = Math.round(W * 0.62);
    el.style.transform = 'translate3d(' + Math.round(rect.x - DW) + 'px,' + Math.round(rect.y) + 'px,0)';
    const cv = document.createElement('canvas');
    cv.width = Math.round((W + DW) / ART); cv.height = Math.round(H / ART);
    cv.style.width = (W + DW) + 'px'; cv.style.height = H + 'px'; cv.style.imageRendering = 'pixelated';
    el.append(cv);
    layerFor().append(el);
    OPEN = { id: rect.id, el: el, cv: cv, g: cv.getContext('2d'), rect: { x: rect.x, y: rect.y, w: W, h: H }, dw: DW, kind: kind, items: items, p: 0, t0: performance.now(), hits: [] };
    OPEN.g.imageSmoothingEnabled = false;
    OPEN.p = 0.001; drawContainer();
    el.addEventListener('click', (ev) => {
      const b = el.getBoundingClientRect();
      const sx = (ev.clientX - b.left) / b.width * cv.width * ART, sy = (ev.clientY - b.top) / b.height * cv.height * ART;
      for (const h of OPEN.hits) if (sx >= h.x && sx <= h.x + h.w && sy >= h.y && sy <= h.y + h.h) { if (opts.onTake) opts.onTake(h.i, h.item); return; }
    });
    return OPEN;
  }
  function closeContainer() {
    if (!OPEN) return;
    OPEN.el.remove(); OPEN = null;
  }
  const ARTW = (v) => Math.round(v / ART);

  function drawContainer() {
    if (!OPEN) return;
    const g = OPEN.g, W = Math.round(OPEN.rect.w / ART), H = Math.round(OPEN.rect.h / ART), p = OPEN.p;
    const doorW = Math.round(W * 0.62);
    g.clearRect(0, 0, OPEN.cv.width, OPEN.cv.height);
    const A = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const OX = doorW;                                     // the box starts after the space the door swings into
    const oven = OPEN.kind === 'oven';
    A(OX, 0, W, H, oven ? '#8f979e' : '#b9c2c1');
    A(OX + 1, 1, W - 2, H - 2, oven ? '#4a5058' : '#eef3f1');
    A(OX + 1, 1, W - 2, Math.max(2, Math.round(H * 0.10)), oven ? '#5b626a' : '#dde5e3');
    const rows = OPEN.kind === 'fridge' ? [0.40, 0.62, 0.86] : OPEN.kind === 'oven' ? [0.70] : [0.48, 0.86];
    for (const r of rows) {
      A(OX + 1, Math.round(H * r), W - 2, 1, oven ? '#c9d0d6' : '#cfd7d5');
      A(OX + 1, Math.round(H * r) + 1, W - 2, 1, 'rgba(40,50,50,.18)');
    }
    OPEN.hits = [];
    const cols = Math.max(1, Math.floor((W - 3) / 6));
    OPEN.items.forEach((item, i) => {
      const S = sheet(item);
      const row = rows[Math.min(rows.length - 1, Math.floor(i / cols))];
      const col = i % cols;
      const x = OX + 2 + col * (S.w + 2);
      const y = Math.round(H * row) - S.h;
      g.drawImage(S.cv, Math.round(x), Math.round(y), S.w, S.h);
      OPEN.hits.push({ i: i, item: item, x: x * ART, y: y * ART, w: S.w * ART, h: S.h * ART });
    });
    // the door, hinged on the box's left edge, swinging toward the viewer
    const swing = Math.cos(p * Math.PI / 2);
    const dw = Math.max(2, Math.round(doorW * (0.35 + 0.65 * swing)));
    const skew = Math.round(H * 0.22 * (1 - swing));
    for (let i = 0; i < dw; i++) {
      const t = i / dw;
      const off = Math.round(skew * t);
      A(OX - dw + i, -off, 1, H + off, i < 1 ? '#8d9797' : (t > 0.86 ? '#c6cfcd' : '#dfe6e4'));
    }
    A(OX - dw + 1, Math.round(H * 0.42), 2, Math.max(2, Math.round(H * 0.16)), '#8d9797');
    A(OX - dw + 1, Math.round(H * 0.42), 1, Math.max(2, Math.round(H * 0.16)), '#eef2f0');
  }

  // the rig asks for this when a character is carrying something
  // ---- the ball: a drawn football that rolls, bounces and stops ----
  const BALLS = new Map();
  let ballSeq = 0;
  const ballFrames = [];
  function ballFrame(spin) {
    const k = ((Math.round(spin / (Math.PI / 4)) % 8) + 8) % 8;
    if (ballFrames[k]) return ballFrames[k];
    const S = Sheet(7, 7);
    S.el(3.5, 3.5, 3.2, 3.2, 'white');
    S.el(3.5, 3.5, 2.4, 2.4, 'cream');
    const a = k * Math.PI / 4;
    const patch = (ang, r, c) => { S.el(3.5 + Math.cos(ang) * r, 3.5 + Math.sin(ang) * r, 0.8, 0.8, c); };
    patch(a, 1.1, 'black'); patch(a + 2.1, 1.9, 'black'); patch(a + 4.2, 1.9, 'black');
    patch(a + 1.0, 2.6, 'darkL'); patch(a + 3.3, 2.6, 'darkL'); patch(a + 5.2, 2.5, 'darkL');
    S.out('out');
    ballFrames[k] = S;
    return S;
  }
  function ball(x, y, opts) {
    opts = opts || {};
    const id = 'b' + (++ballSeq);
    const cv = document.createElement('canvas');
    cv.width = 7 * ART; cv.height = 7 * ART;
    cv.className = 'ballcv'; cv.style.width = (7 * ART) + 'px'; cv.style.height = (7 * ART) + 'px'; cv.style.imageRendering = 'pixelated';
    const el = document.createElement('div');
    el.className = 'prop ball'; el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
    el.append(cv);
    (opts.layer || layerFor()).append(el);
    const b = { id: id, x: x, y: y, home: { x: x, y: y }, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, el: el, g: cv.getContext('2d'), cv: cv, goal: opts.goal || null, onGoal: opts.onGoal || null, bounds: opts.bounds || null, scored: false };
    BALLS.set(id, b);
    paintBall(b);
    return id;
  }
  function paintBall(b) {
    const S = ballFrame(b.spin);
    b.g.clearRect(0, 0, b.cv.width, b.cv.height);
    b.g.drawImage(S.cv, 0, 0, b.cv.width, b.cv.height);
    b.el.style.transform = 'translate3d(' + Math.round(b.x - 21) + 'px,' + Math.round(b.y - 42 - b.z) + 'px,0)';
    b.el.style.zIndex = Math.max(1, Math.round(b.y));
  }
  function kick(id, dx, dy, power) {
    const b = BALLS.get(id); if (!b) return;
    const m = Math.hypot(dx, dy) || 1;
    const p = power || 420;
    b.vx = dx / m * p; b.vy = dy / m * p;
    if (p > 380) { b.vz = 150; b.z = Math.max(b.z, 1); }
    sfx('kick');
  }
  function takeBall(id) {
    const b = BALLS.get(id); if (!b) return null;
    b.el.remove(); BALLS.delete(id);
    return 'كورة';
  }
  function ballState(id) { const b = BALLS.get(id); return b ? { x: b.x, y: b.y, vx: b.vx, vy: b.vy } : null; }
  // the ball on the pitch is the one thing in the park a press has to reach, so the button layer asks
  // where it is standing this frame instead of remembering a spot it has already rolled off
  function pitchBall() { for (const b of BALLS.values()) return { id: b.id, x: b.x, y: b.y, moving: Math.abs(b.vx) + Math.abs(b.vy) > 4 }; return null; }
  function nearestBall(x, y) {
    let best = null, bd = 1e9;
    for (const b of BALLS.values()) { const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } }
    return best ? { id: best.id, x: best.x, y: best.y, d: bd } : null;
  }
  // a still ball has to notice a boot: this runs before the "is it moving" test, or a ball at rest would
  // sit through the whole thing and never be kicked. Only a figure that actually moved this frame counts,
  // so standing next to the ball does not vibrate it.
  const WLKLAST = new WeakMap();
  function figureMoved(el, px, py) {
    const l = WLKLAST.get(el);
    WLKLAST.set(el, { x: px, y: py });
    return !!l && Math.hypot(px - l.x, py - l.y) > 0.4;
  }
  function kickFromFigures(b) {
    let hit = false;
    for (const el of document.querySelectorAll('.wlk')) {
      const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(el.style.transform || '');
      if (!m) continue;
      const px = +m[1] + 48, py = +m[2] + 96;
      const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy);
      if (d >= 40 || d <= 0.1) continue;
      if (!figureMoved(el, px, py)) continue;
      const k = 1 / d;
      b.vx = dx * k * 320; b.vy = dy * k * 320;
      hit = true;
    }
    if (hit) { sfx('bounce'); paintBall(b); }
  }

  function stepBalls(dt) {
    for (const b of BALLS.values()) {
      kickFromFigures(b);
      if (Math.abs(b.vx) + Math.abs(b.vy) < 4 && b.z <= 0) continue;
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      const W2 = window.WorldAPI;
      if (W2 && W2.at && (W2.at(nx, b.y) || W2.at(nx + Math.sign(b.vx) * 18, b.y))) { b.vx = -b.vx * 0.62; sfx('bounce'); }
      else b.x = nx;
      if (W2 && W2.at && (W2.at(b.x, ny) || W2.at(b.x, ny + Math.sign(b.vy) * 18))) { b.vy = -b.vy * 0.62; sfx('bounce'); }
      else b.y = ny;
      if (b.z > 0 || b.vz !== 0) {
        b.vz -= 700 * dt; b.z += b.vz * dt;
        if (b.z <= 0) { b.z = 0; if (Math.abs(b.vz) > 60) { b.vz = -b.vz * 0.42; sfx('bounce'); } else b.vz = 0; }
      }
      const f = Math.pow(0.30, dt);
      b.vx *= f; b.vy *= f;
      const sp = Math.hypot(b.vx, b.vy);
      b.spin += sp * dt / 26;
      if (sp < 3) { b.vx = 0; b.vy = 0; }
      if (b.goal && !b.scored) {
        const g = b.goal;
        if (b.x > g.x && b.x < g.x + g.w && b.y > g.y && b.y < g.y + g.h) {
          b.scored = true; sfx('goal');
          b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0;
          crowd();
          cheer(b);
          if (b.onGoal) b.onGoal(b.id);
        }
      }
      // a ball that can be kicked off the pitch and lost is worse than no ball: it stays on the grass
      // it belongs to, bounces off the touchline instead of rolling away, and if anything ever puts it
      // beyond the lines it comes back to the centre spot.
      if (b.bounds && !b.scored) {
        const B = b.bounds, x0 = B.x, y0 = B.y, x1 = B.x + B.w, y1 = B.y + B.h, r = 12, M = 30;
        if (b.x < x0 - M || b.x > x1 + M || b.y < y0 - M || b.y > y1 + M) {
          b.x = b.home.x; b.y = b.home.y; b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.spin = 0;
          sfx('bounce');
        } else {
          let out = false;
          if (b.x < x0 + r) { b.x = x0 + r; b.vx = Math.abs(b.vx) * 0.62; out = true; }
          else if (b.x > x1 - r) { b.x = x1 - r; b.vx = -Math.abs(b.vx) * 0.62; out = true; }
          if (b.y < y0 + r) { b.y = y0 + r; b.vy = Math.abs(b.vy) * 0.62; out = true; }
          else if (b.y > y1 - r) { b.y = y1 - r; b.vy = -Math.abs(b.vy) * 0.62; out = true; }
          if (out) sfx('bounce');
        }
      }
      paintBall(b);
    }
  }
  // a goal has to land on somebody: the nearest figure throws his arms up and the word goes over his head,
  // then the ball goes back to the spot so the next walk into it is a fresh kick and not a ball in the net
  function cheer(b) {
    let best = null, bd = 1e9;
    for (const el of document.querySelectorAll('.wlk')) {
      const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(el.style.transform || '');
      if (!m) continue;
      const d = Math.hypot(b.x - (+m[1] + 48), b.y - (+m[2] + 96));
      if (d < bd) { bd = d; best = el; }
    }
    const at = best || null;
    if (at && window.Actors && window.Actors.pose) window.Actors.pose(at, 'gesture');
    const pop = document.createElement('div');
    pop.className = 'goalcheer';
    pop.textContent = 'جول!';
    const x = at ? (parseFloat((/\((-?[\d.]+)px/.exec(at.style.transform) || [0, 0])[1]) + 48) : b.x;
    const y = at ? (parseFloat((/,\s*(-?[\d.]+)px/.exec(at.style.transform) || [0, 0])[1]) + 96) : b.y;
    pop.style.transform = 'translate3d(' + Math.round(x - 30) + 'px,' + Math.round(y - 130) + 'px,0)';
    pop.style.zIndex = Math.round(y) + 9000;
    (layerFor() || document.body).append(pop);
    setTimeout(() => pop.remove(), 1600);
    setTimeout(() => {
      if (at && window.Actors && window.Actors.pose) window.Actors.pose(at, 'idle');
      if (b.home) { b.x = b.home.x; b.y = b.home.y; b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.spin = 0; b.scored = false; paintBall(b); }
    }, 1800);
  }

  // ---- the pitch: lines, a goal with a net, drawn on the ground where it stands ----
  function pitch(rect, opts) {
    opts = opts || {};
    const el = document.createElement('div');
    el.className = 'pitch';
    el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:1;';
    el.style.transform = 'translate3d(' + Math.round(rect.x) + 'px,' + Math.round(rect.y) + 'px,0)';
    const cv = document.createElement('canvas');
    cv.width = Math.round(rect.w / ART); cv.height = Math.round(rect.h / ART);
    cv.style.width = rect.w + 'px'; cv.style.height = rect.h + 'px'; cv.style.imageRendering = 'pixelated';
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const W = cv.width, H = cv.height;
    // the park is already grass: a pitch painted over it would hide the trees, so this is lines on the
    // ground and the faint mow stripes between them, nothing filled in
    // mown stripes: the rectangle has to read as a surface and not an outline, so the grass inside it is
    // cut in bands before any line is drawn on top
    for (let x = 0; x < W; x += 7) {
      g.fillStyle = (Math.floor(x / 7) % 2) ? 'rgba(255,255,255,.055)' : 'rgba(20,60,20,.045)';
      g.fillRect(x, 0, Math.min(7, W - x), H);
    }
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1;
    g.strokeRect(1, 1, W - 2, H - 2);
    g.beginPath(); g.moveTo(W / 2, 1); g.lineTo(W / 2, H - 1); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) * 0.16, 0, Math.PI * 2); g.stroke();
    const gw = Math.round(W * 0.10), gh = Math.round(H * 0.44), gy = Math.round((H - gh) / 2);
    g.strokeStyle = '#f7f2e8'; g.lineWidth = 2; g.strokeRect(1, gy, gw, gh);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1;
    for (let x = 1; x < 1 + gw; x += 3) { g.beginPath(); g.moveTo(x, gy); g.lineTo(x, gy + gh); g.stroke(); }
    for (let y = gy; y < gy + gh; y += 3) { g.beginPath(); g.moveTo(1, y); g.lineTo(1 + gw, y); g.stroke(); }
    el.append(cv);
    (opts.layer || layerFor()).append(el);
    const goal = { x: rect.x + ART, y: rect.y + gy * ART, w: gw * ART, h: gh * ART, el: el };
    goalFrame(goal, opts.layer);
    // the net: a fine grid across the mouth, standing behind the posts
    const nw = Math.max(4, Math.round(goal.w / ART)), nh = Math.max(4, Math.round(goal.h / ART));
    const net = document.createElement('canvas');
    net.width = nw * ART; net.height = nh * ART;
    net.style.cssText = 'display:block;width:' + (nw * ART) + 'px;height:' + (nh * ART) + 'px;image-rendering:pixelated;';
    const ng = net.getContext('2d');
    ng.strokeStyle = 'rgba(255,255,255,.55)'; ng.lineWidth = 1;
    for (let x = 0; x <= net.width; x += 7) { ng.beginPath(); ng.moveTo(x + .5, 0); ng.lineTo(x + .5, net.height); ng.stroke(); }
    for (let y = 0; y <= net.height; y += 7) { ng.beginPath(); ng.moveTo(0, y + .5); ng.lineTo(net.width, y + .5); ng.stroke(); }
    const ne = document.createElement('div');
    ne.className = 'prop goalnet';
    ne.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
    ne.style.transform = 'translate3d(' + Math.round(goal.x) + 'px,' + Math.round(goal.y) + 'px,0)';
    ne.style.zIndex = Math.round(goal.y) + 2;
    ne.append(net);
    (opts.layer || layerFor() || document.body).append(ne);
    return goal;
  }
  // ---- the kitchen's fixtures, drawn, waiting for a room to stand them in --------------------------
  // oven, stove and sink are kinds the city does not have yet. The art lives here so the day the room
  // exists it is a placement, not a build. Same 1 art px = 6 world px as everything else.
  function fixtureCanvas(kind, w, h) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(w / ART); cv.height = Math.round(h / ART);
    cv.style.cssText = 'display:block;width:' + w + 'px;height:' + h + 'px;image-rendering:pixelated;';
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const W = cv.width, H = cv.height;
    const metal = '#c9cdd2', metal2 = '#9aa1a8', dark = '#3a4046', dark2 = '#242a30', shine = '#e6eaee';
    if (kind === 'oven') {
      g.fillStyle = dark; g.fillRect(0, 0, W, H);
      g.fillStyle = dark2; g.fillRect(0, H - 2, W, 2);
      g.fillStyle = metal2; g.fillRect(1, 1, W - 2, 4);              // control strip
      g.fillStyle = dark2; for (let i = 0; i < 4; i++) g.fillRect(2 + i * 3, 2, 2, 2);   // knobs
      g.fillStyle = '#1a1f24'; g.fillRect(2, 7, W - 4, H - 11);      // the door
      g.fillStyle = 'rgba(120,150,170,.35)'; g.fillRect(3, 8, W - 6, H - 13);            // glass
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(3, 8, W - 6, 2);
      g.fillStyle = metal; g.fillRect(2, 6, W - 4, 1);               // handle
      g.fillStyle = metal2; g.fillRect(2, H - 4, W - 4, 2);
    } else if (kind === 'stove') {
      // stainless body, a black glass cooktop sunk into it, rings not dots, and a chrome lip along the
      // front so it separates from a wooden counter at a glance
      g.fillStyle = '#b3bac1'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#8f979e'; g.fillRect(W - 1, 0, 1, H);
      g.fillStyle = '#20262b'; g.fillRect(1, 1, W - 2, H - 4);          // cooktop
      g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(1, 1, W - 2, 1);
      for (const [cx, cy] of [[0.28, 0.32], [0.72, 0.32], [0.28, 0.70], [0.72, 0.70]]) {
        const x = Math.round(W * cx), y = Math.round(H * cy);
        const r = Math.max(2, Math.round(Math.min(W, H) * 0.15));
        g.fillStyle = '#7d858d'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#cfd6db'; g.beginPath(); g.arc(x, y, Math.max(1, r - 1), 0, Math.PI * 2); g.fill();
        g.fillStyle = '#12161a'; g.beginPath(); g.arc(x, y, Math.max(1, r - 2), 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#9aa2a9'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x - r, y); g.lineTo(x - r + 1, y); g.moveTo(x + r - 1, y); g.lineTo(x + r, y);
        g.moveTo(x, y - r); g.lineTo(x, y - r + 1); g.moveTo(x, y + r - 1); g.lineTo(x, y + r); g.stroke();
      }
      g.fillStyle = '#d7dde2'; g.fillRect(0, H - 3, W, 2);              // the lip
      g.fillStyle = '#6b737a'; g.fillRect(0, H - 1, W, 1);
    } else if (kind === 'sink') {
      g.fillStyle = metal; g.fillRect(0, 0, W, H);
      g.fillStyle = metal2; g.fillRect(0, H - 3, W, 3);
      g.fillStyle = '#8f979e'; g.fillRect(2, 3, W - 4, H - 7);       // basin
      g.fillStyle = '#b8c2c9'; g.fillRect(3, 4, W - 6, H - 9);
      g.fillStyle = '#6f7a83'; g.fillRect(3, Math.round(H * 0.55), W - 6, Math.max(1, Math.round(H * 0.3)));
      g.fillStyle = metal2; g.fillRect(Math.round(W / 2) - 1, 0, 2, 4);          // tap
      g.fillStyle = metal2; g.fillRect(Math.round(W / 2) - 1, 0, Math.round(W * 0.22), 1);
      g.fillStyle = dark2; g.fillRect(1, 1, 1, 3); g.fillRect(W - 2, 1, 1, 3);
      g.fillStyle = shine; g.fillRect(3, 4, W - 6, 1);
    } else {
      g.fillStyle = metal2; g.fillRect(0, 0, W, H);
    }
    return cv;
  }
  // a lit burner and a running tap, for the two fixtures that do something. The city owns the act
  // button; this is what it calls when the player uses them.
  const FIXTURES = new Map();
  function redrawFixture(el, on) {
    const f = FIXTURES.get(el); if (!f) return;
    const cv = el.querySelector('canvas'); if (!cv) return;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    const fresh = fixtureCanvas(f.kind, f.w, f.h);
    g.drawImage(fresh, 0, 0);
    if (!on) return;
    const W = cv.width, H = cv.height;
    if (f.kind === 'stove') {
      // two rings lit, with the flame flickering in the gap between them
      for (const [cx, cy] of [[0.28, 0.32], [0.72, 0.70]]) {
        const x = Math.round(W * cx), y = Math.round(H * cy);
        const r = Math.max(2, Math.round(Math.min(W, H) * 0.15));
        g.fillStyle = 'rgba(60,120,220,.55)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,190,60,.95)'; g.beginPath(); g.arc(x, y, Math.max(1, r - 1), 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,245,200,.9)'; g.beginPath(); g.arc(x, y, Math.max(1, Math.round(r * 0.45)), 0, Math.PI * 2); g.fill();
      }
    } else if (f.kind === 'sink') {
      const x = Math.round(W / 2);
      g.fillStyle = 'rgba(150,205,235,.85)'; g.fillRect(x - 1, 3, 2, Math.round(H * 0.5));
      g.fillStyle = 'rgba(150,205,235,.45)'; g.fillRect(x - 2, 3, 1, Math.round(H * 0.42));
      g.fillRect(x + 1, 3, 1, Math.round(H * 0.46));
      g.fillStyle = 'rgba(190,225,245,.75)'; g.fillRect(3, Math.round(H * 0.6), W - 6, Math.max(1, Math.round(H * 0.16)));
    }
  }
  function fixtureUse(el, on, ms) {
    if (!el || !FIXTURES.has(el)) return false;
    redrawFixture(el, !!on);
    if (on && ms) setTimeout(() => redrawFixture(el, false), ms);
    return true;
  }
  function fixtureEl(kind) {
    for (const [el, f] of FIXTURES) if (f.kind === kind) return el;
    return null;
  }

  function fixture(kind, x, y, w, h) {
    const el = document.createElement('div');
    el.className = 'prop fixture ' + kind;
    el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
    el.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    el.style.zIndex = Math.round(y + h);
    el.append(fixtureCanvas(kind, w, h));
    FIXTURES.set(el, { kind: kind, w: w, h: h });
    (layerFor() || document.body).append(el);
    return el;
  }
  // the whole set in one call: [{kind,x,y,w,h}, ...]
  function kitchenSet(list) { return (list || []).map((f) => fixture(f.kind, f.x, f.y, f.w, f.h)); }

  // two posts and a crossbar at the mouth of the goal box, so it reads as a goal and not a rectangle
  function goalFrame(g, layer) {
    const mouth = g.x + g.w;
    const PH = 9, PW = 3, BAR = 54;
    for (const gy of [g.y, g.y + g.h]) {
      const cv = document.createElement('canvas');
      cv.width = PW * ART; cv.height = PH * ART;
      cv.style.cssText = 'display:block;width:' + (PW * ART) + 'px;height:' + (PH * ART) + 'px;image-rendering:pixelated;';
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
      c.fillStyle = '#f7f2e8'; c.fillRect(0, 0, cv.width, cv.height);
      c.fillStyle = 'rgba(60,52,40,.55)'; c.fillRect(cv.width - ART, 0, ART, cv.height);
      c.fillStyle = 'rgba(60,52,40,.35)'; c.fillRect(0, cv.height - 6, cv.width, 6);
      const el = document.createElement('div');
      el.className = 'prop goalpost';
      el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
      el.style.transform = 'translate3d(' + Math.round(mouth - PW * ART / 2) + 'px,' + Math.round(gy - PH * ART + 6) + 'px,0)';
      el.style.zIndex = Math.round(gy) + 1;
      el.append(cv);
      (layer || layerFor() || document.body).append(el);
    }
    const bar = document.createElement('canvas');
    const bw = Math.max(2, Math.round(g.h / ART));
    bar.width = 1 * ART; bar.height = bw * ART;
    bar.style.cssText = 'display:block;width:' + ART + 'px;height:' + (bw * ART) + 'px;image-rendering:pixelated;';
    const bc = bar.getContext('2d'); bc.fillStyle = 'rgba(247,242,232,.96)'; bc.fillRect(0, 0, bar.width, bar.height);
    bc.fillStyle = 'rgba(60,52,40,.45)'; bc.fillRect(bar.width - ART, 0, ART, bar.height);
    const be = document.createElement('div');
    be.className = 'prop goalbar';
    be.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
    be.style.transform = 'translate3d(' + Math.round(mouth - ART / 2) + 'px,' + Math.round(g.y - BAR + 6) + 'px,0)';
    be.style.zIndex = Math.round(g.y) + 1;
    be.append(bar);
    (layer || layerFor() || document.body).append(be);
  }

  // ---- an NPC who chases the ball and kicks it back ----
  const CHASERS = [];
  function chaser(el, ballId, opts) {
    opts = opts || {};
    const c = { el: el, ballId: ballId, target: opts.target || null, speed: opts.speed || 90, cooldown: 0 };
    CHASERS.push(c);
    return c;
  }
  function stepChasers(dt) {
    for (const c of CHASERS) {
      const b = BALLS.get(c.ballId); if (!b || !c.el.isConnected) continue;
      const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(c.el.style.transform || '');
      if (!m) continue;
      const x = +m[1] + 48, y = +m[2] + 96;
      const dx = b.x - x, dy = (b.y - 12) - y, d = Math.hypot(dx, dy);
      c.cooldown = Math.max(0, c.cooldown - dt);
      if (d > 46 && d < 900) {
        const s = c.speed * dt;
        const nx = x + dx / d * s, ny = y + dy / d * s;
        c.el.style.transform = 'translate3d(' + Math.round(nx - 48) + 'px,' + Math.round(ny - 96) + 'px,0)';
        c.el.style.zIndex = Math.max(1, Math.round(ny));
      } else if (d <= 46 && c.cooldown === 0) {
        const tx = c.target ? c.target.x - b.x : -dx, ty = c.target ? c.target.y - b.y : -dy;
        kick(c.ballId, tx || -dx, ty || -dy, 300);
        c.cooldown = 1.6;
      }
    }
  }

  // ---- sound: small tones, quieter with distance ----
  let AC = null;
  function ac() {
    if (AC) return AC;
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    return AC;
  }
  // ---- the sound layer -------------------------------------------------------------------------
  // Two kinds of sound: tones for things that ring (the ball, the goal, a pickup) and short noise
  // bursts for things that scrape or thud (a boot, a drawer, a door, water). Everything is synthesised;
  // there are no files to load, and nothing plays before the page has had a gesture.
  let NOISE = null;
  function noiseBuf(c) {
    if (NOISE) return NOISE;
    const n = Math.floor(c.sampleRate * 0.4);
    NOISE = c.createBuffer(1, n, c.sampleRate);
    const d = NOISE.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    return NOISE;
  }
  const SURFACE = { floor: [900, 0.06, 0.10], grass: [1400, 0.05, 0.07], sand: [700, 0.08, 0.06], water: [500, 0.12, 0.10] };
  function noise(c, t, dur, vol, freq, q) {
    const src = c.createBufferSource(); src.buffer = noiseBuf(c);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q || 1.2;
    const gn = c.createGain();
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp); bp.connect(gn); gn.connect(c.destination);
    src.start(t); src.stop(t + dur + 0.02);
  }
  function sfx(name, opts) {
    opts = opts || {};
    sfx.calls = (sfx.calls || 0) + 1;
    const c = ac(); if (!c) return;
    if (c.state === 'suspended' && c.resume) c.resume();
    const t = c.currentTime;
    const vol = (opts.volume == null ? 0.14 : opts.volume);
    if (vol <= 0.001) return;
    if (name.indexOf('step-') === 0) {
      const S = SURFACE[name.slice(5)] || SURFACE.floor;
      noise(c, t, S[1], vol * 0.9, S[0], 1.6);
      return;
    }
    if (name === 'drawer' || name === 'door' || name === 'pour' || name === 'chop' || name === 'cook') {
      const N = { drawer: [0.13, 0.10, 900, 2.2], door: [0.24, 0.12, 420, 1.1], pour: [0.30, 0.07, 2400, 0.9],
                  chop: [0.06, 0.12, 1600, 2.6], cook: [0.22, 0.05, 3000, 0.7] }[name];
      noise(c, t, N[0], vol * N[1] * 3, N[2], N[3]);
      return;
    }
    const P = {
      kick: [180, 90, 0.09, 'square'], bounce: [220, 140, 0.06, 'triangle'],
      pickup: [520, 760, 0.07, 'sine'], put: [300, 220, 0.08, 'sine'],
      open: [240, 340, 0.12, 'sawtooth'], close: [320, 200, 0.10, 'sawtooth'],
      door: [160, 120, 0.22, 'sawtooth'], step: [90, 70, 0.05, 'triangle'],
      goal: [520, 880, 0.35, 'square'], tap: [700, 700, 0.04, 'sine'],
    }[name] || [400, 300, 0.08, 'sine'];
    const o = c.createOscillator(), gn = c.createGain();
    o.type = P[3]; o.frequency.setValueAtTime(P[0], t); o.frequency.exponentialRampToValueAtTime(Math.max(40, P[1]), t + P[2]);
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + P[2] + 0.02);
    o.connect(gn); gn.connect(c.destination); o.start(t); o.stop(t + P[2] + 0.03);
  }
  // a sound that belongs to a place: it gets quieter with distance from the player, so the street is a
  // murmur and the room you are standing in is loud
  function sfxAt(name, x, y, opts) {
    opts = opts || {};
    const me = document.querySelector('.wlk.me');
    let d = 0;
    if (me) {
      const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(me.style.transform || '');
      if (m) d = Math.hypot(x - (+m[1] + 48), y - (+m[2] + 96));
    }
    const far = opts.range || 520;
    const k = Math.max(0, 1 - d / far);
    if (k <= 0.02) return;
    sfx(name, Object.assign({}, opts, { volume: (opts.volume == null ? 0.14 : opts.volume) * k * k }));
  }
  // ---- where you are, as a sound ---------------------------------------------------------------
  // one quiet noise bed for the whole game, filtered differently inside and outside: the street is
  // airier and a room is muffled, and it crossfades when he walks through a door
  let AMB = null;
  function ambience(kind) {
    const c = ac(); if (!c) return;
    if (!AMB) {
      const src = c.createBufferSource(); src.buffer = noiseBuf(c); src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      const gn = c.createGain(); gn.gain.value = 0.0001;
      src.connect(lp); lp.connect(gn); gn.connect(c.destination);
      try { src.start(); } catch (e) { return; }
      AMB = { src: src, lp: lp, gn: gn, kind: null };
    }
    if (AMB.kind === kind) return;
    AMB.kind = kind;
    const t = c.currentTime;
    const outdoor = kind === 'city';
    AMB.gn.gain.cancelScheduledValues(t);
    AMB.gn.gain.setValueAtTime(Math.max(0.0001, AMB.gn.gain.value), t);
    AMB.gn.gain.linearRampToValueAtTime(outdoor ? 0.020 : 0.012, t + 0.9);
    AMB.lp.frequency.cancelScheduledValues(t);
    AMB.lp.frequency.setValueAtTime(AMB.lp.frequency.value, t);
    AMB.lp.frequency.linearRampToValueAtTime(outdoor ? 780 : 360, t + 0.9);
  }

  // the noise a goal makes: a swell of voices, not a single tone
  function crowd() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 3; i++) {
      const src = c.createBufferSource(); src.buffer = noiseBuf(c);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = 700 + i * 420; bp.Q.value = 0.8;
      const gn = c.createGain();
      const at = t + i * 0.12;
      gn.gain.setValueAtTime(0.0001, at);
      gn.gain.linearRampToValueAtTime(0.10 - i * 0.02, at + 0.16);
      gn.gain.exponentialRampToValueAtTime(0.001, at + 1.1);
      src.connect(bp); bp.connect(gn); gn.connect(c.destination);
      src.start(at); src.stop(at + 1.2);
    }
  }

  // everyone else's boots too, quieter and only near enough to hear: the city should sound inhabited
  // when you stand still, not only when you move
  const OTHERSTEPS = new WeakMap();
  function crowdSteps() {
    const me = document.querySelector('.wlk.me');
    for (const el of document.querySelectorAll('.wlk')) {
      if (el === me) continue;
      const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(el.style.transform || '');
      if (!m) continue;
      const x = +m[1] + 48, y = +m[2] + 96;
      const l = OTHERSTEPS.get(el);
      if (!l) { OTHERSTEPS.set(el, { x: x, y: y, n: 0 }); continue; }
      const moved = Math.hypot(x - l.x, y - l.y);
      if (moved < 1.5) continue;
      l.x = x; l.y = y; l.n += moved;
      if (l.n >= 38) {
        l.n = 0;
        const sc = window.__room && window.__room.scene ? window.__room.scene() : null;
        sfxAt('step-' + (sc && sc.kind === 'city' ? 'grass' : 'floor'), x, y, { volume: 0.10, range: 330 });
      }
    }
  }

  // his boots, once every stride, on whatever he is standing on
  let STEP = { x: null, y: null, n: 0, surface: 'floor' };
  function stepSound() {
    const me = document.querySelector('.wlk.me');
    if (!me) return;
    const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(me.style.transform || '');
    if (!m) return;
    const x = +m[1] + 48, y = +m[2] + 96;
    if (STEP.x == null) { STEP.x = x; STEP.y = y; return; }
    const moved = Math.hypot(x - STEP.x, y - STEP.y);
    if (moved < 2) return;
    STEP.n += moved;
    STEP.x = x; STEP.y = y;
    const sc = window.__room && window.__room.scene ? window.__room.scene() : null;
    const surface = sc && sc.kind === 'city' ? 'grass' : 'floor';
    if (STEP.n >= 34) { STEP.n = 0; sfx('step-' + surface, { volume: 0.10 }); }
  }

  // ---- the kitchen as one set: counter, sink with a tap, stove with real flames, oven, cupboards ----
  const KITCHENS = [];
  function kitchen(rect, opts) {
    opts = opts || {};
    const el = document.createElement('div');
    el.className = 'kitchen';
    // the open box is above every body in the room, not level with the floor: a customer standing at the
    // fridge used to sit on top of its own contents, so every tap landed on him and the fridge read as
    // broken. The panel is only ever open while the player is pressing it, so nothing is hidden by it
    el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:auto;z-index:20000;';
    el.style.transform = 'translate3d(' + Math.round(rect.x) + 'px,' + Math.round(rect.y) + 'px,0)';
    const AW = Math.round(rect.w / ART), AH = Math.round(rect.h / ART);
    const cv = document.createElement('canvas');
    cv.width = AW; cv.height = AH;
    cv.style.width = rect.w + 'px'; cv.style.height = rect.h + 'px'; cv.style.imageRendering = 'pixelated';
    el.append(cv);
    layerFor().append(el);
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const st = { tap: false, burners: [false, false], oven: false, ovenItem: null, pot: [], cook: 0, cooked: false, t: 0, last: 0 };
    const A = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const P = (x, y, c) => A(x, y, 1, 1, c);
    function paint(now) {
      g.clearRect(0, 0, AW, AH);
      const W = AW, H = AH;
      // the worktop is at row 6; everything that stands on it is drawn above that
      A(0, 6, W, 3, '#e8dcc4'); A(0, 6, W, 1, '#f6eeda'); A(0, 9, W, 1, '#b9a988');
      A(0, 10, W, Math.max(2, H - 11), '#cbb894'); A(0, H - 2, W, 2, '#8f7a55');
      for (let x = 2; x < W - 2; x += 9) { A(x, 11, 1, Math.max(1, H - 14), 'rgba(80,60,30,.20)'); A(x + 1, 11, 1, Math.max(1, H - 14), 'rgba(255,255,255,.12)'); }
      for (let i = 0; i < 3; i++) {
        const x0 = 3 + i * 12;
        A(x0, 11, 10, Math.max(3, H - 14), '#dcc9a4'); A(x0, 11, 10, 1, '#efe1c4');
        A(x0 + 4, 13, 2, 1, '#8d7a52');
      }
      // the sink: a basin set into the worktop, with a tap behind it
      const sx = Math.round(W * 0.10), sw = Math.round(W * 0.16);
      A(sx, 6, sw, 3, '#aab4b3'); A(sx + 1, 6, sw - 2, 2, '#8d9797');
      A(sx + Math.round(sw / 2), 2, 1, 4, '#cfd4d3'); A(sx + Math.round(sw / 2) + 1, 2, 1, 1, '#eef2f0');
      if (st.tap) {
        const f = Math.floor(st.t / 120) % 2;
        A(sx + Math.round(sw / 2), 6, 1, 2, 'rgba(150,215,235,.95)');
        P(sx + Math.round(sw / 2) - 1 + f, 8, 'rgba(205,240,250,.9)');
        P(sx + Math.round(sw / 2) + f, 8, 'rgba(205,240,250,.7)');
      }
      // the stove: two burners on the worktop
      const bx = Math.round(W * 0.40), by = 6;
      for (let i = 0; i < 2; i++) {
        const cx = bx + i * 9;
        A(cx, by, 6, 2, '#55595a'); A(cx + 1, by, 4, 1, '#3b3f3e');
        if (st.burners[i]) {
          const ph = Math.floor(st.t / 130) % 2;
          for (let k = 0; k < 4; k++) {
            const fx = cx + 1 + k;
            P(fx, by - 1 - (k % 2 === ph ? 1 : 0), k % 2 ? '#e0b64a' : '#e0793f');
            if (k % 2) P(fx, by - 2, '#f6d98a');
          }
          A(cx + 1, by - 1, 4, 1, 'rgba(224,121,63,.30)');
        }
      }
      // the oven under the worktop
      const ox = Math.round(W * 0.60), ow = Math.max(6, Math.round(W * 0.2));
      A(ox, 10, ow, Math.max(4, H - 12), st.oven ? '#8d9797' : '#dcc9a4');
      A(ox + 1, 12, ow - 2, Math.max(3, H - 16), st.oven ? '#2f3336' : '#9fb0b5');
      if (st.oven) { A(ox + 1, 13, ow - 2, 2, 'rgba(224,121,63,.5)'); if (st.ovenItem) { const S2 = sheet(st.ovenItem); g.drawImage(S2.cv, ox + 2, 14, Math.min(S2.w, ow - 3), S2.h); } }
      A(ox + 2, 10, ow - 4, 1, '#8d7a52');
      // the pot on the burner
      if (st.pot.length || st.burners[0]) {
        const px2 = bx + 1, py2 = 2;
        A(px2, py2, 6, 4, '#b8c0bf'); A(px2, py2, 6, 1, '#eef2f0'); P(px2 + 6, py2 + 1, '#55595a');
        if (st.cook > 0) {
          const n = Math.min(3, 1 + Math.floor(st.cook / 3));
          for (let i = 0; i < n; i++) P(px2 + 1 + i * 2, py2 - 1 - (Math.floor(st.t / 240) % 2), 'rgba(255,255,255,.65)');
        }
      }
    }
    const zone = {
      tap: { x: Math.round(rect.w * 0.08), y: 0, w: Math.round(rect.w * 0.20), h: Math.round(rect.h * 0.45) },
      stove: { x: Math.round(rect.w * 0.38), y: 0, w: Math.round(rect.w * 0.20), h: Math.round(rect.h * 0.45) },
      oven: { x: Math.round(rect.w * 0.60), y: 0, w: Math.round(rect.w * 0.24), h: rect.h },
    };
    el.addEventListener('click', (ev) => {
      const b = el.getBoundingClientRect();
      const x = ev.clientX - b.left, y = ev.clientY - b.top;
      const hit = (z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
      if (hit(zone.tap)) { st.tap = !st.tap; sfx(st.tap ? 'open' : 'close'); }
      else if (hit(zone.stove)) { st.burners[0] = !st.burners[0]; sfx(st.burners[0] ? 'open' : 'close'); }
      else if (hit(zone.oven)) { st.oven = !st.oven; sfx(st.oven ? 'door' : 'close'); }
      paint(st.t);
    });
    const api = {
      el: el, state: st, zones: zone,
      tap: (on) => { st.tap = on == null ? !st.tap : !!on; paint(st.t); },
      burner: (i, on) => { st.burners[i] = on == null ? !st.burners[i] : !!on; paint(st.t); },
      oven: (on) => { st.oven = on == null ? !st.oven : !!on; paint(st.t); },
      put: (item) => { if (st.pot.length >= 3) return false; st.pot.push(item); st.cooked = false; st.cook = 0; sfx('put'); paint(st.t); return true; },
      stir: () => { if (st.pot.length) { st.cook += 2; sfx('tap'); paint(st.t); } },
      take: () => {
        if (!st.pot.length) return null;
        const out = st.cooked ? 'طبق' : st.pot[0];
        st.pot = []; st.cook = 0; st.cooked = false; sfx('pickup'); paint(st.t);
        return out;
      },
      tick: (now) => {
        st.t = now;
        const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now;
        if (st.pot.length && st.burners[0]) { st.cook += dt; if (st.cook > 7) st.cooked = true; }
        paint(now);
      },
    };
    paint(0);
    KITCHENS.push(api);
    return api;
  }

  function paintHand(ctx, item, x, y) {
    const S = sheet(item);
    ctx.drawImage(S.cv, Math.round(x - S.w / 2), Math.round(y - S.h + 1), S.w, S.h);
  }

  function step(now) {
    if (OPEN) {
      const p = Math.min(1, (now - OPEN.t0) / 200);
      if (p !== OPEN.p) { OPEN.p = p; drawContainer(); }
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - (step.last || now - 16)) / 1000));
    step.last = now;
    tick(dt);
    stepBalls(dt);
    stepChasers(dt);
    stepSound();
    crowdSteps();
    if (now - (step.amb || 0) > 900) { step.amb = now; const sc = window.__room && window.__room.scene ? window.__room.scene() : null; ambience(sc && sc.kind === 'city' ? 'city' : 'inside'); }
    for (const k of KITCHENS) k.tick(now);
  }

  // what the world remembers: which items are on the floor and where
  function snapshot() {
    const out = [];
    for (const o of WORLD.values()) out.push({ item: o.item, x: Math.round(o.x), y: Math.round(o.y) });
    return out;
  }
  function restore(list) {
    for (const id of [...WORLD.keys()]) take(id);
    (list || []).forEach((o) => spawn(o.item, o.x, o.y));
  }

  // ---- the city's side of the seam -------------------------------------------------------------
  // room-client owns the furniture, the boxes and the bag. The object layer draws them; it does not
  // keep a second copy of them.
  let CITY = null;
  function city(h) { CITY = h || {}; }

  // where a piece of furniture actually is, so the open container is drawn over it and not near it
  function containerRect(f) {
    const r = CITY && CITY.furnRect ? CITY.furnRect(f.id) : null;
    const kindOf = (k) => (k === 'fridge' ? 'fridge' : k === 'oven' ? 'oven' : (k === 'counter' || k === 'desk' || k === 'drawer') ? 'drawer' : 'cupboard');
    if (r && r.w && r.h) return { id: f.id, x: r.x, y: r.y, w: r.w, h: r.h, kind: kindOf(r.kind || f.kind2) };
    const w = 96, h = f.kind2 === 'desk' ? 58 : 118;
    return { id: f.id, x: Math.round(f.x - w / 2), y: Math.round(f.y - h + 16), w: w, h: h, kind: kindOf(f.kind2) };
  }

  function openCityContainer(f) {
    if (!f || !CITY) return null;
    const rect = containerRect(f);
    const items = (CITY.contents ? CITY.contents(f.id, f.kind2) : []).slice();
    sfxAt('open', rect.x + rect.w / 2, rect.y + rect.h, { volume: 0.17 });
    return openContainer(rect, {
      items: items,
      onTake: function (i, item) {
        const rest = (CITY.contents ? CITY.contents(f.id, f.kind2) : []).slice();
        const at = rest.indexOf(item);
        if (at >= 0) rest.splice(at, 1);
        if (CITY.setContents) CITY.setContents(f.id, rest);
        if (window.Props && window.Props.setItems) window.Props.setItems(rest);
        sfx('pickup');
        // out of the shelf and into his hand, on the same frame the shelf loses it
        if (CITY.give) CITY.give(item);
      },
    });
  }

  // ---- the park's pitch and the ball on it ------------------------------------------------------
  // The object layer puts them there itself: it waits for the city to be on screen, then draws a pitch
  // in the park and a ball on the spot. Any figure that walks into the ball knocks it on (stepBalls),
  // it bounces off the walls the map reports, and it slows to a stop by itself.
  function worldStart() {
    if (worldStart.done) return;
    const stage = document.querySelector('.layer.actors');
    const sc = window.__room && window.__room.scene ? window.__room.scene() : null;
    if (!stage || !sc || sc.kind !== 'city') { setTimeout(worldStart, 700); return; }
    worldStart.done = true;
    const P = { x: 2860, y: -250, w: 640, h: 340 };
    const goal = pitch(P);
    // the ball is given the pitch itself as its bounds, so a kick that would take it over the line
    // bounces back into play instead of rolling off into the park and out of reach
    ball(3180, -80, { goal: goal, bounds: P });
  }
  setTimeout(worldStart, 900);

  window.Props = {
    ART: ART,
    // the frozen shape: item id -> what it is and how big its sprite is
    catalog: function () { const out = {}; for (const k of Object.keys(ITEMS)) { const S = sheet(k); out[k] = { name: k, w: S.w, h: S.h }; } return out; },
    items: Object.keys(ITEMS), has: (id) => !!ITEMS[id], size: (id) => { const S = sheet(id); return { w: S.w, h: S.h }; },
    sheet: sheet, paintHand: paintHand,
    spawn: spawn, take: take, drop: drop, step: step,
    open: openContainer, close: closeContainer,
    isOpen: () => !!OPEN, openId: () => (OPEN ? OPEN.id : null),
    // the shelf redraws from the room's own list, so an item taken off it disappears from the drawing
    setItems: function (items) { if (OPEN) { OPEN.items = (items || []).slice(); drawContainer(); } },
    snapshot: snapshot, restore: restore,
    kitchen: kitchen, fixture: fixture, fixtureUse: fixtureUse, fixtureEl: fixtureEl, sfxAt: sfxAt, stepSound: stepSound, ambience: ambience, crowd: crowd, kitchenSet: kitchenSet, ball: ball, kick: kick, pitchBall: pitchBall, takeBall: takeBall, ballState: ballState, nearestBall: nearestBall, pitch: pitch, chaser: chaser, sfx: sfx,

    // ---- the frozen seam, answered ----
    use: function () { return true; },          // the city's handover is accepted and not needed
    city: city,
    contents: function (containerId) { return (CITY && CITY.contents ? CITY.contents(containerId) : []) || []; },
    put: function (id, surfaceId) { const o = WORLD.get(id); if (o) { o.surface = surfaceId || null; o.resting = true; } return !!o; },
    tick: function (dt) { step(performance.now()); return true; },
    snapshot: snapshot, restore: restore,

    // the container the city opened: drawn over the real furniture, with what is inside it on the shelves
    openContainer: openCityContainer, closeContainer: closeContainer,

    // one thing lying on the ground, drawn as its real sprite with its feet at (x, y): the same anchor
    // the rest of the world uses, so a bottle put down at 405,164 is drawn at 405,164 and not up the wall
    itemEl: function (item, x, y) { const el = makeEl(item, x, y); layerFor().append(el); return el; },
  };
})();
