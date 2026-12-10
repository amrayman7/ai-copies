// actors.js — the character rig: every person in the city is drawn here, pixel by pixel, at the
// same art scale as pixel.js (1 art pixel = 6 world px). A pose changes the whole body: the
// skeleton bends and the sprite is re-drawn, it is never a sliding picture.
(function () {
  'use strict';
  const ART = 6, W = 16, H = 17;          // art-pixel sprite box, feet on the bottom row
  const TAU = Math.PI * 2;

  // ---- the same palette the rest of the game draws with ----
  const SKIN = ['#f0d2b6', '#e3b995', '#c99572', '#9c6b4c', '#7a5039'];
  const HAIR = ['#2a211c', '#4a3426', '#6b4a2f', '#1d1d22', '#8a6a4a'];
  const SHIRT = ['#3f6b58', '#6f8796', '#b0765a', '#5a5f86', '#8b9a6b', '#c19a5b', '#a2543f', '#4c6f8a'];
  const PANTS = ['#5b6472', '#6d5c49', '#4b5563', '#7d6b56', '#4c4d58'];
  const OUT = '#33241a';                   // the outline, the same dark brown the art uses

  const hashOf = (s) => { let x = 7; for (const ch of String(s)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };

  // ---- colour helpers ----
  const hex = (h) => {
    if (h[0] === '#') return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(h);
    return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
  };
  const h2 = (v) => { const s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; };
  const mix = (c, t, k) => { const a = hex(c), b = hex(t); return '#' + h2(a[0] + (b[0] - a[0]) * k) + h2(a[1] + (b[1] - a[1]) * k) + h2(a[2] + (b[2] - a[2]) * k); };
  const dark = (c, k) => mix(c, '#000000', k);
  const light = (c, k) => mix(c, '#ffffff', k);

  // ---- a raster layer: every limb is stamped into it, then it is shaded and outlined in one pass ----
  function Lay() { this.a = new Uint8Array(W * H); }
  Lay.prototype.seg = function (x0, y0, x1, y1, r, id) {
    const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1e-6;
    const xa = Math.max(0, Math.floor(Math.min(x0, x1) - r - 1)), xb = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + r + 1));
    const ya = Math.max(0, Math.floor(Math.min(y0, y1) - r - 1)), yb = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + r + 1));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const px = x + 0.5, py = y + 0.5;
      let t = ((px - x0) * dx + (py - y0) * dy) / len2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x0 + dx * t - px, ey = y0 + dy * t - py;
      if (ex * ex + ey * ey <= r * r) this.a[y * W + x] = id;
    }
    return this;
  };
  Lay.prototype.disc = function (cx, cy, rx, ry, id) {
    const xa = Math.max(0, Math.floor(cx - rx - 1)), xb = Math.min(W - 1, Math.ceil(cx + rx + 1));
    const ya = Math.max(0, Math.floor(cy - ry - 1)), yb = Math.min(H - 1, Math.ceil(cy + ry + 1));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
      if (u * u + v * v <= 1) this.a[y * W + x] = id;
    }
    return this;
  };
  Lay.prototype.at = function (x, y) { return (x < 0 || y < 0 || x >= W || y >= H) ? 0 : this.a[y * W + x]; };
  Lay.prototype.put = function (x, y, id) { if (x >= 0 && y >= 0 && x < W && y < H) this.a[y * W + x] = id; };

  // shade + outline: the light comes from the upper left, exactly like the pavement and the walls
  function compose(lay, colors, ctx) {
    const img = ctx.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, id = lay.a[i], o = i * 4;
      if (!id) {
        const near = lay.at(x - 1, y) || lay.at(x + 1, y) || lay.at(x, y - 1) || lay.at(x, y + 1);
        if (!near) continue;
        const c = hex(dark(colors[near] || OUT, 0.46)); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; continue;
      }
      let col = colors[id] || '#c04040';
      const up = lay.at(x, y - 1), dn = lay.at(x, y + 1), lf = lay.at(x - 1, y), rt = lay.at(x + 1, y);
      if (!dn || !rt) col = dark(col, 0.10); else if (!up || !lf) col = light(col, 0.08);
      const c = hex(col); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---- the skeleton, in art pixels: hip is the root, everything hangs off it ----
  const TORSO = 5.0, UPPER = 2.2, FORE = 2.0, THIGH = 3.0, SHIN = 2.8, HEADR = 2.0;
  const dir = (a) => ({ x: Math.sin(a), y: Math.cos(a) });   // 0 = straight down, + turns toward the right

  function solve(P) {
    const hip = { x: 8, y: 10.8 - (P.drop || 0) };
    const lean = P.lean || 0;
    const up = { x: Math.sin(lean), y: -Math.cos(lean) };     // hip -> neck
    const neck = { x: hip.x + up.x * TORSO, y: hip.y + up.y * TORSO };
    const side = { x: Math.cos(lean), y: Math.sin(lean) };    // shoulder axis
    const shW = P.shW || 1.8;
    const shL = { x: neck.x - side.x * shW, y: neck.y - side.y * shW };
    const shR = { x: neck.x + side.x * shW, y: neck.y + side.y * shW };
    const hc = { x: neck.x + up.x * (HEADR * 0.95) + (P.headDx || 0), y: neck.y + up.y * (HEADR * 0.95) };
    const arm = (s, A) => {
      const a = A[0], b = A[1] || 0;
      const e = { x: s.x + Math.sin(a) * UPPER, y: s.y + Math.cos(a) * UPPER };
      const h = { x: e.x + Math.sin(a + b) * FORE, y: e.y + Math.cos(a + b) * FORE };
      return { s: s, e: e, h: h, a: a, b: b };
    };
    const leg = (H, ox) => {
      const h = H[0], k = H[1] || 0;
      const hx = hip.x + (ox || 0);
      const kn = { x: hx + Math.sin(h) * THIGH, y: hip.y + Math.cos(h) * THIGH };
      const ft = { x: kn.x + Math.sin(h + k) * SHIN, y: kn.y + Math.cos(h + k) * SHIN };
      return { h: { x: hx, y: hip.y }, k: kn, f: ft };
    };
    const J = {
      hip: hip, neck: neck, head: hc, up: up, side: side, shW: shW,
      armL: arm(shL, P.armL || [P.armL0 || 0, P.armL1 || 0]), armR: arm(shR, P.armR || [P.armR0 || 0, P.armR1 || 0]),
      legL: leg(P.legL || [P.legL0 || 0, P.legL1 || 0], P.sideLeg ? 0 : -1.2),
      legR: leg(P.legR || [P.legR0 || 0, P.legR1 || 0], P.sideLeg ? 0 : 1.2),
    };
    if (P.flat) {                                            // lying down: the whole rig turns on its side
      const r = (p) => ({ x: hip.x + (p.y - hip.y) * -1 + 1.5, y: 18.6 + (p.x - hip.x) * 0.55 });
      for (const k of ['neck', 'head']) J[k] = r(J[k]);
      J.armL = { s: r(J.armL.s), e: r(J.armL.e), h: r(J.armL.h) };
      J.armR = { s: r(J.armR.s), e: r(J.armR.e), h: r(J.armR.h) };
      J.legL = { h: r(J.legL.h), k: r(J.legL.k), f: r(J.legL.f) };
      J.legR = { h: r(J.legR.h), k: r(J.legR.k), f: r(J.legR.f) };
      J.hip = r(J.hip); J.flat = true;
    }
    return J;
  }

  // the city asks for its own vocabulary (see Actors.POSES); each of those names lands on a pose here
  const ALIAS = {
    stand: 'idle', turn: 'idle', getup: 'getUp', sitdown: 'sitDown', carry: 'carryFront',
    put: 'putdown', stir: 'cook', wake: 'stretch', open: 'door', knock: 'door',
    pickup: 'pickup', bend: 'pickup', jump: 'run', dance: 'gesture', talk: 'gesture',
  };

  // ---- poses. t is the phase of the action (0..1 for anything that cycles) ----
  const S = Math.sin, C = Math.cos, PI = Math.PI;
  const POSES = {
    idle: (t) => {
      const br = S(t * TAU) * 0.5;
      return { drop: -br * 0.25, lean: 0.03, armL: [-0.14 - br * 0.03, -0.08], armR: [0.14 + br * 0.03, 0.08], legL: [0.06, -0.03], legR: [-0.06, 0.03], headDx: S(t * TAU * 0.5) * 0.15 };
    },
    walk: (t) => {
      const s = S(t * TAU), c = C(t * TAU);
      return { drop: Math.abs(s) * 0.35, lean: 0.09, armL: [s * 0.55, -0.18], armR: [-s * 0.55, 0.18], legL: [s * 0.55, Math.max(0, -s) * 0.75], legR: [-s * 0.55, Math.max(0, s) * 0.75], headDx: c * 0.1 };
    },
    run: (t) => {
      const s = S(t * TAU);
      return { drop: Math.abs(s) * 0.5, lean: 0.28, armL: [s * 0.95, -1.25], armR: [-s * 0.95, -1.25], legL: [s * 0.95, Math.max(0, -s) * 1.5], legR: [-s * 0.95, Math.max(0, s) * 1.5] };
    },
    sit: () => ({ drop: 3.6, lean: -0.04, armL: [0.9, -0.9], armR: [-0.9, 0.9], legL: [1.45, -1.5], legR: [-1.45, 1.5] }),
    sitIdle: (t) => { const br = S(t * TAU) * 0.4; return { drop: 3.6 - br * 0.2, lean: -0.03, armL: [0.85, -0.85], armR: [-0.85, 0.85], legL: [1.45, -1.5], legR: [-1.45, 1.5] }; },
    reach: (t) => ({ lean: 0.42, drop: 0.5, armR: [1.35 + S(t * TAU) * 0.12, -0.35], armL: [0.25, -0.2], legL: [0.12, -0.1], legR: [-0.16, 0.2] }),
    reachUp: () => ({ lean: 0.1, armR: [2.5, -0.25], armL: [0.1, -0.1], legL: [0.05, 0], legR: [-0.05, 0] }),
    carryFront: (t) => ({ lean: 0.16 + S(t * TAU) * 0.02, armL: [1.15, -1.15], armR: [-1.15, 1.15], legL: [0.05, 0], legR: [-0.05, 0] }),
    carrySide: (t) => ({ lean: 0.04, armR: [0.16, -0.06], armL: [-0.14, 0.08], legL: [0.05, 0], legR: [-0.05, 0] }),
    putdown: () => ({ lean: 0.62, drop: 1.2, armR: [0.5, 0.35], armL: [0.2, 0.1], legL: [0.25, -0.3], legR: [-0.2, 0.25] }),
    door: (t) => ({ lean: 0.08, armR: [1.5, -0.1 + S(t * TAU) * 0.15], armL: [0.1, 0] }),
    eat: (t) => ({ lean: 0.05, armR: [0.75 + S(t * TAU) * 0.25, -2.0], armL: [0.15, -0.1], headDx: S(t * TAU) * 0.12 }),
    drink: (t) => ({ lean: -0.06, armR: [0.5, -2.15 + S(t * TAU) * 0.12], armL: [0.12, -0.1], headDx: -0.2 }),
    phone: (t) => ({ lean: 0.04, armR: [0.3, -2.05], armL: [0.14, -0.1], headDx: S(t * TAU) * 0.1 }),
    type: (t) => ({ lean: 0.2, armL: [1.0, -1.3 + S(t * TAU) * 0.12], armR: [-1.0, 1.3 - S(t * TAU + 1) * 0.12] }),
    cook: (t) => ({ lean: 0.3, armR: [1.05 + S(t * TAU) * 0.35, -0.9], armL: [0.3, -0.3] }),
    chop: (t) => ({ lean: 0.34, armR: [0.95, -1.35 + Math.max(0, S(t * TAU)) * 0.7], armL: [0.4, -0.4] }),
    kick: (t) => { const k = Math.max(0, S(t * TAU)); return { lean: -0.12, armL: [0.9, -0.3], armR: [-0.9, 0.3], legL: [0.1, 0], legR: [1.35 * k, -0.5 * k] }; },
    throw: (t) => { const k = S(t * TAU); return { lean: 0.1 - k * 0.2, armR: [2.2 - k * 2.2, -0.6 + k * 0.5], armL: [0.4, -0.3] }; },
    gesture: (t) => ({ lean: 0.04, armR: [1.7 + S(t * TAU) * 0.3, -1.1], armL: [0.15, -0.1], headDx: S(t * TAU) * 0.18 }),
    stretch: (t) => { const k = Math.max(0, S(t * TAU)); return { lean: -0.06, armL: [2.6 - k * 0.2, 0.2], armR: [-2.6 + k * 0.2, -0.2], headDx: -0.15 }; },
    sleep: () => ({ flat: true, armL: [0.6, -0.2], armR: [-0.9, 0.3], legL: [0.15, -0.1], legR: [-0.1, 0.1] }),
    hurt: (t) => ({ lean: -0.3, armL: [1.2, -0.6], armR: [-1.0, 0.5], legL: [0.3, -0.2], legR: [-0.25, 0.3] }),
    wave: (t) => ({ lean: 0.02, armR: [2.2, -0.5 + S(t * TAU) * 0.35], armL: [0.12, -0.1] }),
    // in the water he swims. The rig is not told where the sea is: pixel.js owns the coastline, and the
    // rig asks it every tick, so there is one copy of the waterline and not two. The stroke is a crawl -
    // one arm reaching forward while the other pulls back, legs fluttering behind, the body bobbing on
    // the swell - and standing still in water is a tread, not a walk cycle played on the spot.
    swim: (t) => {
      const s = S(t * TAU), s2 = S(t * TAU * 2);
      return { drop: 0.5 + Math.abs(s) * 0.16, lean: 0.34, armL: [1.35 + s * 1.55, -0.15], armR: [1.35 - s * 1.55, 0.15], legL: [s2 * 0.38, 0.30], legR: [-s2 * 0.38, 0.30], headDx: s * 0.12 };
    },
    swimIdle: (t) => {
      const s = S(t * TAU);
      return { drop: 0.46 + Math.abs(s) * 0.1, lean: 0.08, armL: [0.95 + s * 0.32, -0.55], armR: [-0.95 - s * 0.32, 0.55], legL: [s * 0.34, 0.30], legR: [-s * 0.34, 0.30], headDx: s * 0.1 };
    },
    // the two halves of sitting: the knees fold under and the body drops, then it pushes back up
    sitDown: (t) => { const k = Math.min(1, t * 1.6); return { drop: 3.6 * k, lean: 0.5 * (1 - k) - 0.04 * k, armL: [0.9 * k + 0.2, -0.9 * k], armR: [-0.9 * k - 0.2, 0.9 * k], legL: [1.45 * k, -1.5 * k], legR: [-1.45 * k, 1.5 * k] }; },
    getUp: (t) => { const k = 1 - Math.min(1, t * 1.6); return { drop: 3.6 * k, lean: 0.55 * (1 - k), armL: [0.9 * k + 0.2, -0.9 * k], armR: [-0.9 * k - 0.2, 0.9 * k], legL: [1.45 * k, -1.5 * k], legR: [-1.45 * k, 1.5 * k] }; },
    // the whole body goes down for something on the floor: hips back, knees bent, one hand reaching
    pickup: (t) => { const k = 0.55 + Math.max(0, S(t * TAU)) * 0.45; return { drop: 2.4 * k, lean: 0.9 * k, armR: [0.35 * k, 1.5 * k], armL: [0.15, -0.15], legL: [0.55 * k, -0.9 * k], legR: [-0.35 * k, 0.7 * k], headDx: 0.1 }; },
  };

  // ---- draw one frame of one character into a 16x22 canvas ----
  function paint(P, facing, pal, item) {
    const J = solve(P);
    const sideView = facing === 'left' || facing === 'right';
    const back = facing === 'up';
    const L = new Lay();
    const colors = {
      1: pal.skin, 2: pal.shirt, 3: pal.hair, 4: pal.pants, 5: pal.shoe,
      6: dark(pal.shirt, 0.18), 7: dark(pal.pants, 0.22), 8: dark(pal.skin, 0.15),
      9: dark(pal.hair, 0.2),
    };
    const legW = sideView ? 1.1 : 1.0, armW = sideView ? 0.9 : 0.95;
    const backLeg = sideView ? (facing === 'right' ? J.legL : J.legR) : null;
    const frontLeg = sideView ? (facing === 'right' ? J.legR : J.legL) : null;
    const backArm = sideView ? (facing === 'right' ? J.armL : J.armR) : null;
    const frontArm = sideView ? (facing === 'right' ? J.armR : J.armL) : null;
    const footDir = sideView ? (facing === 'right' ? 1.1 : -1.1) : 0;
    const leg = (g, id) => {
      L.seg(g.h.x, g.h.y, g.k.x, g.k.y, legW, id);
      L.seg(g.k.x, g.k.y, g.f.x, g.f.y, legW * 0.88, id);
      L.seg(g.f.x - 0.5 + footDir * 0.3, g.f.y + 0.1, g.f.x + 0.9 + footDir, g.f.y + 0.1, 0.85, 5);
    };
    const arm = (g, ids) => {
      L.seg(g.s.x, g.s.y, g.e.x, g.e.y, armW, ids[0]);
      L.seg(g.e.x, g.e.y, g.h.x, g.h.y, armW * 0.9, ids[1]);
      L.disc(g.h.x, g.h.y, 1.05, 1.05, 1);
    };
    const torso = () => {
      L.seg(J.hip.x, J.hip.y - 0.6, J.neck.x, J.neck.y + 0.4, 1.5, 2);    // chest and waist
      L.disc(J.neck.x, J.neck.y + 0.5, J.shW + 0.1, 0.8, 2);              // the shoulder line
      L.disc(J.hip.x, J.hip.y - 0.1, 1.75, 0.85, 4);                       // hips
    };
    if (sideView) {
      leg(backLeg, 7);
      arm(backArm, [6, 8]);
      torso();
      leg(frontLeg, 4);
      L.disc(J.hip.x, J.hip.y - 0.1, 1.55, 0.8, 4);
      arm(frontArm, [2, 1]);
    } else {
      leg(J.legL, 4); leg(J.legR, 4);
      torso();
      arm(J.armL, [2, 1]); arm(J.armR, [2, 1]);
      L.disc(J.hip.x, J.hip.y - 0.1, 1.55, 0.8, 4);
    }
    // head: a drawn block, not a ball — hair as a cap and two side locks, a face inside it
    const hx = J.head.x, hy = J.head.y;
    const box = (x0, y0, x1, y1, id) => { for (let y = Math.round(y0); y < Math.round(y1); y++) for (let x = Math.round(x0); x < Math.round(x1); x++) L.put(x, y, id); };
    box(hx - 2.5, hy - 2.0, hx + 2.5, hy - 0.8, 3);                // hair on top
    box(hx - 2.5, hy - 0.8, hx - 1.5, hy + 1.2, 3);                // and down both sides
    box(hx + 1.5, hy - 0.8, hx + 2.5, hy + 1.2, 3);
    if (back) { box(hx - 2, hy - 1.5, hx + 2, hy + 2, 9); }
    else if (sideView) {
      const f = facing === 'right' ? 1 : -1;
      box(hx - 1.5 + f * 0.5, hy - 0.8, hx + 1.5 + f * 0.5, hy + 1.2, 1);   // face
      box(hx - 2 * f - 1, hy - 2.0, hx - 2 * f + 1, hy + 1.2, 3);           // the hair at the back of the head
    } else {
      box(hx - 1.5, hy - 0.8, hx + 1.5, hy + 1.2, 1);              // face
      box(hx - 1.5, hy - 0.8, hx + 1.5, hy - 0.3, 3);              // fringe
    }
    // shoulders sit on the neck, not on the chin
    L.disc(J.neck.x, J.neck.y + 0.6, 1.0, 0.7, 2);
    return { L: L, colors: colors, J: J, facing: facing, item: item, sideView: sideView };
  }

  function render(P, facing, pal, item, ctx) {
    const F = paint(P, facing, pal, item);
    compose(F.L, F.colors, ctx);
    // the details a face and a shirt need at this size, drawn as single art pixels
    const J = F.J, g = ctx;
    const px = (x, y, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    if (facing === 'down') {
      px(J.head.x - 1, J.head.y + 0.3, '#2a2018'); px(J.head.x + 0.6, J.head.y + 0.3, '#2a2018');
      px(J.head.x, J.head.y + 1.5, dark(pal.skin, 0.35));
      px(J.neck.x - 1, J.neck.y + 0.6, light(pal.shirt, 0.25)); px(J.neck.x, J.neck.y + 0.6, light(pal.shirt, 0.25));
    } else if (F.sideView) {
      const e = facing === 'right' ? J.head.x + 1.1 : J.head.x - 1.1;
      px(e, J.head.y + 0.3, '#2a2018');
      px(J.head.x + (facing === 'right' ? 1.9 : -1.9), J.head.y + 1.2, dark(pal.skin, 0.25));
    }
    if (!J.flat) {
      g.fillStyle = dark(pal.pants, 0.12);
      g.fillRect(Math.round(J.hip.x - 2), Math.round(J.hip.y - 0.6), 4, 1);
    }
    if (item && window.Props && window.Props.paintHand) window.Props.paintHand(g, item, J.armR.h.x, J.armR.h.y);
    return F;
  }

  // ---- frame cache: a 16x22 canvas per distinct frame, drawn once ----
  const cache = new Map();
  function frame(pose, facing, palId, item, phase, blendFrom, blendT) {
    const cyc = (POSES[pose] || POSES.idle).length > 0 && ['idle', 'walk', 'run', 'sitIdle', 'eat', 'drink', 'phone', 'type', 'cook', 'chop', 'kick', 'throw', 'gesture', 'stretch', 'hurt', 'wave', 'swim', 'swimIdle'].indexOf(pose) >= 0;
    const step = cyc ? Math.round(phase * 8) % 8 : 0;
    const bt = blendFrom ? Math.round(blendT * 5) : -1;
    const key = pose + '|' + facing + '|' + palId + '|' + (item || '') + '|' + step + '|' + bt;
    let c = cache.get(key);
    if (c) return c;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const P = flatPose(pose, step / 8);
    if (blendFrom) {
      const A = blendFrom, B = flatPose(pose, step / 8);
      const k = blendT;
      const M = {};
      for (const f of FIELDS) M[f] = A[f] + (B[f] - A[f]) * k;
      M.flat = B.flat;
      render(M, facing, PAL[palId], item, ctx);
    } else render(P, facing, PAL[palId], item, ctx);
    if (cache.size > 900) cache.clear();
    cache.set(key, cv);
    return cv;
  }
  const FIELDS = ['lean', 'drop', 'headDx', 'shW', 'armL0', 'armL1', 'armR0', 'armR1', 'legL0', 'legL1', 'legR0', 'legR1'];
  function flatPose(pose, t) {
    const f = POSES[pose] || POSES.idle;
    const p = f(t) || {};
    const A = (a) => [a && a[0] || 0, a && a[1] || 0];
    const L = A(p.armL), R = A(p.armR), LL = A(p.legL), RR = A(p.legR);
    return {
      lean: p.lean || 0, drop: p.drop || 0, headDx: p.headDx || 0, shW: p.shW || 1.8,
      armL0: L[0], armL1: L[1], armR0: R[0], armR1: R[1],
      legL0: LL[0], legL1: LL[1], legR0: RR[0], legR1: RR[1], flat: !!p.flat,
    };
  }
  const PAL = [{ skin: SKIN[2], hair: HAIR[0], shirt: SHIRT[0], pants: PANTS[0], shoe: '#2f2a25' }];  // one entry per look
  const PALM = new Map();
  function paletteOf(name) { if (!PALM.has(name)) PALM.set(name, paletteFor(name, name)); return PALM.get(name); }

  function paletteFor(name, id) {
    const k = hashOf(id || name || 'x');
    const pal = { skin: SKIN[k % SKIN.length], hair: HAIR[(k >>> 3) % HAIR.length], shirt: SHIRT[(k >>> 5) % SHIRT.length], pants: PANTS[(k >>> 7) % PANTS.length], shoe: '#2f2a25' };
    PAL.push(pal);
    return PAL.length - 1;
  }

  // ---- actors on the page ----
  const LIVE = [];
  const ACT = new WeakMap();
  function make(p, isMe) {
    const el = document.createElement('div');
    el.className = 'wlk amb room a2' + (isMe ? ' me' : '');
    if (p && p.id) el.dataset.rid = p.id;
    // the city's own code still looks for a .spr on the element and sets a background-position on it;
    // it draws nothing, and the rig's canvas sits beside it, so those calls stay harmless
    const ph = document.createElement('span'); ph.className = 'spr'; el.append(ph);
    const cv = document.createElement('canvas');
    cv.className = 'a2cv'; cv.width = W * ART; cv.height = H * ART;
    el.append(cv);
    if (!isMe && p && p.name) {
      const nm = document.createElement('span');
      nm.className = 'wnm amb';
      nm.innerHTML = '<span class="nmx">' + esc(p.name) + '</span><span class="tag">' + esc(p.job || '') + '</span>';
      el.append(nm);
    }
    const bub = document.createElement('span'); bub.className = 'rbub'; bub.hidden = true; el.append(bub);
    const st = {
      el: el, cv: cv, ctx: cv.getContext('2d'), pal: paletteFor(p && p.name, p && p.id),
      facing: 'down', pose: 'idle', until: 0, item: null, phase: 0,
      x: null, y: null, t: 0, speed: 0, last: null, from: null, blend: 1, dirty: true,
    };
    st.ctx.imageSmoothingEnabled = false;
    ACT.set(el, st); LIVE.push(st);
    draw(st);
    return el;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function draw(st) {
    const f = frame(st.pose, st.facing, st.pal, st.item, st.phase, st.blend < 1 ? st.from : null, st.blend);
    st.ctx.clearRect(0, 0, st.cv.width, st.cv.height);
    st.ctx.drawImage(f, 0, 0, W * ART, H * ART);
  }

  function setPose(el, name, opts) {
    const st = ACT.get(el); if (!st) return;
    opts = opts || {};
    if (opts.dir) st.facing = opts.dir;
    if (name && name !== st.pose) {
      st.from = flatPose(st.pose, st.phase);
      st.blend = 0;
      st.pose = POSES[name] ? name : (POSES[ALIAS[name]] ? ALIAS[name] : 'idle');
      st.phase = 0;
    }
    if (opts.ms) { st.until = performance.now() + opts.ms; st.dur = opts.ms; }
    if (opts.item !== undefined) st.item = opts.item;
  }

  let CITY = null;
  function sit(el, on) {
    const st = ACT.get(el); if (!st) return;
    const was = !!st.sit; st.sit = !!on;
    if (was !== st.sit) setPose(el, st.sit ? 'sitDown' : 'getUp', { ms: 320 });
  }

  function tick(now) {
    if (window.Props && window.Props.step) window.Props.step(now);
    const dt = Math.min(0.1, Math.max(0.001, (now - (tick.last || now - 16)) / 1000));
    tick.last = now;
    for (let i = LIVE.length - 1; i >= 0; i--) {
      const st = LIVE[i];
      if (!st.el.isConnected) { LIVE.splice(i, 1); continue; }
      const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(st.el.style.transform || '');
      let moved = 0;
      if (m) {
        const x = +m[1], y = +m[2];
        if (st.x !== null) moved = Math.hypot(x - st.x, y - st.y);
        st.x = x; st.y = y;
      }
      st.speed = st.speed * 0.7 + (moved / dt) * 0.3;
      if (moved > 0.25) {
        const dx = +m[1] - (st.px === null ? +m[1] : st.px), dy = +m[2] - (st.py === null ? +m[2] : st.py);
        if (Math.abs(dx) > Math.abs(dy)) st.facing = dx < 0 ? 'left' : 'right';
        else st.facing = dy < 0 ? 'up' : 'down';
      }
      st.px = m ? +m[1] : st.px; st.py = m ? +m[2] : st.py;
      // an explicit pose (sit, drink, kick…) runs for as long as it was asked to; walking always wins
      const timed = st.until > now;
      let want;
      if (!timed) {
        if (st.speed > 40) want = st.speed > 300 ? 'run' : 'walk';
        else want = st.sit ? 'sitIdle' : 'idle';
      } else want = st.pose;
      // wet beats everything but a pose the city asked for on purpose: a man in the sea is swimming,
      // whether he is moving or treading water
      if (!timed && st.x !== null && window.ART_WATER && window.ART_WATER(st.x, st.y)) {
        want = st.speed > 30 ? 'swim' : 'swimIdle';
      }
      if (want !== st.pose && !(timed && want === st.pose)) {
        st.from = flatPose(st.pose, st.phase); st.blend = 0; st.pose = want; st.phase = 0;
      }
      if (st.blend < 1) st.blend = Math.min(1, st.blend + dt / 0.20);
      // a transition pose (sitting down, getting up, bending for something) plays once, in real time,
      // so the body is fully down or fully up when the pose is over instead of a third of the way
      if (st.dur && (st.pose === 'sitDown' || st.pose === 'getUp' || st.pose === 'pickup')) {
        st.phase = Math.max(0, Math.min(1, 1 - (st.until - now) / st.dur));
      } else if (st.pose === 'walk' || st.pose === 'run') {
        st.phase = (st.phase + moved / (st.pose === 'run' ? 44 : 58)) % 1;
        const stepIx = Math.floor(st.phase * 2) % 2;
        if (stepIx !== st.stepIx && moved > 0.4) {
          st.stepIx = stepIx;
          const r = st.el.getBoundingClientRect();
          const vx = (r.left + r.width / 2) / (window.innerWidth || 1);
          if (vx > 0.08 && vx < 0.92 && window.Props && window.Props.sfx) {
            window.Props.sfx('step', { volume: st.pose === 'run' ? 0.05 : 0.03 });
          }
        }
      }
      else if (st.pose === 'swim' || st.pose === 'swimIdle') st.phase = (st.phase + moved / 90 + dt * 0.45) % 1;
      else st.phase = (st.phase + dt * 0.55) % 1;
      draw(st);
    }
  }

  window.Actors = {
    ART: ART, W: W, H: H,
    make: make, pose: setPose, tick: tick,
    carry: function (el, itemId) { const st = ACT.get(el); if (st) { st.item = itemId || null; draw(st); } },
    face: function (el, d) { const st = ACT.get(el); if (st) { st.facing = d; draw(st); } },
    sit: sit,
    // bend down, take what is on the floor, come back up with it in the hand
    pickUp: function (el, itemId, ms) {
      const st = ACT.get(el); if (!st) return;
      setPose(el, 'pickup', { ms: ms || 420 });
      setTimeout(function () { if (ACT.get(el)) { ACT.get(el).item = itemId || null; setPose(el, 'carryFront', { ms: 260 }); } }, ms || 420);
    },
    dirOf: function (el) { const st = ACT.get(el); return st ? st.facing : 'down'; },
    stateOf: function (el) { return ACT.get(el); },
    poses: Object.keys(POSES),
    // one frame of any pose without building an element: for sheets, previews and tests
    preview: function (pose, facing, name, item, phase) {
      // a copy, so the same frame can be shown in several places without moving one canvas around
      const src = frame(pose, facing, paletteOf(name || 'x'), item, phase == null ? 0.5 : phase);
      const cv = document.createElement('canvas');
      cv.width = src.width; cv.height = src.height;
      const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false;
      cx.drawImage(src, 0, 0);
      return cv;
    },
    frame: frame, W2: 0,

    // the vocabulary the city is allowed to ask for, in its own words
    POSES: ['stand', 'walk', 'run', 'turn', 'sit', 'getup', 'reach', 'carry', 'put',
      'eat', 'drink', 'phone', 'type', 'cook', 'stir', 'chop', 'kick', 'sleep', 'wake', 'open', 'knock'],

    // room-client hands its old implementations over once at boot; the rig answers for itself now, so
    // the handover is accepted and ignored rather than letting the old sprite layer back in
    use: function () { return true; },

    // what the city tells the rig about itself, and the one place a pose it asked for is translated
    city: function (h) {
      CITY = h || {};
      start();
    },
    cityPose: function (el, kind, d) {
      if (!el) return null;
      if (kind === 'sit') { sit(el, true); return null; }
      if (kind === 'stand') { sit(el, false); return null; }
      if (kind === 'prop') {
        const item = (d && d.prop === 'paper') ? 'ورقة' : 'قهوة';
        const st = ACT.get(el);
        if (st) { st.item = item; setPose(el, 'carrySide', { ms: (d && d.ms) || 6000 }); }
        return null;
      }
      if (kind === 'walk' || kind === 'run' || kind === 'idle') { setPose(el, kind, d || {}); return null; }
      return null;
    },
    start: start,
  };

  // one frame loop for the whole animation layer. The city never calls Actors.tick, so the rig drives
  // itself; Props.step rides along on the same clock.
  let LOOP = 0;
  function start() {
    if (LOOP) return;
    const beat = function () { tick(performance.now()); LOOP = requestAnimationFrame(beat); };
    LOOP = requestAnimationFrame(beat);
  }

  // ---- the character system ------------------------------------------------------------------
  // chars.js draws the people and chars.css puts the body in the same 96px box the sprites use. Both
  // are loaded from here, so the character work stays in three files - actors.js, chars.js, chars.css -
  // and index.html and room-client.js never have to change. This script is a plain parser-inserted
  // <script>, so a document.write here runs before the next script in the page: room-client always
  // finds the bodies already defined.
  (function () {
    if (window.CHARS || document.getElementById('charsjs')) return;
    var v = 'chars1';
    try {
      if (!document.getElementById('charscss')) {
        var l = document.createElement('link');
        l.id = 'charscss'; l.rel = 'stylesheet'; l.href = '/chars.css?v=' + v;
        document.head.appendChild(l);
      }
      if (document.readyState === 'loading') {
        document.write('<scr' + 'ipt id="charsjs" src="/chars.js?v=' + v + '"></scr' + 'ipt>');
      } else {
        var s = document.createElement('script');
        s.id = 'charsjs'; s.src = '/chars.js?v=' + v;
        document.head.appendChild(s);
      }
    } catch (e) {}
  })();
})();
