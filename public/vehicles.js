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
    'car-a': { id: 'car-a', kind: 'car', paint: 'red', len: 22, wid: 12, x: 1180, y: 1600, ang: 0 },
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
      for (const v of TRAFFIC) if (v.el && v.el.parentNode !== LAYER) LAYER.append(v.el);
      for (const T of TRAINS) for (const t of T.els) if (t && t.parentNode !== LAYER) LAYER.append(t);
      if (TRACK_EL && TRACK_EL.parentNode !== LAYER) LAYER.append(TRACK_EL);
      if (PATHS_EL && PATHS_EL.parentNode !== LAYER) LAYER.append(PATHS_EL);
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

  // ---- traffic: the cars that drive the street on their own ---------------------------------------
  // Every car on this street was parked art, and two of them could be driven by hand. These are the
  // ones that move by themselves: they take the lane the parked rows leave open and they stop for
  // whoever is standing in it. Same sprite cache, same stage, same depth sort as the drivable cars -
  // not a second car system.
  const TSPECS = [
    { id: 'tx-1', kind: 'car', paint: 'teal', len: 22, wid: 12, dir: 1 },
    { id: 'tx-2', kind: 'car', paint: 'yellow', len: 22, wid: 12, dir: 1 },
    { id: 'tx-3', kind: 'car', paint: 'red', len: 22, wid: 12, dir: 1 },
    { id: 'tx-4', kind: 'car', paint: 'red', len: 22, wid: 12, dir: -1 },
    { id: 'tx-5', kind: 'car', paint: 'white', len: 22, wid: 12, dir: -1 },
  ];
  // The lane. The two rows of parked cars leave a band of clear asphalt around the centre line: their
  // drawn bodies end at 1464 on the north side and start again at 1512 on the south. A car's body is 56
  // tall on the screen, so 1489 is the one line where it sits in that band instead of across a parked
  // car - four pixels of it either way, which reads as passing close in a narrow street.
  const LANE_Y = 1489;
  // The street runs both ways now. A westbound car cannot use that same band - it is one car wide and
  // the parked rows are 48px apart - so its lane is the asphalt north of it: a body centred at 1400
  // spans 1372 to 1428, which clears the far kerb at 1326, the parked row that starts at 1464, the
  // bollards and the light's own pole, and leaves 61px of clear asphalt between the two lanes.
  const LANE_Y_W = 1400;
  // where each direction stops for the crossing's light. Eastbound stops west of the crossing at the
  // line the light already used; westbound meets the light head first, on its own side of the crossing.
  const STOP_E = 95, STOP_W = 400;
  const TX_CRUISE = 130;                           // px a second, about twice a walker
  const TX_ACC = 150, TX_DEC = 420;
  const WEST_X = -1460, EAST_X = 4400;             // where a car comes into the street and where it has left
  const TRAFFIC = TSPECS.map((s, i) => ({
    spec: s, dir: s.dir,
    x: s.dir > 0 ? WEST_X + 140 + i * 1900 : EAST_X - 140 - (i - 3) * 1900,
    y: s.dir > 0 ? LANE_Y : LANE_Y_W,
    ang: s.dir > 0 ? 0 : Math.PI,
    speed: 0, el: null, cv: null, bucket: -1, frame: 0, fade: 1, gap: 0,
  }));
  let TX_PLAYER = null;                            // where the player stands this frame

  // after dark a car carries its lights. The sprite's lamps are painted warm already, so what a night
  // needs is the light they throw: a cone off the nose, fading out, that turns on with the wash.
  function headlight(v) {
    if (v.glow) return v.glow;
    const d = document.createElement('div');
    // the cone comes off the nose, and a westbound car's nose is on the other side of the sprite
    const west = v.dir < 0;
    d.style.cssText = 'position:absolute;left:' + (west ? SIZE_W / 2 - 34 - 96 : SIZE_W / 2 + 34) + 'px;top:' + Math.round(SIZE_H * 0.58) +
      'px;width:96px;height:22px;pointer-events:none;opacity:0;border-radius:11px;' +
      'background:linear-gradient(' + (west ? '270deg' : '90deg') + ',rgba(255,238,186,.50),rgba(255,238,186,.10) 60%,rgba(255,238,186,0));';
    elFor(v).append(d);
    v.glow = d;
    return d;
  }

  // what is in the lane: the player, the people on the street, every vehicle that is not this one
  function trafficAround() {
    const out = [];
    if (TX_PLAYER && TX_PLAYER.x != null) out.push({ x: TX_PLAYER.x, y: TX_PLAYER.y, r: 20 });
    if (CITY && CITY.people) { try { for (const q of CITY.people()) out.push({ x: q.x, y: q.y, r: 16 }); } catch (e) {} }
    for (const o of VEH.values()) out.push({ x: o.x, y: o.y, r: 52, veh: o });
    for (const o of TRAFFIC) out.push({ x: o.x, y: o.y, r: 52, veh: o });
    return out;
  }

  // one frame of traffic. The street runs one way: a car comes in at the west end, drives the lane and
  // leaves at the east end, and the next one follows it in. Nothing here touches the driving car.
  function stepTraffic(dt, p) {
    TX_PLAYER = p || null;
    // the street at night: the same cars, driving slower and further apart, with their lights on. The
    // clock is the city's own session clock, not the device's - the same one the people go home on.
    const dark = CITY && CITY.night ? CITY.night() : 0;
    const cruise = TX_CRUISE * (1 - 0.34 * dark);
    const around = trafficAround();
    for (const v of TRAFFIC) {
      if (v.gap > 0) {
        v.gap -= dt;
        if (v.gap > 0) continue;
        // only the cars going its own way are in its way: the other lane comes in from the far end
        let clear = true;
        for (const o of TRAFFIC) {
          if (o === v || o.dir !== v.dir) continue;
          if (v.dir > 0 ? o.x - WEST_X < 520 : EAST_X - o.x < 520) clear = false;
        }
        if (!clear) { v.gap = 1.2 + 4 * dark; continue; }
        v.x = v.dir > 0 ? WEST_X : EAST_X; v.y = v.dir > 0 ? LANE_Y : LANE_Y_W;
        v.ang = v.dir > 0 ? 0 : Math.PI; v.speed = 0; v.fade = 0;
      }
      // what is in the lane ahead of it. The lane is one car wide between the two parked rows - there
      // is no room to pull out and pass, and a car that tried to would be drawn across the parked ones -
      // so anything standing in it stops the traffic instead of being driven through or driven round.
      let nearest = 1e9;
      for (const b of around) {
        if (b.veh === v) continue;
        const u = (b.x - v.x) * v.dir;            // how far ahead it is, whichever way the car faces
        // ahead, or right against the nose. A car behind it is not in its way: counting those stopped
        // every car in the queue at once, each one held by the one behind it
        if (u < -20 || u > 320) continue;
        // the two lanes are 89px apart and a car is 56 tall, so a vehicle in the other lane is traffic
        // going past, not something to stop for. People still block from 50px off the centre line.
        if (Math.abs(b.y - v.y) > (b.veh ? 70 : 34 + b.r)) continue;
        const room = u - (62 + b.r);
        if (room < nearest) nearest = room;
      }
      // the crossing's light. A car that can still stop at the line does, and one that is already on the
      // line goes on rather than stopping in the crossing. The light and the traffic read one clock.
      let hold = 1e9;
      const L = CITY && CITY.light ? CITY.light() : null;
      if (L && L.stopX != null) {
        const stopAt = v.dir > 0 ? STOP_E : STOP_W;
        const approaching = v.dir > 0 ? v.x < stopAt : v.x > stopAt;
        if (approaching) {
          const d = Math.abs(stopAt - v.x);
          if (d < 320 && (L.phase === 'red' || (L.phase === 'amber' && d > 45))) hold = d;
        }
      }
      let target = cruise;
      if (nearest < 1e9) target = nearest < 8 ? 0 : cruise * Math.min(1, nearest / 140);
      if (hold < 1e9) target = Math.min(target, hold < 8 ? 0 : cruise * Math.min(1, hold / 140));
      if (v.speed < target) v.speed = Math.min(target, v.speed + TX_ACC * dt);
      else v.speed = Math.max(target, v.speed - TX_DEC * dt);
      v.x += v.speed * dt * v.dir;
      v.y = v.dir > 0 ? LANE_Y : LANE_Y_W;
      v.ang = v.dir > 0 ? 0 : Math.PI;
      v.frame = Math.floor(performance.now() / 220) % 2;
      // it fades in at the west end and out at the east one, so a car never pops into being in front of
      // somebody standing at the end of the street
      v.fade = Math.max(0, Math.min(1, Math.min((v.x - WEST_X) / 150, (EAST_X - v.x) / 150)));
      if (v.dir > 0 ? v.x >= EAST_X - 1 : v.x <= WEST_X + 1) { v.gap = 3 + 5 * dark; v.speed = 0; }
      placeEl(v);
      paint(v);
      if (v.el) v.el.style.opacity = v.fade >= 1 ? '' : String(+v.fade.toFixed(2));
      if (dark > 0.25) {
        const gl = headlight(v);
        gl.style.opacity = String(Math.min(1, dark * 1.4).toFixed(2));
      } else if (v.glow) v.glow.style.opacity = '0';
    }
  }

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
    // What is hidden is the figure, not the element. Hiding the whole element also hid every word the
    // train says to him - «المحطة الجاية» was being written into a display:none box for the whole ride,
    // which is why the bubble never seemed to change: it was never on the screen at all. The element
    // stays, the figure goes, and the line rides above the carriage where he is sitting.
    const fig = el.querySelector('.wfig') || el;
    // important, because the room's own draw sets this element's style every frame and a plain value is
    // overwritten on the next one: that is how he was still standing in the doorway after boarding
    if (on) {
      fig.style.removeProperty('display');
      fig.style.removeProperty('opacity');
      el.style.removeProperty('display');
      el.style.removeProperty('opacity');
    } else {
      fig.style.setProperty('display', 'none', 'important');
      el.style.removeProperty('display');
      el.style.removeProperty('opacity');
    }
  }

  function say(text, ms) { if (CITY && CITY.bubble) CITY.bubble(text, ms || 3200); }
  // A rider between stations must always be able to see where he is going. The line used to be a
  // three-second bubble said at each stop, so for most of the ride the screen said nothing at all and
  // the playtester had no idea where he was. It now stands until the next stop replaces it, and it is
  // re-asserted quietly while he travels so nothing else can knock it off the carriage.
  const RIDE_LINE_MS = 1800000;
  function rideLine(text) { say(text, RIDE_LINE_MS); }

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

  // ---- the metro: a double track that rings the city ---------------------------------------------
  // Two tracks side by side, each with its own centreline and its own direction of travel, closed into a
  // loop that goes right round the outside of the city and crosses nothing: no road, no building, no shop
  // front. It runs in the margin the map grew for it, drawn here at the map's own 6px grid so the deck
  // lands on the same pixels as the street under it.
  //
  // The corridor comes from the map, not from this file. The city's own buildings sit inside the ring -
  // the outermost at x -1409..4380, y -912..1976 in the old town - and the map publishes both the walkable
  // edge (ART_WALK) and the rectangle the ring takes (ART_RING, a 200 inset of the map extent with the
  // deck reaching 48 either side of the centreline). The outer edge lands 40 inside the walkable edge on
  // all four sides, so a player walks the whole ring outside it and every pillar is within reach.
  //
  // The lanes are not one drawing used twice. Each is the loop offset by half a deck, so the inner lane
  // runs on a tighter curve than the outer one and its legs sit at a different offset. A train is placed
  // from its own lane's arc length, so it cannot drift off its deck.
  const TRAIN_ON = true;
  // The corridor is not four numbers here any more. The map publishes the rectangle the ring takes as
  // window.ART_RING - the centreline and how far the deck reaches either side of it - so a bigger map
  // moves the ring without this file being touched. If it is ever missing, the same rectangle is derived
  // from the walkable margin (window.ART_WALK) with the ring's own two constants: HALF, how far the deck
  // reaches either side of the centreline, and CLEAR, the clearance it keeps inside the walkable edge.
  const HALF = 48, CLEAR = 40, RADIUS = 245;
  // The map publishes ART_RING and ART_WALK while it draws, which is after this file loads, so the
  // corridor is filled on first use and not at load time: every ring-shaped thing calls corridor()
  // before it reads RING, and the first call after the map has drawn is the one that sticks.
  const RING = { x0: 0, x1: 0, y0: 0, y1: 0, r: RADIUS, half: HALF };
  let ringFor = null;
  function corridor() {
    const a = window.ART_RING, w = window.ART_WALK;
    let c, key;
    if (a && a.x1 != null) { c = { x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1, r: RADIUS, half: a.deck || HALF }; key = 'ring'; }
    else if (w) { const d = CLEAR + HALF; c = { x0: w.x0 + d, x1: w.x1 - d, y0: w.y0 + d, y1: w.y1 - d, r: RADIUS, half: HALF }; key = 'walk'; }
    else { c = { x0: -1610, x1: 4580, y0: -1110, y1: 2180, r: RADIUS, half: HALF }; key = 'old'; }
    if (key !== ringFor) {
      const first = ringFor === null;
      ringFor = key;
      Object.assign(RING, c);
      holdStations();
      if (!first) rebuildRing();
    }
    return RING;
  }
  // A station's `at` is a coordinate along its own leg, and a leg's ends move whenever the map's rectangle
  // does. One station was published past the corner of its leg and the train went on stopping for it out in
  // open track. Every station is now held inside its leg with room for its whole platform, so no future map
  // change can strand one: the platform, the path, the board and the stop all read the same clamped number.
  const STATION_HOLD = 152;                       // half a platform, plus the corner's own curve
  function holdStations() {
    const h = STATION_HOLD;
    for (const st of STATIONS) {
      const lo = (st.leg === 'north' || st.leg === 'south') ? RING.x0 + RING.r + h : RING.y0 + RING.r + h;
      const hi = (st.leg === 'north' || st.leg === 'south') ? RING.x1 - RING.r - h : RING.y1 - RING.r - h;
      if (st.at < lo) st.at = lo;
      if (st.at > hi) st.at = hi;
    }
  }
  // the map can publish its rectangle after the first frame has already been drawn from the old one, so
  // the deck, the platforms and the paths are thrown away and drawn again when the corridor changes
  function rebuildRing() {
    for (const l of LANES) l.path = null;
    TRACK_CV = null;
    if (TRACK_EL && TRACK_EL.parentNode) TRACK_EL.remove();
    TRACK_EL = null;
    if (PATHS_EL && PATHS_EL.parentNode) PATHS_EL.remove();
    PATHS_EL = null;
    for (const st of STATIONS) st.path = pathOf(st);
  }
  // How far the deck reaches either side of the centreline is the map's number, not ours: ART_RING
  // publishes it as `deck`, and the lanes, the platforms, the paths, the pillars and the train all read
  // it from there, so there is one owner for it and nothing to drift.
  function deckW() { corridor(); return RING.half; }
  const DECK_CURVE = 20;                                              // the deck is this much wider through a curve
  // what the deck actually reaches: the outer lane's centre, half its stroke, and the shadow it throws
  function deckReach() { const d = deckW(); return d / 2 + (d + DECK_CURVE) / 2 + 8; }
  const LANES = [
    { id: 'down', get d() { return -deckW() / 2; }, dir: 1, path: null },   // inner lane, beside the platforms
    { id: 'up', get d() { return deckW() / 2; }, dir: -1, path: null },     // outer lane, the other way round
  ];
  const TR = {
    get w() { return deckW() - 8; }, len: 156, gap: 10, cars: 5,
    speed: 180, dwell: 4500,
    lane: 0, s: 0, sched: null, riding: false, rideIdx: 0,
  };
  // Three trains, not one. The schedule is a pure function of a clock, so a second train is not a second
  // timetable: it is the same one read a third of a lap later. Each consist keeps its own clock offset,
  // its own hold while a player gets on or off, its own horn and its own carriages; its position, the
  // platform it stands at, its next stop and the countdown all fall out of the shared schedule. Spacing
  // them evenly is what the rider feels: the wait at any platform becomes a third of a lap, not a whole
  // one, and a train pulling out is no longer the end of the line for whoever just missed it.
  const TRAINS = [0, 1, 2].map((i) => ({ i: i, ph: null, off: 0, freezeT: null, freezeStart: 0, holdUntil: 0, els: [], wasDwell: null, hornFor: null, horns: 0, lastHorn: null, s: 0 }));
  function nowOf(T) { return T.freezeT != null ? T.freezeT : performance.now() - T.off; }
  // the phase is a third of the schedule, and the schedule only exists once the corridor does, so it is
  // filled on first use, like everything else that reads RING
  function phases() {
    const c = trainSchedule(LANES[TR.lane]).total;
    for (const T of TRAINS) if (T.ph == null) T.ph = Math.round(T.i * c / TRAINS.length);
    return TRAINS;
  }
  function stateOf(T) { phases(); return trainState(nowOf(T) + T.ph); }
  const rideT = () => TRAINS[TR.rideIdx] || TRAINS[0];
  // ---- the nine stations ---------------------------------------------------------------------------
  // A station is a point on one leg of the ring plus the platform that stands against the deck's inner
  // side there. Everything else - where the platform is, how far along either lane it sits, where a player
  // boards - is derived from those two, so a station cannot be drawn on one leg and reached from another.
  // `path` is the strip that leads from the platform into the city, to the thing the station is named
  // after; it is the only part of a station that lies outside the ring's own drawing.
  // the deck reaches DECK either side of the centreline: one lane's deck is DECK wide and the two lanes'
  // decks sit side by side, so the pair spans twice DECK/2. The platform stands PLAT_GAP clear of that.
  const PLAT_D = 56, PLAT_L = 184, PLAT_GAP = 8, PATH_W = 80, VERGE = 260;
  const STATIONS = [
    // `at` is the building's own line and does not move when the map grows: the office door (y 207), the
    // hospital (x 3354), the university (y 400), the street's north kerb (y 1200), the alley (x 20).
    // Everything ring-shaped is derived from the corridor, so a bigger map moves the stations with the
    // track and they stay on their own buildings' lines.
    { id: 'st-start', name: 'محطة البداية', leg: 'west', at: 207 },
    // The gardens stand on the north leg, half way along the ring's longest run - البداية to المستشفى was
    // 11,268 units and 62.6 seconds, the longest a player could stand on a platform and wait. Half of it
    // either side of this station is 31.3 seconds. `at` is the gardens' own line, like the others: the
    // north band is the garden district, so its edge comes out to meet this platform.
    { id: 'st-gardens', name: 'محطة الحدائق', leg: 'north', at: -2285 },
    { id: 'st-hosp', name: 'محطة المستشفى', leg: 'north', at: 3354 },
    { id: 'st-uni', name: 'محطة الجامعة', leg: 'east', at: 400 },
    // The administrative district's station, moved south along the east leg: at y 1200 it stood 800 units
    // from الجامعة, which a rider reads as one stop with a hiccup in it. The university is the named place
    // and stays where its own line is; this one goes to the middle of الحي الإداري, so the east leg carries
    // two stops 2,200 units apart and the run to the market is 7,800 units shorter.
    { id: 'st-street', name: 'محطة الحي الإداري', leg: 'east', at: 2600 },
    { id: 'st-end', name: 'محطة النهاية', leg: 'south', at: 20 },
    // The three that put a platform out on the margins the city is going to grow into, one on each side
    // the user named: the sea on the west leg, the sand at the north-east corner, the popular market on
    // the south leg. Each sits at the middle of the longest run on its own side, so the ring's worst wait
    // comes down without moving a station that already stands on a building's line.
    // the sea station stood at y -4280, which is 1,570 north of the north end of the west leg: the ring
    // only reaches y -2,710 there, so the train stopped for it in open track with no platform under it and
    // stepping off put the rider in the trees. It sits on the leg now, at the sea end of the west side,
    // where the platform, the path, the board and the stop are all the same place.
    { id: 'st-sea', name: 'محطة البحر', leg: 'west', at: -2400 },
    { id: 'st-desert', name: 'محطة الصحراء', leg: 'north', at: 7440 },
    { id: 'st-market', name: 'محطة السوق', leg: 'south', at: 4900 },
  ];
  // the platform a station stands on: a rect against the inner side of the deck, its long side along the leg
  function platformOf(st) {
    corridor();
    const d = PLAT_D, g = PLAT_GAP, h = PLAT_L / 2, edge = deckW() + g;   // deckW(): the deck's own half-width
    if (st.leg === 'west') return { x: RING.x0 + edge, y: st.at - h, w: d, h: PLAT_L };
    if (st.leg === 'east') return { x: RING.x1 - edge - d, y: st.at - h, w: d, h: PLAT_L };
    if (st.leg === 'north') return { x: st.at - h, y: RING.y0 + edge, w: PLAT_L, h: d };
    return { x: st.at - h, y: RING.y1 - edge - d, w: PLAT_L, h: d };
  }
  // the way in: from the platform, across the grass verge, to the city's first paving. The map keeps
  // VERGE between the ring and its first block, so the path crosses exactly that and ends on ground
  // rather than in a field. Same shape at every station, turned to its own leg and recomputed from the
  // corridor, so nothing here is a fixed rectangle.
  function pathOf(st) {
    corridor();
    const off = deckW() + PLAT_GAP + PLAT_D, reach = RING.half + VERGE, len = reach - off, w = PATH_W / 2;
    if (st.leg === 'west') return { x: RING.x0 + off, y: st.at - w, w: len, h: PATH_W, dir: 'x' };
    if (st.leg === 'east') return { x: RING.x1 - reach, y: st.at - w, w: len, h: PATH_W, dir: 'x' };
    if (st.leg === 'north') return { x: st.at - w, y: RING.y0 + off, w: PATH_W, h: len, dir: 'y' };
    return { x: st.at - w, y: RING.y1 - reach, w: PATH_W, h: len, dir: 'y' };
  }
  for (const st of STATIONS) st.path = pathOf(st);
  function stationCentre(st) {
    const p = platformOf(st);
    return { x: Math.round(p.x + p.w / 2), y: Math.round(p.y + p.h / 2) };
  }
  // the same five places the picker, the quests and the train name, published where the rest of the city
  // reads them. Each carries its own x and y now: a station is no longer always on the east leg.
  function stations() {
    if (!window.ART_STATIONS) window.ART_STATIONS = [];
    for (const st of STATIONS) {
      const c = stationCentre(st);
      const cur = window.ART_STATIONS.find((s) => s && s.id === st.id);
      if (!cur) window.ART_STATIONS.push({ id: st.id, name: st.name, x: c.x, y: c.y, leg: st.leg, at: st.at });
      else { cur.name = st.name; cur.x = c.x; cur.y = c.y; cur.leg = st.leg; cur.at = st.at; }
    }
    return window.ART_STATIONS;
  }
  // how far along a lane a station's platform stands, in that lane's own arc length
  function sOf(lane, st) {
    const p = lanePath(lane);
    const g = p.segs[{ north: 0, east: 2, south: 4, west: 6 }[st.leg]];
    if (st.leg === 'north') return g.s0 + (st.at - (p.x0 + p.r));
    if (st.leg === 'east') return g.s0 + (st.at - (p.y0 + p.r));
    if (st.leg === 'south') return g.s0 + ((p.x1 - p.r) - st.at);
    return g.s0 + ((p.y1 - p.r) - st.at);
  }
  const trainStops = () => STATIONS.slice().sort((a, b) => sOf(LANES[0], a) - sOf(LANES[0], b));

  // The schedule is a pure function of a clock, so that the countdown and the train can never disagree. The
  // clock is this one, not performance.now(): while the player is getting on or off the train is held still,
  // and the clock is held with it, so nothing else shifts underneath him.
  // the clock the ridden train reads, kept under its old name because the ride, the door and the camera
  // all ask for it; each consist's own clock is nowOf(), and freezing one train leaves the other two running
  function clockNow() { return nowOf(rideT()); }
  function freezeTrain(T) {
    const t = T || rideT();
    if (t.freezeT != null) return;
    const n = performance.now();
    t.freezeT = n - t.off;
    t.freezeStart = n;
  }
  function releaseTrain(T) {
    const t = T || rideT();
    if (t.freezeT == null) return;
    t.off += performance.now() - t.freezeStart;
    t.freezeT = null;
  }

  // one lane's centreline: eight pieces, four straight legs and the four curves between them
  function lanePath(lane) {
    corridor();
    if (lane.path) return lane.path;
    const d = lane.d, r = RING.r + d;
    const x0 = RING.x0 - d, x1 = RING.x1 + d, y0 = RING.y0 - d, y1 = RING.y1 + d;
    const segs = [];
    const L = (x, y, ang, len) => segs.push({ arc: false, x, y, ang, len });
    const A = (cx, cy, a0, a1) => segs.push({ arc: true, cx, cy, a0, a1, len: Math.abs(a1 - a0) * r });
    L(x0 + r, y0, 0, (x1 - r) - (x0 + r));                  // north leg, running east
    A(x1 - r, y0 + r, -Math.PI / 2, 0);                     // north-east curve
    L(x1, y0 + r, Math.PI / 2, (y1 - r) - (y0 + r));        // east leg, the viaduct, running south
    A(x1 - r, y1 - r, 0, Math.PI / 2);                      // south-east curve
    L(x1 - r, y1, Math.PI, (x1 - r) - (x0 + r));            // south leg, running west
    A(x0 + r, y1 - r, Math.PI / 2, Math.PI);                // south-west curve
    L(x0, y1 - r, -Math.PI / 2, (y1 - r) - (y0 + r));       // west leg, running north
    A(x0 + r, y0 + r, Math.PI, Math.PI * 1.5);              // north-west curve
    let acc = 0;
    for (const g of segs) { g.s0 = acc; acc += g.len; }
    lane.path = { segs, len: acc, x0, x1, y0, y1, r };
    return lane.path;
  }

  // a point on a lane's centreline, s px along it from the start of the north leg
  function at(lane, s) {
    const p = lanePath(lane);
    const t = ((s % p.len) + p.len) % p.len;
    for (const g of p.segs) {
      if (t > g.s0 + g.len) continue;
      const u = t - g.s0;
      if (!g.arc) return { x: g.x + Math.cos(g.ang) * u, y: g.y + Math.sin(g.ang) * u, ang: g.ang };
      const a = g.a0 + (g.a1 - g.a0) * (u / g.len);
      return { x: g.cx + Math.cos(a) * p.r, y: g.cy + Math.sin(a) * p.r, ang: a + Math.PI / 2 };
    }
    const g0 = p.segs[0];
    return { x: g0.x, y: g0.y, ang: g0.ang };
  }

  // where the train is, given how far it has come: a lane running the other way reads its own arc length
  // backwards, so the two directions are one piece of geometry and never two drawings to keep in step
  function posOf(lane, s) {
    const p = lanePath(lane);
    return at(lane, lane.dir > 0 ? s : p.len - s);
  }

  // ---- the deck the two lanes run on ---------------------------------------------------------------
  // One canvas for the whole loop, drawn at the map's own art resolution and blown up by the browser, so
  // the deck, its parapets and its sleepers land on the same pixel grid as the street under it. Drawn
  // once and never touched again: nothing on it moves.
  let TRACK_CV = null, TRACK_EL = null;
  // the ring plus its platforms, and nothing else: 1670..4640 by 1170..2240, on the 6px grid
  // the canvas the deck is drawn on: the corridor's own extent plus a margin for the pillars and the
  // platforms. Read through trackBox() and never cached, because the corridor is not known until the map
  // has published it and this canvas may be asked for before that.
  const TRACK_K = 6;
  function trackBox() {
    corridor();
    const m = 96;                                      // the outer lane's shadow reaches ~74 out; keep 22 spare
    return { ox: RING.x0 - m, oy: RING.y0 - m, w: (RING.x1 - RING.x0) + 2 * m, h: (RING.y1 - RING.y0) + 2 * m };
  }

  // ---- the twenty-four level crossings ------------------------------------------------------------
  // The deck is a viaduct on pillars, so where it meets a street the street runs underneath it. Drawn as
  // one flat strip it read as a painted band lying on the asphalt: the traffic seemed to drive through the
  // train. So each crossing is built as a bridge - the deck's edge stands proud of the road on a stone
  // fascia, a masonry abutment sits where that fascia meets the pavement, and the bridge throws its shade
  // on the road either side of it. The streets are pixel.js's own (wH, eH and nV in that file): eight
  // across the west leg, six across the east, five across the north and five across the south.
  // If those streets move, this list has to move with them.
  const CROSS_ROADS = [
    { leg: 'w', roads: [[-2750, 200], [-1870, 200], [-990, 320], [-110, 200], [770, 200], [1650, 200], [2530, 200], [3410, 200]] },
    { leg: 'e', roads: [[-2750, 200], [-1550, 200], [-350, 200], [850, 320], [2050, 200], [3250, 200]] },
    { leg: 'n', roads: [[-1000, 200], [200, 200], [1400, 200], [2600, 200], [3800, 200]] },
    { leg: 's', roads: [[-1000, 200], [200, 200], [1400, 200], [2600, 200], [3800, 200]] },
  ];
  function crossings() {
    corridor();
    const out = [];
    for (const grp of CROSS_ROADS) {
      // 'w' and 'e' put the deck north-south, so the street crossing it runs east-west, and the other way
      const vertical = grp.leg === 'w' || grp.leg === 'e';
      const dc = grp.leg === 'w' ? RING.x0 : grp.leg === 'e' ? RING.x1 : grp.leg === 'n' ? RING.y0 : RING.y1;
      for (const r of grp.roads) out.push({ vertical, dc, c: r[0], w: r[1] });
    }
    return out;
  }
  // is this point on a street where it runs under the deck?
  function onCrossing(x, y, pad) {
    const p = pad || 0;
    for (const c of crossings()) {
      const along = c.vertical ? y : x, across = c.vertical ? x : y;
      if (Math.abs(along - c.c) <= c.w / 2 + p && Math.abs(across - c.dc) <= deckW() + DECK_CURVE / 2 + p) return true;
    }
    return false;
  }

  function trackCanvas() {
    corridor();
    if (TRACK_CV) return TRACK_CV;
    const { ox: TRACK_OX, oy: TRACK_OY, w: TRACK_W, h: TRACK_H } = trackBox();
    const cv = document.createElement('canvas');
    cv.width = Math.round(TRACK_W / TRACK_K); cv.height = Math.round(TRACK_H / TRACK_K);
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const X = (x) => (x - TRACK_OX) / TRACK_K, Y = (y) => (y - TRACK_OY) / TRACK_K;
    const w = deckW() / TRACK_K;
    g.lineJoin = 'round'; g.lineCap = 'butt';
    // only the pieces we ask for: the deck is wider through the four curves, because a 156-long carriage
    // on a 217-radius bend cuts the corner and its inside corner would cross the parapet
    const strokeOf = (lane, kind) => {
      const p = lanePath(lane);
      const path = new Path2D();
      let started = false;
      for (let i = 0; i < p.segs.length; i++) {
        const sg = p.segs[i];
        if (kind && ((kind === 'A') !== !!sg.arc)) continue;
        if (!sg.arc) {
          const x0 = X(sg.x), y0 = Y(sg.y);
          // each straight is its own subpath. Joined with lineTo the four of them became one spiral,
          // a line drawn from the end of one leg to the end of the next, and that chord is what smeared
          // the deck's edge a deck and a half wide near every corner
          path.moveTo(x0, y0); started = true;
          path.lineTo(x0 + Math.cos(sg.ang) * sg.len / TRACK_K, y0 + Math.sin(sg.ang) * sg.len / TRACK_K);
        } else {
          const cx = X(sg.cx), cy = Y(sg.cy), r = p.r / TRACK_K;
          if (!started) { path.moveTo(cx + Math.cos(sg.a0) * r, cy + Math.sin(sg.a0) * r); started = true; }
          path.arc(cx, cy, r, sg.a0, sg.a1);
        }
      }
      if (!kind) path.closePath();
      return path;
    };
    const WIDE = DECK_CURVE;            // the deck is this much wider through each curve, 10 each side
    for (const lane of LANES) {
      for (const kind of ['A', 'L']) {
        const path = strokeOf(lane, kind);
        const ww = (deckW() + (kind === 'A' ? WIDE : 0)) / TRACK_K;
        g.strokeStyle = 'rgba(38,30,20,.15)'; g.lineWidth = ww + 2.6; g.stroke(path);   // what it throws on the street
        g.strokeStyle = '#8e887b'; g.lineWidth = ww + 0.6; g.stroke(path);              // the parapet
        g.strokeStyle = '#b8b2a4'; g.lineWidth = ww - 1.0; g.stroke(path);              // the deck
        g.strokeStyle = '#a29b8c'; g.lineWidth = ww - 2.0; g.stroke(path);              // the deck, walked over
        g.strokeStyle = '#c3bdb0'; g.lineWidth = ww - 3.2; g.stroke(path);              // the crown of the deck
        g.setLineDash([1.6, 3.4]);
        g.strokeStyle = '#9d9688'; g.lineWidth = ww - 4.4; g.stroke(path);              // the sleepers
        g.setLineDash([]);
      }
    }
    // a platform at every station, built the way the map built the three it had: a paved island against the
    // inner deck, a dark sign standing on it, a cream plate. Each is turned to its own leg, so a station on
    // the north leg has its long side east-west and its sign across the depth at one end.
    for (const st of STATIONS) {
      const pl = platformOf(st);
      const px = Math.round(X(pl.x)), py = Math.round(Y(pl.y));
      const pw = Math.max(2, Math.round(pl.w / TRACK_K)), ph = Math.max(2, Math.round(pl.h / TRACK_K));
      g.fillStyle = '#4a3226'; g.fillRect(px - 1, py - 1, pw + 2, ph + 2);
      g.fillStyle = '#e6d6b2'; g.fillRect(px, py, pw, ph);
      g.fillStyle = '#c7b189';
      g.fillRect(px, py, pw, 1); g.fillRect(px, py + ph - 1, pw, 1);
      g.fillRect(px, py, 1, ph); g.fillRect(px + pw - 1, py, 1, ph);
      const sw = Math.round(64 / TRACK_K), sh = Math.round(26 / TRACK_K);
      const across = pl.w > pl.h;                       // the long side runs east-west
      const sx = across ? px + 3 : px + Math.round((pw - sw) / 2);
      const sy = across ? py + Math.round((ph - sh) / 2) : py + 3;
      g.fillStyle = '#4a3226'; g.fillRect(sx, sy, sw, sh);
      g.fillStyle = '#3d3935'; g.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
      g.fillStyle = '#f2e7cf'; g.fillRect(sx + 2, sy + 2, Math.round(48 / TRACK_K), Math.round(4 / TRACK_K));
      g.fillStyle = '#e0b64a'; g.fillRect(sx + 2, sy + 4, Math.round(30 / TRACK_K), Math.round(3 / TRACK_K));
    }
    // the seam down the middle, so two tracks read as two and not one wide road
    const mid = strokeOf({ d: 0 });
    g.strokeStyle = '#6f6a5e'; g.lineWidth = 0.9; g.stroke(mid);
    // the crossings: the bridge stands over the road instead of lying on it
    drawCrossings(g, X, Y);
    // a pillar under each outer edge every 240px, the rhythm the map's own viaduct keeps. None on a
    // crossing: there the deck lands on its abutments, and a pier in the middle of the traffic is wrong
    g.fillStyle = '#8e887b';
    const p0 = lanePath(LANES[0]);
    for (let acc = 0; acc < p0.len; acc += 240) {
      const q = at({ d: 0 }, acc);
      if (onCrossing(q.x, q.y, 26)) continue;
      const nx = -Math.sin(q.ang), ny = Math.cos(q.ang);
      for (const side of [-1, 1]) {
        const px = Math.round(X(q.x + nx * side * (deckW() / 2 - 4)));
        const py = Math.round(Y(q.y + ny * side * (deckW() / 2 - 4)));
        g.fillRect(px - 1, py - 1, 3, 3);
      }
    }
    TRACK_CV = cv;
    return cv;
  }

  // The bridge, drawn on the deck's own canvas so it sorts with the deck: over the road it passes, under
  // the carriages that run on it. Every number below is in canvas pixels, and one of those is six of the
  // map's, so the wall along the deck's edge is two pixels and the shade reaches six out onto the asphalt.
  function drawCrossings(g, X, Y) {
    // the deck's outer edge: each lane sits half a deck off the centreline and is a deck wide, so the
    // parapet stands a whole deck out from the middle. Eight canvas pixels, and everything is measured
    // from there.
    // The deck is drawn by the four curves' strokes, which are a curve wider than the rest (DECK_CURVE),
    // so its outer face stands half of that plus half a deck out from the centreline: nine and two thirds
    // canvas pixels, and the wall of the bridge is measured from there.
    const HW = (deckW() / 2 + (deckW() + DECK_CURVE) / 2) / TRACK_K;
    for (const c of crossings()) {
      const d = c.vertical ? X(c.dc) : Y(c.dc);
      const a0 = c.vertical ? Y(c.c - c.w / 2) : X(c.c - c.w / 2);
      const a1 = c.vertical ? Y(c.c + c.w / 2) : X(c.c + c.w / 2);
      const v0 = Math.round(a0), v1 = Math.round(a1);          // the road's two edges, along the street
      // one rectangle in the deck's own terms: u across the deck from its centreline, v along the street
      const band = (ua, ub, va, vb, style) => {
        const u0 = Math.min(ua, ub), u1 = Math.max(ua, ub);
        g.fillStyle = style;
        if (c.vertical) g.fillRect(Math.round(d + u0), va, Math.max(1, Math.round(u1 - u0)), vb - va);
        else g.fillRect(va, Math.round(d + u0), vb - va, Math.max(1, Math.round(u1 - u0)));
      };
      // the shade the bridge throws on the road. The sun in this city is in the north-west - its own
      // buildings throw their shade east and south - so the viaduct's shade falls the same way and not as
      // a ring round it: a wide band on the shaded side, and only a contact line on the other. That
      // asymmetry is what makes it read as something standing up instead of a stripe painted on the road.
      // Seven one-pixel steps rather than three wide ones, because a canvas pixel is four on his screen and
      // three steps at that size read as three stripes.
      for (const s of [-1, 1]) {
        const shaded = s > 0;                       // east of a north-south deck, south of an east-west one
        if (shaded) {
          const steps = [.38, .28, .20, .14, .09, .05, .02];
          for (let i = 0; i < steps.length; i++) {
            band(s * (HW + i), s * (HW + i + 1), v0 - 1, v1 + 1, 'rgba(20,15,10,' + steps[i] + ')');
          }
        } else {
          band(s * HW, s * (HW + 1), v0 - 1, v1 + 1, 'rgba(20,15,10,.22)');
        }
        // the wall carried on over the road: its lit coping inside, its own stone below
        band(s * (HW - 1.6), s * (HW - 0.6), v0, v1, '#c3bdb0');
        band(s * (HW - 0.6), s * HW, v0, v1, '#8e887b');
      }
      // the abutments: the masonry the deck lands on, one at each corner, standing proud of the wall and a
      // little past the pavement, with an outline under it and a lit top, so each reads as a block of stone
      // and not as a tab
      for (const s of [-1, 1]) {
        for (const end of [0, 1]) {
          const e = end ? v1 : v0, out = end ? 1 : -1;
          const u0 = s * (HW - 1.4), u1 = s * (HW + 3.4);
          band(u0, u1, e + out, e + out * 4, '#5e594e');
          band(u0, u1, e + out, e + out * 3, '#b8b2a4');
          band(u0, u1, e, e + out, '#a29b8c');
          band(s * (HW + 2.6), s * (HW + 3.4), e, e + out * 3, '#7d776a');
        }
      }
    }
  }

  // ---- the way in from a platform ----------------------------------------------------------------
  // A platform that leads nowhere is a station he cannot use. Each one gets a paved strip from the deck
  // out to the thing it is named after: the office door, the hospital wall, the university forecourt, the
  // street, and the alley up to the shop fronts. Drawn on the map's own 6px grid, once, like the deck.
  let PATHS_EL = null;
  // dir is the way the strip runs: 'x' east-west, 'y' north-south. The kerbs go down the two sides of
  // that run and the two ends stay open, so a strip 63 long still reads as a way through and not a slab.
  // At this size the canvas is ten art pixels across, so the paving is a plain tone with one faint joint
  // every few stones: anything busier reads as a rug.
  function pathCanvas(w, h, dir) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w / TRACK_K)); cv.height = Math.max(1, Math.round(h / TRACK_K));
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const pw = cv.width, ph = cv.height;
    g.fillStyle = '#e6d6b2'; g.fillRect(0, 0, pw, ph);
    const row = dir !== 'y';                            // the run is east-west, so the kerbs are top and bottom
    g.fillStyle = 'rgba(96,78,52,.16)';                 // a joint every four stones, along the way
    if (row) { for (let i = 3; i < pw; i += 4) g.fillRect(i, 0, 1, ph); }
    else { for (let i = 3; i < ph; i += 4) g.fillRect(0, i, pw, 1); }
    g.fillStyle = '#c7b189';                            // the kerb, one stone proud of the paving
    if (row) { g.fillRect(0, 0, pw, 1); g.fillRect(0, ph - 1, pw, 1); }
    else { g.fillRect(0, 0, 1, ph); g.fillRect(pw - 1, 0, 1, ph); }
    g.fillStyle = 'rgba(74,50,38,.5)';                  // and its edge, so the strip has a side
    if (row) { g.fillRect(0, 0, pw, 1); g.fillRect(0, ph - 1, pw, 1); }
    else { g.fillRect(0, 0, 1, ph); g.fillRect(pw - 1, 0, 1, ph); }
    return cv;
  }
  function pathsEl() {
    corridor();
    if (PATHS_EL && PATHS_EL.isConnected) return PATHS_EL;
    const box = document.createElement('div');
    box.className = 'rvpaths';
    box.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:1';
    for (const st of STATIONS) {
      const r = st.path;
      if (!r || !r.w || !r.h) continue;
      const d = document.createElement('div');
      d.className = 'rvpath';
      const cv = pathCanvas(r.w, r.h, r.dir);
      cv.style.cssText = 'display:block;width:' + r.w + 'px;height:' + r.h + 'px;image-rendering:pixelated';
      d.append(cv);
      d.style.cssText = 'position:absolute;left:0;top:0;transform:translate3d(' + r.x + 'px,' + r.y + 'px,0)';
      box.append(d);
    }
    stage().append(box);
    PATHS_EL = box;
    return box;
  }

  function trackEl() {
    corridor();
    if (TRACK_EL && TRACK_EL.isConnected) return TRACK_EL;
    const { ox: TRACK_OX, oy: TRACK_OY, w: TRACK_W, h: TRACK_H } = trackBox();
    const d = document.createElement('div');
    d.className = 'rvtrack';
    const cv = trackCanvas();
    cv.style.cssText = 'display:block;width:' + TRACK_W + 'px;height:' + TRACK_H + 'px;image-rendering:pixelated';
    d.append(cv);
    d.style.transform = 'translate3d(' + TRACK_OX + 'px,' + TRACK_OY + 'px,0)';
    // the viaduct is a raised line, so its deck and its shadow have to draw over the road and over the
    // traffic, and under the carriages that run on it: cars sit at 4000+, carriages at 4200+, so the
    // track sits between them. A player standing on the road used to watch the traffic drive over the
    // rails, which contradicts the one thing the user asked for: a train line up high.
    d.style.zIndex = '4100';
    stage().append(d);
    TRACK_EL = d;
    pathsEl();
    return d;
  }

  // ---- the name on the platform -------------------------------------------------------------------
  // A player has to be able to say where he is standing. The deck's canvas is drawn at a sixth of the
  // map's scale, so a name drawn into it would be two pixels tall and shapeless; the name is a real text
  // element instead, laid in the map at the platform's own size. It stays sharp at every zoom, and the
  // browser shapes the Arabic the way Arabic has to be shaped - joined, right to left - which no canvas
  // of ours can do at this resolution.
  // The full name is محطة X. On a board 190 wide at his phone's zoom the «محطة» costs the room the name
  // itself needs, so the board carries the name alone, which is the part he would say out loud.
  let PLAQUES = null;
  const PLAQUE_W = 190, PLAQUE_H = 46;
  function shortName(st) { return String(st.name).replace(/^\s*محطة\s*/, ''); }
  function plaquesEl() {
    corridor();
    if (PLAQUES && PLAQUES.isConnected) return PLAQUES;
    const box = document.createElement('div');
    box.className = 'rvplaq';
    // above the deck it stands on, below the carriages that run past it and below the player himself
    box.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:4300;pointer-events:none';
    for (const st of STATIONS) {
      const pl = platformOf(st);
      // a platform on the west or east leg is only a deck deep, so its board runs along the platform and
      // over the way in, never over the track; a north or south platform is a deck wide and the board sits
      // on it
      // the board stands at the far end of the platform, past where he boards: a name he cannot read
      // because he is standing in front of it is no name at all
      const off = PLAT_L / 2 - 10;
      let x, y;
      if (st.leg === 'east') { x = pl.x + pl.w - PLAQUE_W; y = pl.y + pl.h / 2 + off - PLAQUE_H / 2; }
      else if (st.leg === 'west') { x = pl.x; y = pl.y + pl.h / 2 + off - PLAQUE_H / 2; }
      else { x = pl.x + pl.w / 2 + off - PLAQUE_W / 2; y = pl.y + pl.h / 2 - PLAQUE_H / 2; }
      const d = document.createElement('div');
      d.className = 'rvplaqd';
      const nm = shortName(st);
      d.textContent = nm;
      // a long name gets a smaller face rather than a smaller board: the board is the same size on every
      // platform, so the row of them reads as one line of signs and not as nine different ones
      const fs = nm.length > 8 ? 24 : 30;
      d.style.cssText = 'position:absolute;left:0;top:0;box-sizing:border-box;'
        + 'display:flex;align-items:center;justify-content:center;'
        + 'width:' + PLAQUE_W + 'px;height:' + PLAQUE_H + 'px;'
        + 'background:#f2e7cf;color:#2f2b27;border:2px solid #4a3226;border-bottom-width:4px;'
        + 'font-family:"IBM Plex Sans Arabic","Noto Sans Arabic","Segoe UI",Tahoma,sans-serif;'
        + 'font-weight:700;font-size:' + fs + 'px;line-height:1;direction:rtl;white-space:nowrap;'
        + 'box-shadow:0 3px 0 rgba(30,24,18,.30);'
        + 'transform:translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
      box.append(d);
    }
    stage().append(box);
    PLAQUES = box;
    return box;
  }

  function trainSchedule(lane) {
    if (lane.sched) return lane.sched;
    const p = lanePath(lane);
    const stops = trainStops().map((st) => ({ st, s: sOf(lane, st) }));
    if (lane.dir < 0) stops.reverse();
    const segs = [];
    let t = 0;
    for (let i = 0; i < stops.length; i++) {
      const a = stops[i].s, b = stops[(i + 1) % stops.length].s;
      let len = lane.dir > 0 ? b - a : a - b;
      if (len <= 0) len += p.len;
      const dur = len / TR.speed * 1000;
      segs.push({ from: a, to: a + lane.dir * len, t0: t, dur, idx: i });
      t += dur;
      segs.push({ at: b, t0: t, dur: TR.dwell, dwell: true, idx: (i + 1) % stops.length });
      t += TR.dwell;
    }
    lane.sched = { segs, total: t, stops };
    return lane.sched;
  }

  function trainState(now, lane) {
    const ln = lane || LANES[TR.lane];
    const sc = trainSchedule(ln);
    const k = ((now % sc.total) + sc.total) % sc.total;
    for (const g of sc.segs) {
      if (k < g.t0 || k >= g.t0 + g.dur) continue;
      const s = g.dwell ? g.at : g.from + (g.to - g.from) * ((k - g.t0) / g.dur);
      const q = posOf(ln, s);
      const st = g.dwell ? (sc.stops[g.idx] ? sc.stops[g.idx].st : null) : null;
      const nx = sc.stops[(g.idx + 1) % sc.stops.length];
      return { s, x: q.x, y: q.y, ang: q.ang, dwell: !!g.dwell, station: st, next: nx ? nx.st : null, lane: ln };
    }
    const q0 = posOf(ln, 0);
    return { s: 0, x: q0.x, y: q0.y, ang: q0.ang, dwell: false, station: null, next: sc.stops[0] ? sc.stops[0].st : null, lane: ln };
  }

  // the wait at a platform with three trains running: the soonest of the three, and 0 while one stands there
  function soonest(st) {
    phases();
    let best = 1e9;
    for (const T of TRAINS) {
      const s = stateOf(T);
      if (s.dwell && s.station && s.station.id === st.id) return 0;
      const w = secondsUntil(nowOf(T) + T.ph, st);
      if (w < best) best = w;
    }
    return best === 1e9 ? 0 : best;
  }

  // how long until a train stands at this platform, in seconds
  function secondsUntil(now, st) {
    const ln = LANES[TR.lane];
    const sc = trainSchedule(ln);
    const k = ((now % sc.total) + sc.total) % sc.total;
    const want = sOf(ln, st);
    let best = 1e9;
    for (const g of sc.segs) {
      if (!g.dwell) continue;
      if (Math.abs(g.at - want) > 4) continue;
      let dt = g.t0 - k;
      if (dt < 0) dt += sc.total;
      if (dt < best) best = dt;
    }
    return best === 1e9 ? 0 : best / 1000;
  }

  // the door band of the front carriage, in the world: 15px back from the nose, on the side of the train
  // that faces the platform. On the east leg that is straight to the west, the same place it has always
  // been; on a curve it follows the carriage round, which is what the player rides at
  function doorPos(st) {
    const c = Math.cos(st.ang), sn = Math.sin(st.ang);
    return { x: st.x - sn * (TR.w / 2 - 6) - c * 15, y: st.y + c * (TR.w / 2 - 6) - sn * 15 };
  }

  function trainCarEl(T, i) {
    if (T.els[i] && T.els[i].isConnected) return T.els[i];
    const d = document.createElement('div');
    d.className = 'rvh rvtrain';
    d.setAttribute('data-rvh', 'train-' + T.i + '-' + i);
    const cv = document.createElement('canvas');
    cv.className = 'rvcv';
    cv.width = 8; cv.height = 26;
    cv.style.cssText = 'display:block;width:' + (8 * ART) + 'px;height:' + (26 * ART) + 'px;image-rendering:pixelated';
    d.append(cv);
    stage().append(d);
    T.els[i] = d;
    return d;
  }

  let TRAIN_SPR = null, TRAIN_SPR_LIT = null;
  // The carriage is drawn the way the rest of the street is drawn, not from straight above: the flank
  // that faces the platform is the face you read, with three bands of windows and the doors in the
  // middle of them, and the roof runs away from it as a lighter band. The first attempt striped the
  // whole box across its width, which at this size read as a barber pole rather than a train.
  function trainSprite(lit) {
    if (lit ? TRAIN_SPR_LIT : TRAIN_SPR) return lit ? TRAIN_SPR_LIT : TRAIN_SPR;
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
      4: lit ? '#ffe6a8' : '#8fb4c6',   // glass, lit from inside while someone is aboard
      5: '#bdb5a2',   // the door leaf
      6: '#efe9d8',   // roof
      7: '#d9d1bd',   // the roof line
      8: '#4a4238',   // front and back faces
      9: '#a35f4d',   // the line's colour, the red the university roof wears
      10: '#fffbe6',  // the headlight, at the front
      11: '#3b3730',  // the open doorway
    };
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    compose(lay, cols, g);
    if (lit) TRAIN_SPR_LIT = cv; else TRAIN_SPR = cv;
    return cv;
  }

  // A two-tone horn, made here rather than asked of the sound layer: it has to sound before the train
  // moves and again as it comes into a platform, and neither of those is a queue it can wait behind.
  let AC = null;
  function horn(who, long) {
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      const t0 = AC.currentTime, dur = long ? 1.15 : 0.5;
      const out = AC.createGain();
      out.gain.setValueAtTime(0.0001, t0);
      out.gain.linearRampToValueAtTime(0.13, t0 + 0.05);
      out.gain.setValueAtTime(0.13, t0 + dur - 0.14);
      out.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      out.connect(AC.destination);
      const T = who || rideT();
      T.horns = (T.horns || 0) + 1;
      T.lastHorn = long ? 'long' : 'short';
      for (const f of [311, 370, 466]) {
        const o = AC.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f, t0);
        o.frequency.linearRampToValueAtTime(f * 0.975, t0 + dur);
        const g2 = AC.createGain();
        g2.gain.value = f === 370 ? 0.5 : 0.28;
        o.connect(g2); g2.connect(out);
        o.start(t0); o.stop(t0 + dur + 0.02);
      }
    } catch (e) { /* no audio, no horn: the train still runs */ }
  }

  // how far the train still has to go to the next platform, along its own lane
  function toNextStop(st) {
    if (!st.next) return 1e9;
    const len = lanePath(st.lane).len;
    return (((sOf(st.lane, st.next) - st.s) * st.lane.dir) % len + len) % len;
  }

  function placeTrain(T) {
    const st = stateOf(T);
    const lit = !!(TR.riding && TR.rideIdx === T.i);
    // the horn: a short blast as it starts away from a platform, a longer one as it comes in, never on a
    // timer and never twice for the same stop, and one horn per train
    if (T.wasDwell === true && !st.dwell) horn(T, false);
    if (st.dwell) T.hornFor = null;
    else if (st.next && T.hornFor !== st.next.id && toNextStop(st) < 340) { T.hornFor = st.next.id; horn(T, true); }
    // every stop, the rider is told which station comes next. It used to be said once, at boarding, and
    // never again: the bubble still read «المحطة الجاية: الحدائق» two stations later.
    // While the doors are open the line has to agree with the button: the button offers «انزل» for the
    // station he is standing at, so the line names that station and not the one after it. It becomes the
    // next-stop line the moment the train pulls out.
    if (lit && st.dwell && st.station && T.said !== st.station.id) {
      T.said = st.station.id;
      rideLine('المحطة: ' + st.station.name);
    }
    // between stations the line stands, and is put back if anything else spoke over it
    if (lit && !st.dwell && st.next) {
      const t0 = nowOf(T);
      // T.wasDwell is still true on the frame the doors shut, so the switch happens at the departure
      // rather than up to five seconds after it
      if (!T.lineAt || t0 - T.lineAt > 5000 || T.lineAt > t0 || T.wasDwell) { T.lineAt = t0; rideLine('المحطة الجاية: ' + st.next.name); }
    }
    T.wasDwell = !!st.dwell;
    T.s = st.s;
    for (let i = 0; i < TR.cars; i++) {
      const d = trainCarEl(T, i);
      const p = posOf(st.lane, st.s - st.lane.dir * i * (TR.len + TR.gap));
      const y = p.y;
      // The carriage is drawn for one view: nose up, flank on its left. Rotating it keeps the flank toward
      // the viewer while the train runs east or south. Running west or north the rotation alone would turn
      // the roof to the camera, so those two are mirrored in their own frame and the flank faces out again.
      const flip = Math.cos(p.ang) < -0.001 || Math.sin(p.ang) < -0.001;
      d.style.transform = 'translate3d(' + Math.round(p.x - TR.w / 2) + 'px,' + Math.round(p.y - TR.len / 2) + 'px,0)'
        + ' rotate(' + (p.ang + Math.PI / 2) + 'rad)' + (flip ? ' scaleX(-1)' : '');
      d.style.zIndex = String(Math.round(y + 60) + 4200);
      const cv = d.firstChild;
      // the windows light up while he is aboard, and go out when he steps off
      if (cv.__lit !== lit) {
        const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, cv.width, cv.height);
        g.drawImage(trainSprite(lit), 0, 0);
        cv.__lit = lit;
      }
    }
    return st;
  }

  // The button used to exist only while the train was physically standing at the platform: four and a
  // half seconds, and a player who looked away missed the stop and waited a whole lap for the next one.
  // The window is that dwell widened by GRACE at both ends, so the platform answers from the moment the
  // train is visibly there until a moment after it pulls out - no timing skill required.
  const GRACE = 2600;
  function stationWithin(T, graceMs) {
    phases();
    const ln = LANES[TR.lane], sc = trainSchedule(ln);
    const k = ((nowOf(T) + T.ph) % sc.total + sc.total) % sc.total;
    for (const g of sc.segs) {
      if (!g.dwell) continue;
      if (k < g.t0 - graceMs || k > g.t0 + g.dur + graceMs) continue;
      const st = sc.stops[g.idx] ? sc.stops[g.idx].st : null;
      if (!st) continue;
      const nx = sc.stops[(g.idx + 1) % sc.stops.length];
      return { station: st, next: nx ? nx.st : null };
    }
    return null;
  }

  // Which of the three is at the platform he is on. With one train the answer was "the train";
  // now it is whichever consist is standing there or about to, and the nearest one if two ever are.
  let NEAR_AT = null;
  function boardable(x, y) {
    phases();
    let best = null;
    for (const T of TRAINS) {
      const st = stateOf(T);
      const here = (st.dwell && st.station) ? { station: st.station, next: st.next } : stationWithin(T, GRACE);
      if (!here) continue;
      // the train is at a station, so the platform there is where he gets on. It is a rectangle
      // against the deck on whichever leg that station stands on, and he has to be on it.
      const pl = platformOf(here.station);
      // one radius, not two: the platform sign calls the train out from 40 units (platformHint), so the
      // button has to answer from 40 as well. At 26 there was a 14-unit ring where the game told the
      // player the train was coming and boarding could never be offered - the playtester stood in it.
      const pad = 40;
      if (x < pl.x - pad || x > pl.x + pl.w + pad || y < pl.y - pad || y > pl.y + pl.h + pad) continue;
      const d = Math.hypot(x - (pl.x + pl.w / 2), y - (pl.y + pl.h / 2));
      if (!best || d < best.d) best = { T: T, st: st, here: here, d: d };
    }
    return best;
  }

  function trainNear(x, y) {
    NEAR_AT = { x: x, y: y };
    if (TR.riding) {
      const T = rideT();
      const st = stateOf(T);
      // The way off is the door he is standing in, and it is offered while the train stands at a
      // platform - not for a moment after it pulls out. Widening this to a timer is what left the
      // playtester on open track, 1,700 past الحدائق, pressing «انزل» into a ride with no station line.
      if (st.dwell && st.station) return { id: 'train', action: 'alight', label: 'انزل', kind: 'vehicle', station: st.station, d: 0 };
      return null;
    }
    const b = boardable(x, y);
    if (!b) return null;
    return { id: 'train', action: 'board', label: 'اركب', kind: 'vehicle', station: b.here.station, d: Math.round(b.d), train: b.T.i };
  }

  function trainAct() {
    if (TR.riding) {
      const T = rideT();
      const st = stateOf(T);
      // A press that arrives after the doors shut does nothing at all: he stays on the train and rides
      // on to the next stop, with his station line and countdown exactly as they were. Half-getting off
      // - standing on the ballast between stations with the line gone blank - is worse than not stopping.
      if (!(st.dwell && st.station)) return null;
      const stn = st.station;
      TR.riding = false;
      // he steps off onto the platform beside the door, and everything he was is put back: drawn again,
      // standing on his own feet, free to act. Nothing of his state was touched while he rode.
      const pl = platformOf(stn);
      const spot = { x: Math.round(pl.x + pl.w / 2), y: Math.round(pl.y + pl.h / 2) };
      showPlayer(true);
      if (CITY && CITY.sfxAt) CITY.sfxAt('step', spot.x, spot.y, { volume: 0.18 });
      say('نزلت في ' + stn.name + '.', 3400);
      freezeTrain(T);
      T.holdUntil = Date.now() + 700;                  // he is off before it pulls out
      return spot;
    }
    const b = NEAR_AT ? boardable(NEAR_AT.x, NEAR_AT.y) : null;
    if (!b) return null;
    const st = b.st, stn = b.here.station, nx = b.here.next;
    TR.riding = true;
    TR.rideIdx = b.T.i;
    b.T.said = stn.id;                                  // the station he boarded at is not "next"
    showPlayer(false);                                   // he is inside the train now, not in its doorway
    // No station on a loop is the end of the ride. Boarding at النهاية used to say «دي آخر محطة. انزل هنا.»
    // and the train then carried on to البداية, so the line told a rider to get off at a stop that is the
    // end of nothing. Every station now says the same thing on boarding - the station he is on - and the
    // next-stop line takes over the moment the doors shut.
    if (nx) rideLine('ركبت القطر. المحطة: ' + stn.name);
    else say('ركبت القطر.', 4200);
    freezeTrain(b.T);
    b.T.holdUntil = Date.now() + 1400;                  // he is aboard before it moves
    const q = doorPos(st);
    return { x: Math.round(q.x), y: Math.round(q.y) };
  }

  function stepRide() {
    const st = stateOf(rideT());
    const q = doorPos(st);
    return { x: Math.round(q.x), y: Math.round(q.y) };
  }

  // ---- standing on a platform ------------------------------------------------------------------
  // A phone player stands at the platform with no idea whether the train is a second or a minute away,
  // and there is nothing on the sign he can read. While he waits, the train says when it is coming.
  let HINT = 0;
  function platformHint(now, p) {
    if (!p || p.x == null || DRIVE) return;
    let here = null, nd = 1e9;
    for (const s of trainStops()) {
      const pl = platformOf(s);
      if (p.x < pl.x - 40 || p.x > pl.x + pl.w + 40 || p.y < pl.y - 40 || p.y > pl.y + pl.h + 40) continue;
      const d = Math.hypot(p.x - (pl.x + pl.w / 2), p.y - (pl.y + pl.h / 2));
      if (d < nd) { nd = d; here = s; }
    }
    if (!here) return;
    // with three trains the wait is the soonest of the three, and if one is standing here there is nothing
    // to say at all
    phases();
    let wait = 1e9;
    for (const T of TRAINS) {
      const st = stateOf(T);
      if (st.dwell && st.station && st.station.id === here.id) return;   // it is standing here
      const w = secondsUntil(nowOf(T) + T.ph, here);
      if (w < wait) wait = w;
    }
    // once a second, one second at a time: the countdown used to be re-said every eleven seconds, so the
    // number moved in eleven-second steps and read as broken
    if (now - HINT < 1000) return;
    HINT = now;
    say(wait <= 5 ? 'القطر قرّب، استنى.' : ('القطر جاي بعد ' + Math.round(wait) + ' ثانية.'), 2600);
  }

  // ---- hiding indoors: the street's traffic belongs to the street ---------------------------------
  let SHOWN = true;
  function showAll(on) {
    if (on === SHOWN) return;
    SHOWN = on;
    for (const v of VEH.values()) if (v.el) v.el.style.visibility = on ? '' : 'hidden';
    for (const v of TRAFFIC) if (v.el) v.el.style.visibility = on ? '' : 'hidden';
    for (const T of TRAINS) for (const d of T.els) if (d) d.style.visibility = on ? '' : 'hidden';
    if (TRACK_EL) TRACK_EL.style.visibility = on ? '' : 'hidden';
  }

  // ---- one frame ------------------------------------------------------------------------------
  function tick(dt, p) {
    if (!CITY) return null;
    const now = clockNow();
    const inCity = CITY.inCity ? !!CITY.inCity() : true;
    showAll(inCity);
    if (!inCity) return null;
    if (TRAIN_ON) {
      // the hold is measured on the wall clock, not the train's own: the train's clock is the frozen one
      for (const T of TRAINS) {
        if (T.freezeT != null && Date.now() >= T.holdUntil) releaseTrain(T);
        placeTrain(T);
      }
      trackEl();
      plaquesEl();
      // The deck has to draw over the road and over the traffic, and under the carriages that run on it.
      // A fixed number cannot do that: the cars and the carriages are both sorted by their own y (cars at
      // y+4030, carriages at y+4260), so the only place "between them" is a number that moves with the
      // ground he is standing on. Tied to his y it is over the cars he can see and under the train he can
      // see, which is the picture the user asked for: a train line up high.
      if (TRACK_EL) TRACK_EL.style.zIndex = String(Math.round((p && p.y != null ? p.y : 0)) + 4150);
      // the platform's name rides with the deck for the same reason: over the deck it stands on, under the
      // carriages that run past it and under him
      if (PLAQUES) PLAQUES.style.zIndex = String(Math.round((p && p.y != null ? p.y : 0)) + 4180);
    }
    if (TRAIN_ON && TR.riding) return stepRide();
    if (TRAIN_ON) platformHint(now, p);
    // the street's own traffic drives whether or not the player is sitting in a car: he should meet it
    stepTraffic(Math.min(dt || 0.016, 0.05), p || { x: 0, y: 0 });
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
    // a car that is driving the street is as solid as a parked one: nobody walks through it
    for (const v of TRAFFIC) {
      if (v.fade < 0.4) continue;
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
      for (const T of TRAINS) {
        const st = stateOf(T);
        out.push({ id: T.i === 0 ? 'train' : 'train' + (T.i + 1), kind: 'train', x: Math.round(st.x), y: Math.round(st.y), angle: +st.ang.toFixed(3), speed: st.dwell ? 0 : TR.speed, at: st.station ? st.station.name : null, riding: TR.riding && TR.rideIdx === T.i });
      }
    }
    return out;
  }

  function train() {
    const T0 = rideT();
    const st = stateOf(T0);
    const p = lanePath(st.lane);
    return {
      lane: st.lane.id, dir: st.lane.dir, s: Math.round(st.s), ring: Math.round(p.len),
      x: Math.round(st.x), y: Math.round(st.y), angle: +st.ang.toFixed(3),
      at: st.station ? st.station.name : null, atId: st.station ? st.station.id : null,
      stopS: st.station ? Math.round(sOf(st.lane, st.station)) : null,
      dwell: st.dwell, held: T0.freezeT != null, next: st.next ? st.next.name : null,
      horns: T0.horns || 0, lastHorn: T0.lastHorn || null, lit: !!TR.riding,
      riding: TR.riding, train: T0.i,
      // what the platform sign counts down to, per station, so a test can hold it against the real arrival
      stations: trainStops().map((s) => {
        const c = stationCentre(s);
        return { id: s.id, name: s.name, leg: s.leg, at: s.at, x: c.x, y: c.y, platform: platformOf(s), path: s.path, s: Math.round(sOf(st.lane, s)), until: Math.round(soonest(s)) };
      }),
    };
  }

  function city(h) {
    CITY = h || {};
    LAYER = null;               // ask for it fresh: the handover can arrive before app.js has built it
    stage();
    // the five stations go out to the rest of the city here: the picker and the quests read ART_STATIONS,
    // and pixel.js used to publish it. Nobody called stations(), so it stayed empty and the stations were
    // drawn on the ring but missing from the picker and the quests.
    stations();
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
    // the cars driving the street: what a test watches to see them move, stop and pull round
    traffic: function () {
      return TRAFFIC.map((v) => ({ id: v.spec.id, dir: v.dir, x: Math.round(v.x), y: Math.round(v.y), angle: +v.ang.toFixed(3), speed: Math.round(v.speed), fade: +v.fade.toFixed(2), waiting: v.gap > 0 }));
    },
    driving: function () { return DRIVE ? DRIVE : null; },
    riding: function () { return !!TR.riding; },
    // every consist, not just the one being ridden: a test holds all three against the same schedule
    trains: function () {
      phases();
      return TRAINS.map((T) => {
        const st = stateOf(T);
        return { i: T.i, phase: Math.round(T.ph), s: Math.round(st.s), x: Math.round(st.x), y: Math.round(st.y), angle: +st.ang.toFixed(3),
          at: st.station ? st.station.name : null, atId: st.station ? st.station.id : null, dwell: st.dwell,
          held: T.freezeT != null, riding: TR.riding && TR.rideIdx === T.i, next: st.next ? st.next.name : null, horns: T.horns || 0 };
      });
    },
    // the wait a rider faces at a platform, per station, with every train running
    waits: function () {
      return trainStops().map((s) => ({ id: s.id, name: s.name, wait: Math.round(soonest(s)) }));
    },
    // what a test or a sign wants to read: where everything is and what state it is in
    state: function () {
      const el = CITY && CITY.playerEl ? CITY.playerEl() : null;
      return { driving: DRIVE, riding: TR.riding, shown: SHOWN, dbg: DBG, vehicles: list(), train: train(), trains: window.Vehicles.trains(),
        playerHidden: !!(el && el.style && el.style.getPropertyValue('display') === 'none') };
    },
    // one lane's centreline: where it is, which way it faces, and how long it is. A read, not a state:
    // it is the same answer before and after a frame, so a test can walk a whole lap in one go.
    lane: function (i, s) {
      const ln = LANES[i || 0];
      const p = lanePath(ln);
      const q = at(ln, s == null ? 0 : s);
      return { id: ln.id, dir: ln.dir, len: p.len, x: +q.x.toFixed(2), y: +q.y.toFixed(2), ang: +q.ang.toFixed(5), deck: deckW(), width: TR.w };
    },
    // every station's platform and path in the world, and where the ring's deck actually reaches, so a
    // test can hold the drawing against the walk bound and the city without reading the code
    stations: function () {
      return STATIONS.map((s) => {
        const c = stationCentre(s);
        return { id: s.id, name: s.name, leg: s.leg, at: s.at, x: c.x, y: c.y, platform: platformOf(s), path: s.path, s: Math.round(sOf(LANES[0], s)) };
      });
    },
    ring: function () {
      const p = lanePath(LANES[0]);
      return { x0: RING.x0, x1: RING.x1, y0: RING.y0, y1: RING.y1, r: RING.r, deck: deckW(), reach: +deckReach().toFixed(1),
        outer: { x0: RING.x0 - deckReach(), x1: RING.x1 + deckReach(), y0: RING.y0 - deckReach(), y1: RING.y1 + deckReach() },
        inner: { x0: RING.x0 + deckReach(), x1: RING.x1 - deckReach(), y0: RING.y0 + deckReach(), y1: RING.y1 - deckReach() },
        len: { down: Math.round(lanePath(LANES[0]).len), up: Math.round(lanePath(LANES[1]).len) } };
    },
    // the palette and the grid, so anything drawing beside a vehicle matches it
    ART: ART,
  };
})();
