// نسخي v0.5 pixel scene: the whole static world drawn on one small canvas.
// 1 art pixel = PX world px, the same grid as the 16x16 Kenney characters. CC0 art: see ASSETS.md.
const PX = 6;
const U = PX;                       // one art pixel in world units
// The map grew by a margin on all four sides so the railway can run round the city instead of through
// it: 310 west, 320 east, 330 north, 386 south. These are the numbers the ring is drawn against, so they
// are not free to drift. CITY is the plan as it was, and anything that must NOT grow with the map - the
// street, its kerbs and markings, the old metro deck - is drawn against CITY, so it ends exactly where it
// ends today and the railway never has to bridge a road.
//
// Then the town got four times the ground: 3295 west and east, 1845 north and south more, same centre
// (1485, 535). The old town keeps every number it had; the new ground is laid outside it and reads the
// same EXT. The one thing another file has to agree on is the rectangle the railway ring takes: RING is
// its centreline, RING.deck is how far the deck reaches either side of it, and the outer edge of the deck
// stays inside the walkable margin by the same 40 units it does today.
const CITY = { x: -1500, y: -980, w: 5960, h: 2974 };
// The map as it stood at 0022: the town, the four districts and the boulevard round them. It keeps its
// own rectangle because it is drawn on its own canvas - the ground is sixteen times the original area now
// and one surface that size does not survive on a phone.
const CORE = { x: -5105, y: -3155, w: 13180, h: 7380 };
// Sixteen times the original area, same centre (1485, 535). Four new regions sit outside CORE: coast
// west, desert east, forest north, parkland south.
const EXT = { x: -12895, y: -6845, w: 27560, h: 14760 };
// The rectangle the railway takes. It is the city's, not the world's: the town and its four districts,
// inset 200 from the core canvas, so the train runs round the city on the ring boulevard and not round
// the whole map through the sea and the sand. The whole-map rectangle 0024 published is kept below as
// RING_OUTER, published under its own name, and nothing in this file reads it.
const RING = { x: CORE.x + 200, y: CORE.y + 200, w: CORE.w - 400, h: CORE.h - 400, deck: 48 };
const RING_OUTER = { x: EXT.x + 200, y: EXT.y + 200, w: EXT.w - 400, h: EXT.h - 400, deck: 48 };
// The edge of the world: a 96-wide hedge band on every side, a fence along its inner face, and a walk
// bound a step inside that. These live here, at the top, rather than inside the drawing, because the
// clamp needs them before the first frame: a boundary the art draws and the movement clamps have to be
// one boundary, and a copy of it kept in another file goes stale the next time the map grows.
// A perimeter road just inside the walk bound, so no road runs off the edge of the world: 320 wide, its
// centreline 412 in from the hedge on the north and south and 312 in on the east. There is no west leg
// because the west edge is sea; the coast road is that side of the loop.
// The coastline, in one place: the sea stops on this line, the beach starts on it, the shallow water is
// measured from it and the surf runs along it. Two copies of it would drift and the waterline would stop
// agreeing with the sand.
// absolute, not measured off the world edge: the sea can grow west and the sand stays where it is.
// The waterline is 240 west of where it was, so the beach is wider toward the water and no building
// that already has a door on the coast is touched.
const SHORE = (y) => -9535 + Math.sin(y / 900) * 300 + Math.sin(y / 250) * 70;
const PERIM = { n: EXT.y + 412, s: EXT.y + EXT.h - 412, e: EXT.x + EXT.w - 312 };
const EDGE = 96;
const FENCE = { x0: EXT.x + EDGE, y0: EXT.y + EDGE, x1: EXT.x + EXT.w - EDGE, y1: EXT.y + EXT.h - EDGE };
window.ART_WALK = { x0: FENCE.x0 + 16, y0: FENCE.y0 + 16, x1: FENCE.x1 - 16, y1: FENCE.y1 - 16 };
// Both ring rectangles are published here, the moment this script loads, because the railway builds its
// track from them and must not wait for the ground to be drawn. ART_RING is the city's ring - the one
// the train runs round. ART_RING_OUTER is the whole-map rectangle, kept for anything that still reads it.
const ringBox = (r) => ({
  x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h, deck: r.deck,
  outer: { x0: r.x - r.deck, y0: r.y - r.deck, x1: r.x + r.w + r.deck, y1: r.y + r.h + r.deck },
  inner: { x0: r.x + r.deck, y0: r.y + r.deck, x1: r.x + r.w - r.deck, y1: r.y + r.h - r.deck },
});
window.ART_RING = ringBox(RING);
window.ART_RING_OUTER = ringBox(RING_OUTER);
const BUILD = { w: 2420, h: 1100 };
const C = {
  out: '#4a3226', out2: '#6b4a33',
  capL: '#f0dfbe', cap: '#d9c09a', capD: '#c2a67e', face: '#a98763', faceL: '#bd9a74', faceD: '#7d6045', shade: 'rgba(34,40,58,.26)',
  wood: '#dcbd8c', woodL: '#cfae7b', tile: '#ebe3d3', tileD: '#ddd3bf', teal: '#d3e4e0', tealD: '#b9d2cd', check: '#f1e8d4', checkD: '#e0cfae',
  grass: '#8fbd74', grassD: '#7aa862', walk: '#e6d6b2', walkD: '#c7b189', road: '#454d57', line: '#ece3c6',
  plant: '#5f9a63', plantD: '#42724a', plantL: '#7fb67f', pot: '#bf7a58', potD: '#96593d',
  deskW: '#c79a66', deskD: '#a67a4a', deskT: '#e0b982', blue: '#6f8fa6', blueD: '#4f6c82', blueL: '#8aa8bb',
  green: '#8b9a6b', greenD: '#68774d', greenL: '#a3b183',
  metal: '#cfd4d3', metalL: '#e7ebe9', metalD: '#9aa3a2', dark: '#3b3f3e', darkL: '#55595a', screen: '#9fd0e0', glass: '#bcd9e4', white: '#f7f2e8',
  red: '#c0503f', yellow: '#e0b64a', amber: '#e0793f', cream: '#f2e7cf',
};
const SEATS = [];               // every chair the scene draws becomes a seat the room can offer
const DRAWN = [];               // every other piece of furniture, registered where it is drawn
const LIVE = [];                // things that should keep moving: screens, water, washing drums
// Real boats on the sea, not painted ones: they ride the swell, swing on their lines and one runs along
// the coast. They are their own list because drawScene clears LIVE every time it paints (it paints twice,
// once plain and once with the sheets loaded), so anything pushed from the ground pass would be wiped
// before the first frame. makePlan pushes them in after the last paint instead.
const BOATS = [
  { x: -10080, y: -2600, w: 300, h: 120, ph: 0.0, swing: 12 },
  { x: -10560, y: -700, w: 260, h: 104, ph: 1.7, swing: 9 },
  { x: -9720, y: 1600, w: 330, h: 132, ph: 3.1, swing: 14 },
  { x: -10310, y: 3600, w: 280, h: 112, ph: 4.4, swing: 10 },
  { x: -11020, y: 5400, w: 340, h: 136, ph: 5.2, swing: 6, run: 700 },
];
const boatLive = () => BOATS.map((b) => ({ k: 'boat', x: b.x, y: b.y, bx: b.x, by: b.y, w: b.w, h: b.h, ph: b.ph, swing: b.swing, run: b.run || 0 }));
const reg = (k, x, y, w, h) => { DRAWN.push({ k: k, x: x, y: y, w: w, h: h }); };
let _img = null;
const loadSheet = () => new Promise((res) => { if (_img) return res(_img); const i = new Image(); i.onload = () => { _img = i; res(i); }; i.onerror = () => res(null); i.src = '/assets/kenney/urban-tilemap-packed.png'; });
let _img2 = null;
const loadIndoors = () => new Promise((res) => { if (_img2) return res(_img2); const i = new Image(); i.onload = () => { _img2 = i; res(i); }; i.onerror = () => res(null); i.src = '/assets/kenney/roguelike-indoors.png'; });
// one room at a time: flip this off to fall straight back to the hand-drawn furniture
const KENNEY_FURNITURE = false;   // looked at on screen: the flat tiles read plainer than the hand-drawn chairs

function drawScene(cv, sheet, sheet2) {
  LIVE.length = 0;
  const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const OX = Math.round(CORE.x / PX), OY = Math.round(CORE.y / PX);
  const ax = (x) => Math.round(x / PX) - OX, ay = (y) => Math.round(y / PX) - OY;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; const X = ax(x), Y = ay(y); ctx.fillRect(X, Y, Math.max(1, ax(x + w) - X), Math.max(1, ay(y + h) - Y)); };
  const spr = (sx, sy, sw, sh, wx, wy) => { if (sheet) ctx.drawImage(sheet, sx, sy, sw, sh, ax(wx), ay(wy), sw, sh); };
  // a tile out of the Kenney indoor pack, drawn centred on wx with its base at wy
  const ind = (sx, sy, sw, sh, wx, wy, wide) => {
    if (!sheet2 || !KENNEY_FURNITURE) return false;
    const W = Math.round((wide || 96) / PX), H = Math.round(W * sh / sw);
    ctx.drawImage(sheet2, sx, sy, sw, sh, ax(wx) - Math.round(W / 2), ay(wy) - H, W, H);
    return true;
  };
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  // a stable per-tile number, so the same floor looks the same every frame but no two tiles match
  const tileNoise = (i, j) => { let n = (i * 73856093) ^ (j * 19349663) ^ 0x9e3779b9; n = (n ^ (n >>> 13)) >>> 0; return (n % 1000) / 1000; };
  const fillPat = (x, y, w, h, a, b, step, kind) => {
    R(x, y, w, h, a);
    const x0 = ax(x), y0 = ay(y), x1 = ax(x + w), y1 = ay(y + h);
    ctx.fillStyle = b;
    // tone only: a floor is a surface, not a grid. No per-tile outline, or the room reads as bathroom tiling.
    const cell = (cx, cy, cw, ch, i, j) => {
      const n = tileNoise(i, j);
      if (n > 0.55) { ctx.fillStyle = 'rgba(0,0,0,' + (0.022 + (n - 0.55) * 0.11).toFixed(3) + ')'; ctx.fillRect(cx, cy, cw, ch); }
      else if (n < 0.30) { ctx.fillStyle = 'rgba(255,255,255,' + (0.016 + (0.30 - n) * 0.10).toFixed(3) + ')'; ctx.fillRect(cx, cy, cw, ch); }
    };
    if (kind === 'plank') { for (let yy = y0; yy < y1; yy += 5) { ctx.fillRect(x0, yy, x1 - x0, 1); const off = ((yy - y0) / 5 % 2) * 9; for (let xx = x0 + off; xx < x1; xx += 18) ctx.fillRect(xx, yy, 1, 5); } }
    else if (kind === 'check') {
      for (let yy = y0, j = 0; yy < y1; yy += step, j++) for (let xx = x0, i = 0; xx < x1; xx += step, i++) {
        const cw = Math.min(step, x1 - xx), ch = Math.min(step, y1 - yy);
        if ((i + j) % 2 === 0) { ctx.fillStyle = b; ctx.fillRect(xx, yy, cw, ch); }
        cell(xx, yy, cw, ch, i, j);
      }
    }
    else if (kind === 'grid') {
      for (let yy = y0, j = 0; yy < y1; yy += step, j++) for (let xx = x0, i = 0; xx < x1; xx += step, i++) cell(xx, yy, Math.min(step, x1 - xx), Math.min(step, y1 - yy), i, j);
      // one faint seam every third tile in each direction: enough to say "laid floor", not enough to draw a grid
      ctx.fillStyle = 'rgba(60,40,20,.085)';
      for (let xx = x0, i = 0; xx < x1; xx += step, i++) if (i % 3 === 0) ctx.fillRect(xx, y0, 1, y1 - y0);
      for (let yy = y0, j = 0; yy < y1; yy += step, j++) if (j % 3 === 0) ctx.fillRect(x0, yy, x1 - x0, 1);
    }
  };
  ctx.clearRect(0, 0, cv.width, cv.height);

  // ---------- outside ----------
  R(EXT.x, EXT.y, EXT.w, EXT.h, C.grass);
  // the grass speckle is a density, not a count: the margin made the ground 1.37 times the area, and a
  // fixed 1500 dots spread over that much more grass read as a flat green field with a few flecks on it
  const SPECKLE = Math.round(1500 * (EXT.w * EXT.h) / (CITY.w * CITY.h));
  ctx.fillStyle = C.grassD; for (let i = 0; i < SPECKLE; i++) { ctx.fillRect((rnd() * cv.width) | 0, (rnd() * cv.height) | 0, 2, 1); }

  // ---------- the ground the old town now stands in the middle of ----------
  // Four times the area, and the town used to sit in a field that stopped three hundred units from its
  // own kerbs. This pass lays ground only: a ring boulevard on the line the old margin ran, main and
  // side streets out to the new edge, and the blocks between them dressed for their district. Nothing
  // is built on it - no building, door, character or interior is added here - and the plots are left
  // empty on purpose, which is why each block says what it is by its surface and its plot lines.
  // Every number below is laid inside the railway ring's inner edge (RING, at the top of the file), so
  // the ground never runs under the track and never has to be redrawn if the track moves.
  {
    // the ground stops short of the ring by VERGE, so there is grass to stand on between the track and
    // the first block and the edge of the map reads as a margin instead of a wall
    const VERGE = 260;
    // The ring this canvas was drawn with, not RING: RING now measures the whole map and sits four
    // regions away, and reading it here would lay the districts across the coast and the desert.
    // The rectangle this canvas was drawn with. It is the same rectangle ART_RING publishes, written out
    // here so the drawing does not depend on a name another file may change.
    const CRING = { x: CORE.x + 200, y: CORE.y + 200, w: CORE.w - 400, h: CORE.h - 400 };
    const RG = { x0: CRING.x + RING.deck + VERGE, y0: CRING.y + RING.deck + VERGE, x1: CRING.x + CRING.w - RING.deck - VERGE, y1: CRING.y + CRING.h - RING.deck - VERGE };
    // the map as it stood before the enlargement. The boulevard runs on this line and the old margin
    // band inside it stays grass, so the town still ends where it ended and the new streets begin there
    const OLD = { x0: -1810, y0: -1310, x1: 4780, y1: 2380 };
    const PAVE = 44;                       // pavement each side of every street
    const HR = [], VR = [];                // streets, in two passes so a junction is clean asphalt
    const hRoad = (xa, xb, yc, w, main) => HR.push({ xa: Math.min(xa, xb), xb: Math.max(xa, xb), yc, w, main });
    const vRoad = (ya, yb, xc, w, main) => VR.push({ ya: Math.min(ya, yb), yb: Math.max(ya, yb), xc, w, main });
    // the boulevard round the old town, on the old margin line: 260 wide with a pavement each side
    const BW = 160;
    hRoad(OLD.x0 - BW, OLD.x1 + BW, OLD.y0, BW * 2, true);
    hRoad(OLD.x0 - BW, OLD.x1 + BW, OLD.y1, BW * 2, true);
    vRoad(OLD.y0 - BW, OLD.y1 + BW, OLD.x0, BW * 2, true);
    vRoad(OLD.y0 - BW, OLD.y1 + BW, OLD.x1, BW * 2, true);
    // west and east run the whole height; north and south sit between them, so the four bands tile the
    // ground exactly once and no block is drawn over another
    const WB = { x0: RG.x0, x1: OLD.x0 - BW - PAVE, y0: RG.y0, y1: RG.y1 };
    const EB = { x0: OLD.x1 + BW + PAVE, x1: RG.x1, y0: RG.y0, y1: RG.y1 };
    const NB = { x0: WB.x1, x1: EB.x0, y0: RG.y0, y1: OLD.y0 - BW - PAVE };
    const SB = { x0: WB.x1, x1: EB.x0, y0: OLD.y1 + BW + PAVE, y1: RG.y1 };
    // the commercial district: three streets north to south, eight across, and the blocks between them
    // are not one size. A grid of identical squares reads as graph paper from the pavement.
    const wV = [{ c: -4200, w: 200 }, { c: -3400, w: 320, main: true }, { c: -2450, w: 200 }];
    const wH = [{ c: -2750, w: 200 }, { c: -1870, w: 200 }, { c: -990, w: 320, main: true }, { c: -110, w: 200 },
      { c: 770, w: 200 }, { c: 1650, w: 200 }, { c: 2530, w: 200 }, { c: 3410, w: 200 }];
    for (const r of wV) vRoad(wH[0].c, wH[wH.length - 1].c, r.c, r.w, !!r.main);
    for (const r of wH) hRoad(WB.x0, WB.x1 + 60, r.c, r.w, !!r.main);
    // the service district: fewer streets, bigger blocks, room for yards and parking
    const eV = [{ c: 5350, w: 200 }, { c: 6200, w: 320, main: true }, { c: 7050, w: 200 }];
    const eH = [{ c: -2750, w: 200 }, { c: -1550, w: 200 }, { c: -350, w: 200 }, { c: 850, w: 320, main: true },
      { c: 2050, w: 200 }, { c: 3250, w: 200 }];
    for (const r of eV) vRoad(eH[0].c, eH[eH.length - 1].c, r.c, r.w, !!r.main);
    for (const r of eH) hRoad(EB.x0 - 60, EB.x1, r.c, r.w, !!r.main);
    // north and south: one avenue each way and a row of side streets, the quiet halves of the town
    const nV = [{ c: -1000, w: 200 }, { c: 200, w: 200 }, { c: 1400, w: 200 }, { c: 2600, w: 200 }, { c: 3800, w: 200 }];
    for (const r of nV) vRoad(NB.y0, NB.y1, r.c, r.w, false);
    hRoad(NB.x0, NB.x1, -2200, 320, true);
    for (const r of nV) vRoad(SB.y0, SB.y1, r.c, r.w, false);
    hRoad(SB.x0, SB.x1, 3200, 320, true);
    // and out to the edge of this canvas: the region beyond runs the same street on from the same
    // number, so the two canvases meet at a street and not at a seam
    for (const r of wH) hRoad(CORE.x, WB.x0, r.c, r.w, !!r.main);
    for (const r of eH) hRoad(EB.x1, CORE.x + CORE.w, r.c, r.w, !!r.main);
    // the north-south street at 2600 is the one line that carries through the old town: the town's own
    // street runs on it, so it used to stop at the town's lawn on both sides and start again inside.
    // It runs the whole canvas now, so the lawn is crossed by a street instead of cutting one in two.
    for (const r of nV) {
      if (r.c === 2600) { vRoad(CORE.y, CORE.y + CORE.h, r.c, r.w, false); continue; }
      vRoad(CORE.y, NB.y0, r.c, r.w, false); vRoad(SB.y1, CORE.y + CORE.h, r.c, r.w, false);
    }
    // the old town's own street used to stop 150 short of the boulevard at each end, in the grass margin
    // inside the ring. It goes through the margin now and meets the boulevard on both sides.
    hRoad(OLD.x0 - BW - 60, CITY.x, 1441, 210, true);
    hRoad(CITY.x + CITY.w, OLD.x1 + BW + 60, 1441, 210, true);
    // the cross streets of the west and east bands ran out to the band edge and stopped there; these four
    // short streets run along that edge, from the first cross street to the boulevard and back, so every
    // one of them now ends at a junction
    // alleys cut through some of the big blocks, so the four districts are not four even grids: narrow,
    // and every one of them runs from a street to a street
    for (const c of [-500, 2000]) {
      vRoad(-2200, OLD.y0 - BW - PAVE, c, 140, false);
      vRoad(OLD.y1 + BW + PAVE, 3200, c, 140, false);
    }
    hRoad(wV[0].c, wV[wV.length - 1].c, 300, 140, false);
    hRoad(eV[0].c, eV[eV.length - 1].c, 1450, 140, false);
    vRoad(wH[0].c - 60, OLD.y0 - BW, WB.x1, 200, false);
    vRoad(OLD.y1 + BW, wH[wH.length - 1].c + 60, WB.x1, 200, false);
    vRoad(eH[0].c - 60, OLD.y0 - BW, EB.x0, 200, false);
    vRoad(OLD.y1 + BW, eH[eH.length - 1].c + 60, EB.x0, 200, false);

    // ---- the surfaces a block can be ----
    const speck = (x, y, w, h, n, c) => {
      const X0 = ax(x), Y0 = ay(y), X1 = ax(x + w), Y1 = ay(y + h);
      ctx.fillStyle = c; for (let i = 0; i < n; i++) ctx.fillRect(X0 + ((rnd() * (X1 - X0)) | 0), Y0 + ((rnd() * (Y1 - Y0)) | 0), 2, 1);
    };
    const kerbRing = (x, y, w, h) => { R(x, y, w, h, C.walkD); R(x + 5, y + 5, w - 10, h - 10, C.walk); };
    const canopy = (tx, ty, s) => { R(tx - s, ty - s * 0.6, s * 2, s * 1.2, '#3f6638'); R(tx - s * 0.7, ty - s * 0.9, s * 1.4, s * 0.7, '#4f8a52'); R(tx - 5, ty + s * 0.5, 10, s * 0.5, '#6b4a33'); };
    // dense commercial: stone paving, joints running bond, plots marked off, a strip of kerb all round
    const STONE = ['#dfd0ae', '#e3d6b8', '#d9cba9'];
    const stone = (x, y, w, h, n) => {
      kerbRing(x, y, w, h);
      R(x + 5, y + 5, w - 10, h - 10, STONE[n % 3]);
      const X0 = ax(x + 5), Y0 = ay(y + 5), X1 = ax(x + w - 5), Y1 = ax(y + h - 5);
      ctx.fillStyle = 'rgba(120,100,70,.13)';
      for (let j = Y0; j < Y1; j += 5) {
        ctx.fillRect(X0, j, X1 - X0, 1);
        for (let i = X0 + ((j >> 1) % 7); i < X1; i += 14) ctx.fillRect(i, j, 1, 5);
      }
      speck(x, y, w, h, Math.round(w * h / 3200), 'rgba(150,120,84,.12)');
      // plot lines: where the buildings will go, drawn as a joint and not as a wall. Not on every
      // block: a district where every plot is marked out reads as a drawing of a city, not as a city.
      if (n % 4 === 0) return;
      ctx.fillStyle = 'rgba(90,74,52,.20)';
      for (let i = X0 + 10; i < X1 - 6; i += 34) ctx.fillRect(i, Y0, 1, Y1 - Y0);
      // a row of identical rectangles reads as a drawing of a city. Some blocks are not one plot: a
      // courtyard with trees in the middle, or a lane cut straight through
      if (n % 7 === 1 && w > 420 && h > 420) {
        const cw = w * 0.44, ch = h * 0.44, cx = x + (w - cw) / 2, cy = y + (h - ch) / 2;
        R(cx - 10, cy - 10, cw + 20, ch + 20, C.walkD);
        R(cx, cy, cw, ch, '#8fbd74');
        R(cx + cw / 2 - 22, cy, 44, ch, C.walk); R(cx, cy + ch / 2 - 22, cw, 44, C.walk);
        for (let k = 0; k < 5; k++) canopy(cx + 34 + rnd() * (cw - 68), cy + 34 + rnd() * (ch - 68), 15 + rnd() * 13);
      } else if (n % 7 === 4) {
        R(x + w * 0.5 - 22, y + 4, 44, h - 8, C.walk); R(x + w * 0.5 - 22, y + 4, 44, 4, C.walkD);
        R(x + w * 0.5 - 22, y + h - 8, 44, 4, C.walkD);
      }
    };
    // service: gravel yard, bay markings along one edge, a paved apron where the traffic runs
    const YARD = ['#b6b0a1', '#aea896', '#bcb6a6'];
    const yard = (x, y, w, h, n) => {
      if ((n || 0) % 5 === 3) {                    // a parking lot: paving, two rows of bays, a lane
        R(x, y, w, h, '#a8a294');
        const rows = Math.max(1, Math.floor(h / 320));
        for (let r = 0; r < rows; r++) {
          const ry = y + 60 + r * 320;
          R(x + 30, ry, w - 60, 200, '#9d9789');
          for (let i = 0; i < Math.floor((w - 90) / 120); i++) R(x + 40 + i * 120, ry + 10, 5, 84, 'rgba(248,244,232,.55)');
          for (let i = 0; i < Math.floor((w - 90) / 120); i++) R(x + 40 + i * 120, ry + 106, 5, 84, 'rgba(248,244,232,.55)');
        }
        R(x, y, w, 8, C.walkD); R(x, y, 8, h, C.walkD); R(x + w - 8, y, 8, h, C.walkD); R(x, y + h - 8, w, 8, C.walkD);
        return;
      }
      R(x, y, w, h, YARD[(n || 0) % 3]);
      speck(x, y, w, h, Math.round(w * h / 900), 'rgba(90,86,76,.20)');
      speck(x, y, w, h, Math.round(w * h / 2600), 'rgba(255,255,255,.18)');
      R(x, y, w, 8, C.walkD); R(x, y, 8, h, C.walkD); R(x + w - 8, y, 8, h, C.walkD);
      const bays = Math.floor((w - 80) / 130);
      for (let i = 0; i < bays; i++) R(x + 40 + i * 130, y + 26, 5, 104, 'rgba(248,244,232,.55)');
      R(x + 40, y + 26, 5, 104, 'rgba(248,244,232,.55)');
      R(x, y + h - 120, w, 120, '#a8a294');
      speck(x, y + h - 120, w, 120, Math.round(w / 2), 'rgba(255,255,255,.12)');
      R(x, y + h - 124, w, 4, C.walkD);
      // a fenced compound in some yards, hatching and oil stains in the rest, so they are not all one field
      if ((n || 0) % 3 === 0 && w > 420 && h > 420) {
        const cw = w * 0.4, ch = h * 0.34, cx = x + w * 0.08, cy = y + h * 0.14;
        R(cx, cy, cw, ch, '#c2bcac');
        for (let i = 0; i < cw; i += 26) R(cx + i, cy, 8, ch, 'rgba(120,116,104,.35)');
        R(cx, cy, cw, 5, '#8d8778'); R(cx, cy + ch - 5, cw, 5, '#8d8778');
        R(cx, cy, 5, ch, '#8d8778'); R(cx + cw - 5, cy, 5, ch, '#8d8778');
        for (let i = 0; i < 5; i++) { const px = cx + 20 + rnd() * (cw - 40), py = cy + 20 + rnd() * (ch - 40); R(px, py, 26, 14, 'rgba(40,40,36,.18)'); }
      } else {
        for (let i = 0; i < 7; i++) { const px = x + 30 + rnd() * (w - 60), py = y + 30 + rnd() * (h - 60); R(px, py, 34, 18, 'rgba(40,40,36,.15)'); }
      }
    };
    // quiet residential: grass, a low hedge along the street, a path to each plot, a tree in some
    const gardens = (x, y, w, h, n) => {
      R(x, y, w, h, '#8fbd74');
      speck(x, y, w, h, Math.round(w * h / 700), C.grassD);
      R(x, y + h - 16, w, 16, '#6f9b58'); R(x, y + h - 14, w, 12, '#7cab63');
      // plots of different widths: an even row of them reads as allotments, not as a street of gardens
      if (n % 6 === 4) {                            // a court with a way in, the rest grass
        R(x + w / 2 - 90, y + 30, 180, h - 60, C.walk); R(x + w / 2 - 90, y + 30, 180, 5, C.walkD);
        R(x + w / 2 - 90, y + h - 35, 180, 5, C.walkD);
        for (let k = 0; k < 3; k++) {
          const tx = x + 60 + k * (w - 120) / 2, ty = y + 60 + (k % 2) * 90;
          R(tx - 40, ty - 26, 80, 56, '#3f6638'); R(tx - 30, ty - 34, 60, 20, '#42703c'); R(tx - 22, ty - 30, 44, 14, '#5b9150');
        }
        R(x, y + h - 16, w, 16, '#6f9b58'); R(x, y + h - 14, w, 12, '#7cab63');
        return;
      }
      let px = x;
      while (px < x + w - 60) {
        const pw = 190 + rnd() * 210, e = Math.min(x + w, px + pw), cx = (px + e) / 2;
        if (e < x + w) { R(e - 6, y, 12, h, '#6f9b58'); R(e - 4, y, 8, h, '#7cab63'); }
        R(cx - 20, y + h * 0.52, 40, h * 0.48, C.walk); R(cx - 20, y + h * 0.52, 40, 4, C.walkD);
        if (rnd() < 0.72) {                       // a tree, canopy only: nothing to walk into
          const ty = y + h * 0.3;
          R(cx - 44, ty - 30, 88, 62, '#3f6638'); R(cx - 34, ty - 40, 68, 24, '#42703c');
          R(cx - 24, ty - 34, 44, 16, '#5b9150'); R(cx - 7, ty + 26, 14, 18, '#6b4a33');
        }
        px = e;
      }
    };
    // open ground: mown grass, a path along it, and nothing else
    const green = (x, y, w, h, n) => {
      R(x, y, w, h, '#8fbd74');
      for (let i = 0; i < w; i += 120) R(x + i, y, 60, h, 'rgba(255,255,255,.045)');
      speck(x, y, w, h, Math.round(w * h / 1400), C.grassD);
      R(x, y + h / 2 - 30, w, 60, C.walk); R(x, y + h / 2 - 30, w, 5, C.walkD); R(x, y + h / 2 + 25, w, 5, C.walkD);
      if ((n || 0) % 2 === 0) {                     // a field with its markings, not a lawn
        R(x + 60, y + 60, w - 120, h - 120, '#87b86d');
        R(x + 60, y + 60, w - 120, 4, 'rgba(255,255,255,.35)'); R(x + 60, y + h - 64, w - 120, 4, 'rgba(255,255,255,.35)');
        R(x + 60, y + 60, 4, h - 120, 'rgba(255,255,255,.35)'); R(x + w - 64, y + 60, 4, h - 120, 'rgba(255,255,255,.35)');
        R(x + w / 2 - 2, y + 60, 4, h - 120, 'rgba(255,255,255,.28)');
      } else {                                      // a pond with a kerb round it
        const cx = x + w / 2, cy = y + h / 2, rx = Math.min(w, h) * 0.22;
        R(cx - rx - 16, cy - rx * 0.7 - 16, rx * 2 + 32, rx * 1.4 + 32, C.walkD);
        R(cx - rx, cy - rx * 0.7, rx * 2, rx * 1.4, '#6f9ec4');
        R(cx - rx + 6, cy - rx * 0.7 + 6, rx * 2 - 12, rx * 1.4 - 12, '#8bb6d2');
      }
    };
    // a paved square: no plot lines at all, so it reads as the one place in the district with no frontage
    const square = (x, y, w, h) => {
      kerbRing(x, y, w, h);
      const X0 = ax(x + 5), Y0 = ay(y + 5), X1 = ax(x + w - 5), Y1 = ay(y + h - 5);
      ctx.fillStyle = 'rgba(120,100,70,.10)';
      for (let j = Y0; j < Y1; j += 7) ctx.fillRect(X0, j, X1 - X0, 1);
      for (let i = X0; i < X1; i += 7) ctx.fillRect(i, Y0, 1, Y1 - Y0);
      R(x + w / 2 - 60, y + 20, 120, h - 40, 'rgba(150,125,90,.10)');
    };

    // ---- the blocks, from the street edges ----
    const edges = (a0, a1, cs) => {
      const out = [a0];
      for (const r of cs.slice().sort((p, q) => p.c - q.c)) out.push(r.c - r.w / 2, r.c + r.w / 2);
      out.push(a1);
      return out;
    };
    const lay = (band, vc, hc, style) => {
      const XE = edges(band.x0, band.x1, vc), YE = edges(band.y0, band.y1, hc);
      for (let i = 0; i + 1 < XE.length; i += 2) for (let j = 0; j + 1 < YE.length; j += 2) {
        const x = XE[i], y = YE[j], w = XE[i + 1] - x, h = YE[j + 1] - y;
        if (w > 60 && h > 60) style(x, y, w, h, i, j);
      }
    };
    lay(WB, wV, wH, (x, y, w, h, i, j) => (j === 2 && (i === 2 || i === 6) ? square(x, y, w, h) : stone(x, y, w, h, i + j)));
    lay(EB, eV, eH, (x, y, w, h, i, j) => yard(x, y, w, h, i + j));
    lay(NB, nV, [], (x, y, w, h, i) => gardens(x, y, w, h, i));
    lay(SB, nV, [], (x, y, w, h, i) => (i === 4 ? yard(x, y, w, h, 1) : green(x, y, w, h, i)));

    // ---- pavements first, asphalt second: a junction is then clean asphalt over pavement ----
    const paveStrip = (x, y, w, h) => {
      R(x, y, w, h, C.walk);
      const X0 = ax(x), Y0 = ay(y), X1 = ax(x + w), Y1 = ay(y + h);
      ctx.fillStyle = 'rgba(120,100,70,.12)';
      if (w >= h) { for (let i = X0; i < X1; i += 4) ctx.fillRect(i, Y0, 1, Y1 - Y0); }
      else { for (let j = Y0; j < Y1; j += 4) ctx.fillRect(X0, j, X1 - X0, 1); }
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      if (w >= h) ctx.fillRect(X0, Y0, X1 - X0, 1); else ctx.fillRect(X0, Y0, 1, Y1 - Y0);
    };
    for (const r of HR) {
      paveStrip(r.xa, r.yc - r.w / 2 - PAVE, r.xb - r.xa, PAVE);
      paveStrip(r.xa, r.yc + r.w / 2, r.xb - r.xa, PAVE);
      R(r.xa, r.yc - r.w / 2 - 5, r.xb - r.xa, 5, C.walkD);
      R(r.xa, r.yc + r.w / 2, r.xb - r.xa, 5, C.walkD);
    }
    for (const r of VR) {
      paveStrip(r.xc - r.w / 2 - PAVE, r.ya, PAVE, r.yb - r.ya);
      paveStrip(r.xc + r.w / 2, r.ya, PAVE, r.yb - r.ya);
      R(r.xc - r.w / 2 - 5, r.ya, 5, r.yb - r.ya, C.walkD);
      R(r.xc + r.w / 2, r.ya, 5, r.yb - r.ya, C.walkD);
    }
    for (const r of HR) {
      R(r.xa, r.yc - r.w / 2, r.xb - r.xa, r.w, C.road);
      R(r.xa, r.yc - r.w / 2, r.xb - r.xa, 4, 'rgba(0,0,0,.20)');
      R(r.xa, r.yc + r.w / 2 - 4, r.xb - r.xa, 4, 'rgba(0,0,0,.20)');
      if (r.main) {
        R(r.xa, r.yc - r.w * 0.26, r.xb - r.xa, 12, 'rgba(26,30,46,.13)');
        R(r.xa, r.yc + r.w * 0.26 - 12, r.xb - r.xa, 12, 'rgba(26,30,46,.13)');
      }
    }
    for (const r of VR) {
      R(r.xc - r.w / 2, r.ya, r.w, r.yb - r.ya, C.road);
      R(r.xc - r.w / 2, r.ya, 4, r.yb - r.ya, 'rgba(0,0,0,.20)');
      R(r.xc + r.w / 2 - 4, r.ya, 4, r.yb - r.ya, 'rgba(0,0,0,.20)');
      if (r.main) {
        R(r.xc - r.w * 0.26, r.ya, 12, r.yb - r.ya, 'rgba(26,30,46,.13)');
        R(r.xc + r.w * 0.26 - 12, r.ya, 12, r.yb - r.ya, 'rgba(26,30,46,.13)');
      }
    }
    // centre dashes on the main streets, and none inside a junction
    const inJ = (a, list) => list.some((r) => a > r.c - r.w / 2 - 30 && a < r.c + r.w / 2 + 30);
    for (const r of HR) if (r.main) for (let x = r.xa + 40; x < r.xb - 120; x += 150) {
      if (!inJ(x, VR) && !inJ(x + 84, VR)) R(x, r.yc - 3, 84, 6, C.line);
    }
    for (const r of VR) if (r.main) for (let y = r.ya + 40; y < r.yb - 120; y += 150) {
      if (!inJ(y, HR) && !inJ(y + 84, HR)) R(r.xc - 3, y, 6, 84, C.line);
    }
    // the margin the ring sits in reads as margin: grass verge between the outermost street and the
    // hedge, which is where RG stops, so a player standing out there can see the field end
    R(RG.x0, RG.y0, RG.x1 - RG.x0, 6, 'rgba(60,80,50,.10)');

    // ---------- the fence along the railway ----------
    // The ring is level with the ground, so a player walks over the rails as if they were open grass and
    // the track read as a grey strip lying in a field. A fence runs along the city side of the deck,
    // broken only where a street meets it, so every crossing the city already had is still there and the
    // rails read as something you keep off. It is drawn here, on the ground, because the track itself is
    // vehicles.js's: this file owns the fence, ART_RING stays the one rectangle both of them read.
    {
      const D = RING.deck;
      const IX0 = CRING.x + D, IY0 = CRING.y + D;
      const IX1 = CRING.x + CRING.w - D, IY1 = CRING.y + CRING.h - D;
      const MOUTH = 130;              // half a street plus its two pavements: the gap a mouth needs
      const gapNS = [-1000, 200, 1400, 2600, 3800].map((c) => [c - MOUTH, c + MOUTH]);
      const gapEW = [-2750, -1870, -990, -110, 770, 1650, 2530, 3410].map((c) => [c - MOUTH, c + MOUTH]);
      const runs = (a, b, gaps) => {
        const out = []; let at = a;
        for (const [g0, g1] of gaps.slice().sort((p2, q2) => p2[0] - q2[0])) {
          if (g1 <= at) continue;
          if (g0 > at) out.push([at, Math.min(g0, b)]);
          at = Math.max(at, g1);
          if (at >= b) break;
        }
        if (at < b) out.push([at, b]);
        return out;
      };
      const post = (x, y) => { R(x - 4, y - 5, 9, 12, '#6b5a48'); R(x - 4, y - 5, 9, 3, '#8d8674'); };
      const railH = (y, x0, x1) => { R(x0, y, x1 - x0, 5, '#4a4a46'); R(x0, y, x1 - x0, 2, 'rgba(255,255,255,.20)'); };
      const railV = (x, y0, y1) => { R(x, y0, 5, y1 - y0, '#4a4a46'); R(x, y0, 2, y1 - y0, 'rgba(255,255,255,.20)'); };
      for (const [a, b] of runs(IX0, IX1, gapNS)) {
        railH(IY0, a, b); for (let x = a + 40; x < b - 10; x += 120) post(x, IY0);
        railH(IY1 - 5, a, b); for (let x = a + 40; x < b - 10; x += 120) post(x, IY1 - 5);
      }
      for (const [a, b] of runs(IY0, IY1, gapEW)) {
        railV(IX0, a, b); for (let y = a + 40; y < b - 10; y += 120) post(IX0, y);
        railV(IX1 - 5, a, b); for (let y = a + 40; y < b - 10; y += 120) post(IX1 - 5, y);
      }
    }

    // ---------- the market quarter: the west end of الحي الشعبي ----------
    // The popular band's west end, and the frontage the new محطة السوق will face. Six plots: the market
    // hall (open, walkable, no walls), two workshops, three shops, a back-row warehouse and four
    // walk-ups. Everything here is static and drawn once on this canvas; nothing goes into LIVE.
    //
    // Every footprint is laid off the ground this file actually draws, not off the street-to-street
    // numbers in the plan. Each street carries a 44-wide pavement OUTSIDE its asphalt, so a block is 44
    // narrower than its kerbs suggest: the plan's market hall would have stood 29 into the -1000
    // street's pavement and the third shop 25 into the asphalt at 100..300. The blocks below are the
    // real ones, each face 4 clear of the paving, with the 40-wide apron the plan asks for in front of
    // every frontage so a shop stands on stone and not on grass.
    {
      var MKT_H = [], MKT_V = [];      // this quarter's solid faces, merged into AW further down
      const seedIn = seed;             // this quarter draws its own noise; the old town's must not shift
      // a paved apron: the same warm stone as the pavement, kerbed on its outer edge
      const apron = (x, y, w, h) => {
        R(x, y, w, h, C.walkD);
        R(x + 4, y + 4, w - 8, h - 8, C.walk);
        const X0 = ax(x + 4), Y0 = ay(y + 4), X1 = ax(x + w - 4), Y1 = ay(y + h - 4);
        ctx.fillStyle = 'rgba(120,100,70,.15)';
        for (let j = Y0; j < Y1; j += 4) {
          ctx.fillRect(X0, j, X1 - X0, 1);
          for (let i = X0 + ((j & 1) ? 7 : 0); i < X1; i += 14) ctx.fillRect(i, j, 1, 4);
        }
        speck(x + 4, y + 4, w - 8, h - 8, Math.round(w * h / 5200), 'rgba(150,120,84,.10)');
      };
      const crate = (x, y, w, h, c) => {
        R(x, y, w, h, C.out);
        R(x + 2, y + 2, w - 4, h - 4, c || '#b98f63');
        R(x + 2, y + 2, w - 4, 3, 'rgba(255,255,255,.22)');
        R(x + 2, y + h - 5, w - 4, 3, 'rgba(60,40,20,.20)');
        R(x + w / 2 - 1, y + 3, 2, h - 6, 'rgba(60,40,20,.14)');
      };
      const sack = (x, y, s) => {
        R(x - s / 2, y - s * 0.5, s, s * 0.9, C.out);
        R(x - s / 2 + 2, y - s * 0.5 + 2, s - 4, s * 0.9 - 4, '#cbb894');
        R(x - s / 2 + 3, y - s * 0.5 + 3, s - 6, 3, 'rgba(255,255,255,.28)');
        R(x - 3, y - s * 0.5 + 1, 6, 3, '#9a8a68');
      };
      // ---- A: the market hall ----
      // Open shed: six bays of posts, a tin roof band along the back, twelve stalls with a 90 aisle
      // between the rows, a sign band on the street with three ways in. No wall is pushed for it, so
      // the whole floor is walkable, which is the point of a covered market.
      const MX = -1974, MW = 790, MY = 2624, MH = 372, MF = MY + MH;
      apron(MX - 40, MY - 40, MW + 80, MH + 40);           // the apron ring, west, north and east of it
      apron(MX, MY, MW, MH);                                // and the floor itself
      // the tin roof along the back edge, on a dark frame, with the shadow it drops on the floor
      R(MX - 8, MY - 10, MW + 16, 10, '#6f6759');
      R(MX - 8, MY - 10, MW + 16, 4, '#8b8377');
      R(MX, MY, MW, 58, '#9d9b92');
      for (let x = MX + 5; x < MX + MW - 5; x += 7) {
        R(x, MY + 2, 3, 54, 'rgba(255,255,255,.22)');
        R(x + 3, MY + 2, 2, 54, 'rgba(88,86,78,.24)');
      }
      R(MX, MY + 52, MW, 6, '#6f6759');                     // the eave: a dark rail under the tin
      R(MX, MY + 52, MW, 2, 'rgba(255,255,255,.18)');
      R(MX, MY + 58, MW, 5, 'rgba(40,34,26,.26)');
      R(MX, MY + 63, MW, 6, 'rgba(40,34,26,.12)');
      // posts on the bay lines, both long sides. A bay line lands on the centre of each way in, so the
      // front post is skipped there: a post in the middle of a doorway splits it in two.
      const bay = MW / 6;
      const GAPS = [[-1902, -1782], [-1639, -1519], [-1376, -1256]];
      const post = (x, y) => {
        R(x - 15, y - 9, 30, 26, 'rgba(60,40,20,.15)');        // the shade it drops on the stone
        R(x - 12, y - 12, 24, 24, '#3a2a1e');
        R(x - 9, y - 9, 18, 18, '#8a6444');
        R(x - 9, y - 9, 18, 6, '#a97e58');
        R(x - 9, y + 5, 18, 4, '#6b4a33');
      };
      for (let i = 0; i <= 6; i++) {
        const px2 = Math.round(MX + i * bay);
        const px3 = Math.min(MX + MW - 12, Math.max(MX + 12, px2));
        post(px3, MY + 34);
        if (!GAPS.some(([ga, gb]) => px2 > ga - 18 && px2 < gb + 18)) post(px3, MF - 26);
      }
      // twelve stalls: a trestle table, a cloth, produce, a crate or a sack beside it, and an awning
      // over the first four
      const AWN = ['#a35f4d', C.green, C.red];
      const PROD = [C.red, C.green, C.yellow, C.amber, '#c9a15e', '#8b5f4a'];
      const stall = (x, y, i) => {
        const c = PROD[i % 6], c2 = PROD[(i + 2) % 6];
        R(x, y + 6, 70, 44, C.out);                          // the trestle
        R(x + 3, y + 9, 64, 38, C.wood);
        R(x + 3, y + 9, 64, 4, C.woodL);
        R(x + 3, y + 43, 64, 4, 'rgba(60,40,20,.18)');
        for (let k = 0; k < 3; k++) {                        // three trays of produce
          R(x + 6 + k * 21, y + 14, 18, 15, 'rgba(60,40,20,.16)');
          R(x + 7 + k * 21, y + 15, 16, 13, (k + i) % 2 ? c : c2);
          R(x + 7 + k * 21, y + 15, 16, 3, 'rgba(255,255,255,.26)');
        }
        R(x + 6, y + 31, 58, 4, '#8a7a5e');
        R(x + 6, y + 35, 58, 8, '#b9a37c');
        R(x + 6, y + 35, 58, 2, 'rgba(255,255,255,.18)');
        if (i < 4) {                                          // an awning over the first four
          const a = AWN[i % 3];
          R(x - 10, y - 8, 90, 20, 'rgba(60,40,20,.18)');      // the shade it throws on the stone
          R(x - 8, y - 17, 86, 18, a);
          for (let k = 0; k < 3; k++) R(x + 2 + k * 28, y - 15, 12, 14, '#f2e7cf');
          R(x - 8, y - 17, 86, 3, 'rgba(255,255,255,.26)');
          R(x - 8, y - 1, 86, 3, 'rgba(60,40,20,.34)');
          R(x - 7, y - 1, 4, 8, '#6b4a33'); R(x + 77, y - 1, 4, 8, '#6b4a33');
        }
        if (i % 3 === 1) crate(x + 76, y + 22, 20, 26, '#a97e58');
        else if (i % 3 === 2) sack(x + 86, y + 34, 22);
      };
      const gapStall = (MW - 60 - 6 * 70) / 7;
      for (const ry of [2740, 2890]) for (let i = 0; i < 6; i++) stall(Math.round(MX + 30 + gapStall + i * (70 + gapStall)), ry, ry === 2740 ? i : i + 6);
      // a bench at the back of the hall and one by the east way in, both sittable
      const bench2 = (x, y) => {
        SEATS.push([x, y + 4]);
        R(x - 36, y, 72, 22, C.out);
        R(x - 32, y + 4, 64, 14, '#b98f63');
        R(x - 32, y + 4, 64, 4, '#cfa87b');
        R(x - 28, y + 18, 8, 6, C.out); R(x + 20, y + 18, 8, 6, C.out);
        R(x - 36, y - 8, 72, 10, C.out); R(x - 32, y - 4, 64, 6, '#a87f55');
      };
      bench2(MX + 120, MY + 92); bench2(MX + MW - 130, MY + 92);
      speck(MX + 20, MY + 70, MW - 40, MH - 90, 220, 'rgba(150,120,84,.10)');
      speck(MX + 20, MY + 70, MW - 40, MH - 90, 90, 'rgba(255,255,255,.10)');
      // sacks and crates stacked along the back, under the tin
      for (let i = 0; i < 5; i++) sack(MX + 300 + i * 34, MY + 100, 22);
      crate(MX + 470, MY + 84, 30, 26, '#b98f63'); crate(MX + 470, MY + 62, 24, 22, '#a97e58');
      // the sign band on the street: 40 tall, in three pieces, with a way in between them
      const SG = [MX, -1902, -1782, -1639, -1519, -1376, -1256, MX + MW];
      for (let i = 0; i < SG.length; i += 2) {
        const a = SG[i], b = SG[i + 1], w = b - a;
        if (w < 8) continue;
        R(a, MF - 44, w, 44, C.out);
        R(a + 3, MF - 41, w - 6, 38, '#3d4548');
        R(a + 8, MF - 37, w - 16, 2, 'rgba(224,182,74,.45)');          // the painted baseline
        let lx = a + 10;
        for (let k = 0; lx < a + w - 16; k++) {
          const lw = 5 + ((k * 7) % 9);
          R(lx, MF - 34, lw, 13, '#e0b64a');
          if (k % 3 === 1) R(lx, MF - 24, lw + 3, 3, '#e0b64a');
          lx += lw + 5;
        }
        R(a + 8, MF - 18, w - 16, 2, 'rgba(224,182,74,.35)');
        R(a, MF - 4, w, 4, 'rgba(24,28,44,.30)');
      }
      for (const [ga, gb] of GAPS) {
        R(ga - 6, MF - 48, gb - ga + 12, 6, C.capL);         // the lintel over the way in
        R(ga - 6, MF - 48, gb - ga + 12, 2, 'rgba(255,255,255,.24)');
        R(ga, MF - 8, gb - ga, 8, '#b9ac92');                // and the threshold on the stone
        R(ga, MF - 8, gb - ga, 2, 'rgba(255,255,255,.22)');
      }
      // a closed building on the north side of the avenue: the wall face stands up the screen from the
      // ground line the player walks on and the roof runs back behind it, the rule the old town's shop
      // row uses, so a player walking north sees a building and not a band of nothing
      const shopBay = (x, w, G, H, o) => {
        const T = G - H, D = o.d || 180;
        const RF = o.roof || '#b3b1a7';
        R(x, T - D, w, D, RF);                                         // a flat concrete roof
        for (let i = 0; i < Math.max(2, Math.round(D / 24)); i++) {
          const sx2 = x + 6 + ((i * 53) % Math.max(1, w - 46)), sy2 = T - D + 10 + i * 20;
          R(sx2, sy2, 24 + (i % 3) * 12, 7, 'rgba(120,118,108,.10)');   // weathering, not a pattern
        }
        R(x, T - D, w, 7, '#c6c4b8'); R(x, T - D, w, 3, '#d8d6ca');     // the parapet round it
        R(x, T - 8, w, 8, 'rgba(60,58,52,.22)');
        R(x, T - D, 7, D, '#bdbbb0'); R(x + w - 7, T - D, 7, D, '#a5a39a');
        R(x, T - 12, w, 12, 'rgba(30,26,20,.20)');                      // the eave shadow on the wall
        const ky = T - D + 24;
        R(x + 12, ky, 34, 26, '#8f8d84'); R(x + 15, ky + 3, 28, 20, '#b6bdbb');
        R(x + 15, ky + 3, 28, 4, 'rgba(255,255,255,.20)'); R(x + 20, ky + 26, 18, 4, '#7d8288');
        R(x + 56, ky + 6, 22, 18, '#a6a49a'); R(x + 56, ky + 6, 22, 3, '#c2c0b4');
        if (o.line) {
          R(x + 14, ky + 44, w - 28, 2, '#8d8674');
          for (let k = 0; k < 5; k++) R(x + 22 + k * 22, ky + 40, 12, 16, k % 2 ? '#f2e7cf' : '#b9c2c0');
        }
        R(x - 5, T - D - 7, w + 10, 12, '#8f8d84'); R(x - 5, T - D - 7, w + 10, 4, '#aaa89f');
        R(x - 5, T - 9, w + 10, 12, '#8f8d84'); R(x - 5, T - 9, w + 10, 4, '#aaa89f');
        R(x - 4, T, w + 8, H, o.wall);
        R(x - 4, T, w + 8, 4, 'rgba(255,255,255,.20)');
        R(x - 4, T, 5, H, 'rgba(120,124,120,.14)'); R(x + w - 1, T, 5, H, 'rgba(120,124,120,.14)');
        R(x - 4, G - 16, w + 8, 16, o.plinth || '#b9b2a5');
        R(x - 4, G - 16, w + 8, 3, 'rgba(255,255,255,.18)');
        R(x - 4, G, w + 8, 4, 'rgba(24,28,44,.30)');
        R(x + 6, T + 11, w - 12, 26, C.out);                           // the sign over the front
        R(x + 9, T + 14, w - 18, 20, o.sign);
        R(x + 14, T + 18, w - 40, 5, o.lit);
        R(x + 14, T + 26, w - 58, 4, o.lit2 || o.lit);
        const wy = T + 44, wh = G - 18 - wy;
        const dw = 46, dx = x + w - dw - 8;
        if (o.shut) {                                                  // a roller shutter, pulled down
          const sw = Math.round((w - 24) * 0.56);
          R(x + 6, wy - 2, sw + 8, wh + 4, C.out);
          R(x + 9, wy + 1, sw + 2, wh - 2, o.shutter || '#98907f');
          for (let sy = wy + 3; sy < wy + wh - 5; sy += 7) {
            R(x + 10, sy, sw, 3, 'rgba(34,30,24,.62)');
            R(x + 10, sy + 3, sw, 2, 'rgba(255,252,240,.34)');
          }
          R(x + 10, wy + 3, 3, wh - 8, 'rgba(34,30,24,.30)');
          R(x + 10 + sw - 3, wy + 3, 3, wh - 8, 'rgba(34,30,24,.30)');
          R(x + 10, wy + wh - 10, sw, 10, '#6f6759');
          R(x + 10, wy + wh - 10, sw, 2, 'rgba(255,252,240,.20)');
          R(x + Math.round(sw / 2) + 2, wy + wh - 6, 6, 4, '#4a453a');
        } else {                                                       // a shop window with a sill
          const sw = Math.round((w - 24) * 0.58);
          R(x + 6, wy - 2, sw + 8, wh + 4, C.out2);
          R(x + 9, wy + 1, sw + 2, wh - 2, '#3a474c');
          R(x + 11, wy + 3, sw - 2, Math.round(wh * 0.34), 'rgba(198,222,228,.42)');
          R(x + 11, wy + 3, sw - 2, 3, 'rgba(255,255,255,.34)');
          R(x + 9 + Math.round(sw / 2), wy + 1, 3, wh - 2, C.out2);
          R(x + 4, wy + wh + 1, sw + 12, 5, '#cec2a8');
          if (o.awn) {
            for (let i = 0; i < Math.floor((sw + 6) / 14); i++) R(x + 5 + i * 14, wy - 18, 14, 16, i % 2 ? o.awn : '#f2e7cf');
            R(x + 5, wy - 18, sw + 6, 3, 'rgba(255,255,255,.22)');
            R(x + 5, wy - 4, sw + 6, 3, 'rgba(60,40,20,.30)');
          }
          if (o.shelf) for (let i = 0; i < 3; i++) R(x + 12 + i * Math.round(sw / 3), wy + wh - 18, Math.round(sw / 3) - 4, 12, o.shelf);
        }
        R(dx - 5, wy - 2, dw + 10, wh + 6, C.out);                      // the door at the ground line
        R(dx, wy + 1, dw, wh + 2, o.door || '#7c5a43');
        R(dx, wy + 1, dw, 4, 'rgba(255,255,255,.16)');
        R(dx + dw - 16, wy + Math.round(wh * 0.5), 5, 11, C.metalL);
        R(dx - 8, G - 3, dw + 16, 7, '#cec2a8'); R(dx - 8, G + 4, dw + 16, 3, 'rgba(24,28,44,.26)');
        R(x + w - 4, T + 6, 8, H - 22, '#8d8674');                      // a downpipe at the joint
        if (o.roofExtra) o.roofExtra(x, T - D, w, D);
      };
      // a closed building on the SOUTH side of the avenue. Its front line is on the pavement and the
      // face is drawn below it, inside the footprint, so nothing is painted over the road: the lit roof
      // edge sits on the street, the shopfront is the first thing under it, the roof runs away south
      const shopBack = (x, w, G, H, o) => {
        const D = o.d || 100, T = G + H;
        R(x - 5, G, w + 10, 11, '#8f8d84'); R(x - 5, G, w + 10, 4, '#aaa89f');
        R(x - 4, G + 11, w + 8, H - 11, o.wall);
        R(x - 4, G + 11, w + 8, 3, 'rgba(255,255,255,.18)');
        R(x - 4, G + 11, 5, H - 11, 'rgba(120,124,120,.14)'); R(x + w - 1, G + 11, 5, H - 11, 'rgba(120,124,120,.14)');
        R(x - 4, T - 12, w + 8, 12, o.plinth || '#b9b2a5');
        R(x - 4, T - 12, w + 8, 3, 'rgba(255,255,255,.16)');
        R(x - 4, G - 5, w + 8, 5, 'rgba(24,28,44,.26)');
        R(x + 6, G + 18, w - 12, 24, C.out);                            // the sign under the roof edge
        R(x + 9, G + 21, w - 18, 18, o.sign);
        R(x + 14, G + 25, w - 40, 4, o.lit);
        R(x + 14, G + 32, w - 56, 3, o.lit2 || o.lit);
        const dw = 42, dx = x + w - dw - 8, wy = G + 48, wh = o.win || 58;
        const wxx = o.stair ? x + 42 : x + 5;
        const sw = Math.round((x + w - 8 - wxx) * 0.62);
        R(wxx, wy - 2, sw + 8, wh + 4, C.out2);                         // the shop window at the front
        R(wxx + 3, wy + 1, sw + 2, wh - 2, '#3a474c');
        R(wxx + 5, wy + 3, sw - 2, Math.round(wh * 0.36), 'rgba(198,222,228,.42)');
        R(wxx + 5, wy + 3, sw - 2, 3, 'rgba(255,255,255,.32)');
        R(wxx + 3 + Math.round(sw / 2), wy + 1, 3, wh - 2, C.out2);
        R(wxx - 2, wy + wh + 1, sw + 12, 5, '#cec2a8');
        if (o.awn) {
          for (let i = 0; i < Math.floor((sw + 6) / 14); i++) R(x + 4 + i * 14, wy - 15, 14, 11, i % 2 ? o.awn : '#f2e7cf');
          R(x + 4, wy - 15, sw + 6, 3, 'rgba(60,40,20,.24)');
        }
        R(dx - 4, wy - 2, dw + 8, wh + 6, C.out);                       // the shop door
        R(dx, wy + 1, dw, wh + 2, o.door || '#7c5a43');
        R(dx, wy + 1, dw, 4, 'rgba(255,255,255,.16)');
        R(dx + dw - 15, wy + Math.round(wh * 0.5), 5, 10, C.metalL);
        R(dx - 7, G + 4, dw + 14, 6, '#cec2a8'); R(dx - 7, G + 10, dw + 14, 3, 'rgba(24,28,44,.24)');
        if (o.stair) {                                                  // the stair door beside it
          const sx = x + 8;
          R(sx - 3, wy + 2, 34, wh + 4, C.out);
          R(sx, wy + 5, 28, wh + 1, '#6b5a48');
          R(sx, wy + 5, 28, 3, 'rgba(255,255,255,.14)');
          R(sx + 3, wy + 9, 22, 9, 'rgba(198,222,228,.30)');
          R(sx + 21, wy + Math.round(wh * 0.55), 4, 9, C.metalL);
          for (let i = 0; i < 3; i++) R(sx + 4 + i * 8, wy + 24, 6, 2, 'rgba(240,232,210,.30)');
        }
        if (o.rows) {                                                   // the floors above
          for (let r = 0; r < o.rows; r++) {
            const ry2 = G + 108 + r * 34;
            for (let i = 0; i < o.cols; i++) {
              const wx2 = x + 10 + i * Math.round((w - 20) / o.cols);
              const ww2 = Math.round((w - 20) / o.cols) - 12;
              R(wx2 - 2, ry2 - 2, ww2 + 4, 30, C.out);
              R(wx2, ry2, ww2, 26, C.glass);
              R(wx2, ry2, ww2, 3, 'rgba(255,255,255,.42)');
              R(wx2 + Math.round(ww2 / 2) - 1, ry2, 3, 26, C.out);
              R(wx2 - 4, ry2 + 28, ww2 + 8, 3, '#c6b89c');
            }
          }
        }
        R(x - 6, T, w + 12, D, o.roof || '#b3b1a7');                    // the flat roof, running south
        for (let i = 0; i < Math.max(2, Math.round(D / 22)); i++) {
          const sx2 = x + 4 + ((i * 47) % Math.max(1, w - 40)), sy2 = T + 8 + i * 16;
          R(sx2, sy2, 22 + (i % 3) * 10, 6, 'rgba(120,118,108,.10)');
        }
        R(x - 6, T, w + 12, 6, '#c6c4b8'); R(x - 6, T, w + 12, 3, '#d8d6ca');
        R(x - 6, T + D - 8, w + 12, 8, '#9d9b92'); R(x - 6, T + D - 8, w + 12, 3, 'rgba(60,58,52,.26)');
        R(x - 6, T, 6, D, '#bdbbb0'); R(x + w, T, 6, D, '#a5a39a');
        if (o.roofExtra) o.roofExtra(x, T, w, D);
      };
      // ---- B: two workshops, closed, on the north side of the avenue ----
      apron(-856, 2956, 242, 40);                       // the apron along their front
      const BWALL = ['#cfd3cf', '#d8d2c4'], BSIGN = ['#3d4548', '#5a3f2a'], BLIT = ['#e0b64a', '#f2d9a6'];
      [[-852, 118], [-734, 116]].forEach(([bx, bw2], i) => {
        shopBay(bx, bw2, 2956, 176, {
          wall: BWALL[i], sign: BSIGN[i], lit: BLIT[i], shut: true, door: '#6f6759',
          shutter: i ? '#a09a86' : '#98907f', roof: i ? '#a8a69c' : '#b0aea4',
          roofExtra: i ? (x, ry, w) => { R(x + Math.round(w * 0.3), ry + 34, 30, 24, '#9aa3a2'); R(x + Math.round(w * 0.3) + 3, ry + 37, 24, 18, '#b6bdbb'); }
                     : (x, ry, w) => { R(x + 14, ry + 60, 26, 18, '#8f8d84'); R(x + 18, ry + 63, 18, 12, '#a6a49a'); },
        });
      });
      MKT_H.push([2956, -852, -618], [2626, -852, -618]);
      MKT_V.push([-852, 2626, 2956], [-618, 2626, 2956]);
      R(-736, 2626, 4, 330, 'rgba(30,24,16,.45)');      // the party wall between the two workshops
      // their backs face the boulevard: bins, a crate stack and a service door, so the ring road sees a
      // working back wall and not four hundred units of nothing
      R(-856, 2584, 242, 42, '#b7b2a6');
      R(-856, 2584, 242, 4, '#9a958a');
      crate(-830, 2596, 26, 24, '#a97e58'); crate(-800, 2600, 22, 20, '#b98f63');
      R(-640, 2590, 22, 34, '#5f9a63'); R(-636, 2594, 14, 26, '#6f8796');
      for (let i = 0; i < 4; i++) R(-740, 2592 + i * 8, 16, 5, 'rgba(40,40,36,.16)');
      // ---- C: three shops, closed, with windows and awnings ----
      apron(-386, 2956, 442, 40);
      const CWALL = ['#e2d6c2', '#e6ddc8', '#d8d2c4'], CSIGN = ['#7a4a33', '#2f4a3a', '#3d4548'];
      const CLIT = ['#f2d9a6', '#cfe8d0', '#e0b64a'], CAWN = ['#a35f4d', null, '#8b9a6b'];
      [[-382, 142], [-240, 140], [-100, 152]].forEach(([bx, bw2], i) => {
        shopBay(bx, bw2, 2956, 176, {
          wall: CWALL[i], sign: CSIGN[i], lit: CLIT[i], awn: CAWN[i], door: i === 1 ? '#6f8fa6' : '#7c5a43',
          roof: i === 1 ? '#a8a69c' : '#b0aea4', shelf: i === 0 ? '#dcb27e' : null,
          roofExtra: i === 2 ? (x, ry, w) => { R(x + 26, ry + 52, 22, 16, '#8f8d84'); R(x + 96, ry + 30, 10, 30, '#9aa3a2'); R(x + 90, ry + 26, 30, 5, '#b6bdbb'); } : null,
        });
      });
      MKT_H.push([2956, -382, 52], [2626, -382, 52]);
      MKT_V.push([-382, 2626, 2956], [52, 2626, 2956]);
      R(-242, 2626, 4, 330, 'rgba(30,24,16,.45)'); R(-102, 2626, 4, 330, 'rgba(30,24,16,.45)');
      R(-386, 2584, 442, 42, '#b7b2a6'); R(-386, 2584, 442, 4, '#9a958a');
      crate(-370, 2598, 24, 22, '#b98f63'); R(-200, 2592, 26, 40, '#8f9694'); R(-196, 2596, 18, 26, '#b9c2c0');
      // ---- D: the back-row shed, closed, with its yard ----
      // Its block is bounded by the -1000 street, not by the alley five hundred east of it, so the
      // service side is that street: the roller door is on the avenue frontage and the yard gate on the
      // east, which is the way a cart would come in
      apron(-2014, 3404, 870, 40);                      // the south row's forecourt, D and E together
      apron(-856, 3404, 912, 40);                       // and the stretch of it in front of the walk-ups
      apron(-2014, 3444, 40, 256);                      // and the strip down D's west side
      apron(-1184, 3444, 40, 216);                      // and the strip down its east side, so the shed stands on stone
      const DX = -1974, DW2 = 790, DG = 3444, DT = 3540;
      R(DX - 6, DG, DW2 + 12, 11, '#8f8d84'); R(DX - 6, DG, DW2 + 12, 4, '#aaa89f');
      R(DX - 4, DG + 11, DW2 + 8, DT - DG - 11, '#cfd3cf');
      R(DX - 4, DG + 11, DW2 + 8, 3, 'rgba(255,255,255,.18)');
      for (let i = 0; i < 12; i++) R(DX + 20 + i * 64, DG + 14, 3, DT - DG - 26, 'rgba(120,124,120,.10)');
      R(DX - 4, DT - 12, DW2 + 8, 12, '#b9b2a5'); R(DX - 4, DT - 12, DW2 + 8, 3, 'rgba(255,255,255,.16)');
      R(DX - 4, DG - 5, DW2 + 8, 5, 'rgba(24,28,44,.26)');
      // the roller door, 150 wide, with the corrugation that reads at this zoom
      const RDA = -1620, RDB = -1470;
      R(RDA - 10, DG + 12, RDB - RDA + 20, 74, C.out);
      R(RDA - 5, DG + 17, RDB - RDA + 10, 64, '#8d8674');
      for (let sy = DG + 20; sy < DG + 76; sy += 7) {
        R(RDA - 3, sy, RDB - RDA + 6, 3, 'rgba(34,30,24,.66)');
        R(RDA - 3, sy + 3, RDB - RDA + 6, 2, 'rgba(255,252,240,.38)');
      }
      R(RDA - 10, DG + 12, RDB - RDA + 20, 6, 'rgba(24,22,16,.44)');
      R(RDA - 5, DG + 76, RDB - RDA + 10, 6, '#6f6759');
      R(RDA - 12, DG + 82, RDB - RDA + 24, 6, '#cec2a8'); R(RDA - 12, DG + 88, RDB - RDA + 24, 3, 'rgba(24,28,44,.24)');
      // a sign board over the door, a personnel door, a lamp over it
      R(-1440, DG + 14, 190, 26, C.out); R(-1436, DG + 17, 182, 20, '#3d4548');
      R(-1430, DG + 21, 120, 5, '#e0b64a'); R(-1430, DG + 29, 90, 4, '#c9a15e');
      R(-1280, DG + 44, 46, 44, C.out); R(-1276, DG + 47, 38, 38, '#6b5a48');
      R(-1276, DG + 47, 38, 3, 'rgba(255,255,255,.14)'); R(-1258, DG + 64, 4, 10, C.metalL);
      R(-1290, DG + 36, 20, 6, '#8f9694'); R(-1286, DG + 38, 12, 4, '#ffe9b0');
      // the roof: tin, two skylights, a vent, running away south
      R(DX - 6, DT, DW2 + 12, 120, '#9d9b92');
      for (let x = DX + 4; x < DX + DW2 - 4; x += 9) {
        R(x, DT + 4, 4, 112, 'rgba(255,255,255,.16)');
        R(x + 4, DT + 4, 2, 112, 'rgba(88,86,78,.18)');
      }
      R(DX - 6, DT, DW2 + 12, 5, 'rgba(40,34,26,.22)');
      for (const lx of [DX + 150, DX + 300, DX + 450]) { R(lx, DT + 22, 96, 44, 'rgba(180,214,226,.30)'); R(lx, DT + 22, 96, 4, 'rgba(255,255,255,.26)'); }
      R(DX + 620, DT + 30, 40, 30, '#8f8d84'); R(DX + 624, DT + 34, 32, 22, '#a6a49a');
      R(DX - 6, DT + 112, DW2 + 12, 8, '#8f8d84'); R(DX - 6, DT + 112, DW2 + 12, 3, '#aaa89f');
      // the yard south of it: paving, crates, a hand cart, a gate on the east
      R(DX, 3660, DW2, 40, '#b6b0a1');
      speck(DX, 3660, DW2, 40, 260, 'rgba(90,86,76,.20)');
      R(DX, 3660, DW2, 5, C.walkD); R(DX, 3695, DW2, 5, C.walkD);
      for (let i = 0; i < 4; i++) { crate(DX + 40 + i * 34, 3670, 26, 22, i % 2 ? '#b98f63' : '#a97e58'); }
      for (let i = 0; i < 3; i++) { crate(DX + 150, 3666 + i * 0, 24, 20, '#b98f63'); }
      crate(DX + 190, 3668, 28, 24, '#a97e58');
      R(DX + 260, 3672, 60, 20, C.out); R(DX + 264, 3675, 52, 14, '#b98f63');     // a hand cart
      R(DX + 258, 3690, 14, 6, C.out); R(DX + 314, 3690, 14, 6, C.out);
      R(DX + DW2 - 60, 3664, 44, 32, 'rgba(40,40,36,.16)');                        // the gate's oil stain
      for (const gy of [3662, 3692]) { R(DX + DW2 - 22, gy, 10, 12, '#8d8674'); }
      MKT_H.push([DG, DX, DX + DW2], [3660, DX, DX + DW2]);
      MKT_V.push([DX, DG, 3660], [DX + DW2, DG, 3660]);
      // ---- E: four walk-ups, closed, three floors, roof tanks and washing behind ----
      const EWALL = ['#e2d6c2', '#d8d2c4', '#e6ddc8', '#cfd3cf'];
      const ESIGN = ['#7a4a33', '#3d4548', '#2f4a3a', '#5a3f2a'];
      const ELIT = ['#f2d9a6', '#e0b64a', '#cfe8d0', '#f2d9a6'];
      const EDOOR = ['#7c5a43', '#6f8fa6', '#7c5a43', '#6b5a48'];
      [[-852, 234], [-618, 212], [-406, 228], [-178, 230]].forEach(([bx, bw2], i) => {
        shopBack(bx, bw2, 3444, 192, {
          wall: EWALL[i], sign: ESIGN[i], lit: ELIT[i], door: EDOOR[i], win: 54, rows: 2, cols: 2,
          stair: true, stairX: bx + 6, roof: '#a8a69c', d: 78,
          // two of the four walk-ups put an awning out in the morning, so the row does not read as four
          // closed shutters: the shop that is open is the one you notice walking up the street
          awn: i === 0 ? '#9c6b4a' : (i === 2 ? '#4a6b5c' : undefined),
          roofExtra: (x, ry, w) => {
            R(x + 12, ry + 18, 30, 26, '#9aa3a2'); R(x + 15, ry + 21, 24, 20, '#b6bdbb');
            R(x + 15, ry + 21, 24, 4, 'rgba(255,255,255,.18)');
            R(x + 62, ry + 26, 2, 44, '#8d8674');                     // the washing line
            for (let k = 0; k < 4; k++) R(x + 46 + k * 8, ry + 28, 7, 12, k % 2 ? '#f2e7cf' : '#b9c2c0');
          },
        });
      });
      MKT_H.push([3444, -852, 52], [3636, -852, 52]);
      MKT_V.push([-852, 3444, 3636], [52, 3444, 3636]);
      for (const gx of [-620, -408, -180]) R(gx, 3444, 4, 192, 'rgba(30,24,16,.45)');
      // the stock out on the pavement in front of the two open ones: crates stacked by the door, and a
      // chair someone pulled out to sit on between customers
      crate(-832, 3408, 26, 22, '#b98f63'); crate(-802, 3410, 24, 20, '#a97e58'); crate(-830, 3430, 26, 20, '#c2a179');
      crate(-394, 3412, 26, 22, '#b98f63'); crate(-366, 3430, 24, 20, '#a97e58');
      R(-300, 3418, 22, 6, '#8d8674'); R(-300, 3424, 4, 16, '#6b5a48'); R(-284, 3424, 4, 16, '#6b5a48'); R(-296, 3420, 16, 8, '#9c6b4a');
      // the street furniture the quarter needs to read as lived in: two lamps on the avenue's north
      // pavement, a bin, and a board on the pavement by the market's middle way in
      const qLamp = (x, y) => {
        R(x - 12, y + 2, 24, 6, 'rgba(60,40,20,.18)');
        R(x - 4, y - 88, 8, 90, '#4a4f4e');
        R(x - 16, y - 104, 32, 16, '#3b3f3e');
        R(x - 12, y - 100, 24, 8, '#f2e6bd');
        R(x - 3, y - 6, 6, 8, '#2c2f2e');
        LIVE.push({ k: 'lamp', x: x - 12, y: y - 100, w: 24, h: 8, py: y + 8, pw: 210, ph: 66 });
      };
      qLamp(-1710, 3012); qLamp(-760, 3012); qLamp(-260, 3012);   // the first sits on a sign piece, not in a way in
      // both bins stand on pavement, not in a street: the first on the workshops' front walk, the
      // second on the corner walk at the quarter's north-west turn
      R(-890, 2962, 26, 30, '#8b9a6b'); R(-886, 2966, 18, 20, '#a3b183');
      R(-2006, 2590, 24, 30, '#8b9a6b'); R(-2002, 2594, 16, 20, '#a3b183');
      R(-1700, 3420, 40, 8, '#8d8674'); R(-1704, 3428, 8, 14, '#8d8674'); R(-1664, 3428, 8, 14, '#8d8674');
      R(-1696, 3416, 32, 8, '#efe6cf'); R(-1692, 3418, 24, 3, '#a35f4d');

      seed = seedIn;                   // hand the sequence back exactly where the quarter found it
    }
    // ---------- district two: الحي الراقي, the north band ----------
    // The band is 1133 deep and the avenue at y -2200 runs through it: 243 of ground north of the
    // avenue's pavement and 482 south of it. A villa takes 300 of depth before its garden, so the
    // villas stand in the south row and the north row takes the wall, the gates and the garages.
    // Every plot is measured off the pavements this file draws, not off the street centre lines: the
    // south row is -1996..-1514, and the two alleys and the three side streets cut it into six blocks.
    {
      var RQ_H = [], RQ_V = [], RQ_F = [];   // RQ_F is collision only: a wall the art does not draw
      var RQ_D = [];   // the plots' gates, held here until the door list exists later in this function
      const seedIn2 = seed;               // the district's own noise must not shift the rest of the map
      const S0 = -1996, S1 = -1514;       // the south row's ground, avenue pavement to boulevard pavement
      const WALL = '#ded3bb', IRON = '#3f4a4d', TERRA = '#a9705a', SLATE = '#8f8d84';
      const tree = (x, y, s) => {
        R(x - s * 0.46, y + s * 0.5, s * 0.92, s * 0.22, 'rgba(50,60,40,.18)');
        R(x - 3, y + s * 0.26, 6, s * 0.44, '#6b4a33');
        R(x - s * 0.5, y - s * 0.02, s, s * 0.6, '#3f6638');
        R(x - s * 0.38, y - s * 0.2, s * 0.76, s * 0.42, '#42703c');
        R(x - s * 0.26, y - s * 0.28, s * 0.52, s * 0.32, '#5b9150');
        R(x - s * 0.16, y - s * 0.22, s * 0.3, s * 0.16, '#6aa55c');
      };
      // a garden wall along the avenue: a coping, a plinth, and an opening with piers and a shut gate
      const plotWall = (x, w, gy, gx, gw) => {
        R(x, gy, w, 22, WALL);
        R(x, gy, w, 4, '#efe7d4');
        R(x, gy + 18, w, 4, 'rgba(60,48,30,.20)');
        for (let i = 0; i < w; i += 60) R(x + i, gy + 4, 2, 13, 'rgba(120,104,76,.14)');
        if (!gw) return;
        R(gx, gy + 2, gw, 18, C.walk);                       // the threshold, in pavement stone
        R(gx, gy + 2, gw, 3, C.walkD);
        R(gx + 5, gy + 6, gw - 10, 2, IRON);                 // the gate, shut, its bars showing
        R(gx + 5, gy + 15, gw - 10, 2, IRON);
        for (let i = 0; i < 5; i++) R(gx + 9 + i * ((gw - 18) / 4), gy + 6, 3, 11, IRON);
        for (const px of [gx - 20, gx + gw]) {               // the piers, standing inside the plot
          R(px, gy - 2, 20, 40, WALL); R(px, gy - 2, 20, 4, '#efe7d4');
          R(px + 5, gy - 10, 10, 9, IRON);
          // every gate pier already carried a lamp head drawn on it; after dark it was a dark blob on a
          // wall while the avenue had four lamps to a kilometre. The pier lamps light the gate they flank.
          LIVE.push({ k: 'lamp', x: px + 5, y: gy - 10, w: 10, h: 9, py: gy + 30, pw: 108, ph: 40 });
        }
        R(gx + gw - 14, gy + 24, 26, 6, '#8f8d84');          // the nameplate on the far pier
      };
      // a villa whose front looks north at the avenue: the face stands on the front line and the roof
      // runs back south inside the plot, the rule the market quarter's south row follows
      const villa = (x, w, T, o) => {
        const one = !!o.one;                                   // a bungalow
        // which of this house's windows are lit after dark. A row of villas with every window lit looks
        // like a show home, not like a street at night: each plot gets its own pattern from its own x, so
        // one house is awake, the next has one room on, and the one after that is dark and asleep.
        const seed = Math.abs(Math.round(x / 7)) % 5;
        const lit = (i) => { const m = (i + seed) % 4; return m === 0 ? 0 : (m === 1 ? 0.55 : 1); };
        const EDGE = 11, FH = one ? 96 : 118, RF = 300 - FH;
        const wall = o.wall || '#e6dcc6', RC = o.roof || TERRA;
        const bayW = 116, bay = o.garage ? [o.garage === 'e' ? x + w - bayW : x, bayW] : null;
        const F = T + EDGE;                                    // where the face starts, under the edge
        R(x - 6, T, w + 12, EDGE, RC);                         // the roof edge seen from above
        R(x - 6, T, w + 12, 4, 'rgba(255,255,255,.18)');
        R(x - 6, T + EDGE - 3, w + 12, 3, 'rgba(40,28,18,.30)');
        R(x, F, w, FH - EDGE, wall);                           // the face
        R(x, F, w, 3, '#f1e9d6');
        if (!one) R(x, F + 16, w, 2, 'rgba(120,104,76,.22)');
        R(x, F + FH - EDGE - 12, w, 12, '#cdc1a7');
        R(x, F + FH - EDGE - 12, w, 3, 'rgba(255,255,255,.20)');
        R(x, F, 5, FH - EDGE, 'rgba(80,62,40,.13)'); R(x + w - 5, F, 5, FH - EDGE, 'rgba(80,62,40,.13)');
        for (let i = 0; i < 3; i++) { R(x, F + 6 + i * 20, 7, 12, 'rgba(255,255,255,.10)'); R(x + w - 7, F + 6 + i * 20, 7, 12, 'rgba(255,255,255,.10)'); }
        const freeA = bay ? (bay[0] === x ? x + bayW : x) : x;
        const freeB = bay ? (bay[0] === x ? x + w : x + w - bayW) : x + w;
        const dcx = (freeA + freeB) / 2, dw = 46, dx = Math.round(dcx - dw / 2);
        if (!one) {                                            // the upper floor, its count varies
          const nUp = o.wins === 2 ? Math.max(3, Math.round(w / 92)) : Math.max(2, Math.round(w / 120));
          for (let i = 0; i < nUp; i++) {
            const ww = 36, wx = Math.round(x + (i + 0.5) * (w / nUp) - ww / 2);
            R(wx - 3, F + 22, ww + 6, 30, '#d8cdb4');
            R(wx, F + 25, ww, 24, '#4a5560');
            const bu = lit(i + 7);
            if (bu > 0) LIVE.push({ k: 'window', x: wx, y: F + 25, w: ww, h: 24, b: bu });
            R(wx, F + 25, ww, 3, 'rgba(255,255,255,.26)');
            R(wx + ww / 2 - 1, F + 25, 2, 24, '#e8e0cb');
            R(wx - 3, F + 50, ww + 6, 4, C.walk);
          }
        }
        R(dx - 8, F + 52, dw + 16, FH - EDGE - 64, '#d8cdb4');  // the door and its surround
        R(dx, F + 56, dw, FH - EDGE - 72, '#6b4a33');
        R(dx + 5, F + 60, dw - 10, FH - EDGE - 80, '#7c5a43');
        R(dx + dw / 2 - 1, F + 60, 2, FH - EDGE - 80, 'rgba(40,26,16,.28)');
        R(dx - 12, F + 44, dw + 24, 7, '#e8e0cb');              // the canopy over it
        R(dx - 12, F + 51, dw + 24, 4, 'rgba(60,44,26,.22)');
        R(dx + dw / 2 - 5, F + 36, 10, 8, '#f2e6bd');
        // and the porch lamp over the door lights the step it hangs over once it is dark: a house with
        // people in it has a light at the door, whatever the rooms behind it are doing
        LIVE.push({ k: 'lamp', x: dx + dw / 2 - 5, y: F + 36, w: 10, h: 8, py: F + FH + 26, pw: 170, ph: 56 });
        R(dx - 4, F + FH - EDGE - 6, dw + 8, 6, C.walk);
        if (o.balcony && !one) {                                // a balcony over the door
          R(dx - 26, F + 12, dw + 52, 6, '#e8e0cb');
          R(dx - 26, F + 18, dw + 52, 3, 'rgba(60,44,26,.26)');
          for (let i = 0; i <= 6; i++) R(dx - 24 + i * ((dw + 48) / 6), F + 4, 3, 10, IRON);
          R(dx - 26, F + 2, dw + 52, 3, IRON);
        }
        for (const [a, b] of [[freeA + 8, dx - 12], [dx + dw + 12, freeB - 8]]) {
          const span = b - a;
          if (span < 56) continue;
          const n = o.wins === 2 && span >= 126 ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const ww = 42, wx = Math.round(a + (k + 0.5) * (span / n) - ww / 2);
            R(wx - 4, F + 56, ww + 8, 46, '#d8cdb4');
            R(wx, F + 60, ww, 38, '#4a5560');
            const bl = lit(k);
            if (bl > 0) LIVE.push({ k: 'window', x: wx, y: F + 60, w: ww, h: 38, b: bl });
            R(wx, F + 60, ww, 3, 'rgba(255,255,255,.26)');
            R(wx + ww / 2 - 1, F + 60, 3, 38, '#e8e0cb');
            R(wx - 4, F + 101, ww + 8, 5, C.walk);
          }
        }
        if (o.proj) {                                           // a bay window standing proud of the face
          const pw2 = 76, px2 = o.proj === 'e' ? x + w - pw2 - 14 : x + 14;
          R(px2 - 4, F - 12, pw2 + 8, 62, '#d8cdb4');
          R(px2, F - 8, pw2, 50, '#4a5560');
          const bb2 = lit(11);
          if (bb2 > 0) LIVE.push({ k: 'window', x: px2, y: F - 8, w: pw2, h: 50, b: bb2 });
          R(px2, F - 8, pw2, 3, 'rgba(255,255,255,.28)');
          R(px2 + pw2 / 2 - 1, F - 8, 3, 50, '#e8e0cb');
          R(px2 - 4, F - 14, pw2 + 8, 6, '#e8e0cb');
          R(px2 - 4, F + 46, pw2 + 8, 5, C.walk);
          R(px2 - 4, F - 14, pw2 + 8, 3, 'rgba(60,44,26,.24)');
        }
        if (bay) {                                              // the garage, in the face
          const [bx, bw] = bay;
          R(bx + 2, F + 20, bw - 4, FH - EDGE - 20, '#d8cdb4');
          R(bx + 8, F + 24, bw - 16, FH - EDGE - 32, '#b0a893');
          R(bx + 8, F + 24, bw - 16, 4, 'rgba(40,34,26,.26)');
          R(bx + 8, F + 24 + Math.round((FH - EDGE - 32) / 2), bw - 16, 3, 'rgba(60,52,40,.30)');
          for (let i = 0; i < 4; i++) R(bx + 12, F + 30 + i * 12, bw - 24, 2, 'rgba(255,255,255,.16)');
          R(bx + bw / 2 - 6, F + FH - EDGE - 26, 12, 4, '#6f6759');
          R(bx + 2, F + FH - EDGE - 12, bw - 4, 12, '#cdc1a7');
        }
        // the roof behind: tile courses, a ridge down its length, darker eaves, a chimney and a tank
        const RF0 = F + FH - EDGE;
        R(x - 7, RF0, w + 14, RF, RC);
        R(x - 7, RF0, w + 14, 4, 'rgba(255,255,255,.12)');
        for (let yy = RF0 + 10; yy < RF0 + RF - 12; yy += 8) {
          for (let xx = x - 4 + (((yy / 8) | 0) % 2) * 5; xx < x + w + 2; xx += 11) R(xx, yy, 6, 2, 'rgba(40,26,18,.17)');
        }
        const ry = RF0 + Math.round(RF * 0.46);
        R(x - 9, ry - 6, w + 18, 14, 'rgba(40,26,16,.18)');
        R(x - 9, ry - 5, w + 18, 10, RC);
        R(x - 9, ry - 5, w + 18, 3, 'rgba(255,255,255,.30)');
        R(x - 9, ry + 5, w + 18, 3, 'rgba(28,18,10,.32)');
        R(x - 7, RF0 + RF - 10, w + 14, 10, 'rgba(28,18,10,.30)');
        R(x - 7, RF0 + RF - 10, w + 14, 2, 'rgba(255,255,255,.10)');
        R(x - 7, RF0, 7, RF, '#c9bda4'); R(x + w, RF0, 7, RF, '#c9bda4');
        R(x + 26, RF0 + 14, 26, 30, '#b8a894');                 // the chimney, drawn
        R(x + 22, RF0 + 10, 34, 7, '#9c8e7c');
        R(x + 29, RF0 + 5, 9, 6, '#6f6759'); R(x + 43, RF0 + 5, 9, 6, '#6f6759');
        R(x + 26, RF0 + 44, 26, 4, 'rgba(28,18,10,.26)');
        R(x + w - 98, RF0 + 26, 34, 30, '#9aa3a2');             // the tank on its stand
        R(x + w - 94, RF0 + 30, 26, 22, '#b6bdbb');
        R(x + w - 94, RF0 + 30, 26, 4, 'rgba(255,255,255,.24)');
        R(x + w - 96, RF0 + 56, 4, 9, '#6f6759'); R(x + w - 68, RF0 + 56, 4, 9, '#6f6759');
        R(x + w - 100, RF0 + 65, 38, 4, 'rgba(28,18,10,.24)');
        R(x + Math.round(w / 2) - 20, RF0 + RF - 42, 40, 32, '#b6b0a1');
        R(x + Math.round(w / 2) - 20, RF0 + RF - 42, 40, 4, 'rgba(255,255,255,.16)');
        // a line of washing across the front yard, which is what the front yard of a house on this
        // street is for. The roof was the first place I tried and it does not read from the road: the
        // clothes sit a few pixels tall at the far edge of the tiles and nobody sees them. In the yard
        // they hang at eye level, over the drive, in front of the wall, where the street looks.
        if (o.wash) {
          const lx0 = x + 46, lx1 = x + w - 46, ly0 = -2076;
          R(lx0, ly0, 4, 26, '#8d8577'); R(lx1 - 4, ly0, 4, 26, '#8d8577');
          R(lx0, ly0 + 4, lx1 - lx0, 2, 'rgba(40,34,26,.55)');
          const CLOTH = ['#e8e0cb', '#c2452f', '#4a7fb5', '#e6c04a', '#6f9b3f', '#8a6fae'];
          for (let i = 0, cx3 = lx0 + 12; cx3 < lx1 - 16; cx3 += 26, i++) {
            const cw2 = 18 + (i % 3) * 4, ch2 = 18 + (i % 2) * 9;
            R(cx3, ly0 + 6, cw2, ch2, CLOTH[i % CLOTH.length]);
            R(cx3, ly0 + 6, cw2, 2, 'rgba(255,255,255,.25)');
            R(cx3, ly0 + 6 + ch2, cw2, 2, 'rgba(28,18,10,.22)');
          }

        }
      };
      // one walled plot: wall and gate on the avenue, drive, forecourt, villa, back garden
      const plot = (x, w, o) => {
        const vx = x + 40, vw = w - 80, T = S0 + 62, bayW = 150;
        const bayX = o.garage === 'e' ? vx + vw - bayW : vx;
        const gx = Math.round(bayX + bayW / 2 - 42);
        plotWall(x, w, S0, o.garage ? gx : Math.round(x + w / 2 - 42), 84);
        R(x, S0, 12, S1 - S0, WALL); R(x, S0, 12, 4, '#efe7d4');            // the party walls
        R(x + w - 12, S0, 12, S1 - S0, WALL); R(x + w - 12, S0, 12, 4, '#efe7d4');
        R(x + 8, S0, 4, S1 - S0, 'rgba(120,104,76,.10)'); R(x + w - 12, S0, 4, S1 - S0, 'rgba(120,104,76,.10)');
        // the forecourt: grass, the drive in from the gate, the path to the door
        R(x + 12, S0 + 22, w - 24, 40, '#8fbd74');
        R(x + 12, S0 + 22, w - 24, 3, C.walkD);
        R(x + 12, S0 + 59, w - 24, 3, C.walkD);
        const dx0 = Math.round(bayX + bayW / 2 - 39);
        R(dx0, S0 + 22, 78, 40, C.walk); R(dx0, S0 + 22, 78, 4, C.walkD);
        const pcx = Math.round((o.garage ? (bayX === vx ? vx + bayW + (vw - bayW) / 2 : vx + (vw - bayW) / 2) : vx + vw / 2));
        R(pcx - 17, S0 + 22, 34, 40, C.walk); R(pcx - 17, S0 + 22, 34, 4, C.walkD);
        R(x + 24, S0 + 30, 26, 16, '#6f9b58'); R(x + w - 58, S0 + 30, 26, 16, '#6f9b58');
        // whose house you are standing at, read off the drive: the eight forecourts were eight copies of
        // one drawing - same paving, same two shrubs, nothing parked - so a car in some drives and a bin
        // out on others is the cheapest way to stop the avenue looking like eight prints of one house
        // a car at the kerb in front of the gate. The forecourt behind the wall is only 40 units deep in
        // this art, which is not enough for a parked car to read as one - it comes out as a strip of
        // colour under the roof edge. The avenue's kerb is the widest band the player ever looks along,
        // so that is where the cars go, and which plots have one is the same per-plot data.
        if (o.car) {
          const kx = Math.round(x + w / 2 - 28), ky = -2098;
          R(kx, ky, 56, 28, o.car);
          R(kx + 3, ky + 3, 50, 22, 'rgba(255,255,255,.12)');
          R(kx + 10, ky + 4, 14, 20, '#39434d');
          R(kx + 33, ky + 4, 13, 20, '#39434d');
          R(kx + 6, ky + 6, 44, 6, 'rgba(255,255,255,.30)');
          R(kx, ky, 56, 3, 'rgba(255,255,255,.34)');
          R(kx, ky + 25, 56, 3, 'rgba(24,16,10,.34)');
          R(kx + 2, ky + 28, 52, 4, 'rgba(16,12,8,.28)');
          R(kx - 3, ky + 3, 3, 8, '#2a2f33'); R(kx + 56, ky + 3, 3, 8, '#2a2f33');
          R(kx - 3, ky + 17, 3, 8, '#2a2f33'); R(kx + 56, ky + 17, 3, 8, '#2a2f33');
          // the two tail lights, which are what you see of a parked car at night: they are registered as
          // their own live light so the night wash does not flatten them with the body
          R(kx + 2, ky + 2, 6, 4, '#8c3b30'); R(kx + 48, ky + 2, 6, 4, '#8c3b30');
          LIVE.push({ k: 'lamp', x: kx + 1, y: ky + 1, w: 8, h: 6, py: ky + 34, pw: 86, ph: 34 });
          LIVE.push({ k: 'lamp', x: kx + 47, y: ky + 1, w: 8, h: 6, py: ky + 34, pw: 86, ph: 34 });
        }
        // collision: a plot is private property, walled all round, and the villa inside it is solid
        RQ_H.push([S0, x, x + w], [S0 + 22, x, x + w], [T, vx, vx + vw], [T + 300, vx, vx + vw]);
        // the back edge: a plot is walled on all four sides, so it reads as one from the boulevard too.
        // Collision only, in the frame list, so no wall line is drawn across the back garden; the band
        // sits at S1 - 38..S1 and leaves the boulevard's pavement its 29 clear.
        RQ_F.push([x, S1 - 38, w, 38]);
        RQ_V.push([x, S0, S1], [x + 12, S0, S1], [x + w - 12, S0, S1], [x + w, S0, S1],
                  [vx, T, T + 300], [vx + vw, T, T + 300]);
        villa(vx, vw, T, o);
        // the gate is the plot's one door: the button takes the player straight inside the house, so a
        // villa is entered from the avenue and not through a forecourt he has to walk round twice
        RQ_D.push({ id: 'villa-gate-' + x, name: o.house || 'فيلا الحي الراقي', x: gx + 42, y: S0 + 11, r: 120 });
        // the back garden behind the roof
        const bg = T + 300;
        R(x + 12, bg, w - 24, S1 - bg, '#8fbd74');
        R(x + 12, bg, w - 24, 4, '#7cab63');
        R(x + 12, bg, w - 24, 14, '#6f9b58'); R(x + 12, bg + 2, w - 24, 10, '#7cab63');
        R(x + 12, bg + 14, 3, S1 - bg - 14, 'rgba(60,80,50,.12)');
        tree(x + 70, bg + 62, 62); tree(x + w - 84, bg + 66, 54);
        R(pcx - 22, bg + 22, 44, 30, C.walk); R(pcx - 22, bg + 22, 44, 4, C.walkD);
      };
      // the row, plot by plot, in the blocks the streets and the two alleys leave
      const WEATH = '#8a6a4e';
      const PLOTS = [
        // a plot carries the name of the family behind its gate: eight gates all called «فيلا الحي
        // الراقي» told the player nothing about which door he was standing at, and the names have to
        // match VILLA_PLOTS in room-client.js, which is what is actually behind the door
        [-2014, 414, { house: 'بيت عبد الرحمن', garage: 'w', wall: '#e6dcc6', roof: TERRA, car: '#8d9aa8' }],                  // drive on the -1890 path
        [-1558, 414, { house: 'بيت فتحي', garage: 'e', wall: '#ded3bb', roof: SLATE, balcony: true, bin: true }],   // on the -1266 path
        [-856, 242, { house: 'بيت سليم', wall: '#e6dcc6', roof: WEATH, one: true, car: '#a9705a' }],                     // the bungalow
        [-386, 442, { house: 'بيت كمال', garage: 'e', wall: '#e2d8c2', roof: TERRA, proj: 'w', wins: 2, car: '#5c6f7a', wash: true }],
        [344, 366, { house: 'بيت منصور', garage: 'w', wall: '#ded3bb', roof: SLATE, wins: 2 }],
        [890, 366, { house: 'بيت شاكر', garage: 'e', wall: '#e6dcc6', roof: WEATH, balcony: true, car: '#c9c3b4', wash: true }],
        [1544, 342, { house: 'بيت رفعت', garage: 'w', wall: '#e2d8c2', roof: TERRA, proj: 'e', bin: true }],        // on the 1641 path
        [2114, 342, { house: 'بيت نبيل', garage: 'e', wall: '#ded3bb', roof: SLATE, wins: 2, wash: true }],
      ];
      for (const [px, pw, o] of PLOTS) plot(px, pw, o);
      // a kiosk on the kerb, in the gap the two plots leave between x 1256 and 1544. The avenue had
      // eight front doors and nothing between them that anyone stands at, which is what a street is
      // missing when it is all houses: the kiosk is where you buy a bottle of water and hear the news.
      // It stands at the kerb rather than on the pavement for the same reason the cars do: the pavement
      // band is painted over by the plots, the kerb band is not
      {
        const kx = 1330, ky = -2098;
        R(kx + 2, ky + 46, 88, 5, 'rgba(16,12,8,.26)');
        R(kx, ky, 84, 44, '#7c8b86');                       // the body
        R(kx, ky, 84, 4, 'rgba(255,255,255,.18)');
        R(kx - 4, ky - 6, 92, 11, '#4f5f5a');               // the roof, a little wider than the box
        R(kx - 4, ky - 6, 92, 3, 'rgba(255,255,255,.22)');
        R(kx + 9, ky + 9, 32, 17, '#3a474c');               // the serving window
        R(kx + 11, ky + 11, 28, 13, '#f2d9a6');
        R(kx + 9, ky + 26, 32, 4, '#b9b2a5');               // the counter
        R(kx + 9, ky + 30, 32, 3, 'rgba(24,16,10,.22)');
        R(kx + 56, ky + 8, 20, 28, '#5c6f7a');              // the door on the far side
        R(kx + 60, ky + 12, 12, 12, 'rgba(198,222,228,.34)');
        R(kx + 46, ky + 6, 5, 10, '#f2d9a6');               // the sign light over the counter
        // stock boxes beside it, drawn here rather than with the ground pass's crate() helper, which is
        // local to that pass and not in scope in this one
        R(kx + 90, ky + 14, 20, 16, '#b98f63'); R(kx + 93, ky + 17, 14, 10, '#c79a66');
        R(kx + 92, ky + 32, 18, 14, '#a97e58'); R(kx + 95, ky + 35, 12, 8, '#b98f63');
        // the window and the sign light are their own live lights, so they stay lit after the night wash
        LIVE.push({ k: 'lamp', x: kx + 9, y: ky + 9, w: 34, h: 18, py: ky + 48, pw: 150, ph: 60 });
        LIVE.push({ k: 'lamp', x: kx + 45, y: ky + 5, w: 7, h: 12, py: ky + 48, pw: 110, ph: 46 });
      }
      // a fruit stall beside the kiosk, in the hundred units the gap leaves between the kiosk's stock
      // boxes and بيت رفعت's wall. It stands on the same kerb band as the kiosk, for the same reason the
      // kiosk and the cars do: the pavement band is painted over by the plots, the kerb band is not.
      // A street where the only thing to buy is a bottle of water is half a street.
      {
        const sx = 1450, sy = -2098;
        R(sx + 2, sy + 44, 86, 5, 'rgba(16,12,8,.26)');            // its shadow on the kerb
        R(sx + 6, sy + 20, 5, 26, '#6d5333');                      // two legs
        R(sx + 76, sy + 20, 5, 26, '#6d5333');
        R(sx + 2, sy + 16, 82, 7, '#9a7748');                      // the trestle top
        R(sx + 2, sy + 16, 82, 2, 'rgba(255,255,255,.18)');
        const crate2 = (cx, cy2, w, fruit) => {                    // three crates, one fruit each
          R(cx, cy2, w, 12, '#b98f63'); R(cx + 1, cy2 + 1, w - 2, 10, '#c79a66');
          for (let fx = cx + 3; fx < cx + w - 3; fx += 5) {
            R(fx, cy2 + 2, 3, 3, fruit); R(fx + 1, cy2 + 6, 3, 3, fruit);
          }
        };
        crate2(sx + 5, sy + 2, 24, '#e08a2e');                     // oranges
        crate2(sx + 31, sy + 2, 24, '#c2452f');                    // tomatoes
        crate2(sx + 57, sy + 2, 24, '#6f9b3f');                    // greens
        R(sx - 2, sy - 20, 4, 36, '#6d5333'); R(sx + 86, sy - 20, 4, 36, '#6d5333');  // the awning's poles
        for (let ax2 = sx - 6, si = 0; ax2 < sx + 92; ax2 += 12, si++) {
          R(ax2, sy - 22, 12, 12, si % 2 ? '#f2ece0' : '#b8452f');  // red and white in turns
        }
        R(sx - 6, sy - 10, 98, 3, 'rgba(24,16,10,.24)');            // its shade on the crates
        // the bulb under the awning is its own live light, so the stall still glows after the night wash
        LIVE.push({ k: 'lamp', x: sx + 20, y: sy - 10, w: 48, h: 10, py: sy + 30, pw: 150, ph: 56 });
      }
      // a corner shop (بقالة) at the east end of the avenue, in the gap the two last plots leave between
      // x 1886 and 2114. The east end had eight front doors and nothing else; a street where you can buy
      // a bottle of water at one end and nothing at the other is only half a street. Same kerb band and
      // the same 44 depth as the kiosk, so it stands in the road edge and not in the road.
      {
        const gx2 = 1896, gy = -2098, gw = 180, gh = 44;
        R(gx2 + 2, gy + 46, gw, 5, 'rgba(16,12,8,.26)');
        R(gx2, gy, gw, gh, '#d8cdb4');                            // the shop wall
        R(gx2, gy, gw, 4, 'rgba(255,255,255,.20)');
        R(gx2, gy + gh - 6, gw, 6, '#b7ab92');                    // its base course
        R(gx2 + 8, gy + 8, 124, 30, '#3a3f42');                   // the open front
        R(gx2 + 11, gy + 11, 118, 24, '#f0dcb4');                 // the lit inside
        // three shelves of tins and packets, the only thing that says "shop" from across the road
        const shelf = (yy, cols) => {
          R(gx2 + 13, yy, 114, 3, '#a98a5e');
          for (let i = 0, bx2 = gx2 + 15; bx2 < gx2 + 124; bx2 += 9, i++) {
            R(bx2, yy - 6, 7, 6, cols[i % cols.length]);
          }
        };
        shelf(gy + 18, ['#c2452f', '#e08a2e', '#4a7fb5', '#6f9b3f']);
        shelf(gy + 28, ['#6f9b3f', '#e6c04a', '#c2452f', '#8a6fae']);
        R(gx2 + 8, gy + 38, 124, 3, '#9c8e7c');                   // the counter lip
        R(gx2 + 140, gy + 8, 32, 34, '#6d5333');                  // the door on the far side
        R(gx2 + 144, gy + 12, 24, 26, '#5b6a70');
        R(gx2 + 148, gy + 14, 16, 12, 'rgba(198,222,228,.42)');
        R(gx2 + 150, gy + 30, 4, 4, '#e8e0cb');                   // its handle
        // the awning: red and white in turns, the way a shop on this street shades its front
        for (let ax2 = gx2 - 6, si = 0; ax2 < gx2 + gw + 8; ax2 += 12, si++) {
          R(ax2, gy - 12, 12, 11, si % 2 ? '#f2ece0' : '#b8452f');
        }
        R(gx2 - 6, gy - 1, gw + 14, 3, 'rgba(24,16,10,.26)');
        // crates stacked at the near corner, and a bin beside them
        R(gx2 - 22, gy + 26, 18, 14, '#b98f63'); R(gx2 - 19, gy + 29, 12, 8, '#c79a66');
        R(gx2 - 22, gy + 12, 18, 14, '#a97e58'); R(gx2 - 19, gy + 15, 12, 8, '#b98f63');
        R(gx2 - 20, gy + 42, 16, 3, 'rgba(16,12,8,.24)');
        // the lit inside and a bulb under the awning are live lights, so the shop still reads at night
        LIVE.push({ k: 'lamp', x: gx2 + 11, y: gy + 11, w: 118, h: 24, py: gy + 46, pw: 230, ph: 76 });
        LIVE.push({ k: 'lamp', x: gx2 + 60, y: gy - 8, w: 10, h: 6, py: gy + 46, pw: 150, ph: 54 });
      }
      // a tea cart at the west end of the avenue, in the gap the first two plots leave between x -614 and
      // x -386. The street had shops to buy from and nowhere to stand: a cart, an umbrella, a kettle and
      // two stools is the cheapest way to make a stretch of kerb into a place people use.
      {
        const tx3 = -400, ty3 = -2098;
        R(tx3 + 2, ty3 + 46, 142, 5, 'rgba(16,12,8,.24)');
        R(tx3 + 8, ty3 + 16, 84, 26, '#8a6a44');                    // the cart body
        R(tx3 + 8, ty3 + 16, 84, 3, 'rgba(255,255,255,.18)');
        R(tx3 + 8, ty3 + 30, 84, 3, 'rgba(24,16,10,.22)');
        R(tx3 + 12, ty3 + 42, 14, 12, '#3a3f42'); R(tx3 + 12, ty3 + 42, 14, 3, '#5b6a70');   // the wheels
        R(tx3 + 74, ty3 + 42, 14, 12, '#3a3f42'); R(tx3 + 74, ty3 + 42, 14, 3, '#5b6a70');
        R(tx3 + 16, ty3 + 4, 20, 14, '#9aa3a2'); R(tx3 + 18, ty3 + 2, 16, 4, '#b6bdbb');     // the kettle
        R(tx3 + 24, ty3 - 4, 4, 8, '#7d8584');
        for (let gx3 = tx3 + 44; gx3 < tx3 + 82; gx3 += 9) {                                  // the glasses
          R(gx3, ty3 + 6, 6, 10, 'rgba(226,236,238,.75)');
          R(gx3, ty3 + 6, 6, 2, 'rgba(255,255,255,.5)');
        }
        R(tx3 + 46, ty3 - 46, 5, 62, '#6d5333');                    // the umbrella pole
        for (let i = 0; i < 6; i++) {                               // its canopy, in bands, so it domes
          const ww3 = 96 - i * 14;
          R(tx3 + 48 - ww3 / 2, ty3 - 58 + i * 5, ww3, 5, i < 2 ? '#c2452f' : '#b8452f');
        }
        R(tx3 + 42, ty3 - 62, 12, 4, '#e8e0cb');
        // two stools beside it
        R(tx3 + 100, ty3 + 26, 16, 4, '#b98f63'); R(tx3 + 102, ty3 + 30, 3, 14, '#8a6a44'); R(tx3 + 112, ty3 + 30, 3, 14, '#8a6a44');
        R(tx3 + 122, ty3 + 26, 16, 4, '#b98f63'); R(tx3 + 124, ty3 + 30, 3, 14, '#8a6a44'); R(tx3 + 134, ty3 + 30, 3, 14, '#8a6a44');
        LIVE.push({ k: 'lamp', x: tx3 + 24, y: ty3 - 2, w: 60, h: 16, py: ty3 + 40, pw: 160, ph: 60 });
        // a شيشة standing by the stools. The cart had tea and no habit: at this size a water pipe is a
        // bulb, a stem and a bowl, and the hose is what makes the shape unmistakable, so the hose is drawn
        // in segments down onto the kerb instead of a line. Its coal is a live light, so the one red point
        // on that end of the street keeps its colour after the night wash greys the cart
        // it stands clear of the stools, on the empty stretch of kerb east of them: the first cut had it
        // between the two stools and the two men standing at the cart hid it completely, which left the
        // street with a red box in it. Bigger, and out where nothing stands in front of it, the bulb, the
        // stem and the bowl read as one shape and the hose coming down to the kerb finishes it
        const hx = tx3 - 34, hy = ty3 + 26;
        R(hx - 12, hy + 2, 26, 4, 'rgba(16,12,8,.26)');
        R(hx - 8, hy - 13, 17, 14, '#7a2f28');                      // the bulb
        R(hx - 7, hy - 12, 5, 10, 'rgba(255,255,255,.22)');
        R(hx - 3, hy - 11, 7, 9, 'rgba(120,30,26,.55)');
        R(hx - 8, hy - 14, 17, 3, '#c9a24a');                       // its brass collar
        R(hx - 2, hy - 37, 5, 24, '#c9a24a');                       // the stem
        R(hx - 7, hy - 40, 15, 4, '#b08d3e');                       // the tray
        R(hx - 8, hy - 49, 17, 9, '#3f4b45');                       // the bowl
        R(hx - 8, hy - 49, 17, 3, '#8a6a44');
        R(hx - 2, hy - 52, 7, 4, '#d94a2a');                        // the coal
        R(hx + 7, hy - 34, 4, 12, '#2b2b2b');                       // the hose, down in segments
        R(hx + 9, hy - 23, 8, 4, '#2b2b2b');
        R(hx + 15, hy - 22, 4, 12, '#2b2b2b');
        R(hx + 12, hy - 11, 10, 4, '#2b2b2b');
        R(hx + 21, hy - 10, 7, 4, '#8a6a44');                       // the mouthpiece
        LIVE.push({ k: 'lamp', x: hx - 6, y: hy - 54, w: 13, h: 8, py: hy + 4, pw: 96, ph: 52 });
      }
      // a فول وطعمية cart on the stretch of kerb between the parked car and the microbus stop. The tea
      // cart gave the west end a place to stand; the middle of the avenue was still a road you walked
      // past, and this is the other cart every street in this city has in the evening. The first cut had
      // the pot as a box and the whole thing read as a bench with a crate on it: a pot is a dome, so it
      // is drawn in rows, and it stands taller than the counter with steam over it, which is the only
      // thing at this size that says the food is hot.
      {
        const fx = 22, fy = -2098;
        const dome = (cx, base, w, h, c1, c2) => {
          for (let i = 0; i < h; i++) {
            const f = i / (h - 1);
            const hw = Math.round((w / 2) * Math.cos(f * 1.32));
            if (hw > 0) R(cx - hw, base - i, hw * 2, 1, f > 0.45 ? c2 : c1);
          }
        };
        R(fx + 2, fy + 46, 130, 5, 'rgba(16,12,8,.26)');            // its shadow on the kerb
        R(fx + 14, fy + 36, 18, 12, '#3a3f42'); R(fx + 14, fy + 36, 18, 3, '#5b6a70');   // the wheels
        R(fx + 92, fy + 36, 18, 12, '#3a3f42'); R(fx + 92, fy + 36, 18, 3, '#5b6a70');
        R(fx + 6, fy + 18, 118, 22, '#6d5333');                     // the cart body
        R(fx + 6, fy + 18, 118, 3, 'rgba(255,255,255,.16)');
        R(fx + 6, fy + 34, 118, 3, '#4f3c26');
        R(fx + 2, fy + 12, 126, 7, '#9a7748');                      // the counter top
        R(fx + 2, fy + 12, 126, 2, 'rgba(255,255,255,.24)');
        dome(fx + 32, fy + 12, 46, 24, '#b8862f', '#cfa04a');       // the pot of فول, taller than the counter
        R(fx + 12, fy + 10, 44, 3, '#8a6420');                      // its rim
        R(fx + 22, fy - 8, 3, 16, 'rgba(255,238,200,.42)');         // the shine down one side, so it is round
        R(fx + 26, fy - 18, 12, 5, '#c99a3a');                      // the lid
        R(fx + 30, fy - 22, 4, 4, '#8a6420');                       // its knob
        for (let i = 0; i < 4; i++) R(fx + 22 + i * 8, fy - 36 - (i % 2) * 6, 6, 5, 'rgba(244,244,236,.34)');  // steam
        R(fx + 58, fy + 2, 40, 10, '#b98f63'); R(fx + 59, fy + 3, 38, 8, '#c79a66');    // the عيش basket
        R(fx + 58, fy - 4, 40, 6, '#e8e0cb');                       // its cloth
        for (let bx = fx + 61; bx < fx + 94; bx += 9) {              // the loaves, stacked above the rim
          R(bx, fy - 12, 7, 5, '#e2c58f'); R(bx + 1, fy - 7, 6, 4, '#d9b87c');
        }
        R(fx + 100, fy + 2, 20, 10, '#5b6a70'); R(fx + 101, fy + 3, 18, 8, '#6f7d84');   // the طعمية tray
        for (let i = 0; i < 3; i++) R(fx + 103 + i * 6, fy + 4, 4, 4, '#a8762e');
        // the cart's own board, painted on its front: at phone size the words do not read, so it is a blue
        // panel with two rows of white blocks, the way the bus stop's plate is lettered
        R(fx + 28, fy + 21, 70, 13, '#1f5fa8');
        R(fx + 28, fy + 21, 70, 2, 'rgba(255,255,255,.28)');
        R(fx + 32, fy + 24, 34, 3, '#f2ece0'); R(fx + 32, fy + 29, 24, 2, '#cfe0f2');
        R(fx + 70, fy + 24, 24, 6, '#f2ece0'); R(fx + 72, fy + 25, 8, 4, '#b8862f');
        R(fx + 96, fy + 24, 12, 16, '#8c3b30');                     // the gas bottle under the far end
        R(fx + 66, fy - 46, 4, 24, '#6d5333');                      // the bulb over the counter
        R(fx + 60, fy - 50, 16, 8, '#ffe9b0');
        // the bulb is its own live light: the night wash greys the cart with everything else, and a cart
        // that sells hot food has to be the one thing on that stretch still lit after dark
        LIVE.push({ k: 'lamp', x: fx + 58, y: fy - 52, w: 20, h: 12, py: fy + 36, pw: 200, ph: 76 });
      }
      // a pharmacy's sign on the wall between the fruit stall and the shop: a white plate with a green
      // cross, on a bracket, in the gap the house's own name plate leaves east of it. The avenue's kerb
      // is full now - every gap between the carts, the palms, the lamps and the house plates has
      // something in it - so the next thing the street gets is on its walls, and a lit green cross is the
      // one sign anybody in this city reads from the far end of the road at night. The first cut hung at
      // head height and the cross came out as a green square behind somebody's head; this one rides above
      // the heads and the cross is drawn thick enough to read as a cross.
      {
        const px = 1822, py = -2086, pw = 62, ph = 38;
        R(px + pw, py + 16, 14, 5, '#5b6a70');                    // the bracket into the wall
        R(px, py, pw, ph, '#f2ece0');                             // the plate
        R(px, py, pw, 3, 'rgba(255,255,255,.6)');
        R(px, py + ph - 4, pw, 4, '#cfc8b6');
        R(px + pw / 2 - 6, py + 5, 12, ph - 10, '#2f9a5c');       // the cross, tall
        R(px + pw / 2 - 17, py + 12, 34, 12, '#2f9a5c');          // and its arms
        R(px + pw / 2 - 6, py + 5, 4, ph - 10, 'rgba(255,255,255,.24)');
        R(px + pw / 2 - 17, py + 12, 34, 3, 'rgba(255,255,255,.18)');
        // the cross is a live light, so it stays green and keeps a pool of green on the kerb after the
        // night wash has greyed the wall it hangs on
        LIVE.push({ k: 'lamp', x: px + 6, y: py + 5, w: pw - 12, h: ph - 10, py: py + 40, pw: 160, ph: 56 });
      }
      // the avenue's own lamps. Every plot glowed at night and the street between them stayed black,
      // which reads as a row of houses with no road in front of them. One lamp on the pavement every
      // 216 units, the spacing the market quarter's street uses, so the two districts match.
      {
        const ly = -2002;
        for (let lx = -1990; lx < 2500; lx += 216) {
          R(lx - 4, ly - 96, 8, 96, '#5b5f5e');
          R(lx - 14, ly - 108, 28, 14, '#6f7574');
          R(lx - 10, ly - 104, 20, 8, '#ffe9b0');
          R(lx - 12, ly - 2, 24, 6, 'rgba(60,40,20,.18)');
          LIVE.push({ k: 'lamp', x: lx - 10, y: ly - 104, w: 20, h: 8, py: ly + 6, pw: 210, ph: 66 });
        }
      }
      // a microbus stop on the pavement in the gap between بيت كمال and بيت منصور, between the lamp at 170
      // and the palm at 278. The avenue
      // was a road you could only walk along; a street in this city is also a place you wait at, and the
      // blue plate on a pole is the thing everybody reads as "a bus stops here". It is drawn after the
      // plots for the same reason the lamps are, and it keeps their line: the pole stands on the
      // pavement edge at y -2002, the plate rides above it where the lamps' heads ride.
      {
        const sx4 = 210, sy4 = -2002;
        R(sx4 - 3, sy4 - 88, 6, 90, '#5b5f5e');                    // the pole
        R(sx4 - 4, sy4 - 90, 8, 4, '#6f7574');
        R(sx4 - 32, sy4 - 116, 64, 28, '#1f5fa8');                 // the plate, the blue of every bus stop
        R(sx4 - 32, sy4 - 116, 64, 3, 'rgba(255,255,255,.30)');
        R(sx4 - 32, sy4 - 92, 64, 4, 'rgba(10,30,60,.35)');
        R(sx4 - 25, sy4 - 109, 26, 4, '#f2ece0');                  // the lettering, as blocks: at phone size
        R(sx4 - 25, sy4 - 101, 17, 3, '#cfe0f2');                  // the words themselves would not read
        R(sx4 + 6, sy4 - 111, 20, 14, '#f2ece0');                  // a little bus on the plate
        R(sx4 + 8, sy4 - 109, 6, 5, '#1f5fa8'); R(sx4 + 18, sy4 - 109, 6, 5, '#1f5fa8');
        R(sx4 + 9, sy4 - 101, 4, 4, '#1f5fa8'); R(sx4 + 19, sy4 - 101, 4, 4, '#1f5fa8');
        // the plate is its own live light, so it is still blue after the night wash greys everything
        LIVE.push({ k: 'lamp', x: sx4 - 32, y: sy4 - 116, w: 64, h: 28, py: sy4 + 6, pw: 150, ph: 70 });
      }
      // a tuk-tuk parked at the kerb between بيت منصور and بيت شاكر, the three-wheeler every street in
      // this city has. Two cuts went wrong the same way: the cab canopy was dark grey on a dark road, so
      // only the red body showed and the whole thing read as a red plank. The canopy is green now and the
      // wheels are lighter than the road, so the shape reads as a cab over a body at phone size.
      {
        const kx3 = 838, ky3 = -2098;
        const disc3 = (cx, cy, r, col) => {
          for (let i = -r; i <= r; i++) {
            const hw = Math.round(Math.sqrt(Math.max(0, r * r - i * i)));
            if (hw > 0) R(cx - hw, cy + i, hw * 2, 1, col);
          }
        };
        R(kx3 + 4, ky3 + 52, 100, 4, 'rgba(16,12,8,.28)');      // its shadow on the kerb
        disc3(kx3 + 24, ky3 + 40, 12, '#3f474d');               // the two wheels, lighter than the road
        disc3(kx3 + 80, ky3 + 40, 12, '#3f474d');
        disc3(kx3 + 24, ky3 + 40, 5, '#8d949a');                // their hubs
        disc3(kx3 + 80, ky3 + 40, 5, '#8d949a');
        R(kx3 + 6, ky3 + 22, 92, 22, '#b8452f');                // the body
        R(kx3 + 6, ky3 + 22, 92, 4, 'rgba(255,255,255,.22)');
        R(kx3 + 6, ky3 + 34, 92, 4, '#e6c04a');                 // the yellow stripe
        R(kx3 + 6, ky3 + 40, 92, 4, '#8f3324');                 // the sill
        R(kx3 + 2, ky3 + 8, 100, 16, '#2f7a4a');                // the canopy over the cab
        R(kx3 + 2, ky3 + 8, 100, 3, 'rgba(255,255,255,.28)');
        R(kx3 + 2, ky3 + 21, 100, 3, '#1f5232');
        R(kx3 + 10, ky3 + 12, 34, 9, '#39434d');                // the rear window
        R(kx3 + 12, ky3 + 13, 30, 7, 'rgba(198,222,228,.40)');
        R(kx3 + 54, ky3 + 12, 38, 9, '#39434d');                // the front glass
        R(kx3 + 56, ky3 + 13, 34, 7, 'rgba(198,222,228,.40)');
        R(kx3 + 88, ky3 + 3, 14, 6, '#e6c04a');                 // its little sign board on the roof
        R(kx3 + 90, ky3 + 4, 10, 4, '#23272b');
      }
      // a fruit-and-veg barrow in the long gap between بيت فتحي and بيت سليم, the hand cart that turns up
      // on every street in this city in the morning and stays till the light goes. The west stretch of the
      // avenue had nothing on it but two parked cars and a wall, and a barrow of tomatoes is the cheapest
      // way to make that stretch somewhere to stop. The first cut was a long thin deck with two wheels and
      // read as a bench with boxes on it; this one is shorter and rides on the single big wheel a كارو
      // actually has, with the load stacked higher than the deck.
      {
        const vx3 = -1186, vy3 = -2098;
        const disc4 = (cx, cy, r, col) => {
          for (let i = -r; i <= r; i++) {
            const hw = Math.round(Math.sqrt(Math.max(0, r * r - i * i)));
            if (hw > 0) R(cx - hw, cy + i, hw * 2, 1, col);
          }
        };
        R(vx3 + 6, vy3 + 46, 104, 4, 'rgba(16,12,8,.26)');       // its shadow on the kerb
        disc4(vx3 + 54, vy3 + 32, 14, '#2a2f33');                // the one big wheel
        disc4(vx3 + 54, vy3 + 32, 6, '#8d949a');
        disc4(vx3 + 54, vy3 + 32, 2, '#2a2f33');
        R(vx3 - 12, vy3 + 20, 24, 5, '#8a6a44');                 // the handles, where he pulls it
        R(vx3 + 4, vy3 + 16, 104, 9, '#9a7748');                 // the deck
        R(vx3 + 4, vy3 + 16, 104, 3, 'rgba(255,255,255,.22)');
        R(vx3 + 4, vy3 + 22, 104, 3, '#6d5333');
        R(vx3 + 46, vy3 + 24, 16, 10, '#6d5333');                // the fork down to the wheel
        // the morning's load: three crates and a sack, stacked above the deck
        const cr = (cx, cy2, w, fruit) => {
          R(cx, cy2, w, 17, '#b98f63'); R(cx + 1, cy2 + 1, w - 2, 15, '#c79a66');
          for (let fx = cx + 3; fx < cx + w - 3; fx += 5) {
            R(fx, cy2 + 2, 3, 5, fruit); R(fx + 1, cy2 + 9, 3, 5, fruit);
          }
          R(cx, cy2, w, 2, 'rgba(255,255,255,.18)');
        };
        cr(vx3 + 8, vy3 - 1, 30, '#c2452f');                     // tomatoes
        cr(vx3 + 41, vy3 - 1, 30, '#6f9b3f');                    // greens
        cr(vx3 + 74, vy3 - 1, 30, '#e08a2e');                    // oranges
        R(vx3 + 6, vy3 + 14, 100, 2, 'rgba(24,16,10,.18)');      // the crates' shade on the deck
      }
      // a palm, for the avenue's pavement. The back-garden tree() is drawn from above and comes out as a
      // flat green block at street level; a palm is a trunk and a ragged fan of fronds, which reads as a
      // tree from across the road at phone size. py is the ground point at the foot of the trunk.
      const palm = (px, py, sz) => {
        const h = Math.round(sz * 2);
        R(px - sz * 0.5, py - 3, sz, 6, 'rgba(50,60,40,.16)');
        for (let t = 0; t < h; t += 4) {
          const lean = Math.round((t / h) * (t / h) * 7);
          R(px - 4 + lean, py - t - 4, 7, 5, t % 8 ? '#8a7355' : '#7d6749');
        }
        const cx2 = px + 3 + 7, cy2 = py - h - 4;
        for (let f = 0; f < 9; f++) {
          const a = (f / 9) * Math.PI * 2 + 0.3;
          const len = sz * (0.85 + ((f * 7) % 3) * 0.12);
          for (let t = 2; t < len; t += 3) {
            const fx2 = cx2 + Math.cos(a) * t;
            const fy2 = cy2 + Math.sin(a) * t * 0.5 - (t / len) * 5;
            R(fx2 - 1, fy2 - 1, 3, 3, t < len * 0.4 ? '#4f8a52' : '#3f6638');
          }
        }
        R(cx2 - 3, cy2 - 2, 7, 6, '#6b4a33');
        R(cx2 - 2, cy2 + 3, 4, 4, '#8a5a2e');
      };
      // a line of trees on the pavement, one every other lamp. The avenue was walls, kerb and road with
      // nothing green anywhere along it: the pavement between the plots is the one band left to plant,
      // and a canopy over the kerb is what makes a street feel lived in rather than drawn. They stand
      // clear of the kiosk, the stall and the shop, and clear of every lamp.
      [-1882, -1450, -1018, -586, -154, 278, 710, 1142, 2206, 2438].forEach((tx2, i) => {
        if (i % 3 === 1) tree(tx2, -2073, 88); else palm(tx2, -2006, 38);
      });
      // the avenue's lamps: the pavement's own, and the court's
      const rqLamp = (x, y) => {
        R(x - 12, y + 2, 24, 6, 'rgba(60,40,20,.18)');
        R(x - 4, y - 88, 8, 90, '#4a4f4e');
        R(x - 16, y - 104, 32, 16, '#3b3f3e');
        R(x - 12, y - 100, 24, 8, '#f2e6bd');
        R(x - 3, y - 6, 6, 8, '#2c2f2e');
        LIVE.push({ k: 'lamp', x: x - 12, y: y - 100, w: 24, h: 8, py: y + 8, pw: 210, ph: 66 });
      };
      rqLamp(-1990, S0 + 12); rqLamp(620, S0 + 12); rqLamp(1520, S0 + 12); rqLamp(2330, S0 + 12);
      // the court the ground pass left between the fifth and sixth plots: kerbed paving, a fountain,
      // two benches, a tree at each end. The district's one public piece, and no square of my own.
      {
        const cx0 = 710, cx1 = 890;
        R(cx0, S0, cx1 - cx0, S1 - S0, C.walk);
        R(cx0, S0, 5, S1 - S0, C.walkD); R(cx1 - 5, S0, 5, S1 - S0, C.walkD);
        R(cx0 + 5, S0, cx1 - cx0 - 10, 4, C.walkD); R(cx0 + 5, S1 - 4, cx1 - cx0 - 10, 4, C.walkD);
        const mx = (cx0 + cx1) / 2, my = (S0 + S1) / 2;
        R(mx - 42, my - 26, 84, 52, C.walkD); R(mx - 36, my - 20, 72, 40, '#8bb6d2');
        R(mx - 28, my - 14, 56, 28, '#a9cde4');
        R(mx - 6, my - 12, 12, 24, '#d8d2c4'); R(mx - 10, my - 4, 20, 6, '#d8d2c4');
        tree(mx, S0 + 64, 58); tree(mx, S1 - 74, 58);
        for (const by of [my - 74, my + 66]) { R(mx - 58, by, 52, 14, C.wood); R(mx - 58, by + 14, 6, 10, C.woodL); R(mx - 12, by + 14, 6, 10, C.woodL); }
        // a طاولة table at the court's north end, where a player walking the pavement can see it: a crate
        // with the board on it and a stool at each side. The district's one public piece was empty paving
        // with a fountain in it - a square with nothing to sit at is a square nobody uses.
        {
          const tx = mx, ty = S0 + 96;
          R(tx - 26, ty + 18, 52, 4, 'rgba(50,40,26,.20)');           // its shade on the paving
          R(tx - 24, ty, 48, 18, '#9a7748'); R(tx - 24, ty, 48, 3, 'rgba(255,255,255,.22)');
          R(tx - 22, ty + 14, 4, 10, '#6d5333'); R(tx + 18, ty + 14, 4, 10, '#6d5333');
          R(tx - 18, ty + 3, 36, 11, '#e8e0cb');                      // the board
          for (let i = 0; i < 6; i++) R(tx - 15 + i * 6, ty + 5, 3, 3, i % 2 ? '#b8452f' : '#2c2f2e');
          for (let i = 0; i < 6; i++) R(tx - 15 + i * 6, ty + 10, 3, 3, i % 2 ? '#2c2f2e' : '#b8452f');
          R(tx - 42, ty + 8, 14, 4, '#b98f63');                       // a stool at each side
          R(tx - 40, ty + 12, 3, 12, '#8a6a44'); R(tx - 31, ty + 12, 3, 12, '#8a6a44');
          R(tx + 28, ty + 8, 14, 4, '#b98f63');
          R(tx + 30, ty + 12, 3, 12, '#8a6a44'); R(tx + 39, ty + 12, 3, 12, '#8a6a44');
        }
        // the court's own light, which it never had: the district's one public piece was the one dark
        // patch left on the avenue after the plots and the street were lit. Two lamps on the paving and
        // the fountain catching both of them, so the water is not a grey hole in the middle of the light.
        rqLamp(mx - 74, my + 26); rqLamp(mx + 74, my - 76);
        LIVE.push({ k: 'lamp', x: mx - 30, y: my - 16, w: 60, h: 32, py: my + 4, pw: 96, ph: 40 });
      }
      // ---- the north row: 243 of depth, so no villa. A garden wall on the avenue with gates, and
      // garage courts behind it, which is what a district like this keeps its cars and its bins in.
      const garage = (x, w, G) => {                    // G is its south line: the door faces the avenue
        const FH = 74, D = 130 - FH;
        R(x, G - FH, w, FH, '#d5cec0');
        R(x, G - FH, w, 3, 'rgba(255,255,255,.20)');
        R(x + 8, G - FH + 16, w - 16, FH - 26, '#b0a893');
        // a bulkhead over the door and its pool on the court's paving. The courts behind the garden
        // walls were the one part of the district with no light at all, and they are what you see
        // through an open gate from the avenue
        R(x + w / 2 - 6, G - FH + 5, 12, 5, '#ffe9b0');
        LIVE.push({ k: 'lamp', x: x + w / 2 - 6, y: G - FH + 5, w: 12, h: 5, py: G + 26, pw: 132, ph: 46 });
        R(x + 8, G - FH + 16, w - 16, 4, 'rgba(40,34,26,.26)');
        R(x + 8, G - FH + 16 + Math.round((FH - 26) / 2), w - 16, 3, 'rgba(60,52,40,.28)');
        R(x, G - 130, w, D, '#8f8d84');
        R(x, G - 130, w, 3, 'rgba(255,255,255,.14)');
        R(x, G - 130 + D - 5, w, 5, 'rgba(40,28,18,.22)');
        R(x + w - 20, G - 130 + 6, 14, 12, '#9aa3a2');
      };
      const northRow = (x0, x1, gate, skip, lanes) => {
        // a lane is a passage right through the row: the wall breaks, the garage strip breaks, and it
        // ends at a shut gate on the district's north edge, so nobody walks out onto unbuilt ground
        const lane = lanes ? (Array.isArray(lanes[0]) ? lanes : [lanes]) : [];
        const gaps = [];
        if (gate) gaps.push([gate[0], gate[1]]);
        if (skip) gaps.push([skip[0], skip[1]]);
        for (const L of lane) gaps.push([L[0], L[1]]);
        gaps.sort((p, q) => p[0] - q[0]);
        let cur = x0;
        const segs = [];
        for (const [ga, gb] of gaps) { if (ga > cur) segs.push([cur, ga]); cur = gb; }
        if (cur < x1) segs.push([cur, x1]);
        // the wall stands INSIDE the row, its south face on the row's edge, so nothing of it is on
        // the avenue's pavement: -2430..-2404, not -2404..-2378
        for (const [a, b] of segs) {
          R(a, -2430, b - a, 26, WALL);
          R(a, -2430, b - a, 4, '#efe7d4');
          R(a, -2430 + 22, b - a, 4, 'rgba(60,48,30,.20)');
          for (let i = 0; i < b - a; i += 58) R(a + i, -2426, 2, 14, 'rgba(120,104,76,.14)');
        }
        if (gate) {
          R(gate[0] - 22, -2446, 22, 44, WALL); R(gate[0] - 22, -2446, 22, 4, '#efe7d4');
          R(gate[1], -2446, 22, 44, WALL); R(gate[1], -2446, 22, 4, '#efe7d4');
          // and the same lamp heads on the far side's gate piers, so the avenue is lit from both walls
          LIVE.push({ k: 'lamp', x: gate[0] - 17, y: -2454, w: 10, h: 9, py: -2364, pw: 150, ph: 52 });
          LIVE.push({ k: 'lamp', x: gate[1] + 5, y: -2454, w: 10, h: 9, py: -2364, pw: 150, ph: 52 });
          R(gate[0], -2430, gate[1] - gate[0], 26, C.walk);
          R(gate[0], -2430, gate[1] - gate[0], 3, C.walkD);
          R(gate[0], -2426, gate[1] - gate[0], 3, IRON);
          R(gate[0], -2410, gate[1] - gate[0], 3, IRON);
          for (let i = 0; i < 7; i++) R(gate[0] + 6 + i * ((gate[1] - gate[0] - 12) / 6), -2426, 3, 19, IRON);
        }
        // the lane's own paving first, from its gate at the back down to the avenue's pavement, so the
        // passage reads as one route and not as a strip of grass between two garage ends
        for (const [a, b] of lane) {
          R(a - 124, -2647, (b - a) + 248, 243, C.walk);
          for (let i = a - 124; i < b + 124; i += 7) R(i, -2643, 1, 235, 'rgba(120,100,70,.09)');
        }
        // the court behind the wall, then the garages along the back of the strip
        const pieces = [];
        let pc = x0;
        for (const L of lane) { if (L[0] > pc) pieces.push([pc, L[0]]); pc = L[1]; }
        if (pc < x1) pieces.push([pc, x1]);
        for (const [a, b] of pieces) {
          R(a, -2517, b - a, 113, C.walk);
          for (let i = 0; i < b - a; i += 7) R(a + i, -2513, 1, 105, 'rgba(120,100,70,.09)');
          R(a, -2517, b - a, 4, C.walkD); R(a, -2408, b - a, 4, C.walkD);
        }
        // the lane's side walls, and the shut gate across its mouth on the district's north edge
        for (const [a, b] of lane) {
          R(a - 12, -2647, 12, 130, WALL); R(a - 12, -2647, 12, 4, '#efe7d4');
          R(b, -2647, 12, 130, WALL); R(b, -2647, 12, 4, '#efe7d4');
          R(a, -2647, b - a, 22, WALL); R(a, -2647, b - a, 4, '#efe7d4');
          R(a, -2647 + 18, b - a, 4, 'rgba(60,48,30,.20)');
          const gw = (b - a) - 40, gx3 = a + 20;
          R(gx3, -2645, gw, 18, C.walk); R(gx3, -2645, gw, 3, C.walkD);
          R(gx3 + 5, -2641, gw - 10, 2, IRON); R(gx3 + 5, -2632, gw - 10, 2, IRON);
          for (let i = 0; i < 5; i++) R(gx3 + 9 + i * ((gw - 18) / 4), -2641, 3, 11, IRON);
          for (const px of [a, b - 20]) { R(px, -2647, 20, 40, WALL); R(px, -2647, 20, 4, '#efe7d4'); R(px + 5, -2640, 10, 9, IRON); }
        }
        let gx2 = x0 + 18;
        while (gx2 + 120 <= x1 - 18) {
          let jump = 0;
          for (const L of lane) if (gx2 + 120 > L[0] - 10 && gx2 < L[1] + 10) jump = L[1] + 12;
          if (jump) { gx2 = jump; continue; }         // past the lane's east wall, then the next garage
          if (skip && gx2 + 120 > skip[0] - 30 && gx2 < skip[1] + 30) { gx2 += 130; continue; }
          garage(gx2, 120, -2517);
          gx2 += 132;
        }
        R(x1 - 96, -2506, 60, 34, '#8b9a6b'); R(x1 - 92, -2502, 52, 26, '#a3b183');
        tree(x0 + 90, -2470, 54); tree(x1 - 150, -2462, 48);
        // collision: the wall in its segments, so a gate stays a way in, and the garage strip behind.
        // The court is open at both ends and through its gate, so it is reachable from the pavement.
        for (const [a, b] of segs) RQ_H.push([-2430, a, b], [-2404, a, b]);
        // the garage strip, broken where a lane runs through it: the lane's own walls keep the garages
        // behind them solid, and the -2647 line is the shut gate at the mouth
        const gsegs = [];
        let gc = x0;
        for (const L of lane) { if (L[0] > gc) gsegs.push([gc, L[0]]); gc = L[1]; }
        if (gc < x1) gsegs.push([gc, x1]);
        for (const [a, b] of gsegs) RQ_H.push([-2517, a, b]);
        RQ_H.push([-2647, x0, x1]);
        RQ_V.push([x0, -2647, -2517], [x1, -2647, -2517]);
        for (const L of lane) RQ_V.push([L[0] - 12, -2647, -2517], [L[0], -2647, -2517],
                                        [L[1], -2647, -2517], [L[1] + 12, -2647, -2517]);
      };
      northRow(-2014, -1144, [-1560, -1450], null);
      northRow(-856, 56, [-290, -180], null, [-570, -430]);        // the west alley, through to a gate
      northRow(344, 1256, [470, 580], [700, 900]);      // the court's own way through
      northRow(1544, 2456, [2200, 2310], null, [1930, 2070]);      // the east alley, through to a gate
      seed = seedIn2;
    }
  }
  const SY = 142;
  // ---------- paving that holds when the camera is out ----------
  // At 0.78 the pavement is the largest surface in the frame, and a flat grid of identical squares
  // reads as graph paper. So: stones laid in running bond, every stone its own tone, the joint a groove
  // (a dark line with a lit lip under it), and the wear spread across the whole pavement instead of two
  // thin strips by the kerb where nobody looks.
  const pave = (x, y, w, h, seed0) => {
    let s0 = seed0 >>> 0;
    const r2 = () => (s0 = (s0 * 1103515245 + 12345) >>> 0) / 4294967296;
    R(x, y, w, h, C.walk);
    const SW = 62, SH = 26;                                     // one stone, laid along the street
    for (let row = 0, yy = y; yy < y + h; yy += SH, row++) {
      const off = (row % 2) * (SW >> 1);                        // running bond: half a stone every other row
      for (let xx = x - off; xx < x + w; xx += SW) {
        const x0 = Math.max(x, xx), x1 = Math.min(x + w, xx + SW);
        if (x1 <= x0) continue;
        const n = tileNoise(row * 37 + 5, Math.round(xx / SW));
        if (n < 0.34) R(x0, yy, x1 - x0, SH, 'rgba(122,98,64,' + (0.05 + (0.34 - n) * 0.30).toFixed(3) + ')');
        else if (n > 0.66) R(x0, yy, x1 - x0, SH, 'rgba(255,250,238,' + (0.05 + (n - 0.66) * 0.34).toFixed(3) + ')');
        if (r2() > 0.86) R(x0 + 8, yy + 5, 10, 3, 'rgba(104,86,58,.22)');       // a chipped stone
      }
      R(x, yy, w, 3, 'rgba(96,78,52,.32)');                     // the joint: a groove with a lit lip
      R(x, yy + 3, w, 2, 'rgba(255,252,244,.26)');
      for (let xx = x - off; xx < x + w; xx += SW) if (xx > x) R(xx, yy, 2, SH, 'rgba(96,78,52,.24)');
    }
    for (let i = 0; i < Math.round(w * h / 9000); i++) {        // grit and small chips
      const px2 = x + Math.floor(r2() * w), py2 = y + Math.floor(r2() * h);
      R(px2, py2, 4, 2, r2() > 0.5 ? 'rgba(104,86,58,.30)' : 'rgba(255,252,244,.34)');
    }
    for (let i = 0; i < Math.round(w * h / 42000); i++) {       // stains that have been there a while
      const px2 = x + Math.floor(r2() * (w - 80)), py2 = y + Math.floor(r2() * (h - 40));
      R(px2, py2, 44 + Math.floor(r2() * 60), 18 + Math.floor(r2() * 16), 'rgba(96,88,70,.11)');
      R(px2 + 8, py2 + 4, 26 + Math.floor(r2() * 40), 10, 'rgba(96,88,70,.07)');
    }
  };
  // the pavement has to reach past the shop row, or the three shops west of it stand on grass
  pave(-1180, -72, 3352, 1260 + SY, 11);
  R(-72, -72, 2244, 6, C.walkD); R(-72, 1182 + SY, 2244, 6, C.walkD);
  R(CITY.x, 1188 + SY, CITY.w, 6, '#9aa0a6'); R(CITY.x, 1194 + SY, CITY.w, 216, C.road); R(CITY.x, 1404 + SY, CITY.w, 6, '#9aa0a6');
  // ---------- the street he spawns on ----------
  // A kerb is what turns a pavement and a road into a street: a lit top face, a front face in shade and
  // the shadow the pavement drops on the asphalt, with joints between the stones. Two flat grey strips
  // read as a painted line.
  const kerb = (x, y, w, drops) => {
    R(x, y, w, 4, '#d3cbba');
    R(x, y + 4, w, 8, '#8a8371');
    R(x, y + (drops ? 12 : -8), w, 8, 'rgba(30,36,54,.36)');
    R(x, y + (drops ? 12 : -8), w, 2, 'rgba(24,28,44,.24)');
    for (let i = 0; i < w; i += 30) R(x + i, y, 2, 12, 'rgba(48,40,28,.30)');
  };
  // paving stones: seams every six of them, a chipped corner here and there, and wear where feet go
  const paveWear = (x, y, w, h, seed0) => {
    let s = seed0;
    const r2 = () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
    for (let i = 0; i < 26; i++) {                                  // chips and grit
      const px2 = x + Math.floor(r2() * w), py2 = y + Math.floor(r2() * h);
      R(px2, py2, 3, 2, r2() > 0.5 ? 'rgba(104,86,58,.34)' : 'rgba(255,252,244,.34)');
    }
    for (let i = 0; i < 4; i++) {                                   // stains that have been there a while
      const px2 = x + Math.floor(r2() * (w - 40)), py2 = y + Math.floor(r2() * (h - 20));
      R(px2, py2, 44 + Math.floor(r2() * 50), 16 + Math.floor(r2() * 14), 'rgba(96,88,70,.13)');
    }
    // paving laid in running bond: a joint line every 24 world px and the vertical joints offset by half
    // a stone on alternate rows, so the ground reads as stones laid by hand instead of a grid of squares
    for (let yy = y; yy < y + h; yy += 24) {
      R(x, yy, w, 2, 'rgba(104,86,58,.26)');
      const off = (Math.round((yy - y) / 24) % 2) * 26;
      for (let xx = x + off; xx < x + w; xx += 52) R(xx, yy, 2, 24, 'rgba(104,86,58,.26)');
    }
    for (let i = 0; i < 2; i++) {                                   // a crack, one stone wide
      const px2 = x + Math.floor(r2() * w), py2 = y + Math.floor(r2() * h);
      for (let k = 0; k < 26; k++) R(px2 + k * 3, py2 + Math.round(Math.sin(k / 2) * 2), 4, 2, 'rgba(84,68,46,.42)');
    }
  };
  kerb(CITY.x, 1188 + SY, CITY.w, true);
  kerb(CITY.x, 1404 + SY, CITY.w, false);
  paveWear(-72, 1110, 2244, 76, 11);
  // the asphalt itself: grain, the two worn bands the wheels make, a patch repair and a drain
  let gs = 3; const g2 = () => (gs = (gs * 1103515245 + 12345) >>> 0) / 4294967296;
  for (let i = 0; i < 1400; i++) {
    const gx = CITY.x + Math.floor(g2() * CITY.w), gy = 1194 + SY + Math.floor(g2() * 210);
    R(gx, gy, 2, 1, g2() > 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.07)');
  }
  R(CITY.x, 1246 + SY, CITY.w, 22, 'rgba(26,30,46,.16)');            // wheel bands, darker and cooler
  R(CITY.x, 1352 + SY, CITY.w, 22, 'rgba(26,30,46,.16)');
  R(980, 1300 + SY, 96, 40, 'rgba(40,36,32,.14)'); R(980, 1300 + SY, 96, 2, 'rgba(255,255,255,.07)');  // a patch
  R(1460, 1218 + SY, 44, 24, 'rgba(20,18,16,.35)');                // a drain
  for (let i = 0; i < 4; i++) R(1464, 1222 + i * 5 + SY, 36, 2, 'rgba(160,168,172,.55)');
  R(560, 1382 + SY, 30, 16, 'rgba(18,20,30,.30)');                 // an oil stain by the kerb
  // shadows fall one way, south-east, so the light has a direction it keeps everywhere
  R(-72, 1106, 2244, 4, 'rgba(60,44,26,.10)');
  for (const [sx2, sy2, sw2] of [[-280, 300, 240], [1660, 1214, 220], [-64, 60, 2244]]) R(sx2 + 20, sy2 + sw2 ? sy2 + 14 : sy2, sw2, 10, 'rgba(50,38,22,.08)');

  for (let x = CITY.x + 10; x < CITY.x + CITY.w; x += 150) R(x, 1300 + SY, 84, 6, C.line);
  // the street ends where it always ended, and the map now goes on past it: at each end a turning bay
  // with a kerb and a striped barrier, so the road reads as one that ends on purpose instead of asphalt
  // that ran out of paint. The bays are short because the ring's legs are close: the west deck's inner
  // edge is x -1562 and the east deck's is 4532, and a bay has to stop 20 clear of the deck it faces, so
  // the west bay is 40 deep and the east 52. It is the barrier and the hatch that carry the reading, not
  // the depth.
  const deadEnd = (xEnd, dir, W) => {
    const bx = dir < 0 ? xEnd - W : xEnd, by = 1316, bh = 250;
    R(bx, by, W, bh, C.road);
    R(bx, by, W, 5, '#9aa0a6'); R(bx, by + bh - 5, W, 5, '#9aa0a6');
    R(dir < 0 ? bx : bx + W - 5, by, 5, bh, '#9aa0a6');
    // a hatched bay, so the widening reads as somewhere to turn rather than as a mistake in the asphalt
    for (let i = 1; i <= 3; i++) R(bx + Math.round(W * i / 4), by + 42, 5, bh - 84, 'rgba(236,227,198,.30)');
    // the barrier: a striped plank across the carriageway, a post at each kerb
    const bxx = dir < 0 ? bx + 8 : bx + W - 16;
    R(bxx, 1336, 8, 210, '#cfd2d4');
    for (let y = 1336; y < 1546; y += 28) R(bxx, y, 8, 14, '#c0503f');
    R(bxx - 6, 1326, 20, 12, C.out); R(bxx - 6, 1544, 20, 12, C.out);
  };
  deadEnd(CITY.x, -1, 40); deadEnd(CITY.x + CITY.w, 1, 52);
  // the pavement on the near side runs to the buildings. The green that showed between the pavement and
  // the shops was the ground base, not a garden, and a strip of grass down a street reads as a park that
  // is not there: the only green on this street is the trees, and they stand in a cut-out in the paving.
  pave(-1100, 1558, 3320, 400, 71);
  for (let i = 0; i < 6; i++) R(1180 + i * 190, 1200 + SY, 6, 90, C.line);
  const taxi = [244, 234, 24, 22], taxiS = [292, 234, 24, 22], red = [245, 266, 22, 22];
  [[taxi, 1210], [red, 1400], [taxiS, 1590], [red, 1780], [taxi, 1970]].forEach(([s, x]) => spr(s[0], s[1], s[2], s[3], x, 1192 + SY));
  // the western car moves 60px west so the pavement lane between the two parked cars lines up with the
  // office's street door: the lane and the door slot now share the whole width instead of 48px of it
  spr(red[0], red[1], red[2], red[3], 20, 1330 + SY); spr(taxi[0], taxi[1], taxi[2], taxi[3], 330, 1330 + SY); spr(taxiS[0], taxiS[1], taxiS[2], taxiS[3], 1380, 1330 + SY); spr(red[0], red[1], red[2], red[3], 2120, 1330 + SY);
  // university across the street
  const ux = 760, uy = 1642;
  R(ux, uy + 30, 1000, 230, C.out); R(ux + 6, uy + 36, 988, 218, '#e3d5bd');
  R(ux - 12, uy + 12, 1024, 30, C.out); R(ux - 6, uy + 18, 1012, 18, '#a35f4d');
  R(ux + 380, uy - 54, 240, 70, C.out); R(ux + 386, uy - 48, 228, 58, '#d9c7a4'); R(ux + 440, uy - 110, 120, 60, C.out); R(ux + 446, uy - 104, 108, 48, '#a35f4d');
  for (let i = 0; i < 12; i++) {
    const wx = ux + 40 + i * 78 + (i > 5 ? 120 : 0);
    if (wx > ux + 380 && wx < ux + 610) continue;
    winRect(ctx, ax, ay, wx, uy + 72, 46, 66); winRect(ctx, ax, ay, wx, uy + 170, 46, 56);
    // the university works late: two rows of windows that keep a light in them after dark. Not every
    // one of them: a wall of identical lit windows reads as a texture, so one in five is a room
    // somebody switched off, and the two rows are on different patterns
    const litTop = ((i * 37) % 5) === 0 ? 0.12 : 1;
    const litLow = ((i * 53 + 2) % 5) === 0 ? 0.12 : 1;
    LIVE.push({ k: 'window', x: wx + 2, y: uy + 74, w: 42, h: 62, b: litTop });
    LIVE.push({ k: 'window', x: wx + 2, y: uy + 172, w: 42, h: 52, b: litLow });
  }
  R(ux + 440, uy + 150, 120, 110, C.out); R(ux + 446, uy + 156, 108, 98, '#7c5a43'); R(ux + 494, uy + 160, 6, 100, C.out);
  for (let i = 0; i < 4; i++) { R(ux + 410 + i * 56, uy + 36, 14, 130, '#f1e8d3'); R(ux + 410 + i * 56, uy + 36, 14, 6, C.out); }
  // the trees stay where they were, at the kerb where he liked them; the green they stood on is gone
  [-110, 60, 1700, 1860].forEach((x, i) => spr(257, 128, 14, 32, x + 40 + (i % 2) * 20, 1498));
  R(BUILD.w - 10, 24, 40, BUILD.h + 8, C.shade); R(6, BUILD.h + 6, BUILD.w, 30, C.shade);

  // ---------- the far side of the street ----------
  // Everything north of the road was bare pavement, so at the new zoom the top of every frame was a band
  // of nothing that read as a wall. This is the other side of the street: a run of ground-floor fronts
  // standing on the far kerb, each with its own window, door, step, sign and plinth, a pilaster at each
  // joint, and a downpipe, a poster, a bin and a lamp where a street has them. The wall carries on up
  // above the frame and the roof runs away behind it, so walking north shows a building, not a band.
  const farBay = (x, w, o) => {
    const G = 1326, H = 168, D = 200, T = G - H;
    R(x, T - D, w, D, o.roof || '#b0aea4');                                  // the roof, running away behind
    for (let i = 0; i < Math.floor(D / 34); i++) R(x + 4, T - D + 12 + i * 34, w - 8, 2, 'rgba(90,88,80,.16)');
    for (let i = 0; i < Math.floor(w / 60); i++) R(x + 10 + i * 60, T - D + 6, 2, D - 26, 'rgba(90,88,80,.12)');
    R(x - 4, T - D - 8, w + 8, 30, '#bab8ae'); R(x - 4, T - D - 8, w + 8, 6, '#d0cec3');
    if (o.roofExtra) o.roofExtra(x, T - D, w, D);
    R(x - 6, T - 8, w + 12, 12, '#8f8d84'); R(x - 6, T - 8, w + 12, 4, '#aaa89f');   // the lit coping
    R(x - 4, T, w + 8, H, o.wall);
    R(x - 4, T, w + 8, 4, 'rgba(255,255,255,.16)');
    R(x - 4, T, 6, H, 'rgba(120,124,120,.16)'); R(x + w - 2, T, 6, H, 'rgba(120,124,120,.16)');
    R(x - 4, G - 18, w + 8, 18, o.plinth || '#a9a59b'); R(x - 4, G - 18, w + 8, 3, 'rgba(255,255,255,.20)');
    R(x - 4, G, w + 8, 5, 'rgba(24,28,44,.36)');
    // the shop window: a frame, a mullion, the street reflected in the glass, a sill under it
    const wx = x + 14, ww = Math.round(w * 0.5), wy = G - 84, wh = 58;
    R(wx - 4, wy - 4, ww + 8, wh + 8, C.out2);
    R(wx, wy, ww, wh, '#3a474c');
    R(wx + 2, wy + 2, ww - 4, 16, 'rgba(198,222,228,.45)');
    R(wx + 2, wy + 2, ww - 4, 3, 'rgba(255,255,255,.34)');
    R(wx + Math.round(ww / 2) - 2, wy, 4, wh, C.out2);
    R(wx - 8, wy + wh + 4, ww + 16, 6, '#cec2a8');
    // the glass keeps a light in it after dark. Only a shop that is open: a shuttered front with a lit
    // window in it is a shop with its lights on behind a steel door
    if (!o.shut) LIVE.push({ k: 'window', x: wx + 2, y: wy + 2, w: ww - 4, h: wh - 4 });
    // the sign band over the window
    R(x + 8, T + 14, w - 16, 28, C.out); R(x + 12, T + 18, w - 24, 20, o.sign);
    R(x + 18, T + 22, w - 60, 5, o.lit); R(x + 18, T + 29, w - 84, 4, o.lit2 || o.lit);
    LIVE.push({ k: 'screen', x: x + 12, y: T + 18, w: w - 24, h: 20 });
    if (o.awn) { for (let i = 0; i < Math.floor((ww + 6) / 16); i++) R(wx - 4 + i * 16, wy - 16, 16, 12, i % 2 ? o.awn : '#f2e7cf'); R(wx - 4, wy - 16, ww + 6, 3, 'rgba(60,40,20,.22)'); }
    // the door, at the ground line, with a frame, a handle and a step. A shop that is not open gets a
    // shutter pulled down instead: a blank panel where a door used to be is a hole, a shuttered front is
    // a shop that has closed for the day, which is what the far side of a market looks like at any hour
    const dw = 50, dx = x + w - dw - 16;
    if (o.shut) {
      R(dx - 8, G - 96, dw + 16, 96, C.out);
      R(dx - 3, G - 91, dw + 6, 88, o.shutter || '#98907f');
      // the corrugation has to carry at 0.78: a 3px groove, a 2px lit lip, eight apart, so the shutter
      // reads as a rolled steel door and not as a blank panel where a door used to be
      for (let sy = G - 88; sy < G - 12; sy += 8) {
        R(dx - 2, sy, dw + 4, 3, 'rgba(34,30,24,.58)');
        R(dx - 2, sy + 3, dw + 4, 2, 'rgba(255,252,240,.30)');
      }
      R(dx - 2, G - 91, dw + 4, 5, 'rgba(24,22,16,.46)');             // the shadow under the lintel
      R(dx - 2, G - 12, dw + 4, 12, '#6f6759');                       // the lock box the shutter runs into
      R(dx - 2, G - 12, dw + 4, 2, 'rgba(255,252,240,.22)');
      R(dx + Math.round(dw / 2) - 4, G - 9, 8, 6, '#4a453a');
      R(dx + Math.round(dw / 2) - 1, G - 7, 2, 3, C.metalL);
      R(dx - 3, G - 3, dw + 6, 3, 'rgba(24,20,14,.42)');              // the gap under it
      R(dx - 3, G - 22, dw + 6, 12, 'rgba(96,84,60,.22)');            // dust and splash off the street
      R(dx - 10, G - 2, dw + 20, 8, '#cec2a8'); R(dx - 10, G + 6, dw + 20, 3, 'rgba(24,28,44,.28)');
    } else {
      R(dx - 6, G - 92, dw + 12, 92, C.out); R(dx, G - 86, dw, 86, o.door || '#7c5a43');
      R(dx, G - 86, dw, 4, 'rgba(255,255,255,.16)');
      R(dx + dw - 18, G - 52, 5, 12, C.metalL);
      R(dx - 10, G - 2, dw + 20, 8, '#cec2a8'); R(dx - 10, G + 6, dw + 20, 3, 'rgba(24,28,44,.28)');
    }
    R(x + w - 6, T + 6, 10, H - 24, '#8d8674');                              // a downpipe at the joint
    // a lamp bracket under the sign at the east joint, one to a bay. It was two brackets on a row of
    // eleven fronts, painted but unregistered: the far side went black at night above the road while
    // the near side lit up, so the street had light on one side only. Registered now, with the pool
    // falling on the road below the kerb, which is what a wall lamp on a shopfront actually lights.
    const lxp = x + w - 14;
    R(lxp - 11, G - 124, 22, 8, '#8f9694');
    R(lxp - 7, G - 126, 14, 4, '#ffe9b0');
    LIVE.push({ k: 'lamp', x: lxp - 7, y: G - 126, w: 14, h: 4, py: G + 46, pw: 220, ph: 70 });
    if (o.poster) { R(x + 18, G - 128, 26, 34, '#e8dcc2'); R(x + 21, G - 125, 20, 28, '#f4ecd8'); R(x + 24, G - 121, 14, 4, '#a35f4d'); R(x + 24, G - 114, 10, 2, '#8a8170'); R(x + 24, G - 110, 14, 2, '#8a8170'); }
  };
  const FAR_WALL = ['#cfd3cf', '#e2d6c2', '#d8d2c4', '#e6ddc8', '#d4d6d0', '#c9cdc9'];
  const FAR_SIGN = ['#2f4a3a', '#7a4a33', '#3d4548', '#4a3226', '#5a3f2a', '#2f4a3a'];
  const FAR_LIT = ['#f2d9a6', '#e0b64a', '#cfe8d0', '#f2d9a6', '#e0b64a', '#f2d9a6'];
  const FAR_AWN = [null, '#a35f4d', null, '#8b9a6b', null, '#c0503f'];
  // the crossing comes up onto the far pavement between 120 and 350, so the row leaves that open
  // four and five are the two that open: the bookshop west of the crossing and the phone shop east of it,
  // the two reasons to cross the road instead of the everyday shops already on this side
  const FAR_ROW = [[-1160, 240], [-900, 230], [-650, 240], [-390, 230], [-140, 260], [350, 240], [610, 230], [860, 240], [1120, 230], [1370, 240], [1630, 230]];
  FAR_ROW
    .forEach(([bx, bw], i) => farBay(bx, bw, {
      wall: FAR_WALL[i % 6], sign: FAR_SIGN[i % 6], lit: FAR_LIT[i % 6], awn: FAR_AWN[i % 6],
      shut: i !== 4 && i !== 5,
      poster: i % 3 === 1,
      roofExtra: i % 3 === 2
        ? (x, ry, w) => { R(x + Math.round(w * 0.4), ry + 40, 46, 34, '#9aa3a2'); R(x + Math.round(w * 0.4) + 4, ry + 44, 38, 26, '#b6bdbb'); R(x + Math.round(w * 0.4) + 4, ry + 44, 38, 4, 'rgba(255,255,255,.18)'); }
        : (i % 3 === 0 ? (x, ry) => { R(x + 24, ry + 60, 34, 44, '#8f8d84'); R(x + 28, ry + 64, 26, 36, '#a6a49a'); R(x + 28, ry + 64, 26, 4, 'rgba(255,255,255,.16)'); } : null),
    }));
  // three of the shut fronts have something in front of them: a stack of crates waiting, a small board, a
  // bench. Nine shuttered fronts in a row read as one failure repeated; a market's far side has things
  // left outside the ones that are closed
  [[-880, 1], [-380, 2], [880, 1]].forEach(([sx, kind]) => {
    const G2 = 1326;
    if (kind === 1) {
      R(sx - 26, G2 - 40, 30, 40, C.out); R(sx - 23, G2 - 37, 24, 34, '#b98f63'); R(sx - 23, G2 - 37, 24, 5, '#cfa87b');
      R(sx - 20, G2 - 74, 26, 36, C.out); R(sx - 17, G2 - 71, 20, 30, '#b98f63'); R(sx - 17, G2 - 71, 20, 5, '#cfa87b');
    } else {
      R(sx - 22, G2 - 62, 44, 62, '#8d8674'); R(sx - 26, G2 - 66, 52, 6, '#a9a291');
      R(sx - 18, G2 - 58, 36, 30, '#efe6cf'); R(sx - 14, G2 - 54, 28, 4, '#a35f4d'); R(sx - 14, G2 - 46, 20, 3, '#8a8170'); R(sx - 14, G2 - 40, 24, 3, '#8a8170');
    }
  });
  // and the street furniture that side would have: a bin by the crossing, two lamp brackets, an AC box
  R(96, 1290, 26, 40, '#9aa3a2'); R(100, 1296, 18, 26, '#b9c2c0');
  // the two brackets that used to stand here are one to a bay now, placed by the bay itself
  R(700, 1258, 40, 22, '#9aa3a2'); R(704, 1262, 32, 14, '#b6bdbb');
  R(1500, 1288, 26, 40, '#9aa3a2'); R(1504, 1294, 18, 26, '#b9c2c0');

  // ---------- the block outside: plaza, tower, kiosk, parking, bus stop ----------
  R(-280, 300, 240, 620, C.walk); fillPat(-280, 300, 240, 620, C.walk, C.walkD, 8, 'grid');
  R(-280, 300, 240, 6, C.walkD); R(-280, 914, 240, 6, C.walkD); R(-286, 300, 6, 620, C.walkD); R(-46, 300, 6, 620, C.walkD);
  const fx = -160, fy = 560;
  R(fx - 70, fy - 70, 140, 140, C.out); R(fx - 62, fy - 62, 124, 124, '#cfd8d6'); R(fx - 54, fy - 54, 108, 108, '#a9c6c6');
  R(fx - 54, fy - 54, 108, 10, '#cfe3e2'); R(fx - 8, fy - 30, 16, 60, '#cfe3e2'); R(fx - 30, fy - 8, 60, 16, '#cfe3e2');
  R(fx - 8, fy - 8, 16, 16, C.out);
  for (let i = 0; i < 4; i++) R(fx - 40 + i * 26, fy - 62, 8, 124, 'rgba(255,255,255,.12)');
  const bench = (x, y) => { reg('sofa', x, y, 68, 22); R(x - 34, y - 10, 68, 22, C.out); R(x - 30, y - 6, 60, 14, '#b98f63'); R(x - 30, y - 6, 60, 4, '#cfa87b'); R(x - 26, y + 12, 8, 8, C.out); R(x + 18, y + 12, 8, 8, C.out); R(x - 34, y - 22, 68, 10, C.out); R(x - 30, y - 18, 60, 6, '#a87f55'); };
  bench(-236, 400); bench(-236, 720); bench(-84, 400); bench(-84, 720);
  const lamp = (x, y) => { R(x - 4, y - 96, 8, 96, '#5b5f5e'); R(x - 14, y - 108, 28, 14, '#6f7574'); R(x - 10, y - 104, 20, 8, '#ffe9b0'); R(x - 12, y - 2, 24, 6, 'rgba(60,40,20,.18)'); LIVE.push({ k: 'lamp', x: x - 10, y: y - 104, w: 20, h: 8, py: y + 6, pw: 210, ph: 66 }); };
  lamp(-268, 340); lamp(-268, 880); lamp(-52, 340); lamp(-52, 880);
  for (const [ttx, tty] of [[-240, 500], [-70, 620], [-240, 620], [-70, 500]]) spr(257, 129, 14, 30, ttx, tty);

  // (the neighbouring block is going on the far side of the street; nothing is drawn inside the office)
  R(1660, 1230, 200, 96, 'rgba(60,40,20,.16)'); R(1666, 1224, 188, 86, '#e8e3d6'); R(1672, 1230, 176, 74, 'rgba(200,220,225,.55)');
  R(1650, 1214, 220, 12, '#a35f4d'); R(1672, 1300, 176, 8, '#b9b2a5'); R(1690, 1250, 60, 40, '#d9c7a4'); R(1790, 1240, 6, 60, '#7d8288');
  spr(257, 129, 14, 30, 1900, 1210);

  // ---------- the street in front of the door: a crossing that lines up with the entrance ----------
  const X0 = 150, X1 = 320;
  pave(X0 - 6, 1110, X1 - X0 + 12, 216, 33);
  // A crossing is paint on asphalt, not a row of posts. Two things made it read as railings at the new
  // zoom: the bars were bright, evenly spaced, hard-edged rectangles running the full width of the road,
  // and they touched the kerb at both ends, so they looked like a fence between two rails. Now each bar
  // tapers toward the far kerb, the paint fades out at both ends, the tyre lanes wear through it, and
  // nothing touches the kerb.
  const paintCrossing = (x0, x1, y0, y1) => {
    const g = ctx.createLinearGradient(0, ay(y0), 0, ay(y1));
    g.addColorStop(0, 'rgba(232,226,208,0.02)');
    g.addColorStop(0.16, 'rgba(232,226,208,0.20)');
    g.addColorStop(0.50, 'rgba(232,226,208,0.27)');
    g.addColorStop(0.84, 'rgba(232,226,208,0.14)');
    g.addColorStop(1, 'rgba(232,226,208,0.02)');
    const bars = Math.max(1, Math.floor((x1 - x0) / 34));
    for (let b = 0; b < bars; b++) {
      const bx = x0 + b * 34;
      for (let s = 0; s < 14; s++) {
        const t = s / 13;
        const inset = Math.round(2 + (1 - t) * 3);
        const yy = y0 + Math.round(t * (y1 - y0 - 12));
        ctx.fillStyle = g;
        const X = ax(bx + inset), Y = ay(yy);
        ctx.fillRect(X, Y, Math.max(1, ax(bx + 24 - inset) - X), Math.max(1, ay(yy + 12) - Y));
      }
      for (let k = 0; k < 3; k++) {                            // the tyres wear through the paint
        const yy = y0 + 14 + ((b * 41 + k * 59) % Math.max(1, y1 - y0 - 40));
        R(bx + 5, yy, 16, 5, 'rgba(69,77,87,.26)');
      }
    }
  };
  paintCrossing(X0 + 4, X1 - 8, 1354, 1500);
  paintCrossing(560, 760, 1354, 1500);
  R(X0 - 8, 1326, X1 - X0 + 16, 10, '#9aa0a6'); R(X0 - 8, 1326, X1 - X0 + 16, 4, '#b9bfc4');
  R(X0 - 8, 1530, X1 - X0 + 16, 10, '#9aa0a6'); R(X0 - 8, 1536, X1 - X0 + 16, 4, '#b9bfc4');
  for (let i = 0; i < 6; i++) { R(X0 + 10 + i * 26, 1308, 14, 14, '#e0b64a'); R(X0 + 10 + i * 26, 1540, 14, 14, '#e0b64a'); }
  const bollard = (x, y) => { R(x - 7, y - 34, 14, 34, '#5b5f5e'); R(x - 7, y - 34, 14, 6, '#8f9694'); R(x - 4, y - 26, 8, 8, '#e0b64a'); };
  bollard(126, 1330); bollard(344, 1330);
  R(356, 1252, 8, 82, '#4a4f4e'); R(348, 1226, 24, 34, C.out); R(351, 1229, 18, 28, '#2f3332');
  R(355, 1233, 10, 8, '#c0503f'); R(355, 1243, 10, 8, '#e0b64a'); R(355, 1253, 10, 8, '#5f9a63');
  LIVE.push({ k: 'light', x: 355, y: 1233, w: 10, h: 28 });
  // the block opposite: a tower with a shopfront at street level
  const tx = 96, ty = 1650;
  R(tx - 46, ty - 66, 526, 72, C.walk); fillPat(tx - 46, ty - 66, 526, 72, C.walk, C.walkD, 8, 'grid');
  R(tx - 46, ty - 66, 526, 3, 'rgba(255,252,244,.35)');
  // The block opposite, drawn the way a building actually stands: its footprint is a ROOF, and its
  // elevation rises UP the screen from the near edge, so the door, the shop front, the sign and the
  // small things are all on one face at one ground line. It used to be a front elevation laid across
  // the whole footprint, which put the shop front 232px past the door and below the pavement the
  // player stands on: a wall lying flat on the street.
  const B = ty - 30;                 // the ground line the block stands on
  const T = B - 150;                 // the top of its wall
  // roof, seen from above, behind the wall
  R(tx, B, 466, 330, '#9d9b92');
  for (let i = 0; i < 9; i++) R(tx + 6, B + 10 + i * 36, 454, 2, 'rgba(90,88,80,.18)');
  for (let i = 0; i < 7; i++) R(tx + 20 + i * 66, B + 6, 2, 320, 'rgba(90,88,80,.14)');
  R(tx, B, 466, 6, '#9d9b91');
  R(tx, ty + 288, 466, 42, '#94928a'); R(tx, ty + 288, 466, 5, '#b0aea4');   // the parapet at the far edge
  R(tx + 60, B + 40, 76, 58, '#8f8d84'); R(tx + 64, B + 44, 68, 50, '#a6a49a');  // a stair bulkhead
  R(tx + 68, B + 46, 60, 6, 'rgba(255,255,255,.18)');
  // the water tank, in blue: a grey tank on a grey roof is nothing at all at this zoom, and this roof is
  // the biggest surface in the bottom of the frame when the player walks out of the office
  R(tx + 318, B + 66, 58, 6, 'rgba(30,28,22,.28)');
  R(tx + 320, B + 30, 54, 44, '#2f4a5c');
  R(tx + 320, B + 30, 54, 5, '#456a80');
  for (let i = 0; i < 2; i++) R(tx + 320, B + 46 + i * 16, 54, 3, '#20323f');
  R(tx + 320, B + 30, 8, 44, 'rgba(180,214,226,.28)');
  R(tx + 334, B + 24, 26, 7, '#20323f');
  R(tx + 220, B + 120, 26, 18, '#8f8d84');                                        // a vent
  // a room built up on the roof, with its light on: every block in this city has one, and a lit window
  // up there is what says the roof is a place and not the back of a wall
  R(tx + 344, B + 196, 104, 8, 'rgba(30,28,22,.26)');
  R(tx + 340, B + 120, 100, 78, '#b9b2a5');                                       // the room
  R(tx + 340, B + 120, 100, 8, '#cec7b8');
  R(tx + 340, B + 120, 6, 78, 'rgba(120,124,120,.20)');
  R(tx + 434, B + 120, 6, 78, 'rgba(120,124,120,.26)');
  R(tx + 352, B + 140, 34, 30, '#39454a'); R(tx + 355, B + 143, 28, 24, '#ffe9b0');
  R(tx + 352, B + 140, 34, 3, '#6d7574'); R(tx + 368, B + 140, 3, 30, '#6d7574');
  LIVE.push({ k: 'window', x: tx + 355, y: B + 143, w: 28, h: 24 });
  R(tx + 400, B + 144, 26, 46, '#7c5a43');                                        // its door
  R(tx + 400, B + 144, 26, 4, 'rgba(255,255,255,.18)');
  R(tx + 418, B + 166, 4, 8, '#cfd4d3');
  // a pigeon coop up on legs, in dark timber
  R(tx + 168, B + 246, 62, 6, 'rgba(30,28,22,.30)');
  R(tx + 172, B + 236, 5, 12, '#4a3a2a'); R(tx + 220, B + 236, 5, 12, '#4a3a2a');
  R(tx + 168, B + 196, 62, 42, '#3a2a1e');
  R(tx + 171, B + 199, 56, 36, '#8a5f3c');
  for (let i = 0; i < 5; i++) R(tx + 174 + i * 11, B + 199, 3, 36, 'rgba(30,18,10,.55)');
  for (let i = 0; i < 3; i++) R(tx + 171, B + 206 + i * 11, 56, 2, 'rgba(30,18,10,.45)');
  R(tx + 164, B + 190, 70, 7, '#5b5f5e');
  R(tx + 164, B + 190, 70, 2, 'rgba(255,255,255,.30)');
  R(tx + 232, B + 232, 10, 8, '#f2ece0'); R(tx + 234, B + 231, 6, 3, '#cfc9bb');
  // and washing out across the middle of the roof
  R(tx + 262, B + 250, 3, 30, '#5b5f5e'); R(tx + 336, B + 250, 3, 30, '#5b5f5e');
  R(tx + 262, B + 250, 76, 2, '#8d8674');
  {
    const wash2 = ['#3f6b8c', '#f2e7cf', '#c0503f', '#e8c48a'];
    for (let k = 0; k < 4; k++) { R(tx + 268 + k * 18, B + 252, 13, 20, wash2[k]); R(tx + 268 + k * 18, B + 252, 13, 2, 'rgba(255,255,255,.34)'); }
  }
  // the wall: lit top edge, a body, and a darker base course so it has thickness at the foot
  R(tx - 6, T - 8, 478, 12, '#8f8d84');
  R(tx - 4, T, 474, B - T, '#cfd3cf');
  R(tx - 4, T, 474, 5, '#e2e5e1');
  R(tx - 4, B - 16, 474, 16, '#9aa19c'); R(tx - 4, B - 16, 474, 3, '#c0c6c1');
  R(tx - 4, B, 474, 4, 'rgba(24,28,44,.34)');                                     // the shadow at its foot
  for (let i = 0; i < 10; i++) R(tx + 6 + i * 48, T + 6, 1, B - T - 12, 'rgba(120,124,120,.10)');
  // the shop window, with the street reflected in it
  R(tx + 16, B - 92, 150, 76, '#5d6a6d'); R(tx + 20, B - 88, 142, 68, '#2f3d42');
  R(tx + 24, B - 84, 134, 18, 'rgba(198,222,228,.50)');
  R(tx + 24, B - 84, 134, 3, 'rgba(255,255,255,.38)');
  R(tx + 24, B - 30, 134, 6, 'rgba(240,235,215,.20)');
  R(tx + 88, B - 92, 5, 76, '#5d6a6d');
  R(tx + 8, B - 100, 166, 10, '#a35f4d'); R(tx + 8, B - 100, 166, 3, '#bd7a66');   // a small awning
  // the door, on the same ground line as everything else
  R(tx + 196, B - 84, 96, 84, '#5a3f2a'); R(tx + 202, B - 78, 84, 78, '#7c5a43');
  R(tx + 202, B - 78, 84, 5, '#8f6a4d'); R(tx + 278, B - 44, 5, 12, '#cfd4d3');
  R(tx + 190, B - 96, 108, 12, '#5a3f2a'); R(tx + 190, B - 96, 108, 3, '#7d5a3c');
  R(tx + 186, B - 4, 116, 8, '#cec2a8'); R(tx + 186, B + 4, 116, 3, 'rgba(24,28,44,.30)');  // the step
  R(tx + 198, B - 8, 92, 6, '#8b6b4f');                                          // the mat
  // the sign over the door
  R(tx + 178, T + 26, 132, 34, '#4a3226'); R(tx + 184, T + 32, 120, 22, '#2f4a3a');
  R(tx + 194, T + 36, 100, 5, '#f2e7cf'); R(tx + 194, T + 46, 68, 4, '#e0b64a');
  LIVE.push({ k: 'screen', x: tx + 184, y: T + 32, w: 120, h: 22 });
  // a row of windows to the right, with frames, sills and dark glass
  // These three read as a serving counter with staff behind it: the sill overhung the wall like a
  // counter top and people idle in front of them, so a playtester walked up and called the shop fake.
  // They are windows on a building, so they now carry bars and a narrow stone sill, and a planter
  // box under the middle one, which is not something you order food over.
  for (let i = 0; i < 3; i++) {
    const wx = tx + 312 + i * 46;
    R(wx - 4, B - 88, 40, 60, '#8a6340'); R(wx, B - 84, 32, 52, '#39454a');
    R(wx + 2, B - 82, 28, 14, 'rgba(198,222,228,.42)'); R(wx + 2, B - 82, 28, 2, 'rgba(255,255,255,.34)');
    R(wx, B - 84, 32, 3, 'rgba(20,24,30,.35)');
    for (let b2 = 0; b2 < 4; b2++) R(wx + 4 + b2 * 8, B - 84, 2, 52, '#6d7574');
    R(wx - 6, B - 30, 44, 5, '#b3a995'); R(wx - 6, B - 25, 44, 2, 'rgba(24,28,44,.30)');
    if (i === 1) { R(wx - 12, B - 4, 56, 16, '#8a6340'); R(wx - 9, B - 1, 50, 10, '#4f6b45'); R(wx - 4, B - 7, 8, 8, '#5f9a63'); R(wx + 22, B - 8, 9, 9, '#7fb67f'); }
  }
  // the small things that make a wall busy
  R(tx + 8, B - 140, 34, 40, '#e8dcc2'); R(tx + 11, B - 137, 28, 34, '#f4ecd8');
  R(tx + 14, B - 133, 22, 6, '#a35f4d'); R(tx + 14, B - 124, 18, 2, '#8a8170');
  R(tx + 14, B - 120, 22, 2, '#8a8170'); R(tx + 14, B - 116, 14, 2, '#8a8170');
  R(tx + 150, B - 140, 22, 26, '#9aa3a2'); R(tx + 153, B - 137, 16, 20, '#7f8a89');
  R(tx + 156, B - 134, 10, 7, 'rgba(220,235,238,.45)');
  R(tx + 300, B - 136, 38, 18, '#4d5457'); R(tx + 303, B - 133, 32, 12, '#2f3538');
  for (let i = 0; i < 3; i++) R(tx + 306 + i * 10, B - 133, 2, 12, 'rgba(190,196,196,.45)');
  R(tx + 296, B - 122, 46, 4, '#cec2a8');
  R(tx + 430, B - 4, 20, 26, '#6f7574'); R(tx + 432, B - 2, 16, 22, '#586060');
  R(tx + 432, B - 8, 14, 4, '#8f9694');
  R(tx + 246, B - 132, 22, 8, '#8f9694'); R(tx + 250, B - 134, 14, 4, '#ffe9b0');
  R(tx + 452, B - 140, 8, 140, '#8d8674'); R(tx + 452, B - 70, 12, 7, '#767060');
  R(tx + 396, T - 34, 34, 26, '#9aa3a2'); R(tx + 406, T - 28, 22, 9, '#6f7a79');
  R(tx + 108, B - 132, 30, 16, '#cfc6ad'); R(tx + 111, B - 129, 24, 10, '#b9ae92');
  R(tx + 116, B - 126, 14, 4, '#6d6450');
  // the market's own stock out on the pavement: drinks crates stacked by the windows, two cardboard
  // boxes and a hand truck leaning on the wall. A shop that sells bottles has bottles outside it on the
  // street after dark, and the pavement in front of this wall was bare from the door to the kiosk
  {
    const pv = ty - 2;                                     // the pavement line in front of the wall
    R(tx + 316, pv + 1, 44, 4, 'rgba(30,26,20,.26)');      // the shade they sit in
    for (let i = 0; i < 3; i++) {                          // three blue crates of bottles
      const cy = pv - i * 13;
      R(tx + 320, cy - 13, 36, 13, '#1b4f8f');
      R(tx + 320, cy - 13, 36, 3, '#3b7ecb');
      for (let b = 0; b < 4; b++) R(tx + 323 + b * 9, cy - 10, 6, 7, 'rgba(180,214,226,.55)');
      R(tx + 320, cy - 3, 36, 2, '#123a6b');
    }
    for (let i = 0; i < 2; i++) {                          // and two boxes beside them
      const cy = pv - i * 15;
      R(tx + 362, cy - 15, 32, 15, '#b98f63');
      R(tx + 362, cy - 15, 32, 3, '#cfa87b');
      R(tx + 376, cy - 12, 4, 9, 'rgba(60,40,20,.28)');
    }
    // the hand truck, leaning: two wheels, a frame and its handle
    R(tx + 404, pv - 4, 10, 10, '#3a3f42'); R(tx + 402, pv - 6, 14, 3, '#5b6a70');
    R(tx + 406, pv - 44, 4, 40, '#6f7574');
    R(tx + 402, pv - 46, 12, 4, '#8f9694');
    R(tx + 396, pv - 30, 12, 4, '#8f9694');
  }
  window.ART_DOORS = [{ id: 'shop-noor', name: 'سوق النور', x: tx + 226, y: ty + 10, r: 130 }];
  for (const d of RQ_D) window.ART_DOORS.push(d);        // the villa district's gates, published here
  // a kiosk beside the tower, open and lit
  // the kiosk stands on its near edge the same way the block does: a roof behind, a face in front
  const kx = 596, ky = 1690;
  const kB = ky - 14, kT = kB - 96;
  R(kx, kB, 100, 114, '#94928a');                                  // roof
  for (let i = 0; i < 4; i++) R(kx + 4, kB + 10 + i * 26, 92, 2, 'rgba(90,88,80,.20)');
  R(kx - 4, kT - 6, 108, 10, '#8f8d84');
  R(kx - 2, kT, 104, kB - kT, '#e8e3d6');
  R(kx - 2, kT, 104, 4, '#f4f0e6');
  R(kx - 2, kB - 10, 104, 10, '#b9b2a5'); R(kx - 2, kB - 10, 104, 2, '#d2cbbd');
  R(kx - 2, kB, 104, 3, 'rgba(24,28,44,.32)');
  R(kx + 6, kT + 12, 88, 26, '#3d4548'); R(kx + 12, kT + 16, 76, 16, '#e0b64a');   // the lit sign band
  R(kx + 6, kT + 44, 88, 40, '#7f8b8e'); R(kx + 10, kT + 48, 80, 32, 'rgba(200,224,228,.55)');
  R(kx + 10, kT + 48, 80, 3, 'rgba(255,255,255,.40)');
  for (let i = 0; i < 4; i++) R(kx + 16 + i * 18, kT + 56, 12, 18, ['#c0503f', '#e0b64a', '#8b9a6b', '#6f8fa6'][i]);
  R(kx + 4, kT + 84, 92, 8, '#b9b2a5'); R(kx + 4, kT + 92, 92, 3, 'rgba(24,28,44,.24)');  // the counter
  R(kx + 30, kT + 74, 40, 12, C.out); R(kx + 34, kT + 77, 32, 7, '#7c5a43');               // the hatch
  R(kx + 74, kT + 90, 8, 8, '#5b5f5e');                                                     // a bracket
  // the door stands on the pavement in FRONT of the kiosk, not inside its footprint: at ky + 74 it sat
  // behind the kiosk's own solid block, so the prompt could only ever answer from a pocket of pavement
  // a player had no reason to step into. A door you cannot walk up to is a promise not kept.
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'kiosk-sayed', name: 'كشك عم سيد', x: kx + 50, y: ky - 26 });
  R(kx + 96, kT + 40, 10, 60, '#5b5f5e'); R(kx + 96, kT + 40, 10, 5, '#8f9694');
  // ---------- three more shops west along the same pavement ----------
  // The same rule as the block opposite and the kiosk, because every building on this street had the
  // same fault: the footprint is a ROOF and the elevation stands UP the screen from the near edge, so
  // the sign, the window, the door and the step are one face at one ground line where the player walks.
  const shopfront = (x, G0, w, h, o) => {
    const G = G0 - 30;                      // the ground line, on the same building line as the block opposite
    const T2 = G - h;                       // the top of the wall
    const D = 200;                          // how far the roof runs behind the wall
    R(x - 6, G, w + 12, D, o.roof || '#9d9b92');
    for (let i = 0; i < 5; i++) R(x - 2, G + 14 + i * 40, w + 4, 2, 'rgba(90,88,80,.18)');
    for (let i = 0; i < 4; i++) R(x + 6 + i * Math.round(w / 4), G + 6, 2, D - 36, 'rgba(90,88,80,.13)');
    R(x - 6, G + D - 26, w + 12, 26, '#94928a'); R(x - 6, G + D - 26, w + 12, 5, '#b0aea4');
    if (o.roofExtra) o.roofExtra(x, G, w, D);
    R(x - 6, T2 - 8, w + 12, 12, '#8f8d84');
    R(x - 4, T2, w + 8, h, o.wall);
    R(x - 4, T2, w + 8, 4, 'rgba(255,255,255,.22)');
    R(x - 4, G - 14, w + 8, 14, o.plinth || '#b9b2a5');
    R(x - 4, G - 14, w + 8, 3, 'rgba(255,255,255,.18)');
    R(x - 4, G, w + 8, 4, 'rgba(24,28,44,.34)');
    R(x + 6, T2 + 12, w - 12, 30, C.out); R(x + 10, T2 + 16, w - 20, 22, o.sign);
    R(x + 16, T2 + 20, w - 54, 5, o.lit); R(x + 16, T2 + 28, w - 76, 4, o.lit2 || o.lit);
    LIVE.push({ k: 'screen', x: x + 10, y: T2 + 16, w: w - 20, h: 22 });
    const ww = Math.round(w * 0.46);
    R(x + 10, T2 + 54, ww, 56, C.out2); R(x + 14, T2 + 58, ww - 8, 48, 'rgba(200,224,228,.55)');
    R(x + 14 + Math.round((ww - 8) / 2) - 2, T2 + 58, 4, 48, C.out2);
    R(x + 18, T2 + 60, 12, 10, 'rgba(255,255,255,.35)');
    // and the glass keeps a light in it after dark, the same as the far side of the street: a shop that
    // is open shows its window from the pavement, not a black rectangle with a lit sign over it
    LIVE.push({ k: 'window', x: x + 16, y: T2 + 60, w: ww - 12, h: 44 });
    R(x + 6, T2 + 50, ww + 8, 5, '#cec2a8');
    if (o.awn) {
      for (let i = 0; i < Math.floor((ww + 4) / 16); i++) R(x + 8 + i * 16, T2 + 44, 16, 12, i % 2 ? o.awn : '#f2e7cf');
      R(x + 8, T2 + 44, ww + 4, 3, 'rgba(60,40,20,.22)');
    }
    const dw = 54, dx = x + w - dw - 12;
    R(dx - 6, G - 104, dw + 12, 104, C.out); R(dx, G - 98, dw, 98, o.door || '#7c5a43');
    R(dx, G - 98, dw, 5, 'rgba(255,255,255,.18)');
    R(dx + dw - 20, G - 60, 5, 12, C.metalL);
    R(dx - 10, G, dw + 20, 8, '#cec2a8'); R(dx - 10, G + 8, dw + 20, 3, 'rgba(24,28,44,.30)');
    R(dx + 4, G - 6, dw - 8, 6, '#8b6b4f');
    // a bracket lamp under the sign, over the door. The street had no light of its own: the wash came in
    // and the wall went black while the window burned, which reads as a lit room behind a dark front
    // instead of a shop with its light on outside as well. The head is registered so the live layer can
    // put a pool of it on the pavement; the art alone is a bright rectangle on a dark wall.
    const lx = dx + Math.round(dw / 2);
    R(lx - 2, T2 + 55, 4, 14, '#4a4f4e');
    R(lx - 13, T2 + 44, 26, 11, '#3b3f3e');
    R(lx - 10, T2 + 47, 20, 5, '#ffe9b0');
    LIVE.push({ k: 'lamp', x: lx - 10, y: T2 + 47, w: 20, h: 5, py: G - 26, pw: 180, ph: 52 });
    if (o.extra) o.extra(x, G, w, h, T2, ww, dx, dw);
  };
  // the bakery: a red awning, a tray of bread in the window, a vent on the roof
  shopfront(-220, 1650, 170, 190, {
    wall: '#e6d7bd', sign: '#7a4a33', lit: '#f2d9a6', awn: '#c0503f', door: '#7c5a43', plinth: '#c9b79b',
    roofExtra: (x, G) => {
      R(x + 116, G + 40, 34, 30, '#9aa3a2'); R(x + 120, G + 44, 26, 22, '#b6bdbb'); R(x + 120, G + 44, 26, 3, 'rgba(255,255,255,.20)');
      // the roof is the biggest surface in the bottom of the frame when the player walks out of the
      // office, and it was a grey field. Every roof on this street carries the same three things: a
      // water tank, a dish, and washing - so the near roofs get them, drawn here where the roof is
      R(x + 26, G + 80, 42, 6, 'rgba(30,28,22,.30)');            // the tank's shade
      R(x + 26, G + 30, 40, 52, '#2f4a5c');                      // the tank: a blue plastic one, because a
      R(x + 26, G + 30, 40, 5, '#456a80');                       // grey tank on a grey roof is nothing
      R(x + 26, G + 48, 40, 3, '#20323f'); R(x + 26, G + 66, 40, 3, '#20323f');
      R(x + 26, G + 30, 7, 52, 'rgba(180,214,226,.30)');
      R(x + 38, G + 22, 16, 8, '#20323f');                       // its lid
      R(x + 86, G + 52, 4, 22, '#5b5f5e');                       // the dish's pole
      for (let i = 0; i < 6; i++) R(x + 74 + i, G + 32 + i * 3, 30 - i * 4, 3, i < 2 ? '#f2ece0' : '#e2e0d6');
      R(x + 76, G + 32, 26, 2, 'rgba(255,255,255,.6)');          // the dish's lit lip
      R(x + 86, G + 48, 6, 6, '#5b5f5e');
    },
    extra: (x, G, w, h, T2, ww, dx) => {
      R(x + 14, T2 + 66, ww - 12, 38, C.out2); R(x + 18, T2 + 70, ww - 20, 30, '#dcb27e');
      for (let i = 0; i < 3; i++) R(x + 22 + i * 15, T2 + 76, 11, 8, '#e8c48a');
      for (let i = 0; i < 2; i++) R(x + 30 + i * 15, T2 + 88, 11, 8, '#c99a63');
      // the bakery's rack of عيش out on the pavement, on the same line the cafe's stools take: a bakery
      // with its bread inside the window sells bread to nobody walking past at night, and the rack is the
      // one thing on this front that says the oven is still going
      const rk = x + 8, rb = G - 4;                              // its feet on the pavement, at the wall
      R(rk - 4, rb - 44, 56, 4, '#8d8674');                      // the top rail
      R(rk - 4, rb - 44, 4, 44, '#8d8674'); R(rk + 48, rb - 44, 4, 44, '#8d8674');
      R(rk - 4, rb - 8, 56, 4, '#6f6759');
      for (let i = 0; i < 3; i++) {
        const ty = rb - 40 + i * 12;
        R(rk - 2, ty, 52, 5, '#b9b2a5');                        // a tray
        R(rk - 2, ty, 52, 2, 'rgba(255,255,255,.30)');
        for (let bx2 = rk + 1; bx2 < rk + 47; bx2 += 10) {       // the loaves on it
          R(bx2, ty - 4, 8, 4, '#e2c58f'); R(bx2 + 1, ty - 5, 6, 2, '#efd7a8');
        }
      }
      R(rk - 8, rb, 64, 4, 'rgba(30,36,54,.20)');                // its shadow on the pavement
      // and the empty trays stacked by the door, the way they are at closing time
      R(dx + 6, rb - 8, 30, 4, '#b9b2a5'); R(dx + 8, rb - 12, 26, 4, '#a6a49a'); R(dx + 10, rb - 16, 22, 4, '#b9b2a5');
    },
  });
  // the pharmacy: a green cross on the wall beside the door, a dish on the roof
  shopfront(-480, 1650, 170, 190, {
    wall: '#e9e9e2', sign: '#2f4a3a', lit: '#cfe8d0', door: '#6f8fa6', plinth: '#c3c7c2',
    roofExtra: (x, G) => {
      R(x + 28, G + 56, 26, 18, '#8f8d84'); R(x + 120, G + 30, 12, 34, '#9aa3a2'); R(x + 108, G + 26, 36, 6, '#b6bdbb');
      // a pigeon coop: the one thing on a roof in this city that reads at a glance from the street, a
      // lattice box up on legs with a bird or two on the shelf outside it
      R(x + 58, G + 74, 60, 6, 'rgba(30,28,22,.32)');
      R(x + 62, G + 64, 5, 12, '#4a3a2a'); R(x + 108, G + 64, 5, 12, '#4a3a2a');
      R(x + 58, G + 24, 60, 42, '#3a2a1e');                      // the coop, dark timber so it reads
      R(x + 61, G + 27, 54, 36, '#8a5f3c');
      for (let i = 0; i < 5; i++) R(x + 64 + i * 11, G + 27, 3, 36, 'rgba(30,18,10,.55)');
      for (let i = 0; i < 3; i++) R(x + 61, G + 34 + i * 11, 54, 2, 'rgba(30,18,10,.45)');
      R(x + 54, G + 18, 68, 7, '#5b5f5e');                       // the coop's tin lid
      R(x + 54, G + 18, 68, 2, 'rgba(255,255,255,.30)');
      R(x + 122, G + 60, 10, 8, '#f2ece0'); R(x + 124, G + 59, 6, 3, '#cfc9bb');  // a bird on the shelf
      R(x + 74, G + 61, 9, 7, '#e8e3d6');
      R(x + 30, G + 94, 3, 28, '#5b5f5e'); R(x + 140, G + 94, 3, 28, '#5b5f5e');  // the washing line
      R(x + 30, G + 94, 113, 2, '#8d8674');
      const wash = ['#c0503f', '#f2e7cf', '#3f6b8c', '#e8c48a'];
      for (let k = 0; k < 4; k++) { R(x + 40 + k * 24, G + 96, 16, 22, wash[k]); R(x + 40 + k * 24, G + 96, 16, 2, 'rgba(255,255,255,.34)'); }
    },
    extra: (x, G, w, h, T2, ww, dx, dw) => {
      R(x + w - 68, T2 + 56, 26, 26, C.out); R(x + w - 63, T2 + 61, 16, 16, '#5f9a63');
      R(x + w - 58, T2 + 64, 6, 10, '#f2e7cf'); R(x + w - 61, T2 + 67, 12, 4, '#f2e7cf');
      // the pharmacy's own pavement after dark: a bin, cartons of stock waiting to go in, a plastic
      // chair for whoever is waiting for a prescription, and the cat that every shop door in this city
      // has. Drawn from the pavement line up, in front of the wall
      const pv2 = G - 2;
      R(x + 6, pv2 + 1, 26, 4, 'rgba(30,26,20,.26)');
      R(x + 8, pv2 - 30, 22, 30, '#3f6b58');                     // the bin
      R(x + 8, pv2 - 30, 22, 4, '#4f7f6a');
      R(x + 12, pv2 - 34, 14, 5, '#2f4a3c');
      R(x + 36, pv2 - 22, 30, 22, '#e8e3d6');                    // cartons of stock
      R(x + 36, pv2 - 22, 30, 3, '#f4f0e6');
      R(x + 47, pv2 - 18, 8, 8, '#c0503f'); R(x + 49, pv2 - 17, 4, 6, '#f2ece0');
      R(x + 40, pv2 - 40, 22, 18, '#d8d2c4'); R(x + 40, pv2 - 40, 22, 3, '#e8e3d6');
      R(x + 50, pv2 - 37, 3, 5, '#c0503f');
      R(x + 74, pv2 - 24, 24, 24, '#c0503f');                    // the plastic chair
      R(x + 74, pv2 - 24, 24, 4, '#d4675a');
      R(x + 74, pv2 - 6, 4, 8, '#a8402f'); R(x + 94, pv2 - 6, 4, 8, '#a8402f');
      R(x + 70, pv2 - 40, 32, 18, '#c0503f'); R(x + 70, pv2 - 40, 32, 3, '#d4675a');
      // the cat, sitting on the east end of the door step: the first cut put it behind the chair and the
      // chair hid it completely, which is a cat nobody will ever see
      const cx2 = dx + dw - 12;
      R(cx2 - 9, pv2 - 18, 18, 18, '#2e2a25');
      R(cx2 - 6, pv2 - 32, 14, 15, '#2e2a25');
      R(cx2 - 6, pv2 - 36, 5, 5, '#2e2a25'); R(cx2 + 3, pv2 - 36, 5, 5, '#2e2a25');
      R(cx2 - 4, pv2 - 27, 4, 4, '#e8cc62'); R(cx2 + 2, pv2 - 27, 4, 4, '#e8cc62');
      R(cx2 - 3, pv2 - 21, 9, 3, 'rgba(255,255,255,.16)');
      R(cx2 + 9, pv2 - 8, 9, 3, '#2e2a25');                      // the tail, round its feet
    },
  });
  // the cafe: a green awning and two stools out on the pavement
  shopfront(-740, 1650, 170, 190, {
    wall: '#e8ddc6', sign: '#3d4548', lit: '#e0b64a', awn: '#8b9a6b', door: '#7c5a43', plinth: '#cbb99b',
    roofExtra: (x, G) => {
      R(x + 40, G + 46, 52, 40, '#9aa3a2'); R(x + 44, G + 50, 44, 32, '#b6bdbb'); R(x + 44, G + 50, 44, 4, 'rgba(255,255,255,.18)');
      R(x + 104, G + 86, 44, 6, 'rgba(30,28,22,.30)');
      R(x + 104, G + 36, 44, 54, '#8c3b30');                     // the tank, painted red like half of them
      R(x + 104, G + 36, 44, 5, '#a8503f');
      R(x + 104, G + 54, 44, 3, '#6d2c24'); R(x + 104, G + 72, 44, 3, '#6d2c24');
      R(x + 104, G + 36, 8, 54, 'rgba(255,255,255,.22)');
      R(x + 118, G + 28, 16, 8, '#6d2c24');
      R(x + 22, G + 70, 4, 24, '#5b5f5e');                       // a dish on a pole, tilted up
      for (let i = 0; i < 6; i++) R(x + 12 + i, G + 50 + i * 3, 30 - i * 4, 3, i < 2 ? '#f2ece0' : '#e2e0d6');
      R(x + 14, G + 50, 26, 2, 'rgba(255,255,255,.6)');
      R(x + 22, G + 66, 6, 6, '#5b5f5e');
    },
    extra: (x, G, w) => {
      for (const sx3 of [x + 18, x + w - 46]) {
        R(sx3, G + 12, 20, 5, '#8f9694'); R(sx3 + 5, G + 17, 10, 26, '#5b5f5e');
        R(sx3 + 2, G + 43, 16, 4, 'rgba(30,36,54,.18)');
      }
    },
  });
  if (window.ART_DOORS) {
    // the far side's two open doors, at their own doorsteps: the phone shop east of the crossing, the
    // bookshop west of it. Both stand in front of the front line, where a player can actually reach them
    window.ART_DOORS.push({ id: 'mobiles', name: 'محل الموبايلات', x: 549, y: 1340 });
    window.ART_DOORS.push({ id: 'maktaba', name: 'مكتبة النور', x: 79, y: 1340 });
    window.ART_DOORS.push({ id: 'makhbaz', name: 'مخبز الحاج رجب', x: -135, y: 1660 });
    window.ART_DOORS.push({ id: 'saydalia', name: 'صيدلية النور', x: -395, y: 1660 });
    window.ART_DOORS.push({ id: 'qahwa', name: 'قهوة النور', x: -655, y: 1660 });
  }
  // parking bays on the far kerb, two cars already in them
  R(748, 1556, 380, 8, '#e8e3d6');
  for (let i = 0; i < 4; i++) R(748 + i * 96, 1556, 6, 52, '#e8e3d6');
  spr(red[0], red[1], red[2], red[3], 762, 1478); spr(taxi[0], taxi[1], taxi[2], taxi[3], 940, 1478);

  // ---------- the yard behind the building: a place, not a strip of grass ----------
  const YX = 880, YW = 620;
  R(YX - 30, -470, YW + 60, 496, '#b7b2a6'); fillPat(YX - 30, -470, YW + 60, 496, '#b7b2a6', '#a9a498', 8, 'grid');
  R(YX - 30, -470, YW + 60, 6, '#9a958a'); R(YX - 30, -470, 6, 496, '#9a958a'); R(YX + YW + 24, -470, 6, 496, '#9a958a');
  R(1082, -74, 136, 74, '#c8c2b4'); R(1082, -74, 136, 4, '#d6d0c2');
  for (let x = YX - 24; x < YX + YW + 24; x += 46) R(x, -468, 8, 40, '#5b5f5e');
  R(YX - 30, -450, YW + 60, 6, '#6f7574'); R(YX - 30, -432, YW + 60, 6, '#6f7574');
  const wheelie = (x, y, c) => { R(x - 4, y - 4, 44, 62, C.shade); R(x, y, 36, 56, C.out); R(x + 4, y + 8, 28, 44, c); R(x + 2, y - 8, 32, 12, C.out); R(x + 6, y - 4, 24, 6, '#8f9694'); };
  wheelie(940, -196, '#5f9a63'); wheelie(992, -196, '#6f8fa6'); wheelie(1044, -196, '#c0503f');
  bench(1290, -186);
  R(1364, -182, 16, 32, '#5b5f5e'); R(1360, -186, 24, 8, '#8f9694'); R(1366, -184, 12, 6, '#e0b64a');
  const planter = (x, y) => { reg('plant', x, y - 30, 52, 92); R(x - 26, y - 6, 52, 14, 'rgba(60,40,20,.18)'); R(x - 24, y - 34, 48, 34, C.out); R(x - 18, y - 28, 36, 24, C.pot); R(x - 22, y - 62, 44, 30, C.out2); R(x - 16, y - 56, 32, 20, C.plant); R(x - 10, y - 54, 14, 12, C.plantL); };
  planter(1424, -170); planter(1424, -272);
  R(950, -330, 122, 6, '#8f9694');
  for (let i = 0; i < 3; i++) {
    const hx = 958 + i * 38;
    R(hx, -358, 6, 28, '#6f7574'); R(hx + 22, -358, 6, 28, '#6f7574'); R(hx, -358, 28, 6, '#6f7574');
    R(hx - 2, -330, 32, 5, 'rgba(60,40,20,.16)');
  }
  R(1500, -66, 64, 60, C.out); R(1506, -60, 52, 48, '#c79a66'); R(1506, -60, 52, 6, '#e0b982');
  R(1506, -30, 52, 4, '#a67a4a');
  spr(257, 129, 14, 30, 1580, -150);

  // ---------- floors ----------
  fillPat(16, 16, 884, 544, C.wood, C.woodL, 0, 'plank');
  fillPat(907, 16, 336, 544, '#dfd0b4', '#d2c2a3', 8, 'grid'); rug(940, 250, 270, 250, '#b86f57', '#8e4d3b', '#c98a72');
  fillPat(1257, 16, 327, 544, '#e2dac8', '#d3c8b0', 8, 'grid'); rug(1280, 190, 280, 250, '#8fa6a0', '#5e7872', '#a3b8b2');
  fillPat(1600, 16, 804, 544, C.check, C.checkD, 3, 'check');
  fillPat(16, 560, 2388, 120, C.tile, C.tileD, 8, 'grid'); R(16, 618, 2388, 4, 'rgba(150,125,90,.25)');
  fillPat(16, 687, 437, 413, C.wood, C.woodL, 0, 'plank'); rug(150, 1000, 150, 80, '#c9b894', '#8b6b4f', '#d8c9a6');
  fillPat(467, 687, 626, 413, C.check, C.checkD, 3, 'check');
  fillPat(1107, 687, 216, 413, C.teal, C.tealD, 4, 'grid');
  fillPat(1337, 687, 247, 413, '#dccfb2', '#cdbe9e', 8, 'grid'); rug(1370, 790, 190, 190, '#a9836b', '#7b5a43', '#b99580');
  fillPat(1600, 687, 230, 413, C.teal, C.tealD, 4, 'grid');
  fillPat(1830, 687, 254, 413, '#8d9298', '#7d8288', 4, 'check');
  fillPat(2100, 687, 304, 413, '#dcd2ba', '#cdc2a6', 8, 'grid'); rug(2130, 720, 250, 120, '#a8836b', '#8a6a55', '#bd9a80');

  // ---------- furniture helpers ----------
  // furniture sits on the floor: a soft pool of shade that fades out, not a hard line
  const contact = (x, y, w) => {
    R(x + U, y, w - 2 * U, 5, 'rgba(58,38,18,.22)');
    R(x - 2 * U, y + 5, w + 4 * U, 5, 'rgba(58,38,18,.12)');
    R(x - 4 * U, y + 10, w + 8 * U, 5, 'rgba(58,38,18,.06)');
  };
  const box = (x, y, w, h, fill, o = {}) => {
    const { top, bot, l = C.out, sh = true } = o;
    if (sh) contact(x, y + h, w);
    R(x, y, w, h, l); R(x + U, y + U, w - 2 * U, h - 2 * U, fill);
    if (top) R(x + U, y + U, w - 2 * U, U, top);
    if (bot) R(x + U, y + h - 2 * U, w - 2 * U, U, bot);
    // the same trick every 2D furniture sprite uses: light from above, shade at the foot, a lit left edge
    const iw = w - 2 * U, ih = h - 2 * U;
    if (iw > 4 * U && ih > 5 * U) {
      R(x + U, y + U, iw, Math.max(U, Math.round(ih * 0.16)), 'rgba(255,255,255,.16)');
      R(x + U, y + h - U - Math.max(U, Math.round(ih * 0.15)), iw, Math.max(U, Math.round(ih * 0.15)), 'rgba(60,40,20,.15)');
      R(x + U, y + U, Math.max(U, Math.round(iw * 0.08)), ih, 'rgba(255,255,255,.07)');
      R(x + w - U - Math.max(U, Math.round(iw * 0.08)), y + U, Math.max(U, Math.round(iw * 0.08)), ih, 'rgba(60,40,20,.08)');
    }
    R(x + U, y + U, iw, 1, 'rgba(255,255,255,.20)');
    R(x + U, y + h - U - 1, iw, 1, 'rgba(60,40,20,.18)');
  };
  const chair = (x, y, c = C.blue, d = C.blueD, l = C.blueL) => {
    SEATS.push([x, y + 2]);
    contact(x - 24, y + 18, 48);
    R(x - 24, y - 30, 48, 12, C.out); R(x - 18, y - 24, 36, 8, d);
    R(x - 24, y - 18, 48, 40, C.out); R(x - 18, y - 12, 36, 30, c); R(x - 18, y - 12, 36, U, l);
  };
  const plant = (x, y) => {
    reg('plant', x, y - 40, 60, 100);
    R(x - 24, y - 6, 48, 12, 'rgba(60,40,20,.20)');
    R(x - 18, y - 36, 36, 36, C.out); R(x - 12, y - 30, 24, 26, C.pot); R(x - 12, y - 30, 24, U, '#d08f6c');
    R(x - 30, y - 90, 60, 58, C.out2); R(x - 24, y - 84, 48, 46, C.plantD); R(x - 24, y - 84, 24, 20, C.plant); R(x - 6, y - 78, 18, 18, C.plantL);
    R(x - 6, y - 114, 12, 30, C.out2); R(x - 3, y - 111, 6, 24, C.plant); R(x - 24, y - 106, 12, 24, C.out2); R(x - 21, y - 103, 6, 18, C.plantD); R(x + 12, y - 106, 12, 24, C.out2); R(x + 15, y - 103, 6, 18, C.plantD);
  };
  const sofa = (x, y, w, h, c, d, l) => {
    reg('sofa', x + w / 2, y + h / 2, w, h);
    contact(x, y + h, w);
    R(x - 12, y, 24, h, C.out); R(x - 6, y + 6, 12, h - 12, d);
    R(x + w - 12, y, 24, h, C.out); R(x + w - 6, y + 6, 12, h - 12, d);
    R(x, y, w, h, C.out); R(x + 6, y + 6, w - 12, h - 12, d);
    R(x + 6, y + 6, w - 12, h - 30, c); R(x + 6, y + 6, w - 12, U, l);
    R(x + 18, y + 6, w - 36, 6, 'rgba(0,0,0,.10)');
  };
  const sink = (x, y) => {
    reg('sink', x + 45, y + 22, 90, 44);
    box(x, y, 90, 44, C.white, { top: C.metalL, bot: C.metalD });
    R(x + 22, y + 12, 46, 22, C.out2); R(x + 26, y + 16, 38, 14, C.tealD); R(x + 26, y + 16, 38, 4, '#dff0ee');
    R(x + 40, y - 18, 8, 18, C.metalD); R(x + 40, y - 20, 24, 6, C.metalD);
    R(x + 8, y + 30, 6, 6, C.amber);
  };
  const stall = (x, y) => {
    reg('toilet', x + 45, y + 62, 90, 124);
    box(x, y, 90, 124, '#c3d2cf', { top: '#d7e2df', bot: '#a9bab7' });
    box(x + 20, y + 74, 50, 40, C.white, { top: C.metalL, bot: C.metalD, sh: false });
    R(x + 30, y + 84, 30, 6, C.metalD); R(x + 74, y + 30, 8, 40, C.metalD);
  };
  const monitor = (x, y, w = 54, h = 42) => {
    box(x, y, w, h, C.dark, { top: C.darkL, sh: false });
    R(x + U, y + U, w - 2 * U, h - 3 * U, C.screen); R(x + U, y + U, w - 2 * U, U, '#c8e6f0');
    R(x + 8, y + h - 14, w - 16, 4, '#7fb8cc');
    R(x + w / 2 - 8, y + h, 16, 8, C.metalD);
    LIVE.push({ k: 'screen', x: x + U, y: y + U, w: w - 2 * U, h: h - 2 * U });
  };
  const laptop = (x, y, w = 54, h = 34) => {
    R(x, y, w, h, C.out); R(x + U, y + U, w - 2 * U, h - 2 * U, C.dark);
    R(x + U, y + U, w - 2 * U, h - 3 * U, C.screen); R(x + U, y + U, w - 2 * U, U, '#cfe8f2');
    R(x - 6, y + h, w + 12, 8, C.out); R(x, y + h + 2, w, 4, C.metalD);
    LIVE.push({ k: 'screen', x: x + U, y: y + U, w: w - 2 * U, h: h - 3 * U });
  };
  const mug = (x, y) => { R(x, y, 12, 12, C.out); R(x + 2, y + 2, 8, 8, C.white); R(x + 12, y + 4, 4, 6, C.out); R(x + 4, y - 8, 4, 6, 'rgba(200,200,190,.7)'); };
  const papers = (x, y) => { R(x, y, 26, 18, C.out); R(x + 2, y + 2, 22, 14, C.cream); R(x + 4, y + 6, 14, 2, '#c9c1b2'); R(x + 4, y + 10, 18, 2, '#c9c1b2'); };
  const tv = (x, y, w, h) => {
    reg('tv', x + w / 2, y + h / 2, w, h);
    R(x - 6, y - 6, w + 12, h + 12, C.out); R(x, y, w, h, C.dark); R(x + U, y + U, w - 2 * U, h - 2 * U, '#2f6f88');
    R(x + U, y + U, w - 2 * U, 10, '#5fa8c0');
    R(x + 14, y + 24, w * .45, 6, '#a8d8ea'); R(x + 14, y + 38, w * .6, 5, '#7fbfda'); R(x + 14, y + 50, w * .35, 5, '#7fbfda');
    R(x + w - 40, y + h - 20, 28, 8, '#e0b64a');
  };
  const counterTop = (x, y, w, h, c = '#cdb089', t = '#e1c9a2') => {
    contact(x, y + h, w);
    R(x, y, w, h, C.out); R(x + U, y + U, w - 2 * U, h - 2 * U, c);
    // the top slab, then a lip that overhangs the front and casts a line of shade under itself
    R(x + U, y + U, w - 2 * U, U, t); R(x + U, y + 2 * U, w - 2 * U, U, 'rgba(255,255,255,.10)');
    R(x + U, y + 3 * U, w - 2 * U, 2, 'rgba(60,40,20,.22)');
    R(x + U, y + h - 2 * U, w - 2 * U, U, '#b89a76');
    // front panels: two seams, a lit edge on each and a kick plate at the foot
    const mid = x + w / 2;
    for (const [px, pw] of [[x + 3 * U, mid - x - 4 * U], [mid + U, x + w - mid - 4 * U]]) {
      if (pw < 3 * U) continue;
      R(px, y + 5 * U, pw, Math.max(U, h - 8 * U), 'rgba(60,40,20,.13)');
      R(px + U, y + 5 * U, pw - 2 * U, Math.max(U, h - 8 * U), c);
      R(px + U, y + 5 * U, pw - 2 * U, 1, 'rgba(255,255,255,.16)');
    }
    R(x + 3 * U, y + h - 3 * U, w - 6 * U, U, 'rgba(60,40,20,.18)');
  };

  // ---------- top wall decor ----------
  [[110, 6], [400, 6], [690, 6]].forEach(([x, y]) => winRect(ctx, ax, ay, x, y, 130, 70));
  winRect(ctx, ax, ay, 940, 6, 110, 70);
  R(280, 12, 40, 40, C.out); R(286, 18, 28, 28, C.white); R(298, 22, 4, 12, C.dark); R(298, 32, 10, 4, C.dark); R(302, 34, 4, 4, C.dark);
  // printer / copier station (interactive: print)
  box(816, 282, 74, 96, '#dfe3e2', { top: C.metalL, bot: C.metalD });
  R(824, 294, 58, 12, C.out2); R(828, 298, 50, 6, '#aeb5b4');
  R(824, 312, 58, 30, C.out2); R(828, 316, 50, 22, C.darkL); R(834, 322, 34, 10, '#8fb0a4');
  R(824, 348, 40, 12, C.out2); R(828, 352, 32, 4, C.cream);
  R(858, 344, 22, 16, C.out); R(862, 348, 14, 8, C.amber);
  R(834, 268, 36, 14, C.out2); R(838, 272, 28, 6, C.white);
  // filing cabinet
  box(860, 24, 60, 92, '#9aa4a6', { top: '#b4bcbe', bot: '#7d8789' });
  R(866, 40, 48, 4, C.out2); R(866, 66, 48, 4, C.out2); R(884, 30, 12, 6, C.darkL);

  // ---------- manager office ----------
  box(1180, 26, 56, 240, '#9a7752', { top: '#b08a61', bot: '#7d5f41' });
  for (let i = 0; i < 6; i++) {
    R(1186, 62 + i * 38, 44, 4, C.out2);
    R(1190 + (i % 3) * 8, 36 + i * 38, 10, 24, ['#6f8796', '#b0765a', '#8b9a6b', '#c19a5b'][i % 4]);
    R(1208 + (i % 3) * 6, 38 + i * 38, 8, 22, '#d9b861');
  }
  chair(1013, 325, C.blue, C.blueD, C.blueL); chair(1137, 325, C.blue, C.blueD, C.blueL);
  box(950, 100, 250, 118, C.deskW, { top: C.deskT, bot: C.deskD });
  R(962, 112, 226, 10, '#d8ae79');
  laptop(1000, 118, 62, 40); R(1074, 122, 60, 26, C.out); R(1078, 126, 52, 18, C.cream); R(1084, 132, 34, 3, '#c9c1b2');
  mug(1146, 122); papers(970, 164);
  R(1096, 156, 40, 20, C.out); R(1100, 160, 32, 12, C.yellow);
  box(1070, 14, 66, 70, '#3d3935', { top: '#4f4a45', bot: '#2c2926', sh: false });
  R(1080, 24, 46, 16, '#55504a'); R(1080, 46, 46, 20, '#55504a');

  // ---------- meeting room ----------
  tv(1330, 24, 192, 86);
  box(1318, 112, 216, 30, '#9a7752', { top: '#b08a61', bot: '#7d5f41' });
  R(1424, 104, 26, 10, C.dark);
  box(1305, 235, 230, 112, C.deskW, { top: C.deskT, bot: C.deskD });
  R(1317, 247, 206, 10, '#d8ae79');
  laptop(1360, 258, 56, 34); papers(1330, 262); papers(1470, 262); mug(1444, 300);
  R(1372, 316, 96, 18, C.out2); R(1378, 320, 84, 10, '#8b9a6b');
  [1350, 1420, 1490].forEach(x => { chair(x, 224, C.green, C.greenD, C.greenL); chair(x, 372, C.green, C.greenD, C.greenL); });
  chair(1281, 296, C.green, C.greenD, C.greenL); chair(1559, 296, C.green, C.greenD, C.greenL);

  // ---------- corridor ----------
  plant(940, 596); plant(52, 600); plant(1560, 600); plant(1230, 600);
  // water cooler (interactive: drink)
  contact(826, 560, 68);
  R(826, 556, 68, 12, C.out); R(832, 462, 56, 98, C.out);
  R(838, 468, 44, 86, '#eef2f0'); R(838, 468, 44, U, C.metalL);
  R(844, 496, 32, 30, C.out2); R(848, 500, 24, 22, C.blueD); R(852, 504, 8, 10, C.metalD);
  R(838, 430, 44, 36, C.out); R(842, 434, 36, 28, '#7fc4e8'); R(842, 434, 36, 8, '#a9dcf2');
  R(846, 540, 32, 6, C.metalD); R(852, 552, 20, 8, C.out2);
  // second cooler cups
  R(852, 470, 8, 10, C.white);

  // ---------- reception + entrance security ----------
  box(40, 750, 240, 94, '#b88f62', { top: '#d0a877', bot: '#96703f' });
  R(52, 762, 216, 10, '#d5b283');
  R(74, 778, 172, 48, C.out); R(78, 782, 164, 40, C.white); R(92, 792, 136, 8, '#2f4b40');
  laptop(150, 726, 60, 38); papers(96, 800); mug(212, 786);
  R(240, 758, 26, 20, C.out); R(244, 762, 18, 12, C.yellow);
  sofa(30, 940, 120, 62, C.blue, C.blueD, C.blueL);
  plant(520, 800);
  // security point: walk-through detector, badge pedestal, guard post
  R(154, 978, 156, 18, C.out); R(160, 984, 144, 8, C.metalL); R(160, 984, 144, 3, C.metal);
  R(166, 996, 10, 96, C.out); R(169, 1000, 4, 88, C.metalD); R(166, 996, 10, 6, C.metal);
  R(284, 996, 10, 96, C.out); R(287, 1000, 4, 88, C.metalD); R(284, 996, 10, 6, C.metal);
  R(176, 1000, 6, 88, C.out2); R(278, 1000, 6, 88, C.out2);
  R(196, 980, 72, 10, C.out); R(200, 982, 64, 5, '#8fd49c');
  R(206, 1004, 8, 8, C.dark); R(210, 1008, 4, 4, C.red);
  box(300, 1018, 36, 66, '#8d9298', { top: '#a7acb1', bot: '#71767c' });
  R(306, 1000, 24, 20, C.out); R(310, 1004, 16, 12, C.screen); R(312, 1008, 12, 3, '#8fd49c');
  R(310, 1032, 16, 10, C.dark); R(313, 1035, 10, 4, '#8fd49c');
  R(322, 1046, 6, 14, C.out2); R(316, 1060, 18, 4, C.metalD);
  // floor sign + rope
  R(348, 1040, 10, 60, C.out); R(348, 1040, 10, 10, C.yellow); R(340, 1094, 26, 6, C.out2);

  // ---------- pantry ----------
  box(1010, 760, 70, 170, '#eef2f0', { top: C.metalL, bot: C.metalD });
  R(1014, 838, 62, 4, C.out2); R(1066, 790, 6, 34, C.metalD); R(1066, 862, 6, 40, C.metalD);
  R(1016, 770, 18, 6, C.amber);
  // round table + stools
  R(548, 836, 104, 18, 'rgba(60,40,20,.16)');
  R(536, 776, 108, 108, C.out); R(542, 782, 96, 96, '#dcbf97'); R(542, 782, 96, U, '#ecd0a3');
  mug(570, 812); R(600, 820, 26, 18, C.out2); R(604, 824, 18, 10, C.cream);
  [[560, 760], [640, 760], [600, 896]].forEach(([x, y]) => { R(x - 20, y - 14, 40, 36, C.out); R(x - 14, y - 8, 28, 24, C.blue); R(x - 14, y - 8, 28, U, C.blueL); });
  // kitchen counter with coffee machine (interactive: fill a cup)
  counterTop(560, 990, 470, 104);
  R(566, 1002, 458, 12, '#d3b895');
  R(600, 1014, 470 - 40, 12, 'rgba(0,0,0,.06)');
  box(940, 944, 66, 48, '#3b3f3e', { top: C.darkL, bot: '#2b2e2d', sh: false });
  R(950, 952, 46, 16, '#6d7273'); R(956, 968, 34, 10, C.screen);
  R(966, 982, 14, 8, C.metalD); R(960, 990, 26, 6, C.out2);
  R(890, 962, 22, 22, C.out); R(894, 966, 14, 14, C.white);
  R(600, 966, 24, 26, C.out); R(604, 970, 16, 18, C.white); R(608, 974, 8, 10, C.cream);
  box(960, 962, 40, 30, C.green, { top: C.greenL, bot: C.greenD, sh: false });
  R(640, 1010, 40, 24, C.out2); R(644, 1014, 32, 16, '#e0b64a');
  R(720, 1012, 34, 22, C.out2); R(724, 1016, 26, 14, C.cream);
  plant(480, 1070); plant(1080, 1080);

  // ---------- bathroom 1 ----------
  R(1128, 692, 180, 8, C.out2); R(1130, 690, 176, 6, C.metalL);
  sink(1128, 700); sink(1210, 700);
  R(1150, 688, 60, 4, C.metalD);
  [0, 1, 2].forEach(i => stall(1128 + i * 62, 960));
  plant(1350, 810);
  R(1140, 820, 30, 40, C.out); R(1144, 824, 22, 12, C.white); R(1144, 840, 22, 16, C.cream);

  // ---------- lounge ----------
  sofa(1400, 826, 170, 70, C.green, C.greenD, C.greenL);
  box(1430, 920, 110, 50, '#b98f63', { top: '#cba277', bot: '#9a744d' });
  mug(1462, 934); R(1490, 940, 22, 16, C.out2); R(1494, 944, 14, 8, C.cream);
  R(1352, 800, 40, 150, C.out); R(1358, 806, 28, 138, C.greenD); R(1358, 806, 28, U, C.greenL);
  tv(1420, 692, 96, 52);
  plant(1500, 820);

  // ---------- cafeteria ----------
  counterTop(1640, 36, 410, 70);
  R(1646, 46, 398, 10, '#d3b895');
  box(1666, 18, 74, 34, '#3b3f3e', { top: C.darkL, bot: '#2b2e2d', sh: false });
  R(1676, 26, 22, 8, C.amber); R(1676, 38, 44, 6, C.screen);
  R(1776, 40, 44, 26, C.out); R(1780, 44, 36, 18, C.white); R(1790, 50, 16, 6, C.cream);
  R(1856, 30, 96, 34, C.out2); R(1860, 34, 88, 26, '#e8d1a0');
  R(1874, 42, 22, 12, C.amber); R(1904, 42, 22, 12, C.green);
  // trays on the counter
  R(1660, 78, 60, 18, C.out2); R(1664, 80, 52, 12, C.metalD);
  R(1960, 70, 54, 26, C.out); R(1964, 74, 46, 18, C.metalL);
  [[1700, 200], [1900, 200], [2100, 200], [2300, 200], [1700, 420], [1900, 420], [2100, 420], [2300, 420]].forEach(([x, y]) => {
    R(x - 56, y + 32, 112, 16, 'rgba(60,40,20,.18)');
    box(x - 52, y - 48, 104, 90, '#d2b185', { top: '#e1c59a', bot: '#bb996f' });
    R(x - 40, y - 38, 80, 70, '#e6cda6');
    mug(x - 12, y - 30); R(x + 14, y - 32, 22, 16, C.out2); R(x + 18, y - 28, 14, 8, C.cream);
    chair(x - 70, y - 4, C.pot, C.potD, '#d08f6c'); chair(x + 70, y - 4, C.pot, C.potD, '#d08f6c');
  });
  [[1700, 262], [1900, 262], [2100, 262], [2300, 262], [1700, 482], [1900, 482], [2100, 482], [2300, 482]].forEach(([x, y]) => chair(x, y, C.green, C.greenD, C.greenL));
  // vending machines
  box(2330, 30, 56, 150, C.red, { top: '#d96a58', bot: '#9d3d2f' });
  R(2338, 42, 40, 60, C.out2); R(2342, 46, 32, 52, '#f1c98a');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R(2344 + c * 10, 50 + r * 16, 8, 10, ['#c0503f', '#8b9a6b', '#e0b64a'][(r + c) % 3]);
  R(2340, 120, 36, 8, C.dark);
  LIVE.push({ k: 'vend', x: 2342, y: 46, w: 32, h: 52 });
  box(2330, 190, 56, 150, '#4f7fc8', { top: '#6b95d6', bot: '#3a5f9c' });
  R(2338, 202, 40, 60, C.out2); R(2342, 206, 32, 52, '#cfe3f2');
  R(2340, 280, 36, 8, C.dark);
  LIVE.push({ k: 'vend', x: 2342, y: 206, w: 32, h: 52 });
  plant(1620, 540); plant(2110, 520); plant(2400, 540);

  // ---------- bathroom 2 ----------
  R(1620, 692, 150, 8, C.out2);
  sink(1620, 700); sink(1710, 700);
  [0, 1].forEach(i => stall(1630 + i * 90, 960));
  stall(1720, 960);
  plant(1790, 735);

  // ---------- security room ----------
  for (let i = 0; i < 6; i++) {
    const cx = 1850 + (i % 3) * 78, cy = 700 + ((i / 3) | 0) * 56;
    R(cx, cy, 70, 48, C.out); R(cx + U, cy + U, 58, 36, C.dark);
    R(cx + 12, cy + 12, 46, 24, ['#3a5a46', '#2f4b5a', '#4a4a3a'][i % 3]);
    R(cx + 16, cy + 20, 26, 4, '#8fd49c'); R(cx + 16, cy + 28, 16, 3, '#8fd49c');
  }
  box(1860, 880, 190, 70, C.deskW, { top: C.deskT, bot: C.deskD });
  monitor(1900, 836, 58, 42);
  R(1980, 890, 50, 26, C.out2); R(1984, 894, 42, 18, C.cream);
  R(1880, 900, 26, 18, C.out); R(1884, 904, 18, 10, C.dark); R(1886, 906, 14, 4, C.amber);
  sofa(1860, 1010, 150, 58, '#6f7b88', '#50606e', '#8b96a1');
  box(2030, 980, 40, 110, '#6f7b88', { top: '#8b96a1', bot: '#4b5a67' });

  // ---------- department manager office ----------
  box(2150, 900, 200, 100, C.deskW, { top: C.deskT, bot: C.deskD });
  R(2162, 912, 176, 10, '#d8ae79');
  laptop(2200, 916, 58, 36); papers(2310, 926); mug(2280, 946);
  chair(2250, 866, '#8a6f9e', '#6d5580', '#a48cb8');
  tv(2200, 700, 140, 70);
  box(2360, 700, 40, 200, '#9a7752', { top: '#b08a61', bot: '#7d5f41' });
  for (let i = 0; i < 5; i++) { R(2364, 730 + i * 34, 32, 4, C.out2); R(2366, 706 + i * 34, 8, 20, ['#6f8796', '#b0765a', '#8b9a6b'][i % 3]); }
  R(2112, 726, 8, 30, C.out2);
  plant(2130, 1060); plant(2380, 1060);
  R(2150, 1010, 26, 20, C.out); R(2154, 1014, 18, 12, C.white);

  // ---------- door mats / leaves ----------
  R(150, 1086, 150, 24, C.out2); R(156, 1090, 138, 16, '#8a6b4f'); R(162, 1094, 126, 4, '#a8845f');
  R(1068, 540, 14, 60, '#a47a4a'); R(1418, 540, 14, 60, '#a47a4a');
  R(1120, 672, 140, 16, C.out2); R(1126, 676, 128, 8, '#a98763');
  R(1650, 672, 140, 16, C.out2); R(1656, 676, 128, 8, '#a98763');
  R(2120, 672, 140, 16, C.out2); R(2126, 676, 128, 8, '#a98763');

  // ---------- light, grain, contact shadows, clutter ----------
  const grain = (x, y, w, h, n, a) => {
    const x0 = ax(x), y0 = ay(y), x1 = ax(x + w), y1 = ay(y + h);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? `rgba(255,250,235,${a * .8})` : `rgba(96,72,46,${a})`;
      ctx.fillRect(x0 + ((rnd() * (x1 - x0)) | 0), y0 + ((rnd() * (y1 - y0)) | 0), 1, 1);
    }
  };
  const lightPool = (x, y, w, h) => {
    for (let i = 0; i < 7; i++) {
      const inset = i * 10;
      R(x + inset, y + i * 16, Math.max(12, w - 2 * inset), 16, `rgba(255,240,198,${0.055 - i * 0.006})`);
    }
  };
  const aoEdge = (x, y, w, h) => {
    R(x, y, w, 8, 'rgba(70,50,30,.07)'); R(x, y, 8, h, 'rgba(70,50,30,.05)');
    R(x + w - 8, y, 8, h, 'rgba(70,50,30,.04)'); R(x, y + h - 8, w, 8, 'rgba(70,50,30,.05)');
  };
  const bin = (x, y, c = '#8b9a6b', d = '#68774d') => {
    R(x - 12, y - 2, 24, 6, 'rgba(60,40,20,.20)');
    R(x - 11, y - 30, 22, 30, C.out); R(x - 7, y - 26, 14, 24, c); R(x - 7, y - 26, 14, 4, d);
    R(x - 13, y - 34, 26, 6, C.out); R(x - 9, y - 32, 18, 3, d);
    R(x - 3, y - 40, 6, 8, 'rgba(240,235,220,.9)');
  };
  const boxStack = (x, y) => {
    R(x - 2, y + 28, 44, 6, 'rgba(60,40,20,.20)');
    R(x, y, 40, 34, C.out); R(x + 4, y + 4, 32, 26, '#d8bd90'); R(x + 4, y + 4, 32, 4, '#e6cda6'); R(x + 18, y + 4, 4, 26, '#c2a67e');
    R(x + 6, y - 26, 32, 28, C.out); R(x + 10, y - 22, 24, 20, '#cfb083'); R(x + 10, y - 22, 24, 4, '#dcbf97');
  };
  const jacket = (x, y, c = '#6f8796', d = '#4f6c82') => {
    R(x - 16, y - 14, 32, 20, C.out); R(x - 12, y - 10, 24, 12, c); R(x - 12, y - 10, 24, 4, d);
    R(x - 18, y - 4, 6, 22, c); R(x + 12, y - 4, 6, 22, c);
  };
  const remote = (x, y) => { R(x, y, 10, 20, C.out); R(x + 2, y + 2, 6, 16, '#3d3935'); R(x + 3, y + 5, 4, 3, '#8fd49c'); };

  // floors: subtle grain so surfaces are not flat
  grain(16, 16, 884, 544, 340, .045); grain(907, 16, 336, 544, 120, .04);
  grain(1257, 16, 327, 544, 120, .04); grain(1600, 16, 804, 544, 300, .035);
  grain(16, 560, 2388, 120, 220, .035); grain(16, 687, 437, 413, 160, .045);
  grain(467, 687, 626, 413, 200, .035); grain(1107, 687, 216, 413, 80, .03);
  grain(1337, 687, 247, 413, 90, .045); grain(1600, 687, 230, 413, 80, .03);
  grain(1830, 687, 254, 413, 90, .045); grain(2100, 687, 304, 413, 100, .04);
  // daylight falling in from the top-wall windows
  [[110, 130], [400, 130], [690, 130], [940, 110]].forEach(([x, w]) => lightPool(x, 60, w, 300));
  lightPool(1660, 40, 120, 220); lightPool(1860, 40, 120, 220);
  // room edges: soft occlusion so each room reads as its own box
  aoEdge(16, 16, 884, 544); aoEdge(907, 16, 336, 544); aoEdge(1257, 16, 327, 544); aoEdge(1600, 16, 804, 544);
  aoEdge(16, 687, 437, 413); aoEdge(467, 687, 626, 413); aoEdge(1107, 687, 216, 413);
  aoEdge(1337, 687, 247, 413); aoEdge(1600, 687, 230, 413); aoEdge(1830, 687, 254, 413); aoEdge(2100, 687, 304, 413);
  // clutter that makes the rooms look used
  bin(864, 548); boxStack(30, 486); bin(1290, 528, '#6f8796', '#4f6c82'); jacket(1490, 372, '#b0765a', '#8e5a43');
  bin(1040, 1064, '#8b9a6b', '#68774d'); bin(1660, 552, '#8b9a6b', '#68774d'); bin(2120, 1040, '#6f8796', '#4f6c82');
  jacket(2250, 866, '#8a6f9e', '#6d5580');
  remote(1470, 934); R(1500, 946, 22, 14, C.out2); R(1504, 948, 14, 8, '#e0b64a');
  R(1130, 1080, 24, 16, C.out); R(1134, 1084, 16, 8, C.cream);
  R(2400, 700, 14, 26, C.out2); R(2402, 706, 10, 14, '#e0b64a');

  // ---------- walls (3D: light top cap, darker front face) ----------
  const H = (y, x1, x2) => {
    R(x1, y - 12, x2 - x1, 12, C.capL); R(x1, y, x2 - x1, 20, C.face); R(x1, y + 20, x2 - x1, 6, C.faceD);
    R(x1, y + 26, x2 - x1, 6, 'rgba(52,34,16,.26)'); R(x1, y + 32, x2 - x1, 8, 'rgba(52,34,16,.14)');
    R(x1, y + 40, x2 - x1, 10, 'rgba(52,34,16,.075)'); R(x1, y + 50, x2 - x1, 12, 'rgba(52,34,16,.035)');
    R(x1, y + 8, x2 - x1, 3, 'rgba(255,255,255,.12)');
    for (let x = x1 + 60; x < x2 - 30; x += 120) R(x, y + 4, 4, 16, 'rgba(0,0,0,.06)');
  };
  const V = (x, y1, y2) => {
    R(x - 9, y1, 18, y2 - y1, C.cap); R(x - 9, y1, 6, y2 - y1, C.capL); R(x + 9, y1, 8, y2 - y1, C.shade);
    R(x + 17, y1, 6, y2 - y1, 'rgba(52,34,16,.16)'); R(x + 23, y1, 8, y2 - y1, 'rgba(52,34,16,.09)'); R(x + 31, y1, 10, y2 - y1, 'rgba(52,34,16,.04)');
    R(x - 17, y1, 6, y2 - y1, 'rgba(52,34,16,.10)'); R(x - 23, y1, 8, y2 - y1, 'rgba(52,34,16,.05)');
  };
  // ---------- the university, east of the office: a building you can walk into ----------
  const UX = 2700, UY = 240, UW = 1480, UH = 760;
  R(UX - 46, UY - 40, UW + 92, UH + 86, C.shade);
  R(UX, UY, UW, UH, C.out); R(UX + 12, UY + 12, UW - 24, UH - 24, '#e6dcc6');
  R(2420, 536, 300, 188, C.walk); fillPat(2420, 536, 300, 188, C.walk, C.walkD, 8, 'grid');
  R(2420, 536, 300, 6, C.walkD); R(2420, 718, 300, 6, C.walkD);
  fillPat(2712, 252, 340, 736, C.tile, C.tileD, 8, 'grid');
  fillPat(3060, 252, 628, 736, '#e9e0cc', '#dbd0b8', 8, 'grid');
  fillPat(3700, 252, 468, 736, C.check, C.checkD, 3, 'check');
  // lobby: lockers, a bench, plants
  for (let i = 0; i < 4; i++) { R(2732, 300 + i * 56, 58, 50, C.out); R(2738, 306 + i * 56, 46, 38, '#9aa3a2'); R(2738, 306 + i * 56, 46, 4, '#b9c2c0'); R(2778, 322 + i * 56, 6, 10, '#5b5f5e'); }
  bench(2820, 800);
  R(2760, 900, 44, 44, C.out); R(2766, 906, 32, 32, C.pot); R(2750, 866, 64, 34, C.out2); R(2756, 872, 52, 24, C.plant); R(2766, 874, 22, 16, C.plantL);
  // the lecture hall: a board on the south wall, rows facing it
  // the board sits east of the doorway, not across it: the gate comes through this wall, and a board
  // painted behind the opening put the player's first step onto the middle of the blackboard
  R(3328, 936, 322, 40, C.out); R(3336, 944, 306, 24, '#2f4a3a'); R(3344, 950, 120, 4, 'rgba(240,240,230,.35)');
  for (let r = 0; r < 4; r++) {
    const ry = 340 + r * 120;
    // two desks a row, not one long one: the corridor from the gate runs between the first and second
    // seat, and a single desk would have drawn it straight over the tabletop
    box(3110, ry + 62, 90, 30, '#c79a66', { top: '#e0b982', bot: '#a67a4a' });
    box(3272, ry + 62, 378, 30, '#c79a66', { top: '#e0b982', bot: '#a67a4a' });
    for (let c = 0; c < 4; c++) chair(3160 + c * 140, ry);
  }
  // the classroom: two desks, four chairs, its own board and cupboard
  R(3800, 300, 300, 26, C.out); R(3806, 306, 288, 14, '#3d5a46');
  box(3780, 470, 170, 56, '#dcbd8c', { top: '#e9cf9f', bot: '#b08a61' });
  box(3970, 470, 170, 56, '#dcbd8c', { top: '#e9cf9f', bot: '#b08a61' });
  chair(3830, 590); chair(3890, 590); chair(4020, 590); chair(4080, 590);
  R(4090, 700, 56, 150, C.out); R(4096, 706, 44, 138, '#a9b3ae'); R(4096, 760, 44, 6, '#8f9694'); R(4134, 762, 6, 14, '#5b5f5e');
  // entrance: a mat, a sign and a step
  R(2688, 556, 24, 148, C.out2); R(2692, 562, 16, 136, '#8a6b4f');
  // the door you actually go in through: the building has had a painted entrance since it was drawn,
  // and no prompt on it, so the university was the one place on the map you could not enter
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'university', name: 'جامعة النور', x: 2700, y: 630 });
  R(2760, 176, 360, 46, C.out); R(2768, 184, 344, 30, '#3d3935'); R(2800, 194, 280, 10, '#e0b64a');

  // the south gate: the paving runs through the opening, so the two ends of the wall read as a gate from
  // the street instead of a hole somebody knocked in it. The opening itself is cut in the wall arrays;
  // this is the threshold a player walks over and the kerb it lands on.
  pave(3152, 936, 176, 216, 83);
  R(3152, 936, 176, 10, C.walk);
  R(3152, 1140, 176, 8, C.line);
  R(3158, 996, 8, 40, C.out2); R(3314, 996, 8, 40, C.out2);
  // the sign on the street side. A painted plate cannot say anything, so the words live in the DOM:
  // the city publishes them here and room-client hangs them on the plate.
  R(3192, 1156, 96, 52, C.out);
  R(3197, 1161, 86, 42, '#e8e3d6');
  R(3202, 1166, 76, 32, '#3d3935');
  R(3210, 1171, 52, 7, '#e0b64a');
  R(3210, 1190, 24, 4, '#8f8a7c');
  R(3244, 1194, 18, 4, '#e0b64a'); R(3248, 1190, 10, 4, '#e0b64a'); R(3251, 1186, 4, 4, '#e0b64a');
  R(3234, 1208, 12, 30, '#5b4a36');
  (window.ART_SIGNS || (window.ART_SIGNS = [])).push({ x: 3240, y: 1182, text: 'من هنا للجنينة والملعب' });

  // the back opening and the corridor that leads to it. The wall arrays already leave a hole at the
  // same x as the south gate, but nothing was drawn in it: the sign on the street promised a garden
  // and the paving handed the player a lecture hall, with the way out invisible in a dark band of wall.
  // The corridor is the width of an aisle between two seats, and it runs from the south paving to the
  // back wall, so a player who walks in on the paving sees the line he came in on carry straight through.
  // The paving is the width of the opening cut in the wall, x 3160 to 3320. It used to be 80 wide with
  // a 36 and a 44 stub of wall painted in the gap either side of it, so the gate the collision leaves
  // open was twice the width of the gate the drawing showed: a player a step off the paving, inside the
  // opening, saw wall in front of him and turned round. The wall is where the wall list says it is.
  pave(3160, 196, 160, 60, 91);
  R(3160, 246, 160, 6, C.walkD);
  // inside the hall the walk stays the aisle it is: the first seat of every row sits at 3160 and the
  // desk runs from 3110, so a 160 strip through the room would paint over the seats. The opening is the
  // full 160, the aisle is 80, and the change happens at the wall where a door belongs.
  pave(3196, 252, 80, 684, 89);
  R(3196, 900, 80, 6, C.walkD);
  R(3154, 228, 6, 44, C.out2); R(3320, 228, 6, 44, C.out2);

  // ---------- the park, north of the university: wide, with a pond and places to sit ----------
  const PX0 = 2700, PY0 = -300, PW = 1480, PH = 500;
  R(PX0, PY0, PW, PH, '#8fbd74');
  ctx.fillStyle = '#7aa862'; for (let i = 0; i < 900; i++) ctx.fillRect(ax(PX0 + rnd() * PW), ay(PY0 + rnd() * PH), 2, 1);
  // a crossing path through the middle and a ring around the pond
  // the crossing paths stop at the edge of the pitch (2860,-250 to 3500,90) instead of running under it:
  // a walkway across a football pitch reads as lines painted on a path
  const walkH = (x, w) => { R(x, -70, w, 90, C.walk); fillPat(x, -70, w, 90, C.walk, C.walkD, 8, 'grid'); R(x, -70, w, 6, C.walkD); R(x, 14, w, 6, C.walkD); };
  walkH(PX0 + 40, 2830 - (PX0 + 40)); walkH(3520, PX0 + PW - 40 - 3520);
  const walkV = (x, w, y, h) => { R(x, y, w, h, C.walk); fillPat(x, y, w, h, C.walk, C.walkD, 8, 'grid'); R(x, y, 6, h, C.walkD); R(x + w - 6, y, 6, h, C.walkD); };
  // the south path is the corridor's own line: it used to start a hundred units east of the back gate,
  // so a player who came out of the building stepped onto grass and had to find the path sideways
  walkV(3280, 90, -300, 44); walkV(3160, 160, 96, 104);
  // the pond
  const pox = 3620, poy = -220;
  R(pox - 8, poy - 8, 296, 236, '#7d8f6a'); R(pox, poy, 280, 220, '#5f8fa6'); R(pox + 8, poy + 8, 264, 204, '#6fa3bb');
  R(pox + 20, poy + 24, 90, 40, 'rgba(240,250,255,.28)'); R(pox + 150, poy + 120, 80, 26, 'rgba(240,250,255,.20)');
  LIVE.push({ k: 'water', x: pox + 8, y: poy + 8, w: 264, h: 204 });
  for (let i = 0; i < 9; i++) R(pox + 30 + i * 26, poy + 176 + (i % 3) * 10, 18, 8, '#5f9a63');
  // benches facing the pond, a drinking fountain, bins and trees
  // the pitch the object layer draws sits at 2860,-250 to 3500,90. Nothing may be drawn inside it, or the
  // park reads as a football pitch painted under the trees instead of a clearing you can play on. The
  // benches, the fountain and every tree moved to the edges of it; the middle is grass and lines
  bench(2960, -296); bench(3120, -296); bench(2900, 176); bench(3050, 176);
  R(3560, 140, 26, 40, '#9aa3a2'); R(3564, 144, 18, 26, '#b9c2c0'); R(3558, 178, 30, 8, '#6f7574');
  R(2760, 60, 34, 52, C.out); R(2766, 66, 22, 40, '#8b9a6b'); R(2760, 56, 34, 10, C.out);
  // the four trees that flank the goal and the far touchline stand a tree's width clear of the white
  // lines, not a hand's width: at the old spacing the canopy hung over the touchline and the rectangle
  // read as a pitch the park was growing through
  // a tree is 180 units of sprite hanging below the point it is planted at, and the park is only 110
  // units of grass deep at its south edge. Four trees were planted at y 120-186, so their lower half
  // stood in the lecture hall and the lobby: a player crossing the building walked through foliage
  // growing out of the floor. Every tree is now planted high enough that the whole sprite stays on
  // the grass, and clear of the pitch and the pond.
  for (const [tx2, ty2] of [[2700, -260], [2700, -80], [3560, -120], [3600, -260], [3990, -80], [3990, -250], [4100, -90]]) { spr(257, 129, 14, 30, tx2, ty2); spr(257, 160, 14, 15, tx2, ty2 + 180); }
  // a low wall along the south edge, so the park reads as a place with an edge
  R(PX0, 196, 3160 - PX0, 12, '#b9b2a5'); R(PX0, 196, 3160 - PX0, 4, '#d6d0c2');
  R(3320, 196, PX0 + PW - 3320, 12, '#b9b2a5'); R(3320, 196, PX0 + PW - 3320, 4, '#d6d0c2');
  // ---------- the public toilet by the park gate ----------
  // A city street cannot do without somewhere to go, and this one stands on the open grass by the park
  // walk where a player already passes. It stands clear of the pond above it and of the two trees either
  // side of it, because a building that grows out of a hedge reads as a shed and not as a building.
  // Two doors, a sign, and a room behind them: the press is the same everywhere, so a player who used the
  // one in the cafe knows what this one is.
  const WCX = 3780, WCY = 88, WCW = 116, WCH = 96;
  R(WCX - 8, WCY - 6, WCW + 16, WCH + 16, C.shade);
  R(WCX, WCY, WCW, WCH, C.out);
  R(WCX + 6, WCY + 6, WCW - 12, WCH - 12, '#dedacd');
  R(WCX + 6, WCY + 6, WCW - 12, 4, '#efece2');
  R(WCX + 18, WCY + 34, 34, 52, '#8d9793'); R(WCX + 64, WCY + 34, 34, 52, '#8d9793');
  R(WCX + 21, WCY + 37, 28, 46, '#a3aeaa'); R(WCX + 67, WCY + 37, 28, 46, '#a3aeaa');
  R(WCX + 44, WCY + 50, 4, 4, '#5b615e'); R(WCX + 70, WCY + 50, 4, 4, '#5b615e');
  R(WCX + 28, WCY + 10, 60, 20, '#2f6f5e');
  R(WCX + 34, WCY + 15, 9, 10, '#eef3f0'); R(WCX + 48, WCY + 15, 9, 10, '#eef3f0'); R(WCX + 62, WCY + 15, 9, 10, '#eef3f0');
  R(WCX + 30, WCY + WCH - 10, WCW - 60, 6, C.walk);
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'wc-public', name: 'دورة المياه العامة', x: WCX + 58, y: WCY + WCH - 4 });
  // the university sign on the path
  R(3560, 120, 190, 70, C.out); R(3568, 128, 174, 54, '#e8e3d6'); R(3580, 140, 150, 8, '#3d3935'); R(3580, 156, 110, 6, '#7d8288');

  // ---------- the hospital, north of the park: waiting room, treatment room, a bed you can use ----------
  const HX = 2700, HY = -900, HW = 1300, HH = 480;
  R(HX - 40, HY - 36, HW + 80, HH + 76, C.shade);
  R(HX, HY, HW, HH, C.out); R(HX + 12, HY + 12, HW - 24, HH - 24, '#eef1ee');
  fillPat(HX + 12, HY + 12, HW - 24, HH - 24, '#f2f5f2', '#e4e9e4', 8, 'grid');
  // a path from the park up to the hospital door
  R(3276, -420, 96, 120, C.walk); fillPat(3276, -420, 96, 120, C.walk, C.walkD, 8, 'grid');
  // reception counter and the waiting row
  box(2820, -700, 320, 56, '#cfd8d6', { top: '#e2e9e7', bot: '#a9b3ae' });
  R(2860, -742, 120, 40, '#3d4548'); R(2866, -736, 108, 26, '#9fd0e0');
  for (let i = 0; i < 5; i++) { chair(2840 + i * 70, -540); ind(68, 34, 16, 16, 2840 + i * 70, -516, 48); }
  for (let i = 0; i < 5; i++) { chair(2840 + i * 70, -620); ind(85, 34, 16, 16, 2840 + i * 70, -596, 48); }
  // treatment room behind a partition
  R(3200, -880, 12, 300, C.capD); R(3200, -520, 12, 88, C.capD);
  R(3320, -820, 240, 120, C.out); R(3328, -812, 224, 104, '#dfe7e8'); R(3336, -804, 208, 88, '#f7fbfb');
  R(3320, -700, 240, 10, C.out2); R(3340, -824, 60, 26, '#cfe3e2');
  R(3600, -820, 120, 90, C.out); R(3608, -812, 104, 74, '#a9b3ae'); R(3608, -770, 104, 6, '#8f9694'); R(3608, -812, 104, 6, '#cfd8d6');
  R(3600, -700, 60, 40, '#e8e3d6'); R(3604, -696, 52, 32, '#d3d9d7');
  // a red cross on the wall and a sign over the door
  R(3300, -880, 40, 12, '#c0503f'); R(3314, -894, 12, 40, '#c0503f');
  R(3230, -430, 190, 34, C.out); R(3238, -424, 174, 20, '#3d3935'); R(3250, -420, 150, 6, '#f7f2e8');
  R(3272, -424, 100, 6, '#e8e3d6');
  // the way in: the gap in the south wall is 3272..3404 and the sign over it is centred on 3325, so the
  // door sits on the path below that sign. The plate above it is the same plate every shop door carries
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'hospital', name: 'مستشفى النور', x: 3324, y: -420, r: 110 });
  // ---------- the pharmacy on the hospital's front walk ----------
  // A hospital you walk into and cannot buy a box of medicine at is half a hospital. It stands on the
  // grass strip in front of the facade, east of the door and clear of the sign over it, so a player on
  // the path from the park walks past it on the way in.
  const PHX = 3520, PHY = -412, PHW = 122, PHH = 96;
  R(PHX - 8, PHY - 8, PHW + 16, PHH + 16, C.shade);
  R(PHX, PHY, PHW, PHH, C.out);
  R(PHX + 6, PHY + 6, PHW - 12, PHH - 12, '#e9efe8');
  R(PHX + 6, PHY + 6, PHW - 12, 4, '#f4f8f3');
  R(PHX + 12, PHY + 30, 40, 44, '#bcd8d0');                       // the glass
  R(PHX + 14, PHY + 32, 36, 40, '#d9ece6');
  R(PHX + 58, PHY + 34, 34, 50, '#8d9793'); R(PHX + 61, PHY + 37, 28, 44, '#a3aeaa');
  R(PHX + 74, PHY + 52, 4, 4, '#5b615e');
  R(PHX + 30, PHY + 8, 62, 18, '#2f6f5e');                         // the green sign
  R(PHX + 52, PHY + 11, 18, 4, '#eef3f0'); R(PHX + 59, PHY + 4, 4, 18, '#eef3f0');
  R(PHX + 26, PHY + PHH - 8, PHW - 52, 6, C.walk);
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'pharm-hosp', name: 'صيدلية المستشفى', x: PHX + 75, y: PHY + PHH - 2 });


  // ---------- the police station, west of the office: a desk, a cell, a notice board ----------
  const SX = -1400, SY2 = -200, SW = 900, SH = 800;
  R(SX - 40, SY2 - 36, SW + 80, SH + 76, C.shade);
  R(SX, SY2, SW, SH, C.out); R(SX + 12, SY2 + 12, SW - 24, SH - 24, '#e8e6df');
  fillPat(SX + 12, SY2 + 12, SW - 24, SH - 24, '#eeece4', '#dfdcd2', 8, 'grid');
  R(-500, 150, 200, 140, C.walk); fillPat(-500, 150, 200, 140, C.walk, C.walkD, 8, 'grid');
  R(-506, 150, 6, 140, C.walkD); R(-306, 150, 6, 140, C.walkD);
  // front desk and the row of chairs
  box(-1310, -60, 330, 58, '#c7b299', { top: '#ded0b8', bot: '#a3907a' });
  R(-1270, -104, 140, 40, '#3d4548'); R(-1264, -98, 128, 26, '#9fd0e0');
  for (let i = 0; i < 4; i++) chair(-1290 + i * 80, 60);
  // the cell: bars, a bench, a bucket
  R(-1400, 300, 12, 260, C.capD); R(-1150, 300, 12, 400, C.capD);
  for (let i = 0; i < 8; i++) R(-1390 + i * 28, 308, 6, 240, '#9aa3a2');
  R(-1400, 300, 260, 12, C.capD); R(-1400, 552, 260, 12, C.capD);
  bench(-1290, 500);
  R(-1400, 380, 44, 44, '#9aa3a2'); R(-1394, 386, 32, 32, '#7d8288');
  // notice board, a water cooler, a locker wall
  R(-1330, -180, 260, 80, C.out); R(-1322, -172, 244, 64, '#c9b89a');
  for (let i = 0; i < 4; i++) { R(-1306 + i * 58, -158, 42, 36, '#f7f2e8'); R(-1302 + i * 58, -154, 34, 4, '#7d8288'); R(-1302 + i * 58, -146, 26, 3, '#b9b2a5'); }
  for (let i = 0; i < 3; i++) { R(-760, 320 + i * 56, 60, 50, C.out); R(-754, 326 + i * 56, 48, 38, '#9aa3a2'); R(-712, 342 + i * 56, 6, 10, '#5b5f5e'); }
  R(-700, 180, 34, 60, '#9aa3a2'); R(-694, 186, 22, 30, '#b9c2c0'); R(-702, 240, 38, 8, '#6f7574');
  // sign over the door
  R(-660, 104, 300, 40, C.out); R(-652, 112, 284, 26, '#3d3935'); R(-630, 120, 240, 8, '#e0b64a');
  R(-504, 156, 20, 128, C.out2);
  // the gap in the east wall is y 150..290, and the walk from the street comes up to it: the door sits in
  // the middle of that gap, so the player who walks up the ramp is standing on the doorstep
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'police', name: 'قسم الشرطة', x: -500, y: 220, r: 110 });

  // ---------- the laundry, south of the police station ----------
  R(-1040, 700, 520, 440, C.shade);
  R(-1000, 720, 440, 380, C.out); R(-988, 732, 416, 356, '#e4ecef');
  fillPat(-988, 732, 416, 356, '#eaf2f4', '#dbe7ea', 8, 'grid');
  R(-760, 640, 140, 96, C.walk); fillPat(-760, 640, 140, 96, C.walk, C.walkD, 8, 'grid');
  R(-766, 640, 6, 96, C.walkD); R(-626, 640, 6, 96, C.walkD);
  // three machines, a counter, a basket and a stool. Each one is also published as a place in the
  // world (ART_WASH below) with an id that does not move: the act button and the wash errand both read
  // that list, so neither of them can point at a machine the picture does not have
  const WASH = [];
  const WASH_AR = ['١', '٢', '٣'];
  for (let i = 0; i < 3; i++) {
    const mx = -940, my = 780 + i * 100;
    R(mx - 6, my - 6, 92, 92, C.out); R(mx, my, 80, 80, '#dfe7e8'); R(mx + 6, my + 6, 68, 68, '#cfd8d6');
    R(mx + 18, my + 18, 44, 44, '#9fb8bd'); R(mx + 24, my + 24, 32, 32, '#7d9aa0');
    LIVE.push({ k: 'drum', x: mx + 20, y: my + 20, w: 40, h: 40 });
    R(mx + 6, my + 6, 68, 12, '#b9c2c0'); R(mx + 56, my + 10, 12, 4, '#5b5f5e');
    // the number the button shows for this machine is its position in the column, published with the
    // place below: a digit painted into 13 art pixels is a smudge, so the art stays clean and the name
    // travels with the target instead
    WASH.push({ id: 'wash-' + (i + 1), name: 'الغسالة ' + WASH_AR[i], x: mx, y: my, w: 80, h: 80 });
  }
  box(-760, 760, 160, 56, '#cfd8d6', { top: '#e2e9e7', bot: '#a9b3ae' });
  R(-720, 742, 80, 20, '#3d4548');
  R(-700, 900, 46, 40, '#c7b299'); R(-694, 906, 34, 28, '#e8e3d6');
  chair(-620, 940);
  R(-620, 800, 26, 40, '#9aa3a2');
  R(-800, 700, 200, 34, C.out); R(-792, 706, 184, 20, '#3d3935'); R(-780, 712, 120, 6, '#9fd0e0');

  // ---------- the bank, on the open field north of the office: a front of four columns and a glazed
  // door, a path down to the yard, and three rooms behind it ----------
  const BX = 1700, BY = -800, BW = 560, BH = 420;
  R(BX - 40, BY - 36, BW + 80, BH + 76, C.shade);
  R(BX, BY, BW, BH, C.out); R(BX + 12, BY + 12, BW - 24, BH - 24, '#ece9df');
  fillPat(BX + 12, BY + 12, BW - 24, BH - 24, '#f0ede3', '#e2ded1', 8, 'grid');
  // the path from the yard up to the door, kerbed on both sides like the other walks
  R(1930, -380, 100, 280, C.walk); fillPat(1930, -380, 100, 280, C.walk, C.walkD, 8, 'grid');
  R(1924, -380, 6, 280, C.walkD); R(2030, -380, 6, 280, C.walkD);
  // the front: a step, four columns with a light edge, a glazed entrance, a sign over the door
  R(1896, -392, 168, 14, '#bdb6a3');
  for (let i = 0; i < 4; i++) {
    const cx0 = 1720 + i * 140;
    R(cx0, -770, 24, 340, '#c4bda9'); R(cx0, -770, 24, 8, '#ded8c8'); R(cx0, -770, 6, 340, '#a29b88');
  }
  R(1930, -424, 100, 44, '#3d4548'); R(1936, -418, 88, 26, '#9fd0e0');
  R(1830, -472, 300, 40, C.out); R(1838, -466, 284, 26, '#3d3935'); R(1860, -460, 240, 8, '#e0b64a');
  for (const wx of [1750, 2100]) { R(wx, -700, 90, 70, C.out); R(wx + 6, -694, 78, 58, C.glass); R(wx + 6, -694, 78, 3, 'rgba(255,255,255,.5)'); R(wx + 42, -694, 3, 58, C.out); }
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'bank', name: 'بنك النور', x: 1980, y: -380, r: 110 });

  // one source of truth for walls: the art draws these and the room collision reads the same numbers
  const AW = {
    h: [[560, 893, 1005], [560, 1145, 1355], [560, 1495, 1780], [560, 1920, 2404],
        [680, 16, 150], [680, 440, 680], [680, 860, 1120], [680, 1260, 1400],
        [680, 1560, 1650], [680, 1790, 1875], [680, 2015, 2120], [680, 2260, 2404]],
    v: [[1250, 16, 560], [460, 680, 880], [1100, 680, 1100], [1330, 680, 1100],
        [1592, 16, 560], [1592, 680, 1100], [1830, 680, 1100], [2092, 680, 1100]],
    glass: [[893, 16, 544]],
    frame: [[0, 0, 1090, 32], [1210, 0, 1210, 32], [2420, 0, 36, 1100], [-36, 0, 36, 1100], [-36, 1100, 186, 36], [300, 1100, 2120, 36]],
  };
  AW.h.push(...MKT_H); AW.v.push(...MKT_V);
  AW.h.push(...RQ_H); AW.v.push(...RQ_V); AW.frame.push(...RQ_F);
  const UNI = {
    // the university's two long walls are cut by one gate each, on the line the player already walks
    // north on: the south gate at x 3160-3320 opens the façade he was standing in front of, and the
    // north gate at the same x lets the walk carry on into the park, where the pitch is. Without the
    // pair the campus was a walled block with one door on its far west side, and the pitch behind it
    // was a 4000-unit unmarked detour: the playtester hit this wall at y≈1000 and turned back.
    h: [[240, 2700, 3160], [240, 3320, 4180], [1000, 2700, 3160], [1000, 3320, 4180],
        [-900, 2700, 4000], [-420, 2700, 3272], [-420, 3404, 4000],
        [-200, -1400, -500], [600, -1400, -500], [300, -1400, -1160], [552, -1400, -1160],
        [720, -1000, -806], [720, -674, -560], [1100, -1000, -560],
        // the bank on the north field: a south wall with its own doorway in it, and three sides
        [-380, 1700, 1930], [-380, 2030, 2260], [-800, 1700, 2260]],
    v: [[2700, 240, 556], [2700, 704, 1000], [4180, 240, 1000], [3060, 240, 520], [3060, 740, 1000], [3700, 240, 560], [3700, 780, 1000],
        [2700, -900, -420], [4000, -900, -420], [3200, -900, -580], [3200, -520, -420],
        [-1400, -200, 600], [-500, -200, 150], [-500, 290, 600], [-1150, 300, 420], [-1150, 500, 600],
        [-1000, 720, 1100], [-560, 720, 1100],
        [1700, -800, -380], [2260, -800, -380]],
  };
  // the far row is solid along its front line and nowhere else: a wall you can walk through is the same
  // lie as a door that will not open, and it is the worse half, because the player ends up standing
  // behind the street on a floor that was never meant to be a room. One band, the whole row, gaps
  // between the fronts included, so nobody slips between two shops into the back
  // the gap between the fourth and fifth front is the crossing's own way through to the office side, and
  // it has to stay open: the row was drawn leaving 120..350 clear for it. Walling the whole row cut the
  // office off from the street, which is the same crime in the other direction - a street you cannot leave
  const FAR_GAP = [FAR_ROW[4][0] + FAR_ROW[4][1], FAR_ROW[5][0]];
  AW.h.push([1326, FAR_ROW[0][0] - 6, FAR_GAP[0] + 6]);
  AW.h.push([1326, FAR_GAP[1] - 6, FAR_ROW[FAR_ROW.length - 1][0] + FAR_ROW[FAR_ROW.length - 1][1] + 6]);
  AW.h.push(...UNI.h); AW.v.push(...UNI.v);
  for (const [y, x1, x2] of UNI.h) H(y, x1, x2);
  for (const [x, y1, y2] of UNI.v) V(x, y1, y2);
  // ---------- the edge of the world ----------
  // The map used to end where the art ended and nothing was drawn there: the player walked onto open
  // grass and hit an invisible line. The margin exists for the railway, so its far side needs an edge
  // that reads from the middle of the field: the last 120 units on every side are a hedge, with a fence
  // along its inner face and a post every 240, and the walk bounds stop a player a step short of the rail
  // rather than at a bare number. The bounds are published, not repeated: the art and the clamp are the
  // same numbers, the way the walls are.
  // The hedge, the fence and the posts along the edge of the world used to be drawn here. They are drawn
  // by the region chunks now (groundScene below), because the edge of the world is out past them: this
  // canvas is the town and its four districts, and the edge is four regions away.

  // one warm key light over the middle of the world and a cool ambient that takes the edges,
  // so the frame is not one flat value from corner to corner
  try {
    const g = ctx.createRadialGradient(Math.round(cv.width * 0.42), Math.round(cv.height * 0.36), 0,
      Math.round(cv.width * 0.42), Math.round(cv.height * 0.36), Math.max(cv.width, cv.height) * 0.78);
    g.addColorStop(0, 'rgba(255,206,140,.13)');
    g.addColorStop(0.45, 'rgba(255,206,140,.05)');
    g.addColorStop(0.72, 'rgba(40,44,80,.05)');
    g.addColorStop(1, 'rgba(30,36,72,.17)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
  } catch (e) {}
  window.ART_LIVE = LIVE; window.ART_EXT = EXT; window.ART_PX = PX; window.ART_WASH = WASH;
  window.ART_WALLS = AW; window.ART_PROPS = DRAWN;
  window.ART_SEATS = SEATS;
  // a threshold on the floor at the office's own doorway, so the way out is drawn and not just permitted
  R(150, 664, 290, 34, '#b9ac92'); R(154, 668, 282, 26, '#d6c9ae'); R(154, 680, 282, 3, '#a2957c');
  for (const [y, x1, x2] of AW.h) H(y, x1, x2);
  for (const [x, y1, y2] of AW.v) V(x, y1, y2);
  // bathroom 1 doorway
  R(1120, 676, 140, 20, C.capL); R(1120, 696, 140, 6, C.capD);
  R(1126, 700, 10, 44, C.out2); R(1250, 700, 10, 44, C.out2);
  R(893 - 7, 16, 14, 544, 'rgba(180,214,226,.75)'); R(893 - 9, 16, 4, 544, C.out); R(893 + 7, 16, 4, 544, C.out);
  for (let y = 90; y < 560; y += 100) R(893 - 11, y, 22, 6, '#7da1b0');

  // ---------- outer frame ----------
  const F = 36;
  R(-F, -F, BUILD.w + 2 * F, F, C.capL); R(-F, -F, BUILD.w + 2 * F, 10, '#f1e4c6');
  R(0, 0, BUILD.w, 32, C.face); R(0, 26, BUILD.w, 6, C.faceD); R(0, 32, BUILD.w, 10, C.shade);
  for (let x = 0; x < BUILD.w; x += 120) R(x, 6, 4, 20, 'rgba(0,0,0,.08)');
  R(-F, 0, F, BUILD.h + F, C.cap); R(-F, 0, 10, BUILD.h + F, C.capL); R(0, 32, 14, BUILD.h - 32, C.shade);
  R(BUILD.w, -F, F, BUILD.h + 2 * F + 30, C.cap); R(BUILD.w + 26, -F, 10, BUILD.h + 2 * F + 30, C.faceD); R(BUILD.w - 14, 32, 14, BUILD.h - 32, C.shade);
  R(-F, BUILD.h, 150 + F, F, C.capL); R(300, BUILD.h, BUILD.w - 300 + F, F, C.capL);
  R(-F, BUILD.h + F, 150 + F, 30, C.face); R(300, BUILD.h + F, BUILD.w - 300 + F, 30, C.face); R(-F, BUILD.h + F + 24, BUILD.w + 2 * F, 6, C.faceD);
  R(-F, BUILD.h - 8, 150 + F, 8, C.shade); R(300, BUILD.h - 8, BUILD.w - 300, 8, C.shade);
  [[-F, -F], [BUILD.w - 6, -F], [-F, BUILD.h - 6], [BUILD.w - 6, BUILD.h - 6]].forEach(([x, y]) => {
    R(x, y, F + 6, F + 6, C.out); R(x + U, y + U, F - 6, F - 6, C.cap); R(x + 8, y + 8, 18, 18, C.capL);
  });
  [[150, BUILD.h - 6], [300 - 40, BUILD.h - 6]].forEach(([x, y]) => { R(x, y, 40, F + 6, C.out); R(x + U, y + U, 28, F - 6, C.cap); });
  R(150, BUILD.h - 6, 150, 8, '#7a5c43');
  // entrance sign over the door
  R(158, BUILD.h - 34, 134, 22, C.out); R(164, BUILD.h - 28, 122, 10, '#3d3935'); R(176, BUILD.h - 25, 98, 4, C.yellow);
  // the front door has to read as a door before anyone reads a sign: an opening you can see the street through,
  // a dark frame around it, and daylight lying on the floor inside it
  const DX0 = 186, DX1 = 300, DY = BUILD.h;
  // clear the old door posts out of the gap first, so what you see matches what you can walk through
  R(DX0, DY - 16, DX1 - DX0, 56, C.walk);                  // the street shows through the opening
  fillPat(DX0, DY - 16, DX1 - DX0, 56, C.walk, C.walkD, 8, 'grid');
  R(DX0 - 16, DY - 14, 16, 54, '#6b4a30'); R(DX1, DY - 14, 16, 54, '#6b4a30');   // the frame
  R(DX0 - 16, DY - 14, 16, 6, '#8a6340'); R(DX1, DY - 14, 16, 6, '#8a6340');
  R(DX0 - 24, DY - 22, DX1 - DX0 + 48, 10, '#5a3f2a');     // a lintel over the opening
  R(DX0, DY - 8, DX1 - DX0, 10, '#e6d6b6');                // the threshold
  R(DX0 + 4, DY - 6, DX1 - DX0 - 8, 6, '#fff3d8');
  // daylight on the floor inside, so the eye is pulled to the opening from across the room
  R(DX0 - 26, DY - 104, DX1 - DX0 + 52, 96, 'rgba(255,240,200,.10)');
  R(DX0 - 10, DY - 92, DX1 - DX0 + 20, 84, 'rgba(255,240,200,.14)');
  R(DX0 + 2, DY - 80, DX1 - DX0 - 4, 72, 'rgba(255,244,214,.20)');
  // an awning over the doorway, with the shade it throws on the wall under it
  R(DX0 - 34, DY - 62, DX1 - DX0 + 68, 8, 'rgba(30,36,54,.24)');
  R(DX0 - 34, DY - 76, DX1 - DX0 + 68, 16, '#a35f4d');
  R(DX0 - 34, DY - 76, DX1 - DX0 + 68, 5, '#bd7a66');
  for (let i = 0; i < 7; i++) R(DX0 - 30 + i * 26, DY - 71, 13, 11, 'rgba(255,255,255,.14)');
  R(DX0 - 34, DY - 60, DX1 - DX0 + 68, 3, '#7e4636');
  // a mat, so the last step is a floor you recognise
  R(DX0 + 14, DY - 74, DX1 - DX0 - 28, 58, '#7d4a33');
  R(DX0 + 20, DY - 68, DX1 - DX0 - 40, 46, '#a4694a');
  for (let yy = DY - 66; yy < DY - 24; yy += 10) R(DX0 + 22, yy, DX1 - DX0 - 44, 5, '#b87a56');
  // service door at the back, cut through the frame into the yard
  R(1082, -F, 136, F + 8, '#6b4a33'); R(1090, -F + 6, 120, F - 4, '#7c5a43');
  R(1090, -F + 6, 120, 6, '#8f6a4f'); R(1196, -20, 8, 8, C.metalL); R(1074, -10, 152, 10, '#c8c2b4');
  R(1082, -F, 136, 4, '#8f6a4f');

  // ---------- a second street: north from the main road, between the line and the university ----------
  const RX0 = 2540, RW = 172, RY0 = 214, RY1 = 1194;
  R(RX0 - 14, RY0, 14, RY1 - RY0, C.walk); R(RX0 + RW, RY0, 14, RY1 - RY0, C.walk);
  R(RX0, RY0, RW, RY1 - RY0, C.road);
  R(RX0 - 14, RY0, 14, RY1 - RY0, C.walkD); R(RX0 + RW, RY0, 14, RY1 - RY0, C.walkD);
  for (let y = RY0 + 26; y < RY1 - 20; y += 64) R(RX0 + RW / 2 - 5, y, 10, 32, C.line);
  R(RX0, RY0, RW, 8, '#9aa0a6'); R(RX0, RY1 - 8, RW, 8, '#9aa0a6');
  // a zebra at each end, and the corner where it meets the main road
  for (let i = 0; i < 5; i++) {
    R(RX0 + 14 + i * 32, RY0 + 16, 18, 52, 'rgba(64,54,44,.13)'); R(RX0 + 14 + i * 32, RY0 + 14, 18, 52, '#e3dcc9'); R(RX0 + 14 + i * 32, RY0 + 14, 18, 2, '#f3eddf');
    R(RX0 + 14 + i * 32, RY1 - 72, 18, 52, 'rgba(64,54,44,.13)'); R(RX0 + 14 + i * 32, RY1 - 74, 18, 52, '#e3dcc9'); R(RX0 + 14 + i * 32, RY1 - 74, 18, 2, '#f3eddf');
  }
  // two cars parked along it, and a bin on each kerb
  spr(red[0], red[1], red[2], red[3], RX0 + 30, RY0 + 150);
  spr(taxi[0], taxi[1], taxi[2], taxi[3], RX0 + 30, RY0 + 430);
  R(RX0 + RW + 18, RY0 + 240, 26, 40, '#9aa3a2'); R(RX0 + RW + 22, RY0 + 246, 18, 26, '#b9c2c0');
  R(RX0 - 40, RY0 + 620, 26, 40, '#9aa3a2'); R(RX0 - 36, RY0 + 626, 18, 26, '#b9c2c0');

  // ---------- the airport, on the far side of the street east of the shop ----------
  const APX = 3300, APY = 1620, APW = 1080, APH = 310;
  // apron with a plane standing on it, west of the terminal
  R(3000, APY + 10, 300, APH - 20, '#c9ced2'); fillPat(3000, APY + 10, 300, APH - 20, '#c9ced2', '#bcc2c6', 24, 'grid');
  R(3040, APY + 90, 200, 34, '#eef2f4'); R(3040, APY + 90, 200, 7, '#d3dade');
  R(3040, APY + 124, 170, 8, '#d3dade');
  R(3210, APY + 60, 44, 40, '#eef2f4'); R(3224, APY + 34, 18, 28, '#c0503f');
  R(3080, APY + 96, 54, 18, '#b6bcb8'); R(3080, APY + 128, 54, 12, '#b6bcb8');
  for (let i = 0; i < 5; i++) R(3052 + i * 34, APY + 100, 14, 8, '#9fd0e0');
  for (let i = 0; i < 3; i++) R(3060 + i * 70, APY + 200, 44, 5, '#e0b64a');
  // the terminal: glass front, sign over the door, control tower at the east end
  R(APX - 12, APY - 12, APW + 24, APH + 24, C.shade);
  R(APX, APY, APW, APH, C.out); R(APX + 10, APY + 10, APW - 20, APH - 20, '#d7dde0');
  for (let i = 0; i < 11; i++) winRect(ctx, ax, ay, APX + 34 + i * 92, APY + 16, 68, 42);
  R(APX + 10, APY + 62, APW - 20, 8, '#b6bcb8');
  R(APX + 380, APY - 40, 320, 38, C.out); R(APX + 388, APY - 32, 304, 24, '#2f4a3a');
  R(APX + 406, APY - 26, 190, 5, '#f2e7cf'); R(APX + 406, APY - 17, 130, 4, '#e0b64a');
  LIVE.push({ k: 'screen', x: APX + 388, y: APY - 32, w: 304, h: 24 });
  R(APX + 500, APY + 6, 108, 56, C.out); R(APX + 506, APY + 12, 48, 44, '#9fd0e0'); R(APX + 558, APY + 12, 44, 44, '#9fd0e0');
  R(APX + 500, APY + 58, 108, 8, '#b6bcb8');
  R(APX + 940, APY - 130, 96, 150, C.out); R(APX + 948, APY - 122, 80, 134, '#cfd6d9');
  R(APX + 930, APY - 176, 116, 52, C.out); R(APX + 938, APY - 168, 100, 36, '#9fd0e0');
  R(APX + 938, APY - 168, 100, 8, '#cfd6d9');
  R(APX + 40, APY + 90, 300, 8, '#c2c8cb');
  for (let i = 0; i < 9; i++) R(APX + 60 + i * 32, APY + 118, 20, 34, '#b6bcb8');
  if (window.ART_DOORS) window.ART_DOORS.push({ id: 'airport', name: 'مطار النور', x: APX + 554, y: APY + 12 });

  // ---------- more furniture, so every room has something to sit on, open or lean against ----------
  // university lobby: a waiting corner, a water cooler and plants
  box(2856, 838, 190, 46, '#dcbd8c', { top: '#e9cf9f', bot: '#b08a61' });
  chair(2880, 800); chair(2950, 800); chair(3010, 800);
  chair(2880, 930, C.green, C.greenD, C.greenL); chair(2950, 930, C.green, C.greenD, C.greenL);
  box(2986, 300, 52, 84, '#cfd8d6', { top: '#e2e9e7', bot: '#a9b3ae' });
  R(2996, 312, 32, 30, '#9fd0e0'); R(2996, 350, 32, 22, '#8fb8c8');
  plant(2734, 620); plant(3024, 968); plant(2734, 980);
  // hospital waiting room: another row, a side table and plants
  for (let i = 0; i < 4; i++) chair(2860 + i * 70, -470);
  box(2900, -500, 180, 42, '#cfd8d6', { top: '#e2e9e7', bot: '#a9b3ae' });
  box(2740, -820, 66, 58, '#b9c2c0', { top: '#cfd8d6', bot: '#8f9694' });
  R(2748, -812, 50, 26, '#3d4548'); R(2754, -806, 38, 14, '#9fd0e0');
  plant(2740, -470); plant(3140, -450);
  // laundry: somewhere to wait, and a table to fold on
  bench(-800, 1040); box(-880, 1090, 200, 46, '#cfd8d6', { top: '#e2e9e7', bot: '#a9b3ae' });
  plant(-600, 760); plant(-980, 700);
  // the park: two more benches along the crossing path, a bin each side
  bench(3760, -20); bench(3560, -20);
  R(3760, 20, 34, 52, C.out); R(3766, 26, 22, 40, '#8b9a6b'); R(3760, 16, 34, 10, C.out);
  R(3600, 20, 34, 52, C.out); R(3606, 26, 22, 40, '#8b9a6b'); R(3600, 16, 34, 10, C.out);
  // a few chairs on the street outside the office, where people wait for a car
  chair(1120, 1290, C.green, C.greenD, C.greenL); chair(1180, 1290, C.green, C.greenD, C.greenL);
  plant(1080, 1270); plant(1220, 1270);

  // ---------- the metro is not drawn here any more ----------
  // This file used to draw its own line: a viaduct at x 2456..2512 the height of the map, pillars every
  // 240, three platforms and window.ART_STATIONS. Once the ring runs round the city instead of through
  // it, that is a dead track with three platforms and no train standing in the middle of the street -
  // the same thing that made Amr reject the route. The railway has one owner now: vehicles.js draws the
  // ring, the platforms and the five stations, and publishes ART_STATIONS itself.

  // rug helper must be defined before use at the top; declared below as a function for clarity
  function rug(x, y, w, h, a, b, c) {
    R(x, y, w, h, b); R(x + 6, y + 6, w - 12, h - 12, a);
    R(x + 12, y + 12, w - 24, h - 24, b); R(x + 18, y + 18, w - 36, h - 36, a);
    R(x + 12, y + 12, w - 24, 6, c);
  }
  function winRect(ctx2, ax2, ay2, x, y, w, h) {
    const X = ax2(x), Y = ay2(y), W = ax2(x + w) - X, Hh = ay2(y + h) - Y;
    ctx2.fillStyle = C.out; ctx2.fillRect(X, Y, W, Hh);
    ctx2.fillStyle = C.glass; ctx2.fillRect(X + 1, Y + 1, W - 2, Hh - 2);
    ctx2.fillStyle = 'rgba(255,255,255,.55)'; ctx2.fillRect(X + 2, Y + 2, Math.max(1, W / 2 - 3), 2);
    ctx2.fillStyle = C.out; ctx2.fillRect(X + ((W / 2) | 0), Y + 1, 1, Hh - 2);
  }
}

// ---------- interior scenes: a room the player walks around inside, drawn in the same engine ----------
// A room is data: its rect, its doors, the furniture in it. One renderer draws all of them and returns the
// collision boxes and door positions it actually drew, so the physics and the art can never drift apart.
function buildRoomScene(spec) {
  // the frame around the room has to hold a whole person: someone standing against the north wall is
  // 96px of sprite plus his name above the wall line, and a 44px pad cut their head off
  const PAD = 130;
  const x0 = spec.x - PAD, y0 = spec.y - PAD, W = spec.w + PAD * 2, H = spec.h + PAD * 2;
  const cv = document.createElement('canvas');
  cv.width = Math.round(W / PX); cv.height = Math.round(H / PX); cv.className = 'plan rplan';
  cv.style.cssText = `position:absolute;left:${x0}px;top:${y0}px;width:${cv.width * PX}px;height:${cv.height * PX}px;image-rendering:pixelated`;
  const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const AX = (x) => Math.round((x - x0) / PX), AY = (y) => Math.round((y - y0) / PX);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; const X = AX(x), Y = AY(y); ctx.fillRect(X, Y, Math.max(1, AX(x + w) - X), Math.max(1, AY(y + h) - Y)); };
  // floor: the office palette, laid as real tiles with grout instead of a raw checkerboard
  const T = 48;
  const floorC = spec.floor || C.tile, floorD = spec.floor2 || C.tileD;
  // the frame around a small room is that room's own floor in shadow, never a black void: at phone
  // size a room this small cannot fill the frame without a 3x zoom, and a room in black reads as broken
  const dimHex = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    return 'rgb(' + Math.round(((n >> 16) & 255) * f) + ',' + Math.round(((n >> 8) & 255) * f) + ',' + Math.round((n & 255) * f) + ')';
  };
  R(x0, y0, W, H, dimHex(floorC, 0.34));
  R(spec.x - 12, spec.y - 12, spec.w + 24, spec.h + 24, dimHex(floorC, 0.55));
  R(spec.x, spec.y, spec.w, spec.h, floorC);
  for (let xx = spec.x; xx < spec.x + spec.w; xx += T) for (let yy = spec.y; yy < spec.y + spec.h; yy += T) {
    if ((((xx - spec.x) / T) + ((yy - spec.y) / T)) % 2 !== 0) continue;
    R(xx, yy, Math.min(T, spec.x + spec.w - xx), Math.min(T, spec.y + spec.h - yy), floorD);
  }
  for (let xx = spec.x + T; xx < spec.x + spec.w; xx += T) R(xx - 1, spec.y, 2, spec.h, 'rgba(120,100,70,.10)');
  for (let yy = spec.y + T; yy < spec.y + spec.h; yy += T) R(spec.x, yy - 1, spec.w, 2, 'rgba(120,100,70,.10)');
  const wl = spec.wall || 26;
  const doors = spec.doors || [{ side: 's', at: 0.5 }];
  // where each door actually is, in the same order the room data lists them
  const gaps = doors.map((d) => {
    const gw = d.w || 150;
    const horiz = d.side === 'n' || d.side === 's';
    const span = horiz ? spec.w : spec.h;
    const base = horiz ? spec.x : spec.y;
    const mid = base + (d.at == null ? 0.5 : d.at) * span;
    const a = mid - gw / 2, b = mid + gw / 2;
    const cx = horiz ? mid : (d.side === 'w' ? spec.x - wl : spec.x + spec.w);
    const cy = horiz ? (d.side === 'n' ? spec.y - wl : spec.y + spec.h) : mid;
    return { side: d.side, a: a, b: b, cx: cx, cy: cy };
  });
  const block = (x, y, w, h) => { R(x, y, w, h, C.out); R(x + 3, y + 3, w - 6, h - 6, spec.wallC || C.cap); R(x + 3, y + 3, w - 6, 7, spec.wallL || C.capL); };
  const walls = [];
  const sides = {
    n: { a0: spec.x - wl, a1: spec.x + spec.w + wl, rect: (a, b) => [a, spec.y - wl, b - a, wl] },
    s: { a0: spec.x - wl, a1: spec.x + spec.w + wl, rect: (a, b) => [a, spec.y + spec.h, b - a, wl] },
    w: { a0: spec.y, a1: spec.y + spec.h, rect: (a, b) => [spec.x - wl, a, wl, b - a] },
    e: { a0: spec.y, a1: spec.y + spec.h, rect: (a, b) => [spec.x + spec.w, a, wl, b - a] },
  };
  for (const key of ['n', 's', 'w', 'e']) {
    const S = sides[key];
    const gs = gaps.filter((g) => g.side === key).sort((p, q) => p.a - q.a);
    let cur = S.a0;
    for (const g of gs) {
      if (g.a > cur) { const r = S.rect(cur, g.a); block(r[0], r[1], r[2], r[3]); walls.push(r); }
      if (key === 'n') R(g.a, spec.y - wl, g.b - g.a, wl, floorC);
      if (key === 's') R(g.a, spec.y + spec.h, g.b - g.a, wl, floorC);
      if (key === 'w') R(spec.x - wl, g.a, wl, g.b - g.a, floorC);
      if (key === 'e') R(spec.x + spec.w, g.a, wl, g.b - g.a, floorC);
      cur = Math.max(cur, g.b);
    }
    if (cur < S.a1) { const r = S.rect(cur, S.a1); block(r[0], r[1], r[2], r[3]); walls.push(r); }
  }
  const box3 = (x, y, w, h, base, top, edge) => { R(x, y, w, h, edge); R(x + 2, y + 2, w - 4, h - 4, base); R(x + 2, y + 2, w - 4, Math.max(3, h * 0.22), top); };
  // furniture in a room is a thing you walk around, not paint you walk through: a counter across the
  // floor is what makes a shop feel like a shop. Rugs stay flat; everything with a body collides.
  for (const f of (spec.furn || [])) {
    if (f.kind === 'rug') continue;
    const inset = 5;
    if (f.w - inset * 2 > 10 && f.h - inset * 2 > 10) walls.push([f.x + inset, f.y + inset, f.w - inset * 2, f.h - inset * 2]);
  }
  for (const f of (spec.furn || [])) {
    const k = f.kind;
    if (k === 'rug') { R(f.x, f.y, f.w, f.h, '#d8c9ae'); R(f.x + 6, f.y + 6, f.w - 12, f.h - 12, '#e6d9c0'); }
    else if (k === 'counter') { box3(f.x, f.y, f.w, f.h, C.deskD, C.deskT, C.out); R(f.x + 8, f.y + f.h * 0.5, f.w - 16, 3, C.deskW); R(f.x + 10, f.y + 8, 26, 14, C.metal); }
    else if (k === 'shelf') {
      box3(f.x, f.y, f.w, f.h, C.wood, C.woodL, C.out);
      for (let i = 1; i <= 3; i++) { const yy = f.y + (f.h / 4) * i; R(f.x + 4, yy, f.w - 8, 3, C.out2); }
      if (f.style === 'books') {
        // spines, not boxes: every book stands up at its own height and colour, so a bookshop shelf
        // reads as books from across the room instead of as six coloured cartons
        const pal = ['#8f3f33', '#3f5b74', '#5f6f42', '#a8843a', '#7a4a63', '#4a6b63', '#8a6a3f', '#3f4a63'];
        const n = Math.max(6, Math.round((f.w - 12) / 9));
        const bw = (f.w - 12) / n;
        for (let row = 0; row < 3; row++) {
          const baseY = f.y + (f.h / 4) * (row + 1) - 3;
          for (let i = 0; i < n; i++) {
            const hh = Math.round((f.h / 4) * (0.54 + ((i * 7 + row * 3) % 5) * 0.08));
            const c = pal[(i * 3 + row * 5) % pal.length];
            R(f.x + 6 + i * bw + 1, baseY - hh, bw - 2, hh, c);
            R(f.x + 6 + i * bw + 1, baseY - hh, bw - 2, 2, 'rgba(255,255,255,.22)');
            R(f.x + 6 + i * bw + 1, baseY - Math.round(hh * 0.35), bw - 2, 1, 'rgba(255,255,255,.28)');
          }
        }
      } else {
        for (let i = 0; i < 6; i++) { const cx = f.x + 8 + (i % 3) * ((f.w - 16) / 3), cy = f.y + 6 + Math.floor(i / 3) * (f.h / 2); R(cx, cy + 6, (f.w - 24) / 3, 12, ['#c0503f', '#6f8fa6', '#8b9a6b', '#e0b64a', '#bf7a58', '#9aa3a2'][i]); }
      }
    }
    else if (k === 'glass') {
      // a display case: dark plinth, glass top, two rows of handsets under the glass, and the glass
      // itself as a rail plus two reflections so it reads as glass and not as a black box
      box3(f.x, f.y, f.w, f.h, '#3b3a3f', '#55535a', C.out);
      R(f.x + 6, f.y + 6, f.w - 12, f.h - 14, '#20202a');
      for (let row = 0; row < 2; row++) {
        const yy = f.y + 12 + row * ((f.h - 24) / 2);
        const n = Math.max(3, Math.round((f.w - 20) / 26));
        for (let i = 0; i < n; i++) {
          const xx = f.x + 10 + i * ((f.w - 20) / n);
          R(xx, yy + 3, 18, 22, '#0f0f14');
          R(xx + 2, yy + 5, 14, 15, ['#7fb4d8', '#e6d6a8', '#a8d8b0', '#d8a8a8'][(i + row) % 4]);
          R(xx + 2, yy + 21, 14, 2, '#2a2a32');
        }
      }
      R(f.x + 4, f.y + 4, f.w - 8, 3, 'rgba(220,235,245,.55)');
      R(f.x + 10, f.y + 10, Math.round(f.w * 0.34), f.h - 20, 'rgba(220,235,245,.13)');
      R(f.x + Math.round(f.w * 0.62), f.y + 10, Math.round(f.w * 0.18), f.h - 20, 'rgba(220,235,245,.09)');
    }
    else if (k === 'bench') {
      // a repair bench: worktop, a green mat, a phone open on it, a soldering iron on its stand,
      // a parts tray, and the lamp arm coming over the top
      box3(f.x, f.y, f.w, f.h, C.deskD, C.deskT, C.out);
      R(f.x + 8, f.y + 10, Math.round(f.w * 0.46), f.h - 22, '#3f5f4a');
      R(f.x + 8, f.y + 10, Math.round(f.w * 0.46), 3, 'rgba(255,255,255,.16)');
      R(f.x + 12, f.y + 18, 22, 14, '#2a2a30');
      R(f.x + 14, f.y + 20, 18, 10, '#8fc0e0');
      const tx = f.x + Math.round(f.w * 0.58);
      R(tx, f.y + 12, 20, 12, '#c8c8d0'); R(tx + 4, f.y + 24, 4, 10, '#8a8a94'); R(tx, f.y + 34, 20, 4, '#5a5a64');
      R(f.x + f.w - 28, f.y + f.h - 30, 18, 18, '#b9a06a'); R(f.x + f.w - 25, f.y + f.h - 27, 12, 12, '#7a6a44');
      R(f.x + f.w - 32, f.y - 26, 4, 26, '#4a4a52');
      R(f.x + f.w - 32, f.y - 26, 26, 4, '#4a4a52');
      R(f.x + f.w - 12, f.y - 24, 12, 8, '#f0e0a0');
    }
    else if (k === 'stack') {
      // a pile of books on the floor, each one offset, the spines out
      const pal = ['#8f3f33', '#3f5b74', '#5f6f42', '#a8843a', '#7a4a63', '#4a6b63'];
      const n = 5;
      const bh = Math.max(7, Math.round(f.h / (n + 2)));
      for (let i = 0; i < n; i++) {
        const w2 = f.w - 10 - ((i * 5) % 14);
        const xx = f.x + 5 + ((i * 7) % 10);
        const yy = f.y + f.h - bh * (i + 1);
        R(xx, yy, w2, bh - 1, pal[i % pal.length]);
        R(xx, yy, w2, 2, 'rgba(255,255,255,.22)');
        R(xx + w2 - 4, yy + 2, 3, bh - 4, 'rgba(255,255,255,.35)');
      }
    }
    else if (k === 'peg') {
      // a pegboard of cases and screens: a wooden frame, a card board behind, cards hanging in a grid
      box3(f.x, f.y, f.w, f.h, '#6b5340', '#7d6349', C.out);
      R(f.x + 6, f.y + 6, f.w - 12, f.h - 12, '#c9b89a');
      const cols = 3, rows = 3;
      for (let r2 = 0; r2 < rows; r2++) for (let c2 = 0; c2 < cols; c2++) {
        const cw = (f.w - 24) / cols, ch = (f.h - 24) / rows;
        const xx = f.x + 12 + c2 * cw, yy = f.y + 12 + r2 * ch;
        const ix = (r2 * cols + c2) % 9;
        R(xx, yy, cw - 4, ch - 5, ['#2f3f52', '#3f2f2f', '#2f4a3a', '#4a3a2f', '#33333a', '#3a3a52', '#2f4a4a', '#443a2a', '#2f3a4a'][ix]);
        R(xx + 2, yy + 2, cw - 8, ch - 9, ['#8fb8d0', '#d0b89a', '#9ad0b0', '#c0a0a0', '#a0a0b8', '#b8c0a0', '#a0c0c0', '#c0b090', '#a0b0c8'][ix]);
        R(xx + Math.round((cw - 4) / 2) - 1, yy - 3, 3, 4, '#5a5a62');
      }
    }
    else if (k === 'table') { R(f.x + 4, f.y + f.h - 8, 8, 8, C.out); R(f.x + f.w - 12, f.y + f.h - 8, 8, 8, C.out); box3(f.x, f.y, f.w, Math.max(14, f.h * 0.6), C.deskW, C.deskT, C.out); }
    else if (k === 'chair') { R(f.x, f.y, f.w, f.h, C.out); R(f.x + 2, f.y + 2, f.w - 4, f.h - 4, '#c9b48c'); R(f.x + 2, f.y + 2, f.w - 4, 6, '#8b9a6b'); }
    else if (k === 'plant') {
      // a pot plant with the same edge and shading as everything else: no flat green disc
      const cx = f.x + f.w / 2, by = f.y + f.h;
      R(cx - 16, by - 5, 32, 7, 'rgba(60,40,20,.18)');
      R(cx - 14, by - 34, 28, 9, C.out); R(cx - 12, by - 32, 24, 6, '#cf8a63');
      R(cx - 12, by - 26, 24, 26, C.out); R(cx - 10, by - 24, 20, 22, C.pot);
      R(cx - 10, by - 24, 20, 3, '#d59a76'); R(cx - 10, by - 6, 20, 4, C.potD);
      R(cx - 17, by - 56, 34, 26, C.out2); R(cx - 14, by - 53, 28, 20, C.plantD);
      R(cx - 14, by - 53, 15, 10, C.plant); R(cx - 9, by - 52, 8, 6, C.plantL);
      R(cx - 2, by - 68, 6, 16, C.out2); R(cx - 1, by - 66, 4, 12, C.plant);
      R(cx - 21, by - 62, 7, 12, C.out2); R(cx - 20, by - 60, 5, 9, C.plantD);
      R(cx + 14, by - 62, 7, 12, C.out2); R(cx + 15, by - 60, 5, 9, C.plantD);
    }
    else if (k === 'fridge') { box3(f.x, f.y, f.w, f.h, C.metalL, C.metal, C.out); R(f.x + f.w - 10, f.y + 14, 4, f.h * 0.35, C.metalD); R(f.x + 8, f.y + f.h * 0.45, f.w - 16, 3, C.metalD); }
    else if (k === 'crate') {
      // a crate, not a box: planks with seams, a corner bracket on each corner, and a stencil on the front
      box3(f.x, f.y, f.w, f.h, '#c99a63', '#dcb27e', C.out);
      for (let i = 1; i <= 2; i++) {
        const yy = f.y + Math.round((f.h / 3) * i);
        R(f.x + 2, yy, f.w - 4, 2, 'rgba(60,40,20,.34)');
        R(f.x + 2, yy + 2, f.w - 4, 1, 'rgba(255,255,255,.16)');
      }
      R(f.x + Math.round(f.w * 0.5) - 1, f.y + 2, 2, f.h - 4, 'rgba(60,40,20,.20)');
      const bs = Math.max(7, Math.round(Math.min(f.w, f.h) * 0.24));
      for (const [bx, by] of [[f.x + 2, f.y + 2], [f.x + f.w - 3 - bs, f.y + 2], [f.x + 2, f.y + f.h - 3 - bs], [f.x + f.w - 3 - bs, f.y + f.h - 3 - bs]]) {
        R(bx, by, bs, 3, C.metalD); R(bx, by, 3, bs, C.metalD);
        R(bx, by, bs, 1, 'rgba(255,255,255,.18)');
      }
      const sw = Math.max(12, Math.round(f.w * 0.3)), sx = f.x + Math.round((f.w - sw) / 2), sy = f.y + Math.round(f.h * 0.48);
      R(sx, sy, sw, 11, 'rgba(60,40,20,.32)');
      R(sx + 2, sy + 2, sw - 4, 7, 'rgba(255,255,255,.15)');
      R(sx + 4, sy + 4, 4, 3, 'rgba(60,40,20,.35)'); R(sx + sw - 8, sy + 4, 4, 3, 'rgba(60,40,20,.35)');
    }
    else if (k === 'desk') { box3(f.x, f.y, f.w, f.h, C.deskW, C.deskT, C.out); R(f.x + 12, f.y + 10, 34, 22, C.darkL); R(f.x + 14, f.y + 12, 30, 18, C.screen); }
    else if (k === 'bed') { box3(f.x, f.y, f.w, f.h, '#d9cbb2', '#efe6d4', C.out); R(f.x + 6, f.y + 8, f.w - 12, f.h * 0.34, '#f7f2e8'); }
    // ---------- the bathroom: a toilet and a basin you can read at a glance ----------
    else if (k === 'toilet') {
      const cx = f.x + f.w / 2;
      R(cx - 4, f.y + f.h - 6, 8, 6, C.out);
      R(cx - f.w * 0.30, f.y + f.h - 30, f.w * 0.60, 24, C.out);
      R(cx - f.w * 0.27, f.y + f.h - 27, f.w * 0.54, 18, '#f7fbfb');
      R(cx - f.w * 0.32, f.y + f.h - 40, f.w * 0.64, 10, C.out);
      R(cx - f.w * 0.28, f.y + f.h - 38, f.w * 0.56, 6, '#e6ecea');
      R(cx - f.w * 0.28, f.y, f.w * 0.56, 26, C.out);
      R(cx - f.w * 0.24, f.y + 3, f.w * 0.48, 20, '#eef3f0');
      R(cx + f.w * 0.08, f.y + 10, 10, 4, C.metalD);
    }
    else if (k === 'basin') {
      const cx = f.x + f.w / 2;
      R(cx - f.w * 0.34, f.y + f.h - 38, f.w * 0.68, 28, C.out);
      R(cx - f.w * 0.30, f.y + f.h - 35, f.w * 0.60, 22, '#f7fbfb');
      R(cx - f.w * 0.22, f.y + f.h - 30, f.w * 0.44, 9, '#dbe6e4');
      R(cx - 4, f.y + 8, 8, f.h - 44, C.metalD);
      R(cx - 4, f.y + 6, 16, 5, C.metalD);
      R(cx - f.w * 0.32, f.y, f.w * 0.64, 7, '#cfd8d6');
    }
    else if (k === 'stair') { for (let i = 0; i < 6; i++) R(f.x + i * (f.w / 6), f.y + f.h - (i + 1) * (f.h / 6), f.w / 6, f.h / 6, i % 2 ? '#cfc3ab' : '#ddd2ba'); }
    else if (k === 'toilet') {
      // a toilet: cistern against the wall, bowl in front of it, the seat down, and a shadow so it sits
      // on the floor instead of floating over it
      const cx2 = f.x + f.w / 2;
      R(f.x + 4, f.y + f.h - 8, f.w - 8, 8, 'rgba(60,70,70,.14)');
      R(f.x + 6, f.y + 2, f.w - 12, 18, C.out); R(f.x + 8, f.y + 4, f.w - 16, 14, '#e9eeee');
      R(f.x + 8, f.y + 18, f.w - 16, f.h - 24, C.out);
      R(f.x + 10, f.y + 20, f.w - 20, f.h - 28, '#f4f7f7');
      R(f.x + 14, f.y + 24, f.w - 28, f.h - 36, '#e4eaea');
      R(f.x + 16, f.y + 26, f.w - 32, 4, 'rgba(255,255,255,.75)');
      R(cx2 - 2, f.y + 8, 4, 5, '#9aa3a2');
    }
  }
  return { canvas: cv, walls: walls, doors: gaps };
}
window.buildRoomScene = buildRoomScene;


// ---------- the four regions outside the town ----------
// Sixteen times the original area is 4393 x 2460 art pixels, 10.8 million of them, and that is not one
// surface: a phone will not hold a canvas that size and a browser that does will spend the frame
// compositing it. So the ground is drawn in five chunks - the town and its four districts on the canvas
// they have had since 0022, and one canvas per region - each at most the size the single plan canvas was
// before. Every chunk is placed in the world by its own rectangle and drawn at PX, so the pixel grid,
// the pavement, the kerb and the people are the same size here as they are in the town. Nothing is
// scaled down to make the map fit.
const REGIONS = {
  coast: { x: EXT.x, y: EXT.y, w: CORE.x - EXT.x, h: EXT.h },
  desert: { x: CORE.x + CORE.w, y: EXT.y, w: EXT.x + EXT.w - CORE.x - CORE.w, h: EXT.h },
  forest: { x: CORE.x, y: EXT.y, w: CORE.w, h: CORE.y - EXT.y },
  park: { x: CORE.x, y: CORE.y + CORE.h, w: CORE.w, h: EXT.y + EXT.h - CORE.y - CORE.h },
};
// the streets that leave the town, so the regions meet it at the same numbers on both canvases
const OUT_W = [{ y: -2750, w: 200 }, { y: -1870, w: 200 }, { y: -990, w: 320, main: true }, { y: -110, w: 200 },
  { y: 770, w: 200 }, { y: 1650, w: 200 }, { y: 2530, w: 200 }, { y: 3410, w: 200 }];
const OUT_E = [{ y: -2750, w: 200 }, { y: -1550, w: 200 }, { y: -350, w: 200 }, { y: 850, w: 320, main: true },
  { y: 2050, w: 200 }, { y: 3250, w: 200 }];
const OUT_N = [{ x: -1000 }, { x: 200 }, { x: 1400 }, { x: 2600 }, { x: 3800 }];

function groundScene(cv, rect, kind) {
  const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const OX = Math.round(rect.x / PX), OY = Math.round(rect.y / PX);
  const ax = (x) => Math.round(x / PX) - OX, ay = (y) => Math.round(y / PX) - OY;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; const X = ax(x), Y = ay(y); ctx.fillRect(X, Y, Math.max(1, ax(x + w) - X), Math.max(1, ay(y + h) - Y)); };
  let seed = 24601; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  const speck = (x, y, w, h, n, c) => {
    const X0 = ax(x), Y0 = ay(y), X1 = ax(x + w), Y1 = ay(y + h);
    ctx.fillStyle = c; for (let i = 0; i < n; i++) ctx.fillRect(X0 + ((rnd() * (X1 - X0)) | 0), Y0 + ((rnd() * (Y1 - Y0)) | 0), 2, 1);
  };
  const X0 = rect.x, Y0 = rect.y, X1 = rect.x + rect.w, Y1 = rect.y + rect.h;
  const PAVE = 44;
  const HR = [], VR = [];
  const hRoad = (xa, xb, yc, w, main) => HR.push({ xa: Math.min(xa, xb), xb: Math.max(xa, xb), yc: yc, w: w, main: main });
  const vRoad = (ya, yb, xc, w, main) => VR.push({ ya: Math.min(ya, yb), yb: Math.max(ya, yb), xc: xc, w: w, main: main });
  const tree = (tx, ty, s) => {
    R(tx - s, ty - s * 0.6, s * 2, s * 1.2, '#33613a'); R(tx - s * 0.8, ty - s * 0.85, s * 1.6, s * 0.6, '#3d7145');
    R(tx - s * 0.45, ty - s * 0.7, s * 0.9, s * 0.4, '#4f8a52'); R(tx - 6, ty + s * 0.5, 12, s * 0.5, '#5a4430');
  };
  const rock = (rx, ry, s) => { R(rx - s, ry - s * 0.5, s * 2, s, '#9b8f7c'); R(rx - s * 0.6, ry - s * 0.8, s * 1.2, s * 0.5, '#b0a48f'); R(rx - s * 0.4, ry - s * 0.2, s * 0.8, s * 0.3, '#877d6c'); };
  // ---- painted detail: none of this is solid, so none of it can break the walker ----
  const tuft = (x, y, s) => { R(x - s, y - s * 0.5, s * 2, s, '#6d9455'); R(x - s * 0.6, y - s * 1.2, s * 1.1, s * 0.9, '#7ba862'); R(x + s * 0.2, y - s, s * 0.8, s * 0.8, '#5e8449'); };
  const shingle = (x, y, w, h, n) => { for (let i = 0; i < n; i++) { const px = x + rnd() * w, py = y + rnd() * h, s = 5 + rnd() * 9; R(px, py, s, s * 0.6, rnd() < 0.5 ? '#bab1a1' : '#a49b8b'); } };
  const shells = (x, y, w, h, n) => { for (let i = 0; i < n; i++) { const px = x + rnd() * w, py = y + rnd() * h; R(px, py, 7, 5, '#f4eee1'); R(px + 2, py + 1, 3, 3, '#ded4c0'); } };
  const drift = (x, y, len) => { R(x, y, len, 9, '#9a8465'); R(x + 8, y + 9, len - 26, 7, '#8a7357'); R(x + 16, y - 7, 7, 8, '#8a7357'); R(x + len * 0.6, y + 2, 5, 12, '#7d684d'); };
  const bollard = (x, y) => { R(x - 8, y - 26, 16, 26, '#3b3f3e'); R(x - 11, y - 33, 22, 9, '#55595a'); R(x - 5, y - 24, 4, 16, 'rgba(255,255,255,.16)'); R(x - 13, y - 1, 26, 4, '#2c2f2e'); };
  const crate = (x, y, s) => { R(x, y, s, s, '#a87f52'); R(x + 3, y + 3, s - 6, s - 6, '#c79a66'); R(x, y + s / 2 - 2, s, 4, '#8d6942'); R(x + s / 2 - 2, y, 4, s, '#8d6942'); };
  const netPile = (x, y, w) => { R(x, y, w, w * 0.45, '#5e6b58'); for (let i = 0; i < 7; i++) R(x + 4 + i * (w - 8) / 7, y - 5, 3, w * 0.55, 'rgba(226,226,206,.34)'); R(x + 8, y + w * 0.36, w - 16, 6, '#4c5850'); };
  const lampPost = (x, y) => { R(x - 4, y - 96, 8, 96, '#4a4f4e'); R(x - 18, y - 112, 36, 18, '#3b3f3e'); R(x - 13, y - 107, 26, 9, '#f2e6bd'); R(x - 6, y - 4, 12, 6, '#2c2f2e'); LIVE.push({ k: 'lamp', x: x - 13, y: y - 107, w: 26, h: 9, py: y + 8, pw: 230, ph: 70 }); };
  const slipway = (x, y, w, h) => { R(x, y, w, h, '#c2bba8'); for (let i = 0; i < h; i += 44) R(x, y + i, w, 3, 'rgba(90,84,70,.30)'); R(x, y, 9, h, C.walkD); R(x + w - 9, y, 9, h, C.walkD); };
  const reeds = (x, y, n) => { for (let i = 0; i < n; i++) { const px = x + (rnd() - 0.5) * 44, py = y + (rnd() - 0.5) * 34; R(px, py - 20, 3, 20, '#5e8449'); R(px - 2, py - 26, 7, 8, '#8a9a5e'); } };
  const benchP = (x, y) => { R(x, y - 2, 62, 9, '#b48a5c'); R(x, y + 7, 62, 6, '#9a7448'); R(x + 5, y + 13, 6, 12, '#5a4430'); R(x + 51, y + 13, 6, 12, '#5a4430'); };
  const binP = (x, y) => { R(x, y, 24, 30, '#4a4f4e'); R(x + 2, y + 2, 20, 7, '#6b7270'); R(x + 2, y + 14, 20, 3, 'rgba(255,255,255,.14)'); };
  const bedP = (x, y, w, h) => {
    R(x, y, w, h, '#8a6b4a'); R(x + 5, y + 5, w - 10, h - 10, '#6b4a33');
    for (let i = 0; i < 16; i++) { const px = x + 8 + rnd() * (w - 18), py = y + 8 + rnd() * (h - 18); R(px, py, 8, 8, ['#c0503f', '#e0b64a', '#d98ca6', '#e8e2d4', '#c97f4f'][(rnd() * 5) | 0]); R(px + 2, py + 2, 4, 4, '#5f9a63'); }
  };
  const fernP = (x, y, s) => { for (let i = 0; i < 5; i++) R(x + (i - 2) * s * 0.55, y - s * 0.7, s * 0.35, s, i % 2 ? '#4f8a52' : '#43703c'); };
  const logP = (x, y, len) => { R(x, y, len, 13, '#6b4a33'); R(x, y, len, 5, '#8a6444'); R(x + len - 11, y + 2, 11, 9, '#a07a52'); R(x + 4, y + 13, len - 8, 4, 'rgba(0,0,0,.18)'); };
  const scrub = (x, y, s) => { R(x - s, y - s * 0.5, s * 2, s, '#8a8a5e'); R(x - s * 0.5, y - s, s * 1.1, s * 0.8, '#9a9a68'); R(x + s * 0.3, y - s * 0.8, s * 0.7, s * 0.6, '#7a7a52'); };
  const palm = (x, y, s) => {
    R(x - 5, y - 96 * s, 10, 96 * s, '#8a6b4a'); R(x - 8, y - 6, 16, 6, '#6b4a33');
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.40, L = 66 * s;
      for (let k = 1; k <= 4; k++) {
        const t = k / 4, px = x + Math.cos(a) * L * t, py = y - 96 * s + Math.sin(a) * L * t + 22 * t * t;
        R(px - 7, py - 3, 14, 6, k > 2 ? '#3d7145' : '#4f8a52');
      }
    }
    R(x - 6, y - 100 * s, 12, 10, '#6b4a33');
  };
  // a worn path: a dirt trail that wanders, drawn as overlapping steps rather than a straight strip
  const wornPath = (x0, y0, x1, y1, w, seedA) => {
    const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 60));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, wob = Math.sin(t * 7 + seedA) * 90 * Math.sin(t * Math.PI);
      const px = x0 + (x1 - x0) * t + wob, py = y0 + (y1 - y0) * t;
      R(px - w / 2, py - w / 2, w, w, '#b3a888');
      if (i % 2 === 0) R(px - w / 2 + 6, py - w / 2 + 6, w - 12, w - 12, '#a89d7d');
    }
  };
  // a curved park path: stepping round a quadratic so it reads as a path and not as a grid line
  const curvePath = (x0, y0, cx, cy, x1, y1, w) => {
    const steps = Math.max(6, Math.round((Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy)) / 50));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      const px = u * u * x0 + 2 * u * t * cx + t * t * x1, py = u * u * y0 + 2 * u * t * cy + t * t * y1;
      R(px - w / 2, py - w / 2, w, w, C.walk);
    }
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps, u = 1 - t;
      const px = u * u * x0 + 2 * u * t * cx + t * t * x1, py = u * u * y0 + 2 * u * t * cy + t * t * y1;
      R(px - w / 2, py - w / 2, 6, w, 'rgba(150,130,96,.18)');
    }
  };

  if (kind === 'coast') {
    // open water west of a shoreline that wanders, then beach, then land
    R(X0, Y0, rect.w, rect.h, '#8fbd74');
    // the sea stops 500 inside the hedge and the strip between them is the quay, so the walk bound is on
    // stone and not out on the water
    const shoreAt = SHORE;
    // 40-unit bands, not 120: at a player's zoom a 120 band is a staircase, not a coast
    for (let y = Y0; y < Y1; y += 40) {
      const edge = shoreAt(y);
      R(X0, y, edge - X0, 40, '#2f6f96');
      R(edge - 1500, y, 1500, 40, '#3f83a8');
      // a beach wide enough to walk about on. Sand is not one tone: it is dark and wet where the water
      // has just left it, dry and pale up the beach, and the change runs across the whole width instead
      // of sitting in a stripe at the edge. Each band drifts a little with the shore, so no boundary
      // between two tones is a ruled line.
      // The sand is 1240 wide from the waterline to the back of the beach, not the 860 it was in 99 and
      // 100. The extra 380 is taken from the grass strip that grew behind it when the waterline moved
      // west, so the coast road and every building past it stay exactly where they are. Amr asked for a
      // wider beach and got the same sand further out; this is the sand itself, wider.
      const dr = Math.sin(y * 0.017) * 14 + Math.sin(y * 0.0041) * 22;
      R(edge, y, 140, 40, '#cbb287');                      // wet, just out of the water
      R(edge + 140, y, 120, 40, '#d9c295');
      R(edge + 260 + dr * 0.3, y, 215, 40, '#e4d3a8');
      R(edge + 475 + dr * 0.5, y, 390, 40, '#ecdcb5');
      R(edge + 865 + dr * 0.7, y, 375, 40, '#f2e4c2');     // dry back beach, palest
      // dithered joins: a short overlap of the neighbour's tone at half strength at each boundary, so
      // no band edge reads as a ruled line across the beach
      R(edge + 132, y, 16, 40, 'rgba(203,178,135,.45)');
      R(edge + 252 + dr * 0.3, y, 16, 40, 'rgba(217,194,149,.45)');
      R(edge + 467 + dr * 0.5, y, 18, 40, 'rgba(228,211,168,.45)');
      R(edge + 857 + dr * 0.7, y, 18, 40, 'rgba(236,220,181,.45)');
      // wind ripples: the sand is combed into shallow lines that run along the shore, so the beach has
      // a direction in it and not only a colour
      for (let k = 0; k < 4; k++) R(edge + 200 + k * 290 + Math.sin(y * 0.01 + k) * 30, y + 18, 170, 3, 'rgba(170,146,108,.12)');
    }
    // grain, not grit: warm and pale at a low alpha in three sizes. The bright white speckle this
    // replaces read as gravel at a player's zoom.
    speck(X0 + 700, Y0, 1900, rect.h, 4200, 'rgba(255,250,235,.10)');
    speck(X0 + 700, Y0, 1900, rect.h, 3200, 'rgba(140,118,86,.10)');
    speck(X0 + 700, Y0, 1900, rect.h, 1800, 'rgba(120,100,72,.07)');
    speck(X0 + 700, Y0, 1900, rect.h, 9000, 'rgba(150,126,92,.06)');
    // water is solid: the sea is the edge of the map and the player walks to the quay, not onto the water
    window.ART_WATER = (x, y) => y >= Y0 && y <= Y1 && x < shoreAt(y);
    // how deep: 0 at the waterline, 1 about 1500 out. The shallows are the first 360 (ankle), waist is
    // about 920, and past 1500 the sea is deep enough to swim rather than wade. The scale stretched
    // from 620 when the sea grew: the wall that stops him 0.9 out is now 1350 from the waterline
    // instead of 558, so the open water is somewhere he can actually swim to.
    window.ART_WATER_DEPTH = (x, y) => {
      if (y < Y0 || y > Y1 || x >= shoreAt(y)) return 0;
      return Math.min(1, (shoreAt(y) - x) / 1500);
    };
    window.ART_WATER_RECTS = [];
    for (let i = 0; i < 260; i++) {                    // waves, in rows, so the water reads as water
      const wx = X0 + 200 + rnd() * 2100, wy = Y0 + rnd() * rect.h;
      R(wx, wy, 40 + rnd() * 70, 3, 'rgba(255,255,255,.22)');
    }
    speck(X0 + 2900, Y0, 900, rect.h, 1500, 'rgba(150,120,70,.14)');
    // the coast road, north to south, with a promenade on the sea side.
    // Absolute, not measured off the region's west edge. X0 is the world edge, and growing the sea moved
    // it 1200 west, which dragged the road 1200 west with it: the sand then ran 575 past the road and a
    // man standing on the beach was standing on asphalt. The road is where it was in build 99, -7795, and
    // everything that hangs off it - the promenade, the blocks, the harbour, the kiosks - is back with it.
    const CR = -7795;
    vRoad(PERIM.n, PERIM.s, CR, 320, true);
    hRoad(CR, CORE.x, PERIM.n, 320, true);            // the perimeter, west leg to the forest
    hRoad(CR, CORE.x, PERIM.s, 320, true);            // the perimeter, west leg to the parkland
    hRoad(CR, CORE.x, Y0 + 1700, 320, true);          // the wood's spine carried west to the coast road
    hRoad(CR, CORE.x, Y0 + 12820, 320, true);         // the park's spine carried west to the coast road
    R(CR - 400, Y0 + 200, 200, rect.h - 400, C.walk); speck(CR - 400, Y0 + 200, 200, rect.h - 400, 900, 'rgba(150,120,70,.12)');
    for (const r of OUT_W) hRoad(CR, CORE.x, r.y, r.w, !!r.main);
    // blocks between the coast road and the town: quay paving and small plots, of different sizes
    const blk = (x, y, w, h, n) => {
      if (w < 120 || h < 120) return;
      R(x, y, w, h, n % 3 === 0 ? '#d9cba9' : '#cbbf9d');
      const a0 = ax(x), b0 = ay(y), a1 = ax(x + w), b1 = ay(y + h);
      ctx.fillStyle = 'rgba(110,92,64,.16)';
      for (let j = b0; j < b1; j += 5) ctx.fillRect(a0, j, a1 - a0, 1);
      for (let i = a0 + ((n % 5) + 6); i < a1; i += 26) ctx.fillRect(i, b0, 1, b1 - b0);
      R(x, y, w, 6, C.walkD); R(x, y, 6, h, C.walkD);
    };
    for (let i = 0; i < OUT_W.length; i++) {
      const y0 = i === 0 ? Y0 + 300 : OUT_W[i - 1].y + OUT_W[i - 1].w / 2 + PAVE;
      const y1 = OUT_W[i].y - OUT_W[i].w / 2 - PAVE;
      if (y1 - y0 > 120) blk(X0 + 3100, y0, 700, y1 - y0, i);              // the sea side of the coast road
      if (y1 - y0 > 120) blk(CR + 200, y0, CORE.x - CR - 300, y1 - y0, i + 1);  // and the town side
    }
    // jetties and boats: drawn, not sailable - that is not this patch
    for (const jy of [Y0 + 1800, Y0 + 5200, Y0 + 9200, Y0 + 12400]) {
      R(CR - 1750, jy, 1500, 130, '#8a6444'); R(CR - 1750, jy, 1500, 20, '#a97e58');
      for (let x = CR - 1700; x < CR - 260; x += 300) R(x, jy + 130, 26, 60, '#6b4a33');
    }
    for (const [bx, by, s] of [[X0 + 1400, Y0 + 2600, 1], [X0 + 1900, Y0 + 7600, 0.8], [X0 + 900, Y0 + 10800, 1.2], [X0 + 2100, Y0 + 13200, 0.9]]) {
      R(bx - 150 * s, by - 40 * s, 300 * s, 80 * s, '#e8e2d4');
      R(bx - 130 * s, by - 30 * s, 260 * s, 40 * s, '#cfc7b4');
      R(bx - 40 * s, by - 90 * s, 80 * s, 60 * s, '#f2eee2');
      R(bx - 4, by - 300 * s, 8, 220 * s, '#8a6444');
      R(bx - 60 * s, by - 290 * s, 60 * s, 40 * s, '#f6f2e6');
    }
    // ---- the beach has texture: a flat band of sand is a flat band of sand ----
    // every one of these is placed off the shoreline itself, so nothing lands on the promenade or the road
    for (let y = Y0; y < Y1; y += 40) {
      const edge = shoreAt(y);
      R(edge + 300, y, 140, 40, '#d9c79b');
      R(edge + 296, y, 12, 40, 'rgba(255,255,255,.28)');
    }
    for (let i = 0; i < 150; i++) {                     // shingle and shells in patches, not in a stripe
      const sy = Y0 + rnd() * (rect.h - 160), sx = shoreAt(sy) + 30 + rnd() * 120;
      shingle(sx, sy, 200, 120, 90); shells(sx + 14, sy + 10, 180, 100, 30);
    }
    for (let i = 0; i < 420; i++) {                    // dune ripples behind the beach
      const ry = Y0 + 80 + rnd() * (rect.h - 160), rx = shoreAt(ry) + 60 + rnd() * 120;
      R(rx, ry, 90 + rnd() * 130, 7, '#d5c396'); R(rx + 8, ry + 7, 70 + rnd() * 110, 4, 'rgba(120,96,60,.12)');
    }
    for (let i = 0; i < 160; i++) {                    // stones at the waterline and up the sand
      const ry = Y0 + 100 + rnd() * (rect.h - 200);
      rock(shoreAt(ry) + 40 + rnd() * 260, ry, 14 + rnd() * 20);
    }
    for (let i = 0; i < 70; i++) {                     // driftwood, lying where the tide left it
      const ry = Y0 + 200 + rnd() * (rect.h - 400);
      drift(shoreAt(ry) + 30 + rnd() * 220, ry, 80 + rnd() * 70);
    }
    // and the grass between the sand and the promenade, which is a verge and not a lawn
    for (let i = 0; i < 1300; i++) {
      const ty = Y0 + 80 + rnd() * (rect.h - 160), tx = shoreAt(ty) + 600 + rnd() * 240;
      if (tx < CR - 460) tuft(tx, ty, 10 + rnd() * 12);
    }
    // ---- the harbour: what a harbour has ----
    for (let y = Y0 + 300; y < Y1 - 300; y += 300) bollard(CR - 215, y);
    for (let y = Y0 + 500; y < Y1 - 300; y += 520) lampPost(CR - 300, y);
    for (const jy of [Y0 + 1800, Y0 + 5200, Y0 + 9200, Y0 + 12400]) {
      for (let x = CR - 1700; x < CR - 300; x += 260) { R(x - 4, jy - 34, 8, 34, '#7a5a3f'); R(x - 8, jy - 40, 16, 8, '#a97e58'); }
    }
    slipway(CR - 1900, Y0 + 5200 - 60, 320, 260);
    for (const [cx2, cy2] of [[X0 + 3500, Y0 + 1500], [X0 + 3550, Y0 + 4900], [X0 + 3450, Y0 + 8900], [X0 + 3520, Y0 + 12100]]) {
      crate(cx2, cy2, 54); crate(cx2 + 60, cy2 + 8, 46); crate(cx2 + 14, cy2 + 60, 42);
      netPile(cx2 + 90, cy2 + 70, 150);
    }
    for (let i = 0; i < 120; i++) tuft(X0 + 3030 + rnd() * 400, Y0 + 200 + rnd() * (rect.h - 400), 10 + rnd() * 8);
  } else if (kind === 'desert') {
    R(X0, Y0, rect.w, rect.h, '#dcc48f');
    // dunes with a direction: every one is lit on the north-west face and shadows on the south-east, so
    // the sand reads as shaped by wind and not as a flat sheet with rectangles on it
    for (let i = 0; i < 220; i++) {
      const dy = Y0 + rnd() * rect.h, dh = 120 + rnd() * 300, dx = X0 + rnd() * rect.w * 0.7, dw = 900 + rnd() * 2600;
      R(dx, dy, dw, dh, '#d8bf8b');
      R(dx, dy, dw, 26, '#e8d5a6');
      R(dx + 40, dy + 26, dw - 80, 14, '#efdfb4');
      R(dx, dy + dh - 30, dw, 30, 'rgba(140,110,64,.16)');
      R(dx + dw - 60, dy + 30, 60, dh - 40, 'rgba(140,110,64,.10)');
    }
    for (let i = 0; i < 1500; i++) {                   // wind lines: long, thin, and all one way
      const wy = Y0 + 60 + rnd() * (rect.h - 120), wx = X0 + rnd() * rect.w;
      R(wx, wy, 200 + rnd() * 420, 5, 'rgba(255,246,214,.50)');
    }
    for (let i = 0; i < 1700; i++) scrub(X0 + 200 + rnd() * (rect.w - 400), Y0 + 200 + rnd() * (rect.h - 400), 11 + rnd() * 16);
    for (let i = 0; i < 2800; i++) { const px = X0 + rnd() * rect.w, py = Y0 + rnd() * rect.h; R(px, py, 9 + rnd() * 14, 7, rnd() < 0.5 ? '#b8a377' : '#a8956a'); }

    speck(X0, Y0, rect.w, rect.h, 16000, 'rgba(150,120,70,.16)');
    const HW = X0 + 3400;                              // the highway north to south through the sand
    vRoad(PERIM.n, PERIM.s, HW, 320, true);
    hRoad(X0, PERIM.e, PERIM.n, 320, true);
    hRoad(X0, PERIM.e, PERIM.s, 320, true);
    vRoad(PERIM.n, PERIM.s, PERIM.e, 320, true);
    for (const r of OUT_E) hRoad(CORE.x + CORE.w, HW, r.y, r.w, !!r.main);
    // the wood's spine and the park's spine carried on across the sand to the highway, so the north and
    // the south of the map are joined to the desert and not left ending at a canvas edge
    hRoad(X0, HW, Y0 + 1700, 320, true);
    hRoad(X0, HW, Y0 + 12820, 320, true);
    // an oasis and a few rocks, so the sand has places in it
    const ox = HW + 2100, oy = Y0 + 5200;
    R(ox - 260, oy - 180, 520, 360, '#cbb078'); R(ox - 200, oy - 130, 400, 260, '#6f9ec4'); R(ox - 180, oy - 110, 360, 220, '#8bb6d2');
    (window.ART_WATER_RECTS || (window.ART_WATER_RECTS = [])).push([ox - 200, oy - 130, 400, 260]);
    for (let k = 0; k < 9; k++) { const px = ox - 400 + k * 100, py = oy - 190 + (k % 3) * 40; palm(px, py + 40, 0.55 + (k % 3) * 0.1); }
    for (let k = 0; k < 26; k++) tuft(ox - 320 + rnd() * 640, oy - 130 + rnd() * 300, 10 + rnd() * 10);
    for (let k = 0; k < 12; k++) rock(ox - 300 + rnd() * 600, oy + 120 + rnd() * 120, 14 + rnd() * 18);
    for (let k = 0; k < 130; k++) rock(X0 + 400 + rnd() * (rect.w - 800), Y0 + 400 + rnd() * (rect.h - 800), 26 + rnd() * 34);
    // a track loop out to the east and a yard at the end of it, so the highway is not the only road here
    const LX = PERIM.e;

    hRoad(HW, LX, Y0 + 1400, 200, false);
    hRoad(HW, LX, Y1 - 1400, 200, false);
    R(LX - 900, Y0 + 3400, 900, 700, '#b6b0a1');
    speck(LX - 900, Y0 + 3400, 900, 700, 500, 'rgba(90,86,76,.20)');
    R(LX - 900, Y0 + 3400, 900, 8, C.walkD); R(LX - 900, Y0 + 3400, 8, 700, C.walkD);
    R(LX - 900, Y0 + 4092, 900, 8, C.walkD);
    // camel tracks across the sand, drawn after the roads exist so they can meet them
    wornPath(X0 + 400, Y0 + 2400, HW - 200, Y0 + 2600, 46, 1.7);
    wornPath(X0 + 600, Y1 - 2200, LX - 300, Y1 - 2600, 40, 2.9);
    wornPath(HW + 300, Y0 + 3400, LX - 900, Y0 + 3600, 42, 3.4);
  } else if (kind === 'forest') {
    R(X0, Y0, rect.w, rect.h, '#6f9455');
    const CLR = [];
    for (let i = 0; i < 22; i++) {                     // clearings first, so the trees leave them open
      const cx = X0 + rnd() * rect.w, cy = Y0 + rnd() * rect.h, cw = 500 + rnd() * 1400, ch = 300 + rnd() * 700;
      CLR.push([cx, cy, cw, ch]);
      R(cx, cy, cw, ch, '#87b46b');
      R(cx, cy, cw, 16, 'rgba(255,255,255,.05)');
    }
    speck(X0, Y0, rect.w, rect.h, 14000, 'rgba(60,90,50,.22)');
    const SPINE = Y0 + 1700;
    hRoad(X0, X1, SPINE, 320, true);
    hRoad(X0, X1, PERIM.n, 320, true);
    vRoad(PERIM.n, SPINE, X0 + 300, 200, false);
    vRoad(PERIM.n, SPINE, X1 - 300, 200, false);
    for (const r of OUT_N) vRoad(CORE.y, SPINE, r.x, 200, false);
    // a mouth into the wood at every street that leaves the town: the street runs on into the trees, and
    // the entrance is marked - two piers either side, a paved forecourt, a sign, and the wood opening out
    // round it, so the road does not simply stop at the tree line
    for (const r of OUT_N) {
      const gy = Y1 - 300;
      CLR.push([r.x - 260, Y1 - 560, 520, 560]);
      R(r.x - 260, Y1 - 560, 520, 560, '#8bbf6e');
      R(r.x - 170, gy, 340, 340, C.walk);
      R(r.x - 170, gy, 340, 5, C.walkD);
      for (const sgn of [-1, 1]) {
        const gx = r.x + sgn * 195;
        R(gx - 26, gy - 96, 52, 100, '#b9b2a1');
        R(gx - 33, gy - 112, 66, 20, '#cfc8b6');
        R(gx - 18, gy - 88, 36, 6, '#8d8778');
        R(gx - 22, gy - 4, 44, 6, '#9b9484');
      }
      R(r.x + 168, gy - 150, 8, 60, '#6b4a33');
      R(r.x + 120, gy - 196, 104, 52, '#7a5a3f');
      R(r.x + 126, gy - 190, 92, 40, '#d8c69a');
      R(r.x + 134, gy - 182, 76, 4, '#8a6b4a');
      R(r.x + 134, gy - 168, 60, 4, '#8a6b4a');
    }
    // stands and gaps, not an even sprinkle: trees come in clumps with open ground between them, and the
    // wood thins out towards its edge
    const clump = [];
    for (let i = 0; i < 165; i++) clump.push([X0 + 200 + rnd() * (rect.w - 400), Y0 + 200 + rnd() * (rect.h - 400), 260 + rnd() * 760]);
    for (const c of clump) {
      const n = 20 + Math.round(c[2] / 16);
      for (let k = 0; k < n; k++) {
        const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * c[2];
        const tx = c[0] + Math.cos(a) * d, ty = c[1] + Math.sin(a) * d;
        if (tx < X0 + 140 || tx > X1 - 140 || ty < Y0 + 140 || ty > Y1 - 140) continue;
        if (OUT_N.some((r) => Math.abs(tx - r.x) < 200) || Math.abs(ty - SPINE) < 210) continue;
        if (CLR.some((q) => tx > q[0] && tx < q[0] + q[2] && ty > q[1] && ty < q[1] + q[3])) continue;
        tree(tx, ty, 24 + rnd() * 36);
      }
    }
    for (let i = 0; i < 520; i++) {                    // the thin edge: small trees, wide apart
      const tx = X0 + 160 + rnd() * (rect.w - 320), ty = Y0 + 140 + rnd() * 420;
      if (OUT_N.some((r) => Math.abs(tx - r.x) < 200) || CLR.some((q) => tx > q[0] && tx < q[0] + q[2] && ty > q[1] && ty < q[1] + q[3])) continue;
      tree(tx, ty, 16 + rnd() * 18);
    }
    for (const q of CLR) {                             // what is in a clearing: grass, ferns, a log
      for (let k = 0; k < 70; k++) tuft(q[0] + 20 + rnd() * (q[2] - 40), q[1] + 20 + rnd() * (q[3] - 40), 9 + rnd() * 9);
      for (let k = 0; k < 16; k++) fernP(q[0] + 20 + rnd() * (q[2] - 40), q[1] + 20 + rnd() * (q[3] - 40), 22 + rnd() * 16);
      if (rnd() < 0.5) logP(q[0] + 30 + rnd() * (q[2] - 160), q[1] + 30 + rnd() * (q[3] - 60), 90 + rnd() * 70);
    }
    for (let i = 0; i < 300; i++) {                     // fallen logs and ferns through the wood
      const lx = X0 + 200 + rnd() * (rect.w - 400), ly = Y0 + 200 + rnd() * (rect.h - 400);
      if (OUT_N.some((r) => Math.abs(lx - r.x) < 190) || Math.abs(ly - SPINE) < 200) continue;
      if (rnd() < 0.45) logP(lx, ly, 100 + rnd() * 90); else fernP(lx, ly, 24 + rnd() * 18);
    }
    wornPath(X0 + 900, SPINE - 60, X0 + 2600, Y0 + 500, 54, 0.6);
    wornPath(X0 + 6400, SPINE - 60, X0 + 8600, Y0 + 900, 50, 2.2);
  } else {
    R(X0, Y0, rect.w, rect.h, '#8fbd74');
    for (let i = 0; i < rect.w; i += 160) R(X0 + i, Y0, 80, rect.h, 'rgba(255,255,255,.04)');
    speck(X0, Y0, rect.w, rect.h, 4200, C.grassD);
    const SPINE = Y0 + 1750;
    hRoad(X0, X1, SPINE, 320, true);
    hRoad(X0, X1, PERIM.s, 320, true);
    vRoad(SPINE, PERIM.s, X0 + 300, 200, false);
    vRoad(SPINE, PERIM.s, X1 - 300, 200, false);
    for (const r of OUT_N) vRoad(CORE.y + CORE.h, SPINE, r.x, 200, false);
    // two lakes, a marked field and a path round each of them
    (window.ART_WATER_RECTS || (window.ART_WATER_RECTS = [])).push([X0 + 1600, Y0 + 420, 2200, 800], [X0 + 7600, Y0 + 260, 2600, 900]);
    for (const [lx, ly, lw, lh] of [[X0 + 1600, Y0 + 420, 2200, 800], [X0 + 7600, Y0 + 260, 2600, 900]]) {
      R(lx - 40, ly - 40, lw + 80, lh + 80, C.walkD); R(lx, ly, lw, lh, '#6f9ec4'); R(lx + 20, ly + 20, lw - 40, lh - 40, '#8bb6d2');
      // a bank line and reeds round the water, and a path that curves round it instead of two straight strips
      for (let i = 0; i < 40; i++) reeds(lx + rnd() * lw, ly + (rnd() < 0.5 ? 4 : lh - 4), 3);
      curvePath(lx - 220, ly - 120, lx + lw / 2, ly - 260, lx + lw + 220, ly - 120, 56);
      curvePath(lx - 220, ly + lh + 120, lx + lw / 2, ly + lh + 260, lx + lw + 220, ly + lh + 120, 56);
      curvePath(lx - 220, ly - 120, lx - 320, ly + lh / 2, lx - 220, ly + lh + 120, 56);
      curvePath(lx + lw + 220, ly - 120, lx + lw + 320, ly + lh / 2, lx + lw + 220, ly + lh + 120, 56);
      for (let k = 0; k < 4; k++) { benchP(lx - 120 + k * (lw + 200) / 4, ly - 190); binP(lx - 60 + k * (lw + 200) / 4, ly + lh + 90); }
    }
    const fx = X0 + 4800, fy = Y0 + 2300;
    R(fx, fy, 3000, 1100, '#87b86d');
    R(fx, fy, 3000, 5, 'rgba(255,255,255,.4)'); R(fx, fy + 1095, 3000, 5, 'rgba(255,255,255,.4)');
    R(fx, fy, 5, 1100, 'rgba(255,255,255,.4)'); R(fx + 2995, fy, 5, 1100, 'rgba(255,255,255,.4)');
    R(fx + 1497, fy, 5, 1100, 'rgba(255,255,255,.3)');
    // tree clusters of different sizes, not an even sprinkle, and a bed of flowers where the paths meet
    for (let i = 0; i < 80; i++) {
      const cx = X0 + 300 + rnd() * (rect.w - 600), cy = Y0 + 200 + rnd() * (rect.h - 400), cr = 160 + rnd() * 320;
      const n = 3 + Math.round(cr / 90);
      for (let k = 0; k < n; k++) {
        const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * cr;
        const tx = cx + Math.cos(a) * d, ty = cy + Math.sin(a) * d;
        if (OUT_N.some((r) => Math.abs(tx - r.x) < 190) || Math.abs(ty - SPINE) < 210) continue;
        if (tx < X0 + 120 || tx > X1 - 120 || ty < Y0 + 100 || ty > Y1 - 100) continue;
        tree(tx, ty, 20 + rnd() * 32);
      }
    }
    for (let i = 0; i < 60; i++) benchP(X0 + 400 + rnd() * (rect.w - 900), Y0 + 300 + rnd() * (rect.h - 600));
    for (let i = 0; i < 34; i++) binP(X0 + 400 + rnd() * (rect.w - 900), Y0 + 300 + rnd() * (rect.h - 600));
    bedP(X0 + 4300, Y0 + 760, 380, 200); bedP(X0 + 4820, Y0 + 760, 300, 200);
    for (let i = 0; i < 220; i++) tuft(X0 + 200 + rnd() * (rect.w - 400), Y0 + 100 + rnd() * (rect.h - 200), 9 + rnd() * 9);
    speck(X0, Y0, rect.w, rect.h, 12000, 'rgba(255,255,255,.10)');
  }

  // ---- the streets, in two passes so a junction is clean asphalt ----
  const paveStrip = (x, y, w, h) => {
    R(x, y, w, h, C.walk);
    const a0 = ax(x), b0 = ay(y), a1 = ax(x + w), b1 = ay(y + h);
    ctx.fillStyle = 'rgba(120,100,70,.12)';
    if (w >= h) { for (let i = a0; i < a1; i += 4) ctx.fillRect(i, b0, 1, b1 - b0); }
    else { for (let j = b0; j < b1; j += 4) ctx.fillRect(a0, j, a1 - a0, 1); }
  };
  for (const r of HR) {
    paveStrip(r.xa, r.yc - r.w / 2 - PAVE, r.xb - r.xa, PAVE);
    paveStrip(r.xa, r.yc + r.w / 2, r.xb - r.xa, PAVE);
    R(r.xa, r.yc - r.w / 2 - 5, r.xb - r.xa, 5, C.walkD); R(r.xa, r.yc + r.w / 2, r.xb - r.xa, 5, C.walkD);
  }
  for (const r of VR) {
    paveStrip(r.xc - r.w / 2 - PAVE, r.ya, PAVE, r.yb - r.ya);
    paveStrip(r.xc + r.w / 2, r.ya, PAVE, r.yb - r.ya);
    R(r.xc - r.w / 2 - 5, r.ya, 5, r.yb - r.ya, C.walkD); R(r.xc + r.w / 2, r.ya, 5, r.yb - r.ya, C.walkD);
  }
  for (const r of HR) {
    R(r.xa, r.yc - r.w / 2, r.xb - r.xa, r.w, C.road);
    R(r.xa, r.yc - r.w / 2, r.xb - r.xa, 4, 'rgba(0,0,0,.20)'); R(r.xa, r.yc + r.w / 2 - 4, r.xb - r.xa, 4, 'rgba(0,0,0,.20)');
    if (r.main) { R(r.xa, r.yc - r.w * 0.26, r.xb - r.xa, 12, 'rgba(26,30,46,.13)'); R(r.xa, r.yc + r.w * 0.26 - 12, r.xb - r.xa, 12, 'rgba(26,30,46,.13)'); }
  }
  for (const r of VR) {
    R(r.xc - r.w / 2, r.ya, r.w, r.yb - r.ya, C.road);
    R(r.xc - r.w / 2, r.ya, 4, r.yb - r.ya, 'rgba(0,0,0,.20)'); R(r.xc + r.w / 2 - 4, r.ya, 4, r.yb - r.ya, 'rgba(0,0,0,.20)');
    if (r.main) { R(r.xc - r.w * 0.26, r.ya, 12, r.yb - r.ya, 'rgba(26,30,46,.13)'); R(r.xc + r.w * 0.26 - 12, r.ya, 12, r.yb - r.ya, 'rgba(26,30,46,.13)'); }
  }
  const inJ = (a, list) => list.some((r) => a > r.c - r.w / 2 - 30 && a < r.c + r.w / 2 + 30);
  for (const r of HR) if (r.main) for (let x = r.xa + 40; x < r.xb - 120; x += 150) {
    if (!inJ(x, VR.map((v) => ({ c: v.xc, w: v.w }))) && !inJ(x + 84, VR.map((v) => ({ c: v.xc, w: v.w })))) R(x, r.yc - 3, 84, 6, C.line);
  }
  for (const r of VR) if (r.main) for (let y = r.ya + 40; y < r.yb - 120; y += 150) {
    if (!inJ(y, HR.map((h) => ({ c: h.yc, w: h.w }))) && !inJ(y + 84, HR.map((h) => ({ c: h.yc, w: h.w })))) R(r.xc - 3, y, 6, 84, C.line);
  }

  // ---- the edge of the world on whichever sides of this region are the edge ----
  const hedgeBand = (x, y, w, h) => {
    R(x, y, w, h, C.out2);
    R(x + 4, y + 4, w - 8, h - 8, '#4e7a44');
    R(x + 4, y + 4, w - 8, 12, '#5f9153');
    for (let i = x + 10; i < x + w - 14; i += 24) R(i, y + 8 + ((i >> 4) % 2) * 24, 14, 10, '#3f6638');
    for (let j = y + 10; j < y + h - 14; j += 24) R(x + 8 + ((j >> 4) % 2) * 26, j, 10, 14, '#43703c');
    R(x, y, w, 3, '#6a9a5c');
  };
  const post = (x, y) => { R(x - 7, y - 26, 14, 30, C.out); R(x - 4, y - 23, 8, 24, '#8a6444'); R(x - 10, y - 30, 20, 7, C.capL); };
  const railH = (x0, x1, y) => { R(x0, y - 16, x1 - x0, 5, '#8a6444'); R(x0, y - 16, x1 - x0, 2, '#a97e58'); R(x0, y - 7, x1 - x0, 4, '#7a5a3f'); };
  const railV = (y0, y1, x) => { R(x - 2, y0, 5, y1 - y0, '#8a6444'); R(x - 2, y0, 2, y1 - y0, '#a97e58'); R(x + 4, y0, 4, y1 - y0, '#7a5a3f'); };
  const north = Math.abs(Y0 - EXT.y) < 1, south = Math.abs(Y1 - (EXT.y + EXT.h)) < 1;
  // on the coast the sea is the edge of the world, so that side gets water and not a hedge in it
  const west = Math.abs(X0 - EXT.x) < 1 && kind !== 'coast', east = Math.abs(X1 - (EXT.x + EXT.w)) < 1;
  if (north) hedgeBand(X0, EXT.y, rect.w, EDGE);
  if (south) hedgeBand(X0, EXT.y + EXT.h - EDGE, rect.w, EDGE);
  if (west) hedgeBand(EXT.x, Y0 + (north ? EDGE : 0), EDGE, rect.h - (north ? EDGE : 0) - (south ? EDGE : 0));
  if (east) hedgeBand(EXT.x + EXT.w - EDGE, Y0 + (north ? EDGE : 0), EDGE, rect.h - (north ? EDGE : 0) - (south ? EDGE : 0));
  if (north) { railH(X0, X1, FENCE.y0); for (let x = X0 + 120; x < X1; x += 240) post(x, FENCE.y0 + 2); }
  if (south) { railH(X0, X1, FENCE.y1); for (let x = X0 + 120; x < X1; x += 240) post(x, FENCE.y1 + 2); }
  if (west) { railV(Y0 + (north ? 120 : 0), Y1 - (south ? 120 : 0), FENCE.x0); for (let y = Y0 + 120; y < Y1; y += 240) post(FENCE.x0 + 2, y); }
  if (east) { railV(Y0 + (north ? 120 : 0), Y1 - (south ? 120 : 0), FENCE.x1); for (let y = Y0 + 120; y < Y1; y += 240) post(FENCE.x1 + 2, y); }
  for (const [cx, cy] of [[FENCE.x0, FENCE.y0], [FENCE.x1, FENCE.y0], [FENCE.x0, FENCE.y1], [FENCE.x1, FENCE.y1]]) {
    if (cx >= X0 - 20 && cx <= X1 + 20 && cy >= Y0 - 20 && cy <= Y1 + 20) { R(cx - 15, cy - 15, 30, 30, C.out); R(cx - 11, cy - 11, 22, 22, C.capL); R(cx - 6, cy - 6, 12, 12, C.face); }
  }
}

// ---------- the moving water ----------
// The ground is painted once into five canvases, which is why the sea in them is a still picture. This is
// the one surface that is redrawn: a strip of coast 1100 wide and the whole height of the map, covering
// the waterline and the shallows, drawn a dozen times a second from the same SHORE line the sand is drawn
// on. The deep water under it never changes, so the strip is narrow on purpose - clearing a strip costs a
// fraction of clearing the coast.
function waterLayer() {
  // wide enough for the whole ripple band, or the strip's own west edge shows as a seam in the water
  const X0 = EXT.x + 235, X1 = -8460, W = X1 - X0, H = EXT.h, Y0 = EXT.y;
  const cv = document.createElement('canvas');
  cv.className = 'plan wplan';
  cv.width = Math.round(W / PX); cv.height = Math.round(H / PX);
  cv.style.cssText = `position:absolute;left:${X0}px;top:${Y0}px;width:${W}px;height:${H}px;image-rendering:pixelated;pointer-events:none`;
  const g = cv.getContext('2d');
  const bx = (x) => (x - X0) / PX, bw = (w) => w / PX, bh = 1;
  const draw = (ms) => {
    const t = ms / 1000;
    g.clearRect(0, 0, cv.width, cv.height);
    // one canvas pixel a row, the same resolution the ground is painted at, so the waterline is a
    // curve and not a staircase of 40-unit bands
    for (let y = Y0; y < Y0 + H; y += PX) {
      const edge = SHORE(y), Y = (y - Y0) / PX;
      // the swell: the whole shallow band breathes in and out, so the waterline is never in one place
      const swell = Math.sin(t * 0.85 + y * 0.0038) * 52 + Math.sin(t * 0.47 + y * 0.0113) * 20;
      const ankle = 360 + swell * 0.45, waist = 920 + swell;
      // the same tones the painted coast uses, or the strip's own edge shows as a seam in the water
      g.fillStyle = '#3f83a8'; g.fillRect(bx(edge - 620), Y, bw(620 - ankle - 72), bh);
      // the light shallows used to start on one hard diagonal across the whole sea, which read as a
      // drawn line at playing zoom. Four short steps of the same two tones carry the change over 72 px,
      // so the eye reads depth falling away instead of an edge.
      g.fillStyle = '#4589ad'; g.fillRect(bx(edge - ankle - 72), Y, bw(18), bh);
      g.fillStyle = '#4b8fb2'; g.fillRect(bx(edge - ankle - 54), Y, bw(18), bh);
      g.fillStyle = '#5195b7'; g.fillRect(bx(edge - ankle - 36), Y, bw(18), bh);
      g.fillStyle = '#579bbb'; g.fillRect(bx(edge - ankle - 18), Y, bw(18), bh);
      g.fillStyle = '#5fa3c0'; g.fillRect(bx(edge - ankle), Y, bw(ankle - 18), bh);
      g.fillStyle = '#7cb8cd'; g.fillRect(bx(edge - 18), Y, bw(18), bh);
      // the surf itself: a line of white that runs in, breaks and pulls back
      const surf = Math.sin(t * 1.35 + y * 0.02) * 26 + Math.sin(t * 0.6 + y * 0.006) * 14;
      g.fillStyle = 'rgba(255,255,255,.62)'; g.fillRect(bx(edge - 34 + surf), Y, bw(30), bh);
      g.fillStyle = 'rgba(255,255,255,.30)'; g.fillRect(bx(edge - 84 + surf * 1.4), Y, bw(16), bh);
      // ripples drifting in, so the surface is in motion and not only the edge
      for (let k = 0; k < 2; k++) {
        const d = 120 + ((t * 46 + y * 3.1 + k * 190) % 520);
        g.fillStyle = k ? 'rgba(255,255,255,.20)' : 'rgba(255,255,255,.30)';
        g.fillRect(bx(edge - d), Y + (k ? 18 : 6) / PX, bw(30 + k * 22), 3 / PX);
      }
    }
  };
  draw(performance.now());
  let last = 0;
  const loop = (ms) => {
    if (!document.hidden && ms - last > 68) { last = ms; draw(ms); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return cv;
}

function makePlan() {
  const t0 = performance.now();
  const mk = (rect) => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(rect.w / PX); cv.height = Math.round(rect.h / PX); cv.className = 'plan';
    cv.style.cssText = `position:absolute;left:${rect.x}px;top:${rect.y}px;width:${cv.width * PX}px;height:${cv.height * PX}px;image-rendering:pixelated`;
    return cv;
  };
  const cv = mk(CORE);
  drawScene(cv, null, null);
  Promise.all([loadSheet(), loadIndoors()]).then(([s, s2]) => { drawScene(cv, s, s2); LIVE.push.apply(LIVE, boatLive()); });
  const out = [cv];
  for (const k of ['coast', 'desert', 'forest', 'park']) {
    const rc = mk(REGIONS[k]);
    rc.dataset.chunk = k;
    groundScene(rc, REGIONS[k], k);
    out.push(rc);
  }
  cv.dataset.chunk = 'core';
  out.push(waterLayer());                 // last, so the moving water sits over the painted coast
  // what the ground actually cost to paint, so it can be read off the page and not guessed at
  window.ART_PAINT_MS = Math.round(performance.now() - t0);
  return out;
}
