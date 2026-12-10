// chars.js — the people: a character design system, and the rig that draws them.
//
// The city asks this file for a body and then never thinks about it again. One call builds an element
// (CHARS.make), one call changes what the body is doing (CHARS.anim / face / sit / carry), and a single
// animation loop reads each body's own transform to work out whether it is walking, running or standing
// still. The walking, the paths, the seats, the quests and the talk button stay exactly where they were.
//
// A person is a LOOK: a small data record — height, build, skin, hair, a garment recipe, a face, what he
// carries. Looks are built by lookFor(id, hints) and are deterministic: the same id always produces the
// same person, across reloads and across devices, so a face you met yesterday is the same face.
// Adding a person is adding a row to CAST; adding a garment is one case in a switch and one drawing
// function. No animation is per-character code: the walk, the run, the sit and the idle come off the
// skeleton, and each garment decides for itself how much it swings.
//
// Art: 32x32 art pixels per frame, drawn at 3x = the same 96 world px box every body has always had, so
// no path, seat, door, shadow or nameplate in the city moves by a pixel. Feet sit on the bottom row.
(function () {
  'use strict';

  const F = 32;              // a frame is 32x32 art pixels
  const S = 3;               // ... drawn at 3x, so a body still stands in a 96px box
  const OUT = '#2a1e15';     // the outline: the same warm dark the walls are outlined with

  // ---------- colour ----------
  const rgb = (h) => {
    if (typeof h !== 'string') return [128, 128, 128];
    if (h[0] === '#') return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(h);
    return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
  };
  const shade = (c, k) => { const a = rgb(c); return [a[0] * (1 - k) + 26 * k, a[1] * (1 - k) + 18 * k, a[2] * (1 - k) + 12 * k]; };
  const lit = (c, k) => { const a = rgb(c); return [a[0] + (255 - a[0]) * k, a[1] + (246 - a[1]) * k, a[2] + (232 - a[2]) * k]; };
  const hexOf = (a) => '#' + a.map((v) => { const s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  const dark = (c, k) => hexOf(shade(c, k));
  const mixc = (a, b, k) => { const A = rgb(a), B = rgb(b); return hexOf([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]); };
  const light = (c, k) => hexOf(lit(c, k));

  // Egyptian skin from the Delta to Upper Egypt, and the hair that goes with it: black, dark brown, a
  // warm brown, and the grey that comes with age. Cloth is the palette the city already draws in.
  const SKIN = ['#f0d2b6', '#e7c1a1', '#d9a97f', '#c99572', '#b07a55', '#9c6b4c', '#7a5039'];
  // The outline is #2a1e15. Black hair drawn as #201a16 is the same value as the outline, so a head
  // whose hair sits at that value reads as one dark blob and the face disappears inside it. Every hair
  // below is a warm brown dark enough to read as black hair at 3x and light enough to separate from the
  // line around it.
  const HAIR = ['#3b2c22', '#463227', '#523828', '#5e4230', '#7a5638', '#9a948c'];

  // ---------- the mask ----------
  // Every limb is laid into a byte grid first, then shaded, seamed and outlined in one pass, so a body
  // reads as one silhouette with parts you can tell apart instead of a pile of rectangles.
  const M = function () { this.a = new Uint8Array(F * F); };
  M.prototype.set = function (x, y, id) { if (x >= 0 && y >= 0 && x < F && y < F) this.a[y * F + x] = id; };
  M.prototype.get = function (x, y) { return (x < 0 || y < 0 || x >= F || y >= F) ? 0 : this.a[y * F + x]; };
  M.prototype.rect = function (x, y, w, h, id) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, id);
  };
  M.prototype.line = function (x0, y0, x1, y1, w, id) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.rect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, 1, id);
    }
  };

  // The pass that makes a figure read at 3x: every part is filled flat, and every empty pixel that
  // touches the body becomes one dark outline. Shading is not automatic: the parts that need a shadow
  // draw it themselves, in a shadow id, so a coat has a fold where a fold belongs instead of a dark
  // edge on every single rectangle.
  function compose(m, pal, ctx) {
    const img = ctx.createImageData(F, F), d = img.data;
    const put = (i, c) => { const o = i * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
      const i = y * F + x, id = m.a[i];
      if (!id) {
        if (m.get(x - 1, y) || m.get(x + 1, y) || m.get(x, y - 1) || m.get(x, y + 1)) put(i, OUT_RGB);
        continue;
      }
      put(i, pal[id] || pal[4]);
    }
    ctx.putImageData(img, 0, 0);
  }
  const OUT_RGB = rgb(OUT);

  // ---------- the looks: the design system ----------
  // A look is data. Nothing below this table knows about a doctor or a merchant: the drawing code only
  // knows garments, hair, faces and what a hand is holding.
  const CAST = {
    'د. سامية': {
      h: 'tall', build: 'slim', skin: SKIN[1], hair: HAIR[1], hairStyle: 'long', glasses: true,
      top: { kind: 'blouse', c: '#a8c6d4' }, bottom: { kind: 'trousers', c: '#3f4a58' },
      outer: { kind: 'labcoat', c: '#f4f0e8' }, shoes: '#cfc8bb',
      acc: ['stethoscope', 'badge'], gait: { stride: 1, bob: 1, sway: 1 },
    },
    'طالب': {
      h: 'mid', build: 'slim', skin: SKIN[3], hair: HAIR[0], hairStyle: 'short',
      top: { kind: 'hoodie', c: '#5c6b4a' }, bottom: { kind: 'jeans', c: '#3d5570' },
      shoes: '#e6e0d4', acc: ['backpack'], gait: { stride: 1.1, bob: 1, sway: 0.8 },
    },
    'سعيد التاجر': {
      h: 'mid', build: 'heavy', skin: SKIN[5], hair: HAIR[4], hairStyle: 'short', beard: 'moustache',
      robe: { kind: 'galabeya', c: '#efe8d6', trim: '#cfc2a4' }, outer: { kind: 'vest', c: '#6b4a2f' },
      shoes: '#5a4632', head: { kind: 'turban', c: '#f2ecdd' }, acc: [], gait: { stride: 0.85, bob: 1, sway: 1.25 },
    },
    'شرطي': {
      h: 'tall', build: 'normal', skin: SKIN[3], hair: HAIR[0], hairStyle: 'short', beard: 'moustache',
      top: { kind: 'uniform', c: '#2f3f5c' }, bottom: { kind: 'uniform', c: '#28364e' },
      shoes: '#221c18', head: { kind: 'policecap', c: '#2a3854' }, acc: ['belt', 'badge'], gait: { stride: 0.95, bob: 0.6, sway: 0.5 },
    },
    // the rest of the cast, on the same rig
    'حسن': { h: 'mid', build: 'normal', skin: SKIN[4], hair: HAIR[1], hairStyle: 'short', beard: 'stubble',
      top: { kind: 'tshirt', c: '#6d7f6a' }, outer: { kind: 'hiviz', c: '#d9a83a' }, bottom: { kind: 'trousers', c: '#4b4a46' }, shoes: '#2f2a25', acc: [], gait: { stride: 1, bob: 1, sway: 1 } },
    'منى': { h: 'mid', build: 'slim', skin: SKIN[2], hair: HAIR[1], hairStyle: 'long', head: { kind: 'hijab', c: '#b4767a' },
      top: { kind: 'blouse', c: '#7d6f9a' }, bottom: { kind: 'skirt', c: '#3f4a58' }, shoes: '#3a2f28', acc: ['bag'], gait: { stride: 0.9, bob: 1, sway: 1.1 } },
    'سعيد': { h: 'mid', build: 'normal', skin: SKIN[4], hair: HAIR[2], hairStyle: 'short', beard: 'moustache',
      top: { kind: 'shirt', c: '#c8c2b4' }, bottom: { kind: 'trousers', c: '#3c4048' }, shoes: '#2f2a25', head: { kind: 'cap', c: '#4a5a6a' }, acc: [], gait: { stride: 1, bob: 1, sway: 1 } },
    'نادية': { h: 'short', build: 'normal', skin: SKIN[2], hair: HAIR[1], hairStyle: 'bun', head: { kind: 'hijab', c: '#c9b79a' },
      top: { kind: 'blouse', c: '#a2543f' }, bottom: { kind: 'skirt', c: '#4c4d58' }, shoes: '#3a2f28', acc: ['bag'], gait: { stride: 0.9, bob: 1, sway: 1.1 } },
    'عبده': { h: 'short', build: 'slim', skin: SKIN[3], hair: HAIR[0], hairStyle: 'curly',
      top: { kind: 'tshirt', c: '#4c6f8a' }, bottom: { kind: 'shorts', c: '#6d5c49' }, shoes: '#2f2a25', acc: [], gait: { stride: 1.3, bob: 1.2, sway: 1 } },
    'سمير': { h: 'mid', build: 'normal', skin: SKIN[3], hair: HAIR[3], hairStyle: 'part', beard: 'moustache',
      top: { kind: 'shirt', c: '#8b9a6b' }, bottom: { kind: 'trousers', c: '#4b5563' }, shoes: '#2f2a25', acc: [], gait: { stride: 0.95, bob: 1, sway: 1 } },
    'هانم': { h: 'short', build: 'normal', skin: SKIN[2], hair: HAIR[2], hairStyle: 'long', head: { kind: 'hijab', c: '#6d7d74' },
      top: { kind: 'blouse', c: '#b0765a' }, bottom: { kind: 'skirt', c: '#3f4a58' }, shoes: '#3a2f28', acc: ['bag'], gait: { stride: 0.9, bob: 1, sway: 1.1 } },
    'فؤاد': { h: 'mid', build: 'heavy', skin: SKIN[4], hair: HAIR[3], hairStyle: 'short', beard: 'full',
      robe: { kind: 'galabeya', c: '#dfe3e6', trim: '#c3c9cc' }, outer: { kind: 'vest', c: '#5b6472' }, shoes: '#4a3a2c', acc: [], gait: { stride: 0.8, bob: 1, sway: 1.3 } },
    'كابتن رجب': { h: 'mid', build: 'normal', skin: SKIN[4], hair: HAIR[3], hairStyle: 'short', beard: 'moustache',
      top: { kind: 'sport', c: '#c0392b' }, bottom: { kind: 'shorts', c: '#2f3f5c' }, shoes: '#e6e0d4', acc: [], gait: { stride: 1, bob: 1, sway: 0.9 } },
    'مروان': { h: 'short', build: 'slim', skin: SKIN[3], hair: HAIR[0], hairStyle: 'curly',
      top: { kind: 'sport', c: '#3f6b58' }, bottom: { kind: 'shorts', c: '#2f3a44' }, shoes: '#e6e0d4', acc: [], gait: { stride: 1.35, bob: 1.2, sway: 1 } },
  };

  // the office staff, by the tag the city already gives them
  const BY_JOB = {
    'طبيب': 'د. سامية', 'تمريض': 'د. سامية', 'أستاذة': 'منى', 'طالبة': 'هانم', 'طالب': 'طالب',
    'شرطة': 'شرطي', 'أمن': 'شرطي', 'موظف': 'سمير', 'موظفة': 'منى', 'نظافة': 'حسن', 'مغسلة': 'نادية',
    'سواق': 'سعيد', 'زبونة': 'نادية', 'مدرب الفريق': 'كابتن رجب', 'شايل الكورة': 'مروان',
  };

  // a person the table does not name still gets a face of his own, from his own id
  const hashOf = (s) => { let x = 7; for (const ch of String(s)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };
  const HS = ['short', 'short', 'part', 'bun', 'curly', 'long'];
  const TOPS = ['#3f6b58', '#6f8796', '#b0765a', '#5a5f86', '#8b9a6b', '#c19a5b', '#a2543f', '#4c6f8a'];
  const BOTS = ['#5b6472', '#6d5c49', '#4b5563', '#7d6b56', '#4c4d58'];
  const LOOKS = new Map();

  function lookFor(id, hints) {
    const key = String(id || 'x');
    const named = (hints && hints.name) || '';
    const job = (hints && hints.job) || '';
    const stamp = key + '|' + named + '|' + job;
    const had = LOOKS.get(stamp);
    if (had) return had;
    let L = CAST[named] || (BY_JOB[job] && CAST[BY_JOB[job]]);
    if (!L) {
      const k = hashOf(stamp);
      const female = /ة$|هانم|منى|نادية|سامية/.test(named) || /موظفة|مغسلة|طالبة|زبونة|أستاذة|تمريض/.test(job);
      L = {
        h: ['short', 'mid', 'mid', 'tall'][k % 4], build: ['slim', 'normal', 'normal', 'heavy'][(k >>> 2) % 4],
        skin: SKIN[(k >>> 4) % SKIN.length], hair: HAIR[(k >>> 6) % 5], hairStyle: HS[(k >>> 8) % HS.length],
        top: { kind: ['shirt', 'tshirt', 'blouse'][(k >>> 10) % 3], c: TOPS[(k >>> 12) % TOPS.length] },
        bottom: { kind: female ? 'skirt' : 'trousers', c: BOTS[(k >>> 14) % BOTS.length] },
        shoes: '#2f2a25', acc: [], gait: { stride: 1, bob: 1, sway: 1 },
      };
      // ---- the street's own variation, so a city of unnamed people is not a city of one man ----
      // Everything below comes from the same hash, so it is still stable per person and costs nothing
      // at run time. A galabeya for the men who read as baladi, a hijab or long hair for the women,
      // caps, glasses, a beard now and then: the difference a name does not supply.
      // The bits above bit 20 of that hash are almost always zero for short Arabic ids, so reading the
      // variation out of them made every unnamed man on the street the same man. Mix the hash first and
      // then take low bits: the choices below are then independent of each other and of the id's length.
      const mix = (x) => {
        x = (x ^ (x >>> 16)) >>> 0; x = Math.imul(x, 0x7feb352d) >>> 0;
        x = (x ^ (x >>> 15)) >>> 0; x = Math.imul(x, 0x846ca68b) >>> 0;
        return (x ^ (x >>> 16)) >>> 0;
      };
      const k2 = mix((k ^ 0x9e3779b9) >>> 0);
      const old = /(?:^|\s)(الحاج|عم |حاج |شيخ)/.test(named) || /تاجر|سواق|بواب|عامل|جزار|فلاح/.test(job);
      if (!female && ((k2 >>> 4) % 5 === 0 || (old && (k2 >>> 6) % 3 !== 0))) {
        // a galabeya with a waistcoat over it: the Saidi and the baladi street, not a shirt
        L.robe = { kind: 'galabeya', c: ['#efe8d6', '#e6e2d6', '#dfe3e6', '#e9dfc9'][(k2 >>> 8) % 4], trim: '#cfc2a4' };
        L.outer = { kind: 'vest', c: ['#6b4a2f', '#5b6472', '#4a3f52'][(k2 >>> 11) % 3] };
        L.head = { kind: 'turban', c: ['#f2ecdd', '#e4dcc6'][(k2 >>> 14) % 2] };
      } else if (female) {
        if ((k2 >>> 3) % 4 !== 3) L.head = { kind: 'hijab', c: ['#b4767a', '#c9b79a', '#6d7d74', '#8d7f9e', '#a8683f', '#d8cfc0'][(k2 >>> 8) % 6] };
        else L.hairStyle = 'long';
      } else if ((k2 >>> 5) % 3 === 0) {
        L.head = { kind: 'cap', c: ['#4a5a6a', '#6b4a2f', '#3f4a3f'][(k2 >>> 17) % 3] };
      }
      if (!female && (k2 >>> 20) % 5 === 0) L.glasses = true;
      L.beard = !female ? ['none', 'none', 'moustache', 'full'][(k2 >>> 24) % 4] : 'none';
      if (!female && !L.robe && (k2 >>> 27) % 7 === 0) L.outer = { kind: 'hiviz', c: '#d9a83a' };
    }
    LOOKS.set(stamp, L);
    return L;
  }

  // ---------- the skeleton ----------
  // Height and build pick the lengths; every drawing routine reads these and nothing else. A head is
  // about a fifth of the body, which is what an adult reads as at this size — a bigger head is a child.
  const HGT = { short: [7, 8, 10], mid: [8, 9, 11], tall: [8, 10, 12] };     // head, torso, legs+feet
  function rigOf(L) {
    const hb = HGT[L.h] || HGT.mid;
    const headH = hb[0], torsoLen = hb[1], legLen = hb[2];
    const heavy = L.build === 'heavy', slim = L.build === 'slim';
    const hipY = 31 - legLen;
    const shY = hipY - torsoLen;
    const neckY = shY - 1;
    const headTop = neckY - headH;
    return {
      cx: 16, headH: headH, torsoLen: torsoLen, legLen: legLen,
      hipY: hipY, shY: shY, neckY: neckY, headTop: headTop, ankleY: 30,
      shW: heavy ? 13 : slim ? 9 : 11,
      waistW: heavy ? 10 : slim ? 7 : 8,
      hipW: heavy ? 11 : slim ? 8 : 9,
      headW: heavy ? 7 : slim ? 5 : 6,
      legW: 3, armW: 2, spread: heavy ? 2 : 1,
    };
  }

  // ---------- the poses ----------
  // Four-frame walk and run, two idle frames and two seated frames, in art pixels. dx moves a foot
  // forward (+ is the way he faces), lift raises it off the ground, bob lifts the whole body.
  const POSE = {
    idle0: { l: [0, 0], r: [0, 0], aL: 0, aR: 0, bob: 0 },
    idle1: { l: [0, 0], r: [0, 0], aL: 0, aR: 0, bob: -1 },
    walk0: { l: [2, 0], r: [-2, 0], aL: -2, aR: 2, bob: 0 },
    walk1: { l: [0, 0], r: [0, 2], aL: 0, aR: 0, bob: -1 },
    walk2: { l: [-2, 0], r: [2, 0], aL: 2, aR: -2, bob: 0 },
    walk3: { l: [0, 2], r: [0, 0], aL: 0, aR: 0, bob: -1 },
    run0: { l: [3, 0], r: [-3, 1], aL: -3, aR: 3, bob: -1, lean: 1 },
    run1: { l: [0, 1], r: [0, 3], aL: 0, aR: 0, bob: -2, lean: 1 },
    run2: { l: [-3, 1], r: [3, 0], aL: 3, aR: -3, bob: -1, lean: 1 },
    run3: { l: [0, 3], r: [0, 1], aL: 0, aR: 0, bob: -2, lean: 1 },
    sit0: { l: [0, 0], r: [0, 0], aL: 0, aR: 0, bob: 0, sit: 1 },
    sit1: { l: [0, 0], r: [0, 0], aL: 0, aR: 0, bob: -1, sit: 1 },
    // in the sea: a crawl. One arm reaches forward while the other pulls back past the hip, the legs
    // flutter behind him and the whole body rides the swell instead of stepping through it. Treading
    // water is the same body with the arms out and no forward lean, so a man standing still in the sea
    // is not a man walking on the spot with his legs in the water.
    swim0: { l: [2, 0], r: [-2, 1], aL: 4, aR: -4, bob: -1, lean: 2 },
    swim1: { l: [0, 1], r: [0, 1], aL: 1, aR: -1, bob: -2, lean: 2 },
    swim2: { l: [-2, 1], r: [2, 0], aL: -4, aR: 4, bob: -1, lean: 2 },
    swim3: { l: [0, 1], r: [0, 1], aL: -1, aR: 1, bob: -2, lean: 2 },
    tread0: { l: [1, 1], r: [-1, 1], aL: 3, aR: -3, bob: 0, lean: 0 },
    tread1: { l: [-1, 1], r: [1, 1], aL: 2, aR: -2, bob: -1, lean: 0 },
  };
  const STEPS = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'run0', 'run1', 'run2', 'run3', 'sit0', 'sit1',
    'swim0', 'swim1', 'swim2', 'swim3', 'tread0', 'tread1'];
  const DIRS = ['down', 'up', 'left', 'right'];

  // the palette a look draws with: each part has a base colour and a shadow, and nothing else
  function paletteOf(L) {
    const top = L.robe ? L.robe.c : ((L.top && L.top.c) || '#5b6472');
    const bot = (L.bottom && L.bottom.c) || '#4b5563';
    const out = (L.outer && L.outer.c) || top;
    const skin = L.skin, hair = L.hair;
    return {
      1: rgb(skin), 2: shade(skin, 0.22), 3: rgb(hair), 13: lit(hair, 0.25),
      4: rgb(top), 14: shade(top, 0.24),
      5: rgb(bot), 15: shade(bot, 0.24),
      6: rgb(L.shoes || '#2f2a25'), 16: shade(L.shoes || '#2f2a25', 0.35),
      7: rgb(out), 17: shade(out, 0.20),
      8: rgb((L.robe && L.robe.trim) || lit(top, 0.45)), 9: rgb('#f4efe4'), 19: rgb('#d8d0c0'),
      10: rgb((L.head && L.head.c) || '#d9cfc0'), 20: shade((L.head && L.head.c) || '#d9cfc0', 0.22),
      11: rgb('#c8a13c'), 12: rgb('#33291f'), 18: rgb('#4a3d31'),
      22: shade(out, 0.34),
    };
  }

  // ---------- one frame ----------
  // dir is down/up/left/right (left is drawn as right and mirrored), step is a key of POSE.
  // Flat parts, one outline, and a shadow drawn where a fold or the far side of the body would be.
  function paint(L, dir, step) {
    const R = rigOf(L), P = POSE[step] || POSE.idle0;
    const side = dir === 'left' || dir === 'right';
    const back = dir === 'up';
    const m = new M();
    const sway = (L.gait && L.gait.sway) || 1;
    const bob = Math.round((P.bob || 0) * ((L.gait && L.gait.bob) || 1));
    const drop = P.sit ? 4 : 0;
    const hipY = R.hipY + bob + drop, shY = R.shY + bob + drop, neckY = R.neckY + bob + drop, headTop = R.headTop + bob + drop;
    const cx = R.cx, lean = P.lean || 0;
    const seated = !!P.sit;
    const coat = L.outer && (L.outer.kind === 'labcoat' || L.outer.kind === 'coat');
    const bodyId = L.robe ? 4 : (L.outer ? 7 : 4);
    const bodySh = L.outer ? 17 : 14;
    const shL = cx - Math.floor(R.shW / 2) - lean;      // the left edge of the shoulders

    // ---- legs: two columns with a gap between them, the far one in shade ----
    const legAt = (g, x0, id, sh) => {
      const dx = side ? g[0] : Math.round(g[0] * 0.6);
      const lift = g[1] || 0;
      const footY = R.ankleY - lift;
      const kneeY = Math.round((hipY + footY) / 2);
      const kneeX = x0 + Math.round(dx * 0.5);
      const footX = x0 + dx;
      m.line(x0, hipY, kneeX, kneeY, R.legW, id);
      m.line(kneeX, kneeY, footX, footY - 1, R.legW, id);
      m.rect(footX, kneeY, 1, footY - kneeY - 1, sh);                 // the shaded inner side
      const toe = side ? (dir === 'right' ? 1 : -1) : 0;
      m.rect(footX - 1 + (toe < 0 ? -1 : 0), footY - 1, R.legW + 2, 2, 6);
      return { x: footX, y: footY };
    };
    const hidden = L.robe || (L.bottom && L.bottom.kind === 'skirt');
    const lx = side ? cx - 3 : cx - 4 - R.spread, rx = side ? cx + 1 : cx + 2 + R.spread;
    legAt(P.l, lx, hidden ? 1 : 5, hidden ? 2 : 15);
    legAt(P.r, rx, hidden ? 2 : 5, hidden ? 2 : 15);

    // ---- an arm: sleeve from the shoulder, a cuff, and the hand ----
    const arm = (x0, dx, id, sh, cuff, inner) => {
      const handY = shY + R.torsoLen - 2;
      const ex = x0 + Math.round(dx * 0.5), ey = Math.round((shY + handY) / 2);
      const hx = x0 + dx;
      m.line(x0, shY + 1, ex, ey, R.armW, id);
      m.line(ex, ey, hx, handY - 1, R.armW, id);
      // the side of the arm that faces the body is in shade: that line is what keeps an arm an arm
      const sx = inner > 0 ? hx + R.armW - 1 : hx;
      m.rect(sx, shY + 2, 1, handY - shY - 2, sh);
      m.rect(sx, shY + 2, 1, handY - shY - 2, 18);
      if (cuff) m.rect(hx, handY - 2, R.armW, 1, 19);
      m.rect(hx, handY, R.armW, 2, 1);
      m.rect(hx + 1, handY, 1, 2, 2);
      return { x: hx, y: handY };
    };
    const swing = side ? (dir === 'right' ? 1 : -1) : 1;
    const cuff = coat || (L.top && L.top.kind === 'uniform');
    // A sleeve is never the flat colour of the chest it hangs from: on a white labcoat the arm vanished
    // into the coat and the figure read as a box with a head. The arm is drawn one step darker than the
    // garment it belongs to, so every garment gets a shoulder line for free.
    const armId = (coat || L.outer) ? 17 : 14;
    const armX = Math.ceil(R.shW / 2) + 1;
    if (side) arm(cx - 1, (-P.aR * swing) * sway, armId, bodySh, cuff, 1);

    // ---- the robe: one skirt from the shoulders to the ankles, feet under the hem ----
    if (L.robe) {
      const hem = R.ankleY - 2;
      const swingHem = Math.round((P.l[0] - P.r[0]) * 0.55 * sway);
      for (let y = shY; y <= hem; y++) {
        const t = (y - shY) / (hem - shY);
        const ww = Math.round(R.shW - 2 + t * (R.hipW + 4 - (R.shW - 2)));
        const off = Math.round(t * swingHem);
        m.rect(cx - Math.floor(ww / 2) + off, y, ww, 1, 4);
      }
      for (let y = shY + 3; y <= hem; y++) {
        const t = (y - shY) / (hem - shY);
        const ww = Math.round(R.shW - 2 + t * (R.hipW + 4 - (R.shW - 2)));
        const off = Math.round(t * swingHem);
        m.rect(cx + Math.floor(ww / 2) - 2 + off, y, 1, 1, 14);
        m.rect(cx + 1 + off, y, 1, 1, 14);
      }
      m.rect(cx - 3, shY, 6, 2, 8);                                   // the collar
      m.rect(cx - 1, shY + 2, 2, 3, 1);                               // the throat
      m.rect(cx, shY + 2, 1, 3, 2);
    } else {
      // ---- torso: shoulders, a waist, hips; the shoulder line slopes by one pixel ----
      for (let y = shY; y <= hipY; y++) {
        const t = (y - shY) / Math.max(1, hipY - shY);
        const ww = Math.round(R.shW + (R.waistW - R.shW) * Math.min(1, t * 1.6));
        m.rect(cx - Math.floor(ww / 2) - lean, y, ww, 1, bodyId);
      }
      m.set(shL - 1, shY + 1, bodyId); m.set(shL + R.shW + lean, shY + 1, bodyId);
      m.rect(cx + Math.floor(R.shW / 2) - 2 - lean, shY + 1, 1, hipY - shY - 1, bodySh);
      m.rect(cx - Math.floor(R.hipW / 2), hipY, R.hipW, 1, L.bottom ? 5 : bodyId);
      if (coat) {
        // The coat is open down the front. The seam used to be drawn in the coat's own shade, which on a
        // near-white labcoat is a white line on white: the coat read as one box with a head on it. The
        // seam and the lapels are now a real shade of the coat, the lapels run down either side of the
        // opening, and the blouse under it shows in the V.
        m.rect(cx - lean, shY + 3, 1, hipY - shY - 2, 22);
        m.rect(cx - 4, shY, 2, 1, 22); m.rect(cx + 2, shY, 2, 1, 22);
        m.rect(cx - 4, shY + 1, 1, 2, 22); m.rect(cx + 3, shY + 1, 1, 2, 22);
        m.rect(cx - 3, shY, 1, 1, 9); m.rect(cx + 2, shY, 1, 1, 9);
        m.rect(cx - 2, shY + 1, 1, 3, 4); m.rect(cx + 1, shY + 1, 1, 3, 4);
      } else {
        m.rect(cx - 3, shY, 6, 1, 8);                                 // the collar
        m.rect(cx - 1, shY + 1, 2, 1, 19);
      }
      if (L.top && L.top.kind === 'shirt') { m.rect(cx - 1, shY + 2, 1, 3, 19); }
      if (L.top && L.top.kind === 'hoodie') { m.rect(cx - 4, shY - 1, 8, 2, 4); m.rect(cx - 4, shY + 1, 8, 1, 14); }
      if (L.top && L.top.kind === 'sport') { m.rect(cx - 1, shY + 1, 2, 1, 9); m.rect(cx - 3, shY + 1, 1, 2, 9); m.rect(cx + 3, shY + 1, 1, 2, 9); }
      if (L.top && L.top.kind === 'uniform') {
        m.rect(shL, shY + 1, 2, 1, 11); m.rect(shL + R.shW - 2, shY + 1, 2, 1, 11);
        m.rect(cx - lean, shY + 2, 1, 3, 8);
      }
      if (L.bottom && L.bottom.kind === 'jeans') m.rect(cx - Math.floor(R.hipW / 2), hipY, R.hipW, 1, 15);
    }

    // ---- the vest over the robe or the shirt: two panels, the garment showing between them ----
    if (L.outer && L.outer.kind === 'vest') {
      const w = R.shW - 2;
      for (let y = shY + 1; y < hipY + 2; y++) {
        m.rect(cx - Math.floor(w / 2) - lean, y, 2, 1, 7);
        m.rect(cx + Math.floor(w / 2) - 2 - lean, y, 2, 1, 7);
        m.rect(cx + Math.floor(w / 2) - 2 - lean, y, 1, 1, 17);
      }
      m.rect(cx - Math.floor(w / 2) - lean, shY + 1, w, 1, 7);
    }
    if (L.outer && L.outer.kind === 'hiviz') {
      m.rect(shL + 1, shY + 1, R.shW - 2, 4, 7);
      m.rect(shL + 1, shY + 2, R.shW - 2, 1, 9);
      m.rect(shL + 1, shY + 4, R.shW - 2, 1, 9);
    }
    if (L.acc && L.acc.indexOf('belt') >= 0) {
      m.rect(cx - Math.floor(R.waistW / 2) - 1, hipY - 1, R.waistW + 2, 1, 12);
      m.rect(cx - 1, hipY - 1, 2, 1, 11);
    }

    // ---- the coat hangs below the waist as two panels that swing ----
    if (coat) {
      const hem = Math.min(30, hipY + (L.outer.kind === 'labcoat' ? 5 : 8));
      const swingC = Math.round((P.l[0] - P.r[0]) * 0.4 * sway);
      for (let y = hipY; y < hem; y++) {
        const t = (y - hipY) / (hem - hipY);
        const off = Math.round(swingC * t);
        const ww = Math.round(R.hipW + 1 + t * 2);
        m.rect(cx - Math.floor(ww / 2) + off, y, 2, 1, 7);
        m.rect(cx + Math.floor(ww / 2) - 2 + off, y, 2, 1, 7);
        m.rect(cx + Math.floor(ww / 2) - 2 + off, y, 1, 1, 17);
      }
    }

    // ---- neck and head ----
    m.rect(cx - 1, neckY, 2, 2, 1);
    m.rect(cx, neckY, 1, 2, 2);
    const hw = R.headW, hx = cx - Math.floor(hw / 2);
    m.rect(hx, headTop + 1, hw, R.headH - 1, 1);
    if (!side) { m.set(hx - 1, headTop + 3, 1); m.set(hx + hw, headTop + 3, 1); }

    const hd = L.head;
    if (hd && hd.kind === 'turban') {
      m.rect(hx - 1, headTop - 1, hw + 2, 3, 10);
      m.rect(hx - 1, headTop + 2, hw + 2, 1, 10);
      m.rect(hx - 1, headTop - 1, hw + 2, 1, 20);
      m.rect(hx + hw - 1, headTop - 1, 2, 2, 8);
      if (side) m.rect(hx + (dir === 'right' ? hw : -2), headTop, 2, 3, 20);
    } else if (hd && hd.kind === 'policecap') {
      m.rect(hx - 1, headTop, hw + 2, 2, 10);
      m.rect(hx - 1, headTop, hw + 2, 1, 20);
      m.rect(hx - 1, headTop + 2, hw + 2, 1, 12);
      if (side) m.rect(hx + (dir === 'right' ? hw : -2), headTop + 2, 3, 1, 12);
      else m.rect(cx - 1, headTop + 1, 2, 1, 11);
    } else if (hd && hd.kind === 'cap') {
      m.rect(hx - 1, headTop, hw + 2, 2, 10);
      m.rect(hx - 1, headTop, hw + 2, 1, 20);
      if (side) m.rect(hx + (dir === 'right' ? hw : -2), headTop + 2, 2, 1, 10);
    } else if (hd && hd.kind === 'hijab') {
      m.rect(hx - 1, headTop, hw + 2, R.headH - 1, 10);
      m.rect(hx - 1, headTop, hw + 2, 2, 10);
      m.rect(hx + hw, headTop + 1, 1, R.headH - 2, 20);
      m.rect(cx - Math.floor(R.shW / 2) - 1, shY - 1, R.shW + 2, 2, 10);      // the drape
      m.rect(cx + Math.floor(R.shW / 2) - 1, shY, 1, 2, 20);
      if (side) m.rect(cx + (dir === 'right' ? 1 : -2), headTop + 1, 3, R.headH - 2, 1);
      else m.rect(cx - 2, headTop + 2, 4, R.headH - 3, 1);
    } else {
      const st = L.hairStyle || 'short';
      m.rect(hx, headTop, hw, 2, 3);
      m.rect(hx + hw - 1, headTop, 1, 2, 13);
      if (st === 'curly') { m.rect(hx - 1, headTop - 1, hw + 2, 1, 3); m.rect(hx - 1, headTop + 1, 1, 2, 3); m.rect(hx + hw, headTop + 1, 1, 2, 3); }
      if (back) m.rect(hx, headTop + 1, hw, R.headH - 2, 3);
      else if (st === 'long' || st === 'bun') {
        m.rect(hx - 1, headTop + 1, 1, 4, 3);
        m.rect(hx + hw, headTop + 1, 1, 4, 3);
        // a full-width band across the face at headTop+4 covered the eyes and the mouth: long hair falls
        // down the sides, past the jaw, and leaves the face open
        if (st === 'long') { m.rect(hx - 1, headTop + 1, 1, R.headH + 1, 3); m.rect(hx + hw, headTop + 1, 1, R.headH + 1, 3); }
        if (st === 'bun') m.rect(cx - 2, headTop - 1, 4, 2, 3);
      } else if (st === 'part') {
        m.rect(hx, headTop + 2, 2, 1, 3);
        m.rect(hx + hw - 1, headTop + 2, 1, 2, 3);
      } else {
        m.rect(hx - 1, headTop + 2, 1, 2, 3);
        m.rect(hx + hw, headTop + 2, 1, 2, 3);
      }
      if (L.beard === 'full') m.rect(hx + 1, headTop + R.headH - 2, hw - 2, 2, 3);
    }

    // ---- the front arm, over the body ----
    let hand;
    if (side) hand = arm(cx - 1, (P.aR * swing) * sway, armId, bodySh, cuff, 1);
    else {
      arm(cx - armX, -Math.round(P.aL * 0.5), armId, bodySh, cuff, 1);
      hand = arm(cx + armX - R.armW, Math.round(P.aR * 0.5), armId, bodySh, cuff, -1);
    }

    // ---- the seated pose: the thighs go forward, the shins come down ----
    if (seated) {
      m.rect(cx - 8, hipY + 1, 16, 32 - hipY - 1, 0);
      const seatY = hipY + 1;
      const legC = hidden ? 1 : 5, legS = hidden ? 2 : 15;
      if (side) {
        m.rect(cx - 2, seatY, 6, 2, legC);
        m.rect(cx + 2, seatY, 2, 2, legS);
        m.line(cx + 4, seatY, cx + 4, seatY + 3, 2, legC);
        m.rect(cx + 3, seatY + 3, 5, 2, 6);
      } else {
        for (const sgn of [-1, 1]) {
          m.rect(cx + sgn * 2 - (sgn > 0 ? 0 : 2), seatY, 2, 2, legC);
          m.line(cx + sgn * 2, seatY, cx + sgn * 2, seatY + 3, 2, legC);
          m.rect(cx + sgn * 2 - 1, seatY + 3, 4, 2, 6);
        }
      }
    }

    return { m: m, pal: paletteOf(L), R: R, dir: dir, side: side, back: back, P: P,
      hipY: hipY, shY: shY, neckY: neckY, headTop: headTop, hx: hx, hw: hw, hand: hand };
  }

  // ---------- one frame, finished: mask, shade, then the details a face needs ----------
  function frameCanvas(L, dir, step) {
    const cv = document.createElement('canvas');
    cv.width = F; cv.height = F;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const f = paint(L, dir === 'left' ? 'right' : dir, step);
    compose(f.m, f.pal, ctx);
    const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
    const R = f.R, hx = f.hx, hw = f.hw, top = f.headTop, cx = R.cx;
    const eye = '#241c17', skinD = dark(L.skin, 0.32);
    const kind = (L.head && L.head.kind) || 'hair';
    const covered = kind === 'hijab';
    const fx = covered ? cx - 2 : hx, fw = covered ? 4 : hw;
    const eyeY = top + (kind === 'turban' ? 3 : 2);
    if (!f.back) {
      if (f.side) {
        const e = dir === 'right' ? fx + fw - 2 : fx + 1;
        px(e, eyeY, eye);
        px(dir === 'right' ? fx + fw - 1 : fx, eyeY + 1, skinD);
      } else {
        px(fx + 1, eyeY, eye); px(fx + fw - 2, eyeY, eye);
        px(fx + Math.floor(fw / 2), eyeY + 1, skinD);
        px(fx + Math.floor(fw / 2), eyeY + 2, dark(L.skin, 0.5));
      }
      if (L.glasses) {
        // A head here is five to seven art pixels wide. A lens plus a bridge plus a lens is three of
        // those in one row, which is a bar across the face, not glasses. So the frame is a light rim
        // one row above each eye, the eye behind it is the dark of an eye seen through glass, and the
        // bridge is drawn only on the heads wide enough to hold it.
        const rim = '#cbd1da', glass = '#3a3f4a';
        if (f.side) { px(fx + fw - 2, eyeY - 1, rim); px(fx + fw - 2, eyeY, glass); }
        else {
          px(fx + 1, eyeY - 1, rim); px(fx + fw - 2, eyeY - 1, rim);
          px(fx + 1, eyeY, glass); px(fx + fw - 2, eyeY, glass);
          if (fw >= 6) px(fx + Math.floor(fw / 2), eyeY - 1, rim);
        }
      }
      if (L.beard === 'moustache') {
        if (f.side) px(fx + fw - 2, eyeY + 2, L.hair);
        else { px(fx + 1, eyeY + 2, L.hair); px(fx + fw - 2, eyeY + 2, L.hair); px(fx + Math.floor(fw / 2), eyeY + 2, L.hair); }
      }
      if (L.beard === 'stubble') {
        for (let x = fx + 1; x < fx + fw - 1; x += 2) px(x, eyeY + 3, mixc(L.skin, L.hair, 0.5));
      }
    }
    const acc = L.acc || [];
    if (acc.indexOf('stethoscope') >= 0 && !f.back) {
      px(cx - 2, f.shY + 1, '#2b3038'); px(cx + 1, f.shY + 1, '#2b3038');
      px(cx - 2, f.shY + 2, '#2b3038'); px(cx + 1, f.shY + 2, '#2b3038');
      px(cx - 1, f.shY + 3, '#8d97a3');
    }
    if (acc.indexOf('badge') >= 0 && !f.back) px(cx + 2, f.shY + 2, '#c8a13c');
    if (acc.indexOf('backpack') >= 0) {
      if (f.back) { ctx.fillStyle = '#4a3a2c'; ctx.fillRect(cx - 3, f.shY + 1, 6, R.torsoLen - 3); }
      else { px(cx - 3, f.shY + 1, '#4a3a2c'); px(cx + 2, f.shY + 1, '#4a3a2c'); }
    }
    if (acc.indexOf('bag') >= 0 && !f.back) { px(cx - 3, f.shY + 4, '#5a4632'); px(cx - 3, f.shY + 5, '#5a4632'); }
    return cv;
  }

  // ---------- the sheet: every step, every direction, one canvas per person ----------
  const SHEETS = new Map();
  let BAKE_MS = 0, BAKED = 0;
  function sheetFor(L, key) {
    const had = SHEETS.get(key);
    if (had) return had;
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const cv = document.createElement('canvas');
    cv.width = F * STEPS.length; cv.height = F * DIRS.length;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let d = 0; d < DIRS.length; d++) {
      for (let s = 0; s < STEPS.length; s++) {
        const fr = frameCanvas(L, DIRS[d], STEPS[s]);
        ctx.save();
        ctx.translate(s * F + (DIRS[d] === 'left' ? F : 0), d * F);
        if (DIRS[d] === 'left') ctx.scale(-1, 1);
        ctx.drawImage(fr, 0, 0);
        ctx.restore();
      }
    }
    SHEETS.set(key, cv);
    BAKED++;
    BAKE_MS += (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return cv;
  }

  // ---------- bodies on the page ----------
  const LIVE = [];
  const ST = new WeakMap();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function make(p, isMe) {
    p = p || {};
    const el = document.createElement('div');
    el.className = 'wlk amb room ch' + (isMe ? ' me' : '');
    if (p.id) el.dataset.rid = p.id;
    const fig = document.createElement('span'); fig.className = 'wfig';
    const ph = document.createElement('span'); ph.className = 'spr';       // the city still writes to this
    fig.append(ph);
    el.append(fig);
    if (!isMe && p.name) {
      const nm = document.createElement('span');
      nm.className = 'wnm amb';
      nm.innerHTML = '<span class="nmx">' + esc(p.name) + '</span><span class="tag">' + esc(p.job || '') + '</span>';
      el.append(nm);
    }
    const bub = document.createElement('span'); bub.className = 'rbub'; bub.hidden = true; el.append(bub);
    paintBody(el, p);
    return el;
  }

  // attach the drawing to an element the city already built
  function paintBody(el, p) {
    const id = (p && p.id) || el.dataset.rid || ('x' + LIVE.length);
    const L = lookFor(id, p || {});
    const cv = document.createElement('canvas');
    cv.className = 'chcv'; cv.width = F * S; cv.height = F * S;
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const sheet = sheetFor(L, String(id));
    const fig = el.querySelector('.wfig') || el;
    fig.append(cv);
    const st = {
      el: el, cv: cv, ctx: ctx, L: L, sheet: sheet, dir: 'down', step: 'idle0',
      ph: 0, speed: 0, x: null, y: null, item: null, sit: false, dirty: true, tr: '',
    };
    ST.set(el, st); LIVE.push(st);
    draw(st);
    return st;
  }

  function draw(st) {
    const d = DIRS.indexOf(st.dir), s = STEPS.indexOf(st.step);
    st.ctx.clearRect(0, 0, st.cv.width, st.cv.height);
    st.ctx.drawImage(st.sheet, (s < 0 ? 0 : s) * F, (d < 0 ? 0 : d) * F, F, F, 0, 0, F * S, F * S);
    if (st.item && window.Props && window.Props.paintHand) {
      try { window.Props.paintHand(st.ctx, st.item, F * S * 0.62, F * S * 0.72); } catch (e) {}
    }
    st.dirty = false;
  }

  function anim(el, dir, step) {
    const st = ST.get(el); if (!st) return;
    if (dir && dir !== st.dir) { st.dir = dir; st.dirty = true; }
    if (step && step !== st.step) { st.step = step; st.dirty = true; }
    if (st.dirty) draw(st);
  }
  function face(el, dir) { anim(el, dir, null); }
  function dirOf(el) { const st = ST.get(el); return st ? st.dir : 'down'; }
  function stateOf(el) { return ST.get(el); }
  function carry(el, item) { const st = ST.get(el); if (st) { st.item = item || null; draw(st); } }
  function sit(el, on) { const st = ST.get(el); if (st) { st.sit = !!on; st.step = on ? 'sit0' : 'idle0'; draw(st); } }
  function pose(el, name, opts) {
    const st = ST.get(el); if (!st) return;
    opts = opts || {};
    if (opts.dir) st.dir = opts.dir;
    if (name === 'sit') return sit(el, true);
    if (name === 'stand') return sit(el, false);
    if (name === 'walk' || name === 'run') { st.step = name === 'run' ? 'run0' : 'walk0'; draw(st); return; }
    draw(st);
  }
  function pickUp(el, item, ms) {
    carry(el, item || null);
    setTimeout(function () { carry(el, null); }, ms || 4000);
  }

  // ---------- the loop ----------
  // One rAF for every body. It reads each element's own transform — the thing the walker already
  // writes — so the city never has to tell this file anything about where anybody is going.
  const RE = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/;
  let LAST = 0;
  function tick(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - (LAST || now - 16)) / 1000));
    LAST = now;
    for (let i = LIVE.length - 1; i >= 0; i--) {
      const st = LIVE[i];
      if (!st.el.isConnected) { LIVE.splice(i, 1); continue; }
      const tr = st.el.style.transform || '';
      let moved = 0;
      if (tr !== st.tr) {
        st.tr = tr;
        const mm = RE.exec(tr);
        if (mm) {
          const x = +mm[1], y = +mm[2];
          if (st.x !== null) {
            moved = Math.hypot(x - st.x, y - st.y);
            if (moved > 0.25) {
              const dx = x - st.x, dy = y - st.y;
              const d = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
              if (d !== st.dir) { st.dir = d; st.dirty = true; }
            }
          }
          st.x = x; st.y = y;
        }
      }
      st.speed = st.speed * 0.7 + (moved / dt) * 0.3;
      if (st.sit || st.el.classList.contains('sit')) {
        const s2 = (Math.floor(now / 1600) % 2) ? 'sit1' : 'sit0';
        if (s2 !== st.step) { st.step = s2; st.dirty = true; }
      } else if (window.ART_WATER && st.x !== null && window.ART_WATER(st.x, st.y)) {
        // wet beats walking: pixel.js owns the coastline and this asks it, so there is one waterline
        if (st.speed > 25) {
          st.ph = (st.ph + moved / 52) % 4;
          const step = 'swim' + Math.floor(st.ph);
          if (step !== st.step) { st.step = step; st.dirty = true; }
        } else {
          const s2 = (Math.floor(now / 900) % 2) ? 'tread1' : 'tread0';
          if (s2 !== st.step) { st.step = s2; st.dirty = true; }
        }
      } else if (st.speed > 40) {
        const running = st.speed > 300;
        const rate = running ? 30 : 46;                 // world px per frame step
        st.ph = (st.ph + moved / rate) % 4;
        const step = (running ? 'run' : 'walk') + Math.floor(st.ph);
        if (step !== st.step) { st.step = step; st.dirty = true; }
      } else {
        const s2 = (Math.floor(now / 2200) % 2) ? 'idle1' : 'idle0';
        if (s2 !== st.step) { st.step = s2; st.dirty = true; }
      }
      if (st.dirty) draw(st);
    }
  }
  let LOOP = 0;
  function start() {
    if (LOOP) return;
    const beat = (t) => { tick(t); LOOP = requestAnimationFrame(beat); };
    LOOP = requestAnimationFrame(beat);
  }

  window.CHARS = {
    F: F, S: S, STEPS: STEPS, DIRS: DIRS,
    lookFor: lookFor, rigOf: rigOf,
    make: make, paintBody: paintBody, anim: anim, face: face, dirOf: dirOf, stateOf: stateOf,
    carry: carry, sit: sit, pose: pose, pickUp: pickUp, tick: tick, start: start,
    sheet: function (id, hints) { return sheetFor(lookFor(id, hints), String(id)); },
    frame: function (id, dir, step, hints) { return frameCanvas(lookFor(id, hints), dir, step); },
    cost: function () { return { baked: BAKED, bakeMs: Math.round(BAKE_MS * 10) / 10, sheets: SHEETS.size }; },
    count: function () { return LIVE.length; },
    cast: CAST,
  };
  // ---- the seam the city already talks to ---------------------------------------------------------
  // room-client and props.js ask window.Actors what a body is doing (carry, pickUp, pose, sit, face).
  // The people are drawn here now, so those verbs are answered here first and handed back to the rig
  // for any element the rig itself owns. No call site in the city had to change for this.
  if (window.Actors) {
    for (const v of ['carry', 'pickUp', 'pose', 'sit', 'face', 'dirOf', 'stateOf']) {
      const old = window.Actors[v];
      window.Actors[v] = function (el, ...rest) {
        if (ST.get(el)) return CHARS[v].apply(CHARS, [el, ...rest]);
        return old ? old.apply(window.Actors, [el, ...rest]) : undefined;
      };
    }
  }

  // ---- the city's own people ----------------------------------------------------------------
  // The player and the pedestrians on the street are not built through Actors.make: room-client writes
  // the .wlk element and its sprite itself, so there is no call site to hook. The city is adopted from
  // the DOM instead - every .wlk that appears gets a drawn body, and the old sprite is hidden only
  // after the body is on the element. If painting ever fails the element is left exactly as the city
  // built it: a sprite that still walks is worth more than a body that never arrived.
  const ADOPTED = new WeakSet();
  function adopt(el) {
    if (!el || !el.classList || ADOPTED.has(el)) return;
    if (!el.classList.contains('wlk')) return;
    if (!el.querySelector('.wfig') || el.querySelector('canvas.chcv')) return;
    const nm = el.querySelector('.nmx'), tg = el.querySelector('.tag');
    try {
      paintBody(el, { id: el.dataset.rid || '', name: nm ? nm.textContent.trim() : '', job: tg ? tg.textContent.trim() : '' });
      el.classList.add('ch');
      ADOPTED.add(el);
    } catch (e) {
      const cv = el.querySelector('canvas.chcv');
      if (cv) cv.remove();
      el.classList.remove('ch');
    }
  }
  function sweep(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const list = scope.querySelectorAll ? scope.querySelectorAll('.wlk') : [];
    for (let i = 0; i < list.length; i++) adopt(list[i]);
    if (root && root.classList && root.classList.contains('wlk')) adopt(root);
  }
  try {
    sweep(document);
    let queued = false, pending = [];
    const MO = new MutationObserver(function (rows) {
      pending = pending.concat(rows);
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        const batch = pending; pending = [];
        for (const r of batch) for (const n of r.addedNodes) if (n.nodeType === 1) sweep(n);
      });
    });
    MO.observe(document.body, { childList: true, subtree: true });
  } catch (e) {}

  // rooms are built through Actors.make (room-client line 3772), so that call answers with a body too
  try {
    if (window.Actors && window.Actors.make && !window.Actors.chars) {
      window.Actors.make = function (p, isMe) { return make(p, isMe); };
      window.Actors.chars = true;
    }
  } catch (e) {}

  start();
})();
