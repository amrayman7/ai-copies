// vehicles.js — the vehicles layer: two cars, an ambulance, and the metro train on the viaduct.
// One art pixel is 6 world px, the same grid pixel.js and actors.js draw on, and every vehicle is
// rasterised here at that grid and outlined in the same dark brown, so it belongs to the street.
//
// The city owns the player, the walls and the people. This file owns the vehicles and answers seven
// things for it: city(), list(), near(), act(), tick(), hit(), train() — and driving(), which the
// loop asks before it lets the joystick walk the player. Nothing here touches the room's own files.
(function () {
  'use strict';
  const ART = 6;                       // world px per art px
  const TAU = Math.PI * 2;

  // ---- the palette the street is drawn with (pixel.js C, actors.js SHIRT) ----
  const OUT = '#33241a';
  const PAINT = {
    red: { body: '#c0503f', lit: '#d4664f', dark: '#8e3527', roof: '#b54837' },
    yellow: { body: '#e0b64a', lit: '#f0cd6c', dark: '#b08a2c', roof: '#d4a93e' },
    white: { body: '#eef1ee', lit: '#fbfdfb', dark: '#c3ccc9', roof: '#e6ebe8' },
    teal: { body: '#6f8796', lit: '#8aa8bb', dark: '#4f6c82', roof: '#5f7684' },
  };
  const C = {
    glass: '#8fc4d9', glassL: '#c9e8f2', glassD: '#5f8494',
    tyre: '#2f3336', hub: '#8f9694',
    head: '#f6f0d8', tail: '#b8402f', amber: '#e0793f',
    trim: '#3b3f3e', chrome: '#c9ced2',
    lightR: '#d8453a', lightB: '#3f6fc0',
    stripe: '#c0503f', cross: '#c0503f',
  };

  // ---- a raster layer, shaded and outlined exactly like the rest of the art ----
  const hex = (h) => {
    if (h[0] === '#') return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(h);
    return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
  };
  const h2 = (v) => { const s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; };
  const mix = (c, t, k) => { const a = hex(c), b = hex(t); return '#' + h2(a[0] + (b[0] - a[0]) * k) + h2(a[1] + (b[1] - a[1]) * k) + h2(a[2] + (b[2] - a[2]) * k); };
  const dark = (c, k) => mix(c, '#000000', k);
  const light = (c, k) => mix(c, '#ffffff', k);

  function Lay(w, h) { this.w = w; this.h = h; this.a = new Uint8Array(w * h); }
  Lay.prototype.at = function (x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? 0 : this.a[y * this.w + x]; };
  Lay.prototype.put = function (x, y, id) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y * this.w + x] = id; };

  // shade + outline: light from the upper left, a dark edge wherever the shape ends
  function compose(lay, colors, ctx) {
    const w = lay.w, h = lay.h, img = ctx.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, id = lay.a[i], o = i * 4;
      if (!id) {
        const near = lay.at(x - 1, y) || lay.at(x + 1, y) || lay.at(x, y - 1) || lay.at(x, y + 1);
        if (!near) continue;
        const c = hex(dark(colors[near] || OUT, 0.5)); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; continue;
      }
      let col = colors[id] || '#c04040';
      const up = lay.at(x, y - 1), dn = lay.at(x, y + 1), lf = lay.at(x - 1, y), rt = lay.at(x + 1, y);
      if (!dn || !rt) col = dark(col, 0.12); else if (!up || !lf) col = light(col, 0.10);
      const c = hex(col); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---- one road vehicle, drawn in the street's own view -----------------------------------------
  // The street is drawn in three-quarter view: the shops show their fronts, the parked cars show their
  // grilles, the people show their faces. A car seen from straight above would read as a rug laid on
  // the asphalt, so a vehicle is drawn the way the parked ones are: side on when it is travelling along
  // the street, and nose or tail toward you when it is coming at you or going away.
  const BOXW = 26, BOXH = 18;           // art px the sprite box is drawn in, the car's wheels on the last row
  const ID = { body: 1, bodyL: 2, bodyD: 3, glass: 4, roof: 5, tyre: 6, hub: 7, head: 8, tail: 9, trim: 10, lightR: 11, lightB: 12, stripe: 13, cross: 14, white: 15 };

  // a filled rectangle in the car's own art coordinates: x runs left to right, y up from the ground
  // line, and `dir` flips the whole drawing for a car pointing the other way
  function rect(lay, x0, y0, x1, y1, id, dir) {
    if (dir < 0) { const t = x0; x0 = -x1; x1 = -t; }
    const ax0 = Math.round(BOXW / 2 + Math.min(x0, x1)), ax1 = Math.round(BOXW / 2 + Math.max(x0, x1));
    const ay0 = Math.round(BOXH + Math.min(y0, y1)), ay1 = Math.round(BOXH + Math.max(y0, y1));
    for (let y = ay0; y < ay1; y++) for (let x = ax0; x < ax1; x++) lay.put(x, y, id);
  }
  // a rectangle with its corners knocked off, so a car does not read as a crate
  function roundRect(lay, x0, y0, x1, y1, id, dir, r) {
    const R = r || 1;
    for (let y = Math.min(y0, y1); y < Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x < Math.max(x0, x1); x++) {
      const cx = Math.min(x - Math.min(x0, x1), Math.max(x0, x1) - 1 - x);
      const cy = Math.min(y - Math.min(y0, y1), Math.max(y0, y1) - 1 - y);
      if (cx < R && cy < R && (R - cx) + (R - cy) > R + 0.6) continue;
      rect(lay, x, y, x + 1, y + 1, id, dir);
    }
  }

  // which way the car is facing, as one of the four views the street is drawn in
  function viewOf(ang) {
    const c = Math.cos(ang), s2 = Math.sin(ang);
    if (Math.abs(c) >= Math.abs(s2)) return c >= 0 ? 'e' : 'w';
    return s2 >= 0 ? 's' : 'n';
  }

  function paintSide(lay, spec, dir) {
    const h = Math.round(spec.len / 2);              // half the length, in art px
    // the body, then the wheels under its skirt, then the cabin standing on it
    roundRect(lay, -h, -7, h, -1, ID.body, dir, 1);
    rect(lay, -h + 2, -3, -h + 7, 0, ID.tyre, dir);
    rect(lay, h - 7, -3, h - 2, 0, ID.tyre, dir);
    rect(lay, -h + 3, -2, -h + 6, -1, ID.hub, dir);
    rect(lay, h - 6, -2, h - 3, -1, ID.hub, dir);
    roundRect(lay, -h + 3, -10, h - 5, -7, ID.roof, dir, 1);
    // the two side windows, and the windscreen raked at the front of the cabin
    rect(lay, -h + 4, -9, -1, -7, ID.glass, dir);
    rect(lay, 0, -9, h - 7, -7, ID.glass, dir);
    rect(lay, h - 6, -9, h - 4, -6, ID.glass, dir);
    // a door line and a handle: the two marks that make a side view read as a car
    rect(lay, -1, -7, 0, -2, ID.bodyD, dir);
    rect(lay, 1, -7, 3, -6, ID.bodyD, dir);
    // the lamps at each end, and the bumpers under them
    rect(lay, h - 2, -6, h, -4, ID.head, dir);
    rect(lay, -h, -6, -h + 2, -4, ID.tail, dir);
    rect(lay, h - 1, -3, h, -2, ID.trim, dir);
    rect(lay, -h, -3, -h + 1, -2, ID.trim, dir);
    if (spec.stripe) rect(lay, -h + 2, -6, h - 3, -5, ID.stripe, dir);
    if (spec.cross) { rect(lay, -2, -9, 1, -7, ID.cross, dir); rect(lay, -3, -8, 2, -7, ID.cross, dir); }
    if (spec.boxy) roundRect(lay, -h + 1, -10, h - 2, -6, ID.roof, dir, 0);
  }

  function paintFront(lay, spec, rear) {
    const h = Math.round(spec.wid / 2);              // half the width, in art px
    // wheels at the corners, poking out past the body
    rect(lay, -h - 1, -3, -h + 1, 0, ID.tyre, 1);
    rect(lay, h - 1, -3, h + 1, 0, ID.tyre, 1);
    roundRect(lay, -h, -8, h, -1, rear ? ID.bodyD : ID.body, 1, 1);
    // the cabin above it, and the window in the cabin
    roundRect(lay, -h + 1, -11, h - 1, -7, ID.roof, 1, 1);
    rect(lay, -h + 2, -11, h - 2, -9, ID.glass, 1);
    if (rear) {
      rect(lay, -h + 2, -9, h - 2, -8, ID.glass, 1);
      rect(lay, -h + 2, -6, -h + 4, -4, ID.tail, 1);
      rect(lay, h - 4, -6, h - 2, -4, ID.tail, 1);
      rect(lay, -h, -3, h, -2, ID.trim, 1);
      rect(lay, -3, -5, 3, -4, ID.hub, 1);
    } else {
      rect(lay, -h + 1, -7, h - 1, -4, ID.bodyL, 1);
      rect(lay, -h + 2, -4, -h + 5, -2, ID.head, 1);
      rect(lay, h - 5, -4, h - 2, -2, ID.head, 1);
      rect(lay, -h + 2, -4, h - 2, -3, ID.trim, 1);
      rect(lay, -2, -4, 2, -3, ID.hub, 1);
      rect(lay, -h, -2, h, -1, ID.trim, 1);
    }
    if (spec.stripe) { rect(lay, -h, -6, -h + 2, -3, ID.stripe, 1); rect(lay, h - 2, -6, h, -3, ID.stripe, 1); }
    if (spec.cross) { rect(lay, -3, -11, 3, -10, ID.cross, 1); rect(lay, -1, -12, 1, -9, ID.cross, 1); }
  }

  function vehicleLayer(spec, view) {
    const lay = new Lay(BOXW, BOXH);
    if (view === 'e') paintSide(lay, spec, 1);
    else if (view === 'w') paintSide(lay, spec, -1);
    else paintFront(lay, spec, view === 'n');
    return lay;
  }

  // the flashing bar on the ambulance's roof, seen from the side and from the front
  function lightBar(spec, lay, view, frame) {
    if (!spec.siren) return;
    const red = (view === 'n') ? (frame === 0) : (frame === 0);
    const idA = red ? ID.lightR : ID.lightB, idB = red ? ID.lightB : ID.lightR;
    if (view === 's' || view === 'n') {
      rect(lay, -4, -13, 0, -11, idA, 1);
      rect(lay, 0, -13, 4, -11, idB, 1);
    } else {
      rect(lay, -3, -12, 0, -10, idA, 1);
      rect(lay, 0, -12, 3, -10, idB, 1);
    }
  }

  const colorsFor = (spec) => {
    const p = PAINT[spec.paint] || PAINT.red;
    const o = {};
    o[ID.body] = p.body; o[ID.bodyL] = p.lit; o[ID.bodyD] = p.dark; o[ID.roof] = p.roof;
    o[ID.glass] = C.glass; o[ID.tyre] = C.tyre; o[ID.hub] = C.hub;
    o[ID.head] = C.head; o[ID.tail] = C.tail; o[ID.trim] = C.trim;
    o[ID.lightR] = C.lightR; o[ID.lightB] = C.lightB;
    o[ID.stripe] = C.stripe; o[ID.cross] = C.cross; o[ID.white] = '#f7f2e8';
    return o;
  };

  // ---- the sprite cache: one canvas per vehicle paint, view and light frame ----------------------
  const SPR = new Map();

  function sprite(spec, view, frame) {
    const key = spec.id + '|' + view + '|' + (spec.siren ? frame : 0);
    let cv = SPR.get(key);
    if (cv) return cv;
    const lay = vehicleLayer(spec, view);
    lightBar(spec, lay, view, frame);
    cv = document.createElement('canvas');
    cv.width = BOXW; cv.height = BOXH;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    compose(lay, colorsFor(spec), g);
    SPR.set(key, cv);
    return cv;
  }

  // ---- the vehicles that stand in the street ----------------------------------------------------
  // Where each one starts, and what it is. A car is 21 art px long — the same as the parked cars the
  // street is already drawn with — so a car you can drive sits in the bay like the ones that cannot.
  const SPECS = {
    'car-a': { id: 'car-a', kind: 'car', paint: 'red', len: 22, wid: 12, x: 1180, y: 1475, ang: 0 },
    'car-b': { id: 'car-b', kind: 'car', paint: 'yellow', len: 22, wid: 12, x: 2620, y: 950, ang: -Math.PI / 2 },
    'amb': { id: 'amb', kind: 'ambulance', paint: 'white', len: 24, wid: 12, x: 2620, y: 300, ang: -Math.PI / 2, boxy: true, stripe: true, cross: true, siren: true },
  };
  const VEH = new Map();                // id -> live vehicle state
  let LAYER = null;                     // the div the city gave us to draw into
  let CITY = null;
  // The stage is not ready when this file loads. app.js builds the map's layers on its own boot, and that
  // can run after this script, so the div handed over at city() time can still be null. Resolving it once
  // at handover put every car on the body: they drove around behind the street, at raw map coordinates,
  // where nobody could see them. So the stage is asked for again the first time something is drawn, and
  // anything already built onto the body moves onto it.
  function stage() {
    if (LAYER && LAYER !== document.body && LAYER.isConnected) return LAYER;
    const l = CITY && CITY.layer;
    let el = typeof l === 'function' ? l() : l;
    if (!el) el = document.querySelector('.layer.actors');
    if (el && el !== LAYER) {
      LAYER = el;
      for (const v of VEH.values()) if (v.el && v.el.parentNode !== LAYER) LAYER.append(v.el);
      for (const t of TR.els) if (t && t.parentNode !== LAYER) LAYER.append(t);
    }
    return LAYER || document.body;
  }
  let DRIVE = null;                     // the vehicle the player is sitting in, or null
  let IGNORE = null;                    // the vehicle a test should not count (getting out of it)
  const ART_TAG = 'data-rvh';

  for (const k of Object.keys(SPECS)) {
    const s = SPECS[k];
    VEH.set(k, { spec: s, x: s.x, y: s.y, home: { x: s.x, y: s.y, ang: s.ang }, ang: s.ang, speed: 0, el: null, cv: null, bucket: -1, frame: 0, bumpAt: 0 });
  }

  const SIZE_W = BOXW * ART, SIZE_H = BOXH * ART;   // 144 x 108 world px of sprite box
  // the sprite's last row is the car's wheels, and those stand on the ground a little in front of the
  // footprint's centre: the same idea as a person's feet being the bottom row of their sprite
  const GROUND = 30;

  function elFor(v) {
    if (v.el && v.el.isConnected) return v.el;
    const d = document.createElement('div');
    d.className = 'rvh';
    d.setAttribute(ART_TAG, v.spec.id);
    const cv = document.createElement('canvas');
    cv.className = 'rvcv';
    cv.width = BOXW; cv.height = BOXH;
    cv.style.cssText = 'display:block;width:' + SIZE_W + 'px;height:' + SIZE_H + 'px;image-rendering:pixelated';
    d.append(cv);
    stage().append(d);
    v.el = d; v.cv = cv; v.bucket = -1;
    return d;
  }

  // the car's centre on the map, drawn at its own feet so the depth sort reads like everyone else's
  function placeEl(v) {
    const d = elFor(v);
    d.style.transform = 'translate3d(' + Math.round(v.x - SIZE_W / 2) + 'px,' + Math.round(v.y + GROUND - SIZE_H) + 'px,0)';
    // a car sorts by where its wheels touch, the same line the city sorts people on, so a walker in
    // front of a car is drawn in front of it and one behind it is drawn behind
    d.style.zIndex = String(Math.round(v.y + GROUND) + 4000);
  }

  function paint(v) {
    const view = viewOf(v.ang);
    if (view === v.bucket && v.cv && v.cv.__frame === v.frame) return;
    const cv = v.cv || elFor(v).querySelector('canvas');
    const src = sprite(v.spec, view, v.frame);
    const g = cv.getContext('2d');
    g.clearRect(0, 0, BOXW, BOXH);
    g.imageSmoothingEnabled = false;
    g.drawImage(src, 0, 0);
    cv.__frame = v.frame;
    v.bucket = view;
  }

  // ---- how a vehicle answers the world -----------------------------------------------------------
  // Half the sprite is bodywork, not footprint: a car's collision box is narrower than its picture so
  // it can pass a doorway and sit in a parking bay without the picture clipping the kerb.
  // The city's own hits() already carries the player's 15px radius, so a sample point is really a 15px
  // disc. The footprint is therefore drawn in a little from the paint: a car that stops 10px short of a
  // wall reads as careful driving, one that overlaps it reads as broken.
  // The street's driving lane is 74px of clear asphalt between the two rows of parked cars, so a car's
  // collision is narrower than its paint: with the city's 15px radius on every sample that is 62px of
  // car, which threads the lane. Half a bumper clipping a parked car reads as tight parking; a car that
  // cannot pass the parked row at all reads as broken.
  const halfLen = (v) => v.spec.len * ART / 2 - 16;
  const halfWid = (v) => v.spec.wid * ART / 2 - 20;

  function cornersOf(v, ang, x, y, inset) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const L = halfLen(v) - (inset || 0), Wd = halfWid(v) - (inset || 0) * 0.6;
    const out = [];
    for (const [u, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      out.push([x + ca * u * L - sa * w * Wd, y + sa * u * L + ca * w * Wd]);
    }
    return out;
  }

  let DBG = null;
  function blocked(v, x, y, ang) {
    if (!CITY || !CITY.hits) return false;
    for (const [px, py] of cornersOf(v, ang, x, y)) {
      if (CITY.hits(px, py)) { DBG = { at: [Math.round(px), Math.round(py)], ignore: IGNORE, self: hit(px, py, 15) }; return true; }
    }
    return false;
  }

  function inBounds(x, y) {
    const b = (CITY && CITY.bounds && CITY.bounds()) || null;
    if (!b) return true;
    return x > b.x0 + 20 && x < b.x1 - 20 && y > b.y0 + 20 && y < b.y1 - 20;
  }

  // ---- driving -----------------------------------------------------------------------------------
  // A car does not strafe. The stick says where the driver wants to go; the nose turns toward it at a
  // rate that falls off with speed, and the car goes where the nose points. That is what makes it read
  // as a car and not as a player with a faster walk.
  const MAX = { car: 470, ambulance: 430 };
  const ACC = { car: 700, ambulance: 560 };
  const DEC = 900, TURN = 3.1, MIN_SPEED_TO_TURN = 12;

  function stepDrive(dt, p) {
    const v = VEH.get(DRIVE);
    if (!v) { DRIVE = null; return null; }
    const mag = Math.min(1, Math.hypot(p.jx || 0, p.jy || 0));
    const max = MAX[v.spec.kind] || 470;
    if (mag > 0.16) {
      const want = Math.atan2(p.jy, p.jx);
      let d = want - v.ang;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      const rate = TURN * (1.25 - 0.55 * Math.min(1, Math.abs(v.speed) / max));
      const step = Math.max(-rate * dt, Math.min(rate * dt, d));
      v.ang += step;
      v.speed += (max * mag - v.speed) * Math.min(1, (ACC[v.spec.kind] || 700) / max * dt);
    } else {
      v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), DEC * dt);
      if (Math.abs(v.speed) < 2) v.speed = 0;
    }
    if (v.speed > max) v.speed = max;
    const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
    const dx = ca * v.speed * dt, dy = sa * v.speed * dt;
    const x0 = v.x, y0 = v.y;
    let nx = v.x + dx, ny = v.y + dy, moved = true;
    // the city's collision now knows about cars, and this car must not be in its own way
    IGNORE = v.spec.id;
    // a wall stops the car. It does not stop it dead: sliding along the wall it hit is what a driver
    // expects, and it is the difference between a bump and being stuck against a kerb forever
    if (blocked(v, nx, ny, v.ang) || !inBounds(nx, ny)) {
      if (!blocked(v, v.x + dx, v.y, v.ang) && inBounds(v.x + dx, v.y)) { nx = v.x + dx; ny = v.y; }
      else if (!blocked(v, v.x, v.y + dy, v.ang) && inBounds(v.x, v.y + dy)) { nx = v.x; ny = v.y + dy; }
      else { nx = v.x; ny = v.y; moved = false; }
    }
    IGNORE = null;
    v.x = nx; v.y = ny;
    if (!moved && Math.abs(v.speed) > 120) v.speed *= 0.35;
    if (moved && Math.abs(v.speed) > 40 && CITY && CITY.nudge) {
      CITY.nudge(v.x, v.y, Math.max(halfLen(v), halfWid(v)) + 22, ca * v.speed, sa * v.speed);
    }
    if (Math.abs(v.speed) > 20 && Math.abs(v.speed - (v.lastSfx || 0)) > 60 && CITY && CITY.sfxAt) {
      v.lastSfx = v.speed;
      CITY.sfxAt('car', v.x, v.y, { volume: 0.05 });
    }
    v.frame = Math.floor(performance.now() / 220) % 2;
    placeEl(v); paint(v);
    return { x: v.x, y: v.y, moved: Math.hypot(v.x - x0, v.y - y0) };
  }

  // ---- getting in, getting out ---------------------------------------------------------------
  function showPlayer(on) {
    const el = CITY && CITY.playerEl ? CITY.playerEl() : null;
    if (!el) return;
    el.style.opacity = on ? '' : '0';
  }

  function say(text, ms) { if (CITY && CITY.bubble) CITY.bubble(text, ms || 3200); }

  function mount(id) {
    const v = VEH.get(id);
    if (!v || DRIVE) return null;
    DRIVE = id;
    v.speed = 0;
    showPlayer(false);
    say('ركبت العربية. حرّك العصاية عشان تسوق.', 3000);
    if (CITY && CITY.sfxAt) CITY.sfxAt('door', v.x, v.y, { volume: 0.2 });
    return null;
  }

  // the first spot beside the car that a person can actually stand on
  function dismountSpot(v) {
    IGNORE = v.spec.id;
    const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
    const spots = [];
    for (let i = 0; i < 10; i++) {
      const a = v.ang + Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55;
      spots.push([v.x + Math.cos(a) * 72, v.y + Math.sin(a) * 72]);
    }
    spots.push([v.x - ca * 90, v.y - sa * 90]);
    let out = null;
    for (const [x, y] of spots) {
      if (!CITY || !CITY.hits || (!CITY.hits(x, y) && inBounds(x, y))) { out = { x: Math.round(x), y: Math.round(y) }; break; }
    }
    IGNORE = null;
    return out || { x: Math.round(v.x), y: Math.round(v.y) };
  }

  function dismount() {
    const v = VEH.get(DRIVE);
    if (!v) return null;
    const spot = dismountSpot(v);
    DRIVE = null;
    v.speed = 0;
    showPlayer(true);
    say('نزلت.', 1800);
    if (CITY && CITY.sfxAt) CITY.sfxAt('door', v.x, v.y, { volume: 0.2 });
    return spot;
  }

  // how far he is from the car he is standing at, measured to the paint and not to the middle of it.
  // A car is 132px long: measuring to its centre would tell a player leaning on its door that he is
  // nowhere near it, and the act button would offer him the shop behind it instead
  function edgeDist(v, x, y) {
    const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
    const dx = x - v.x, dy = y - v.y;
    const u = Math.abs(dx * ca + dy * sa), w = Math.abs(-dx * sa + dy * ca);
    const ou = Math.max(0, u - v.spec.len * ART / 2), ow = Math.max(0, w - v.spec.wid * ART / 2);
    return Math.hypot(ou, ow);
  }

  function nearestVehicle(x, y, maxD) {
    let best = null, bd = maxD || 64;
    for (const v of VEH.values()) {
      const d = edgeDist(v, x, y);
      if (d < bd) { bd = d; best = v; }
    }
    return best ? { v: best, d: Math.round(bd) } : null;
  }

  // what the act button should offer right here, in the city's own words
  function near(x, y) {
    if (DRIVE) { const v = VEH.get(DRIVE); return v ? { id: v.spec.id, action: 'out', label: 'انزل', kind: 'vehicle', d: 0 } : null; }
    if (TRAIN_ON) { const tr = trainNear(x, y); if (tr) return tr; }
    const hitV = nearestVehicle(x, y);
    if (hitV) return { id: hitV.v.spec.id, action: 'drive', label: 'اسوق', kind: 'vehicle', d: hitV.d };
    return null;
  }

  function act(id) {
    if (!id) return null;
    if (id === 'train' && TRAIN_ON) return trainAct();
    if (DRIVE) return dismount();
    return mount(id);
  }

  // ---- the metro: a line up high, three platforms, and a train that keeps a schedule -------------
  // The viaduct is drawn by the map (x 2456..2512); the train is drawn here, 78 wide, so it overhangs
  // its deck a little the way a train overhangs a bridge. It stops at each platform, opens, waits, and
  // carries the player on to the next one.
  const TRAIN_ON = true;
  const TR = {
    x: 2484, w: 48, len: 156, gap: 10, cars: 3,
    speed: 180, dwell: 4500, pause: 3000,
    top: -940, bottom: 1900,
    y: -940, sched: null, riding: false, els: [], bucket: -1,
  };
  const trainStops = () => (window.ART_STATIONS || []).slice().sort((a, b) => a.y - b.y);

  function trainSchedule() {
    if (TR.sched) return TR.sched;
    const stopsY = trainStops().map((s) => s.y);
    // A shuttle, not a conveyor. The line used to run top to bottom and start again at the top, so a
    // player who stayed aboard past the last station was thrown the whole length of the city when the
    // schedule wrapped, with the camera following him. Now the train runs down to the end of the line and
    // comes back up, and every station is served in both directions.
    const runs = [
      { dir: 1, ys: [TR.top, ...stopsY, TR.bottom] },
      { dir: -1, ys: [TR.bottom, ...stopsY.slice().reverse(), TR.top] },
    ];
    const segs = [];
    let t = 0;
    for (const run of runs) {
      for (let i = 1; i < run.ys.length; i++) {
        const dur = Math.abs(run.ys[i] - run.ys[i - 1]) / TR.speed * 1000;
        segs.push({ from: run.ys[i - 1], to: run.ys[i], t0: t, dur, dir: run.dir });
        t += dur;
        // the ends of the line are not stations: it turns round there without opening
        const atStation = stopsY.indexOf(run.ys[i]) >= 0;
        const wait = atStation ? TR.dwell : TR.pause;
        segs.push({ y: run.ys[i], t0: t, dur: wait, dwell: true, dir: run.dir, station: atStation });
        t += wait;
      }
    }
    TR.sched = { segs, total: t };
    return TR.sched;
  }

  function trainState(now) {
    const sc = trainSchedule();
    const k = now % sc.total;
    for (const g of sc.segs) {
      if (k < g.t0 || k >= g.t0 + g.dur) continue;
      const y = g.dwell ? g.y : g.from + (g.to - g.from) * ((k - g.t0) / g.dur);
      const st = g.dwell && g.station ? (trainStops().find((s) => s.y === g.y) || null) : null;
      return { y, dwell: !!g.dwell, station: st, dir: g.dir, next: nextStop(y, g.dir) };
    }
    return { y: TR.top, dwell: false, station: null, dir: 1, next: nextStop(TR.top, 1) };
  }

  // the next station in the direction the train is going, so the carriage names the stop it is
  // actually heading for and not the one it has just left
  function nextStop(y, dir) {
    const sts = trainStops();
    if (dir < 0) { for (let i = sts.length - 1; i >= 0; i--) if (sts[i].y < y - 4) return sts[i]; return null; }
    for (const s of sts) if (s.y > y + 4) return s;
    return null;
  }

  // how long until the train stands at this platform, in seconds
  function secondsUntil(now, y) {
    const sc = trainSchedule();
    const k = now % sc.total;
    let best = 1e9;
    for (const g of sc.segs) {
      if (!g.dwell || !g.station || Math.abs(g.y - y) > 4) continue;
      let dt = g.t0 - k;
      if (dt < 0) dt += sc.total;
      if (dt < best) best = dt;
    }
    return best === 1e9 ? 0 : best / 1000;
  }

  // the front carriage's top edge: everything else is measured from it
  function trainTopY(st) { return st.y; }

  // the middle of the door band in the carriage: art rows 9..12 of a 26-row carriage, whose top edge is
  // st.y - len/2. The button and the picture have to agree about where the door is
  function trainDoorY(st) { return st.y - 15; }

  function trainCarEl(i) {
    if (TR.els[i] && TR.els[i].isConnected) return TR.els[i];
    const d = document.createElement('div');
    d.className = 'rvh rvtrain';
    d.setAttribute('data-rvh', 'train-' + i);
    const cv = document.createElement('canvas');
    cv.className = 'rvcv';
    cv.width = 8; cv.height = 26;
    cv.style.cssText = 'display:block;width:' + (8 * ART) + 'px;height:' + (26 * ART) + 'px;image-rendering:pixelated';
    d.append(cv);
    stage().append(d);
    TR.els[i] = d;
    return d;
  }

  let TRAIN_SPR = null;
  // The carriage is drawn the way the rest of the street is drawn, not from straight above: the flank
  // that faces the platform is the face you read, with three bands of windows and the doors in the
  // middle of them, and the roof runs away from it as a lighter band. The first attempt striped the
  // whole box across its width, which at this size read as a barber pole rather than a train.
  function trainSprite() {
    if (TRAIN_SPR) return TRAIN_SPR;
    const W = 8, H = 26;
    const lay = new Lay(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let id = 2;                                         // the cream body
      if (x === 0) id = 3;                                // the shadowed outer edge of the flank
      if (x === 1 || x === 2) {                           // the flank, the face the platform sees
        id = 2;
        if ((y >= 3 && y <= 6) || (y >= 15 && y <= 18) || (y >= 21 && y <= 24)) id = 4;   // windows
        // the doors are a notch in the flank, not a panel painted on it: the silhouette opens where he
        // stands, so he is in the doorway rather than in front of a wall
        if (y >= 8 && y <= 13) id = 11;
      }
      if (x === 3) id = 7;                                // the roof's shadowed line
      if (x >= 4 && x <= 6) id = 6;                       // the roof
      if (x === 7) id = 9;                                // the far edge, in the line's colour
      if (y === 0 || y === 1 || y === H - 1) id = 8;      // the front and the back
      if ((y === 0 || y === 1) && (x === 1 || x === 2)) id = 10;   // the headlight
      if (y >= 8 && y <= 13 && x <= 1) id = 0;            // the doorway, cut out of the flank
      lay.put(x, y, id);
    }
    const cols = {
      2: '#e8e2d1',   // body
      3: '#cfc7b4',   // body, in shadow
      4: '#8fb4c6',   // glass
      5: '#bdb5a2',   // the door leaf
      6: '#efe9d8',   // roof
      7: '#d9d1bd',   // the roof line
      8: '#4a4238',   // front and back faces
      9: '#a35f4d',   // the line's colour, the red the university roof wears
      10: '#f2e7cf',  // headlight
      11: '#3b3730',  // the open doorway
    };
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    compose(lay, cols, g);
    TRAIN_SPR = cv;
    return cv;
  }

  function placeTrain(now) {
    const st = trainState(now);
    TR.y = st.y;
    for (let i = 0; i < TR.cars; i++) {
      const d = trainCarEl(i);
      const y = st.y + i * (TR.len + TR.gap);
      d.style.transform = 'translate3d(' + Math.round(TR.x - TR.w / 2) + 'px,' + Math.round(y - TR.len / 2) + 'px,0)';
      d.style.zIndex = String(Math.round(y + 60) + 4200);
      const cv = d.firstChild;
      if (!cv.__drawn) {
        const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
        g.drawImage(trainSprite(), 0, 0);
        cv.__drawn = true;
      }
    }
    return st;
  }

  function trainNear(x, y) {
    if (TR.riding) {
      const st = trainState(performance.now());
      if (st.dwell && st.station) return { id: 'train', action: 'alight', label: 'انزل', kind: 'vehicle', station: st.station, d: 0 };
      return null;
    }
    const st = trainState(performance.now());
    if (!st.dwell || !st.station) return null;
    // the platform is beside the viaduct; the door is where the front carriage's doors are
    const dy = Math.abs(y - (st.y + 54));
    if (dy < 130 && x > 2300 && x < 2560) return { id: 'train', action: 'board', label: 'اركب', kind: 'vehicle', station: st.station, d: Math.round(dy) };
    return null;
  }

  function trainAct() {
    const st = trainState(performance.now());
    if (TR.riding) {
      TR.riding = false;
      const spot = { x: 2418, y: Math.round((st.station ? st.station.y : TR.y) + 40) };
      showPlayer(true);
      say('نزلت في ' + (st.station ? st.station.name : 'المحطة') + '.', 3400);
      return spot;
    }
    if (!st.dwell || !st.station) return null;
    TR.riding = true;
    // boarding at the end of the line: there is no next station to name, so it says so and tells him to
    // get off, rather than telling a player who just got on that the train is simply moving
    const nx = st.next;
    say(nx ? ('ركبت القطر. المحطة الجاية: ' + nx.name) : 'دي آخر محطة. انزل هنا.', 4200);
    return { x: Math.round(TR.x - TR.w / 2 + 6), y: Math.round(trainDoorY(st)) };
  }

  function stepRide() {
    const st = trainState(performance.now());
    return { x: Math.round(TR.x - TR.w / 2 + 6), y: Math.round(trainDoorY(st)) };
  }

  // ---- standing on a platform ------------------------------------------------------------------
  // A phone player stands at the platform with no idea whether the train is a second or a minute away,
  // and there is nothing on the sign he can read. While he waits, the train says when it is coming.
  let HINT = 0;
  function platformHint(now, p) {
    if (!p || p.x == null || DRIVE) return;
    let here = null, nd = 1e9;
    for (const s of trainStops()) {
      const d = Math.abs(p.y - s.y);
      if (d < 96 && p.x > 2300 && p.x < 2560 && d < nd) { nd = d; here = s; }
    }
    if (!here) return;
    const st = trainState(now);
    if (st.dwell && st.station && Math.abs(st.y - here.y) < 5) return;      // it is standing here: nothing to say
    if (now - HINT < 11000) return;
    HINT = now;
    const wait = secondsUntil(now, here.y);
    say(wait <= 5 ? 'القطر قرّب، استنى.' : ('القطر جاي بعد ' + Math.round(wait) + ' ثانية.'), 2600);
  }

  // ---- hiding indoors: the street's traffic belongs to the street ---------------------------------
  let SHOWN = true;
  function showAll(on) {
    if (on === SHOWN) return;
    SHOWN = on;
    for (const v of VEH.values()) if (v.el) v.el.style.visibility = on ? '' : 'hidden';
    for (const d of TR.els) if (d) d.style.visibility = on ? '' : 'hidden';
  }

  // ---- one frame ------------------------------------------------------------------------------
  function tick(dt, p) {
    if (!CITY) return null;
    const now = performance.now();
    const inCity = CITY.inCity ? !!CITY.inCity() : true;
    showAll(inCity);
    if (!inCity) return null;
    if (TRAIN_ON) placeTrain(now);
    if (TRAIN_ON && TR.riding) return stepRide();
    if (TRAIN_ON) platformHint(now, p);
    if (DRIVE) return stepDrive(dt || 0.016, p || { x: 0, y: 0, jx: 0, jy: 0 });
    for (const v of VEH.values()) { placeEl(v); paint(v); }
    return null;
  }

  // ---- is this point inside a standing vehicle? the city adds this to its own collision ----------
  function hit(x, y, r) {
    const pad = r == null ? 6 : r;
    // the paint, not the driving footprint: a person stops with his body against the car, not inside it.
    // The tighter footprint is only for this car's own movement, so it can thread the parked row
    for (const v of VEH.values()) {
      if (IGNORE && v.spec.id === IGNORE) continue;
      const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
      const dx = x - v.x, dy = y - v.y;
      const u = dx * ca + dy * sa, w = -dx * sa + dy * ca;
      if (Math.abs(u) <= v.spec.len * ART / 2 + pad && Math.abs(w) <= v.spec.wid * ART / 2 + pad) return true;
    }
    return false;
  }

  function list() {
    const out = [];
    for (const v of VEH.values()) out.push({ id: v.spec.id, kind: v.spec.kind, x: Math.round(v.x), y: Math.round(v.y), angle: +v.ang.toFixed(3), speed: Math.round(v.speed), driving: DRIVE === v.spec.id });
    if (TRAIN_ON) {
      const st = trainState(performance.now());
      out.push({ id: 'train', kind: 'train', x: TR.x, y: Math.round(st.y), angle: Math.PI / 2, speed: st.dwell ? 0 : TR.speed, at: st.station ? st.station.name : null, riding: TR.riding });
    }
    return out;
  }

  function train() {
    const st = trainState(performance.now());
    return { y: Math.round(st.y), at: st.station ? st.station.name : null, dwell: st.dwell, next: st.next ? st.next.name : null, riding: TR.riding, stations: trainStops().map((s) => ({ name: s.name, y: s.y })) };
  }

  function city(h) {
    CITY = h || {};
    LAYER = null;               // ask for it fresh: the handover can arrive before app.js has built it
    stage();
    return true;
  }

  window.Vehicles = {
    city: city,
    list: list,
    near: near,
    act: act,
    tick: tick,
    hit: hit,
    train: train,
    driving: function () { return DRIVE ? DRIVE : null; },
    riding: function () { return !!TR.riding; },
    // what a test or a sign wants to read: where everything is and what state it is in
    state: function () { return { driving: DRIVE, riding: TR.riding, shown: SHOWN, dbg: DBG, vehicles: list(), train: train() }; },
    // the palette and the grid, so anything drawing beside a vehicle matches it
    ART: ART,
  };
})();
