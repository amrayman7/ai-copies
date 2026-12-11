// room-client.js — multiplayer layer over the approved office (loaded after app.js).
// Adds: join by name+job, synced players, bubbles, joystick + tap-to-walk, pinch zoom,
// a people panel, and greetings for the virtual staff.
(function () {
  // he starts on the pavement outside the office door: the street, the shop and the kiosk are the first
  // thing he sees, and the office is a place he walks into rather than the only place he can be
  const SPAWN = { x: 240, y: 1600 };
  const SPEED = 190, R = 15;
  const BUILD = '2026-12-13-166';
  const NET = { n: 0, gaps: [], last: 0, lastSnap: 0 };
  // wall boxes from the office plan (world.js); the gaps between them are the doors
  // collision is built from the same numbers the art draws the walls with, so the two cannot drift
  const PROP_WALLS = [
    // plaza: fountain, benches, lamps, trees
    [-198, 522, 76, 76],
    [-270, 390, 68, 22], [-270, 710, 68, 22], [-118, 390, 68, 22], [-118, 710, 68, 22],
    [-280, 324, 24, 24], [-280, 864, 24, 24], [-64, 324, 24, 24], [-64, 864, 24, 24],
    [-222, 670, 48, 100], [-52, 790, 48, 100], [-222, 790, 48, 100], [-52, 670, 48, 100],
    // trees and the bus shelter outside, cars out on the road
    [-102, 420, 48, 100], [-182, 870, 48, 100], [2308, 570, 48, 100], [2218, 1070, 48, 100],
    [2168, 1180, 48, 100], [-132, 1220, 48, 100],
    // the bus shelter's back wall and pillar used to be solid here, and together with the kerb they
    // sealed the bay behind them: a player who stepped in could shuffle 400 units along it and never
    // get out, and a reload was the only escape. The shelter is drawn, not solid, so it can never
    // be a cage again.
    [1220, 1374, 120, 64], [1410, 1374, 120, 64], [1600, 1374, 120, 64], [1790, 1374, 120, 64], [1980, 1374, 120, 64],
    [30, 1512, 120, 64], [340, 1512, 120, 64], [1390, 1512, 120, 64], [2130, 1512, 120, 64],
    // the crossing out of the front door: bollards, the traffic light, cars parked in the bays
    [119, 1296, 14, 34], [337, 1296, 14, 34], [348, 1226, 24, 108],
    [762, 1478, 120, 56], [940, 1478, 120, 56],
    // the yard behind the building: bins, the bench, the ashtray, bikes, crates
    [936, -200, 44, 62], [988, -200, 44, 62], [1040, -200, 44, 62],
    [1256, -208, 68, 44], [1356, -186, 24, 32], [954, -360, 110, 30], [1500, -66, 64, 60],
    // the park pond: you cannot walk on water
    [3620, -220, 280, 220],
    // the closed buildings are solid: you stand at the door, not inside the wall
    [3300, 1620, 1080, 310], [96, 1650, 466, 300], [596, 1690, 100, 100],
    // the three shops west along the same pavement: a wall you stand at, not a wall you walk through
    [-220, 1650, 170, 190], [-480, 1650, 170, 190], [-740, 1650, 170, 190],
    // the block east of the kiosk was drawn but never solid: you could walk into it
    [760, 1656, 1000, 320],
  ];
  // built on first use: pixel.js publishes the art's wall list when it draws the plan, which happens
  // after this script loads. Cached only once it is actually there.
  let WALLS = null, WALLS_KERBS = -1;
  function wallsAll() {
    const k = platformKerbs();
    const kn = k ? k.length : 0;
    if (WALLS && WALLS_KERBS === kn) return WALLS;
    const A = window.ART_WALLS;
    if (!A) return PROP_WALLS;
    WALLS = [
      ...A.h.map(([y, x1, x2]) => [x1, y - 12, x2 - x1, 38]),
      ...A.v.map(([x, y1, y2]) => [x - 9, y1, 26, y2 - y1]),
      ...A.glass.map(([x, y1, y2]) => [x - 7, y1, 14, y2 - y1]),
      ...A.frame,
      ...PROP_WALLS,
      ...(k || []),
    ];
    WALLS_KERBS = kn;
    return WALLS;
  }
  // A platform is the one place the train can be boarded, so it has to be somewhere a walker comes to
  // rest. Every platform was walk-through: the player crossed the 56-unit strip in half a second and
  // stopped on the far side of it - at the south station he ended up 130 units past the platform, with
  // the sign still counting the train down at him and no button, because the boarding zone is measured
  // from the platform he was no longer standing on. A kerb along the platform's deck side ends the walk
  // on the platform itself. It goes on whichever edge of the platform faces the viaduct, read from the
  // ring the railway publishes, so a station added on a new leg gets its kerb without being named here.
  let KERBS = null;
  function platformKerbs() {
    if (KERBS && KERBS.length) return KERBS;
    // the published station list carries the track point only; the platform rectangle is the railway's
    // own and comes from it, so a kerb can never be built against a guessed rectangle
    let st = null;
    try { st = (window.Vehicles && window.Vehicles.stations) ? window.Vehicles.stations() : null; } catch (e) { st = null; }
    const R2 = window.ART_RING;
    if (!st || !st.length || !R2) return null;
    const list = [];
    for (const s of st) {
      const p = s && s.platform;
      if (!p || !p.w || !p.h) continue;
      // the deck is on the station's own side of the ring: north on the north leg, and so on. Read from
      // the leg the railway names, not from the ring's rectangle, so a station out on a margin - past the
      // corner of the ring the plan draws - still gets its kerb on the viaduct side and not on the side
      // the player walks in from.
      const K = 10, over = 26, leg = s.leg;
      if (leg === 'north') list.push([p.x - over, p.y - K, p.w + over * 2, K]);
      else if (leg === 'south') list.push([p.x - over, p.y + p.h, p.w + over * 2, K]);
      else if (leg === 'west') list.push([p.x - K, p.y - over, K, p.h + over * 2]);
      else if (leg === 'east') list.push([p.x + p.w, p.y - over, K, p.h + over * 2]);
    }
    if (!list.length) return null;          // the railway is not up yet: try again next frame
    KERBS = list;
    return KERBS;
  }
  // The walk bounds are the plan's own. pixel.js publishes them the moment its script loads, before the
  // first frame can move anyone, so there is no window to cover with a second copy of the numbers. The
  // copy that used to sit here was the old city rectangle, and after the map grew four times it was a
  // wall eight thousand units inside the real edge. Before the plan loads there is nothing to walk on,
  // so the bound is open rather than wrong.
  const B0 = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
  const bounds = () => window.ART_WALK || B0;
  // Inside a room the walls that stop you are that room's own. Collision used to consult the street
  // plan's wall list even indoors, so a room was blocked wherever an office wall happened to sit at the
  // same coordinates: the university corridor was sealed at x374 by a wall three buildings away.
  function sceneWalls() {
    const sc0 = STACK[STACK.length - 1];
    if (sc0 && sc0.kind === 'room' && sc0.walls && sc0.walls.length) return sc0.walls;
    return wallsAll();
  }
  function hits(x, y) {
    // a character never blocks the player. Six people outside the grocery pinned him to three units of
    // movement in twelve joystick drags, and a knot of people between the spawn and the shops was a hard
    // wall: the only way out was the home button. Walls, props and cars are solid; people are not, and a
    // body he walks into steps aside (the NPC layer's make-room and shove handle that).

    // the sea is not a wall at the waterline: he can step down to the shore. The lakes and the oasis stay
    // solid - a pond is a pond. What stops him is the depth, and Amr settled it at the ankles: the swimming
    // was cancelled, and an upright man cut off by the water reads as a man standing on the sea floor as
    // soon as it is past his feet. 0.15 of the 1500 depth scale is about 225 out from the waterline, so he
    // can walk in to his ankles and the sea stays scenery. The deep wall that used to sit at 0.9 is gone.
    if (window.ART_WATER_DEPTH && window.ART_WATER_DEPTH(x, y) > 0.15) return true;
    if (window.ART_WATER_RECTS) for (const w of window.ART_WATER_RECTS) {
      if (x > w[0] && x < w[0] + w[2] && y > w[1] && y < w[1] + w[3]) return true;
    }
    // a car is solid: you walk up to it and round it, not through it
    if (window.Vehicles && window.Vehicles.hit(x, y, R)) return true;
    for (const w of sceneWalls()) {
      const cx = Math.max(w[0], Math.min(x, w[0] + w[2])), cy = Math.max(w[1], Math.min(y, w[1] + w[3]));
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) < R * R) return true;
    }
    return false;
  }
  // Where a person can actually stand inside a room: the room rect minus the drawn walls, minus his own
  // radius. Clamping to the room rect alone leaves him standing in the wall band, drawn over the top of
  // the room, which is what the playtester saw.
  function roomInner(sc) {
    if (sc && sc._inner) return sc._inner;
    let x0 = 8, y0 = 8, x1 = (sc ? sc.w : 0) - 8, y1 = (sc ? sc.h : 0) - 8;
    for (const w of (sc && sc.walls && sc.walls.length ? sc.walls : wallsAll())) {
      const rx = w[0] + w[2], by = w[1] + w[3];
      // a wall only bounds the axis it runs along. A wall along the south edge that happens to start
      // left of the room and end right of it used to be read as both the west wall and the east wall,
      // and it clamped the whole room to the width of its door: in the university corridor that was a
      // 120px slot in the middle of a 900px room, and the two classrooms either side were unreachable
      if (w[2] >= w[3]) {
        if (w[1] <= 6 && by + R > y0) y0 = by + R;
        if (by >= sc.h - 6 && w[1] - R < y1) y1 = w[1] - R;
      } else {
        if (w[0] <= 6 && rx + R > x0) x0 = rx + R;
        if (rx >= sc.w - 6 && w[0] - R < x1) x1 = w[0] - R;
      }
    }
    if (x1 < x0) { x0 = 8; x1 = sc.w - 8; }
    if (y1 < y0) { y0 = 8; y1 = sc.h - 8; }
    if (sc) sc._inner = { x0, y0, x1, y1 };
    return sc._inner;
  }
  // A position inside a wall is not a position: if every candidate move is refused the player is
  // trapped for good, which is how a man ends up reloading the page inside the bakery. So when the
  // resolved spot still collides, step outwards until something is free.
  function freeNear(px, py, maxR) {
    if (!hits(px, py)) return { x: px, y: py };
    const sc0 = activeScene();
    const bx = sc0.kind === 'city' ? bounds() : roomInner(sc0);
    for (let r = 5; r <= (maxR || 160); r += 5) {
      for (let a = 0; a < 20; a++) {
        const t = (a / 20) * Math.PI * 2;
        const x = Math.min(bx.x1, Math.max(bx.x0, px + Math.cos(t) * r));
        const y = Math.min(bx.y1, Math.max(bx.y0, py + Math.sin(t) * r));
        if (!hits(x, y)) return { x, y };
      }
    }
    return null;
  }
  // never leave the player inside a wall: push out of the nearest surface
  function resolve(px, py) {
    for (let i = 0; i < 4; i++) {
      let moved = false;
      for (const w of wallsAll()) {
        const cx = Math.max(w[0], Math.min(px, w[0] + w[2])), cy = Math.max(w[1], Math.min(py, w[1] + w[3]));
        const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy);
        if (d >= R) continue;
        moved = true;
        if (d > 0.01) { const push = R - d + 0.5; px += (dx / d) * push; py += (dy / d) * push; }
        else {
          const sc1 = activeScene();
          // a piece of furniture inside the room is drawn from its front edge back, so the strip above
          // its top edge is the strip that LOOKS like the top of the sprite. Pushing him out northwards
          // put him standing on the bread shelf. Interior boxes therefore only ever eject him sideways
          // or down, into the room he is standing in.
          const inner = !(w[0] <= 6 || w[1] <= 6 || w[0] + w[2] >= (sc1 ? sc1.w : 0) - 6 || w[1] + w[3] >= (sc1 ? sc1.h : 0) - 6);
          const left = px - w[0], right = w[0] + w[2] - px, down = w[1] + w[3] - py;
          const up = inner ? Infinity : py - w[1];
          const m = Math.min(left, right, up, down);
          if (down <= m + 2) py = w[1] + w[3] + R + 0.5;   // front of it, where he walked in from
          else if (m === left) px = w[0] - R - 0.5;
          else if (m === right) px = w[0] + w[2] + R + 0.5;
          else if (m === up) py = w[1] - R - 0.5;
          else py = w[1] + w[3] + R + 0.5;
        }
      }
      if (!moved) break;
    }
    return { x: px, y: py };
  }
  // move in small steps so a fast frame can never tunnel through a wall end
  // A player who cannot move is not a bug report, it is the end of the session: he reloads, decides the
  // game is broken and closes it. So being held still is treated as a fault of the map, not of his thumb.
  // Every press that leaves him exactly where he was is counted; when the presses add up to about a
  // second of no progress, the ground under him is examined, and if he is standing in a pocket too small
  // to walk out of he is lifted to the nearest ground outside it. Leaning on a wall in the open is not a
  // pocket, and costs nothing but the check.
  let trail = [], lastEscapeAt = 0;
  function pocketExit() {
    const sc = activeScene();
    const bx = sc.kind === 'city' ? bounds() : roomInner(sc);
    const S = 4;
    const free = (x, y) => x >= bx.x0 && x <= bx.x1 && y >= bx.y0 && y <= bx.y1 && !hits(x, y);
    // his own feet are not on the grid: the last press eased him to a spot 15 units from a wall, and a
    // rounded grid point there is inside the wall's clearance. Start from the nearest free grid point.
    let sx = null, sy = null;
    for (let r = 0; r <= 32 && sx === null; r += S) {
      for (let a = 0; a < 16; a++) {
        const t = (a / 16) * Math.PI * 2;
        const x = Math.round((pos.x + Math.cos(t) * r) / S) * S, y = Math.round((pos.y + Math.sin(t) * r) / S) * S;
        if (free(x, y)) { sx = x; sy = y; break; }
      }
    }
    if (sx === null) return null;
    const seen = new Set([sx + ',' + sy]);
    const inside = [];
    const q = [[sx, sy]];
    while (q.length && inside.length < 4000) {
      const c = q.shift();
      inside.push(c);
      const nb = [[S, 0], [-S, 0], [0, S], [0, -S]];
      for (const nbv of nb) {
        const nx = c[0] + nbv[0], ny = c[1] + nbv[1], k = nx + ',' + ny;
        if (seen.has(k) || Math.abs(nx - pos.x) > 700 || Math.abs(ny - pos.y) > 700) continue;
        seen.add(k);
        if (free(nx, ny)) q.push([nx, ny]);
      }
    }
    // roomy ground: he is not in a pocket, he is leaning on a wall. At 4 units a person with room to
    // walk has thousands of cells; a pocket has a few dozen.
    if (inside.length >= 4000) return null;
    const has = new Set(inside.map((c) => c[0] + ',' + c[1]));
    for (let r = 8; r <= 640; r += 8) {
      for (let a = 0; a < 48; a++) {
        const t = (a / 48) * Math.PI * 2;
        const x = Math.round((pos.x + Math.cos(t) * r) / S) * S, y = Math.round((pos.y + Math.sin(t) * r) / S) * S;
        if (has.has(x + ',' + y) || !free(x, y)) continue;
        return { x: x, y: y };
      }
    }
    return null;
  }
  function stepTo(nx, ny) {
    const d = Math.hypot(nx - pos.x, ny - pos.y);
    const n = Math.max(1, Math.ceil(d / 6));
    for (let i = 0; i < n; i++) {
      const tx = pos.x + (nx - pos.x) / n, ty = pos.y + (ny - pos.y) / n;
      const ox = pos.x, oy = pos.y;
      if (!hits(tx, pos.y)) pos.x = tx;
      if (!hits(pos.x, ty)) pos.y = ty;
      // wedged with both axes blocked: ease out along the axis the player is actually pressing,
      // never sideways. If that axis is blocked too, stand still rather than being carried.
      if (pos.x === ox && pos.y === oy && d > 0) {
        const ax = nx - ox, ay = ny - oy;
        const useX = Math.abs(ax) >= Math.abs(ay);
        const sx = useX ? Math.sign(ax) : 0, sy = useX ? 0 : Math.sign(ay);
        for (let k = 1; k <= 8; k++) {
          const px2 = ox + sx * k * 1.5, py2 = oy + sy * k * 1.5;
          if (!hits(px2, py2)) { pos.x = px2; pos.y = py2; break; }
        }
      }
    }
    const p = resolve(pos.x, pos.y);
    const sc0 = activeScene();
    const bx = sc0.kind === 'city' ? bounds() : roomInner(sc0);
    pos.x = Math.min(bx.x1, Math.max(bx.x0, p.x)); pos.y = Math.min(bx.y1, Math.max(bx.y0, p.y));
    // clamping can leave him standing in the wall band; a wall is not somewhere a person stands
    if (hits(pos.x, pos.y)) { const f = freeNear(pos.x, pos.y, 150); if (f) { pos.x = f.x; pos.y = f.y; } }
    // A player who cannot leave a small area is trapped even while he can shuffle about inside it: the
    // playtester walked 44 units back and forth inside the bus shelter for two minutes and no rule that
    // waited for him to stand still ever fired. So the test is confinement, not stillness. If every
    // place he has been in the last two seconds fits in a box smaller than 90 units, the ground is
    // measured; if what he can reach is a pocket, he is lifted out. Pressing into a wall in the open
    // passes the first test and fails the second, so nothing happens.
    const nowT = performance.now();
    trail.push({ x: pos.x, y: pos.y, t: nowT });
    while (trail.length && nowT - trail[0].t > 3000) trail.shift();
    if (!trail.length || nowT - trail[0].t < 2000 || nowT - lastEscapeAt < 1800) return;
    let qx0 = 1e9, qx1 = -1e9, qy0 = 1e9, qy1 = -1e9;
    for (const s2 of trail) {
      if (s2.x < qx0) qx0 = s2.x; if (s2.x > qx1) qx1 = s2.x;
      if (s2.y < qy0) qy0 = s2.y; if (s2.y > qy1) qy1 = s2.y;
    }
    if (qx1 - qx0 > 90 || qy1 - qy0 > 90) return;
    lastEscapeAt = nowT;
    const esc = pocketExit();
    if (!esc) return;
    pos.x = esc.x; pos.y = esc.y;
    const e3 = els.get('me');
    if (e3) place(e3, pos.x, pos.y);
    centerCam(pos.x, pos.y);
    bubble(e3 || els.get('me'), 'خرجت من الزحمة.', 2200);
    trail = [];
  }
  const JOBS = ['مدير', 'مطور', 'مصمم', 'محاسب', 'تسويق', 'دعم فني', 'باحث'];
  const LINES = {
    'sf-guard': ['أهلاً بيك، اتفضل.', 'البادج لو سمحت.', 'كل حاجة تمام النهاردة.', 'لو محتاج حاجة أنا هنا.', 'الجو هادي النهاردة، الحمد لله.', 'خد بالك من الدرج وأنت طالع.'],
    'sf-eat1': ['صباح الفل، جاي معايا قهوة؟', 'أنا لسه طالعة من الاجتماع.', 'القهوة هنا بتظبط اليوم بجد.', 'لو شفت مدير القسم قوله إني جاهزة.', 'التقرير خلص أخيرًا، خلاص ارتحت.', 'تعالى نقعد شوية، الدنيا هادية.'],
    'sf-eat2': ['إيه الأخبار؟', 'أنا ورايا شغل كتير النهاردة.', 'جربت القهوة الجديدة؟ حلوة بجد.', 'سيبك من التقرير، تعالى نتكلم شوية.', 'أنا زهقت من الإيميلات.', 'عندك فكرة عن الاجتماع بكرة؟'],
    'sf-eat3': ['شفت التقرير الجديد؟', 'الشغل واقف على المراجعة.', 'تعالى نخلص ده بدري.', 'أنا محتاج قهوة تانية.', 'المدير طلب الاجتماع بعد شوية.', 'النت وقع تاني، مش عارف ليه.'],
    'sf-clean': ['خد بالك من الأرض.', 'الدنيا نضيفة النهاردة.', 'بعد شوية هلم المكتب كله.', 'لو في كوباية فاضية قولي.', 'أنا بقالي ساعتين بلم في الورق.', 'ربنا يعين، الشغل مبيخلصش.'],
    'sf-wash': ['الغسيل جاهز بكرة الصبح.', 'عندك حاجة تتحط في الغسالة؟', 'البقشيش مش لازم يا باشا.', 'ده تنظيف ناشف ولا غسيل؟', 'المية سخنة النهاردة، هيخلص بسرعة.', 'تعالى خد حاجتك بعد ساعة.'],
    'sf-cop': ['اتفضل، إيه المشكلة؟', 'محتاج البطاقة لو سمحت.', 'القسم هادي النهاردة.', 'لو شفت حاجة غريبة قولي.', 'المحضر هيتكتب حالًا.', 'خلي بالك من حاجتك.'],
    'sf-nurse': ['لحظة واحدة، هشوف الدكتور.', 'المواعيد النهاردة زحمة.', 'خد الكشف واقعد هنا.', 'الحرارة بسيطة، متقلقش.', 'لازم تشرب مياه كتير.', 'الدكتور جاي حالًا.'],
    'sf-doc': ['إيه اللي جايبك؟', 'خد الدوا ده بعد الأكل.', 'التحاليل كويسة، الحمد لله.', 'لازم ترتاح يومين.', 'تعالى تاني الأسبوع الجاي.', 'متقلقش، الحالة بسيطة.'],
    'sf-teach': ['المحاضرة بتبدأ بعد عشر دقايق.', 'اللي فات ده مهم، هنرجعله.', 'الواجب على المنصة قبل الجمعة.', 'سؤال كويس، فكر فيه تاني.', 'أنا في مكتبي بعد المحاضرة.', 'الامتحان مش صعب لو ركزتوا.'],
    'sf-stud1': ['أنا لسه واصل، المحاضرة فين؟', 'دي محاضرة صعبة بصراحة.', 'أنا زهقت من المشروع.', 'عندك نوتس المحاضرة اللي فاتت؟', 'هنقعد في الكافيتريا بعد كده؟', 'أنا محتاج قهوة قبل المحاضرة.'],
    'sf-stud2': ['الكتاب ده مهم، لازم تقراه.', 'أنا خلصت الواجب خلاص.', 'المكتبة فيها نسخة منه.', 'المحاضرة كانت طويلة النهاردة.', 'تعالى نذاكر سوا في القاعة.', 'أنا واخدة كورس تاني بعد كده.'],
  };
  // each character works through their own lines in order, so tapping gives something new
  const lineIdx = new Map();
  function nextLine(id) {
    const list = LINES[id] || ['أهلاً.'];
    const n = (lineIdx.get(id) || 0) % list.length;
    lineIdx.set(id, n + 1);
    return list[n];
  }
  // turn on the spot to look at whoever is talking to them
  // what the people on the pavement say when the model is resting; a press still has to answer
  const STREET_SAY = {
    'حسن': 'خد بالك من الأرض، لسه مغسولة.',
    'منى': 'أنا رايحة الشغل، اليوم طويل.',
    'سعيد': 'الطريق زحمة النهاردة، خد بالك.',
    'نادية': 'بشتري حاجتي وبمشي.',
    'عبده': 'في حاجة يا باشا؟ أنا فاضي.',
    'سمير': 'ماشي مع المدام، مش فاضي دلوقتي.',
    'هانم': 'إحنا مستعجلين شوية، سلام.',
    'فؤاد': 'أنا واقف هنا كل يوم، لو محتاج حاجة قولي.',
    'الحاج عبده': 'أنا قاعد هنا كل يوم بعد المغرب، الحوش ده أهدى حتة في الحي.',
    'عم رشدي': 'بغسل العربية قبل ما الشمس تحمي، الحي ده مافيهوش زحمة.',
    'أم ياسر': 'راجعة من السوق، لو ناقصك حاجة من هناك قولي.',
    'حسن الفران': 'العيش لسه سخن، خد واحدة قبل ما تبرد.',
    'سلمى': 'أنا مستنية صحبتي، بنروح المدرسة مع بعض.',
    'عم زكي': 'بسقي الزرع قبل ما الحر يشتد، شمس البلد دي مش بترحم.',
    'عم سيد': 'أي حاجة ناقصة تلاقيها عندي، أنا قاعد هنا من الصبح لحد ما البلد تنام.',
    'مينا': 'أنا واقف هنا على كوباية الشاي، أحسن شاي في الشارع كله.',
    'هدى': 'بختار الطماطم، مش هاخد غير الحمرا.',
    'أنور': 'شايل شنطة البقالة، البيت قريب خلاص.',
    'عم جابر': 'أنا مستني الميكروباص، بيعدي كل شوية من هنا.',
    'الحاج محمود': 'الطماطم النهاردة حلوة، خد كيلو وجرب.',
    'أسطى سامي': 'التوك توك بياخد اتنين ورا، لو رايح بعيد قولي.',
    'عم متولي': 'الفول على النار من بدري، والطعمية لسه طالعة من الزيت.',
    'الحاج سليمان': 'باخد حاجة ساقعة وأنا راجع، الحر مش بيسيب حد يمشي.',
    'عم قنديل': 'مستني دوري، الراجل بيجيب كل حاجة من ورا.',
    'عم بشير': 'أنا مش بغش، الطاولة اللي جنبي هي اللي بتلعب وحش.',
    'الحاج عوض': 'خدت منه امبارح تلات جيم، النهاردة هاخد أربعة.',
    'عم رزق': 'أنا قاعد أستريح شوية، الشارع ده مشواره طويل.',
    'أم خالد': 'رجعت من السوق وشايلة كل حاجة، خلصت الفلوس قبل ما أخلص المشاوير.',
    'عم فوزي': 'قعدة العربية دي أحسن من البيت، الشاي هنا على أصوله.',
    'حسنين': 'أنا بشرب حاجة واحدة وبمشي، أصل الشغل مستنيني.',
    'أم إبراهيم': 'الفرن لسه طالع، أنا واقفة من بدري عشان العيش يسخن.',
    'عاطف': 'أنا واقف آخد عيش لأمي، وأنا أصلاً مستعجل.',
    'عم رمضان': 'أنا بنزّل الطلبيات، السوق لسه فاتح لحد الفجر.',
    'أم مصطفى': 'مستنية الروشتة تتطلع، الدوا غالي والواحد مش عارف يعمل إيه.',
    'كابتن رجب': 'الملعب ده بياخد عشرين واحد، والكورة واحدة. جرب حظك.',
    'مروان': 'أنا بشوط هنا كل يوم بعد المدرسة، وبستنى حد يلعب معايا.'
  };
  // every press of «اتكلم» is a new sentence: the model is asked for one, told what it said last time so it
  // does not repeat itself, and the person's own scripted line covers the moment before the answer arrives
  const saidLast = new Map(), saidCount = new Map();
  function sayTo(id, el, fallback) {
    const nm = el.querySelector('.nmx'), tg = el.querySelector('.tag');
    const name = nm ? nm.textContent : '', job = tg ? tg.textContent : '';
    const last = saidLast.get(id) || '';
    const n = (saidCount.get(id) || 0) + 1;
    saidCount.set(id, n);
    const pool = (LINES[id] || []).concat([fallback, STREET_SAY[name]].filter(Boolean));
    // a person with one scripted line says the same thing four presses in a row the moment the model is
    // rate limited, which is how د. ماجدة in the pharmacy answered «الدوا ده بعد الأكل» four times. The floor
    // under the model is now several lines built out of what that person can actually see where he stands.
    try {
      const F = aiFacts(readXY(el)) || {};
      if (F.beside && F.beside.length) pool.push('اللي جنبي هنا: ' + F.beside.slice(0, 3).join('، ') + '.');
      if (F.people && F.people.length > 1) pool.push('الناس اللي هنا: ' + F.people.filter((p) => p !== name).slice(0, 3).join('، ') + '.');
      if (name) pool.push('أنا ' + name + (job ? '، ' + job : '') + '، تحت أمرك.');
      if (F.where) pool.push('أنا هنا في ' + String(F.where).split(' - ').pop() + '، اتفضل.');
    } catch (e) {}
    const fresh = pool.filter((x) => x && x !== last);
    const quick = fresh.length ? fresh[(n - 1) % fresh.length] : (fallback || 'أهلاً بيك.');
    bubble(el, quick, 6000);
    saidLast.set(id, quick);
    const body = { staff: id, sid: AI_SID, name: name, job: job, to: (me && me.name) || '', place: aiPlaceName(), facts: aiFacts(readXY(el)), avoid: last, n: n };
    fetch('/api/room/ai-line', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => r.json())
      .then((d) => { if (d && d.line && d.line !== last) { bubble(el, d.line, 7000); saidLast.set(id, d.line); } })
      .catch(() => {});
  }
  function faceToward(el, p) {
    const q = readXY(el); if (!q || !p) return;
    const dx = p.x - q.x, dy = p.y - q.y;
    if (Math.hypot(dx, dy) < 1) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    const spr = el.querySelector('.spr');
    if (spr) spr.style.backgroundPosition = sprPos(+(el.dataset.ch || 0), dir, 0);
  }
  let me = null, els = new Map(), joined = false, lastPost = 0, pos = null;
  // the stuck watchdog below reads this every frame it is pressed into a wall; undeclared, that read threw
  let stuckSince = 0;
  let lastSentX = null, lastSentY = null, lastSentT = 0;
  // where we are goes out on a wall clock, so a tab that throttles frames still reports steadily
  function sendPos() {
    if (!me || !pos || !RT.ready) return;
    // inside a building the player stands in the room's own coordinates; the street only hears the city position
    if (typeof STACK !== 'undefined' && STACK.length > 1) return;
    const now = performance.now();
    const moved = lastSentX === null || Math.abs(pos.x - lastSentX) > 0.4 || Math.abs(pos.y - lastSentY) > 0.4;
    if (!moved && now - lastSentT < 600) return;
    lastSentX = pos.x; lastSentY = pos.y; lastSentT = now;
    rtPub('pos', { id: me.id, name: me.name, job: me.job, x: Math.round(pos.x), y: Math.round(pos.y), s: ++RT.seq });
  }
  let joy = { x: 0, y: 0 }, lastGreet = new Map(), pollN = 0, lastText = new Map();

  // ---------- realtime: movement rides a websocket so other people walk, not teleport ----------
  const RT_KEY = 'sb_publishable_kKF9r9_hQNo-59U-bMeoZw_4bBVv8AW';
  const RT_URL = 'wss://quxxuywhlmsrxjyurfuv.supabase.co/realtime/v1/websocket?apikey=' + encodeURIComponent(RT_KEY) + '&vsn=1.0.0';
  // ---------- furniture you can touch ----------
  const FURN = [
    { id: 'stool1', kind: 'sit', x: 590, y: 878, label: 'اقعد' },
    { id: 'stool2', kind: 'sit', x: 548, y: 800, label: 'اقعد' },
    { id: 'cooler', kind: 'water', x: 1045, y: 856, label: 'اشرب مياه' },
    { id: 'printer', kind: 'print', x: 210, y: 806, label: 'اطبع ورقة' },
    { id: 'cupboard', kind: 'cupboard', x: 700, y: 300, label: 'افتح الدولاب' },
    { id: 'meet1', kind: 'sit', x: 1330, y: 372, label: 'اقعد' },
    { id: 'meet2', kind: 'sit', x: 1420, y: 372, label: 'اقعد' },
    { id: 'meet3', kind: 'sit', x: 1512, y: 372, label: 'اقعد' },
    { id: 'meet4', kind: 'sit', x: 1330, y: 226, label: 'اقعد' },
    { id: 'meet5', kind: 'sit', x: 1420, y: 226, label: 'اقعد' },
    { id: 'lounge', kind: 'sit', x: 1485, y: 852, label: 'اقعد' },
    { id: 'reception', kind: 'sit', x: 88, y: 962, label: 'اقعد' },
    { id: 'manager', kind: 'sit', x: 1075, y: 214, label: 'اقعد' },
  ];
  const LOG = [];
  function logLine(name, text) {
    if (!text) return;
    const last = LOG[LOG.length - 1];
    if (last && last.text === text && last.name === name && Date.now() - last.ts < 5000) return;
    LOG.push({ name, text, ts: Date.now() });
    if (LOG.length > 80) LOG.shift();
    renderLog();
  }
  function renderLog() {
    const box = document.querySelector('.rlogrows');
    if (!box) return;
    box.innerHTML = LOG.map((l) => `<div class="rrow"><b>${esc(l.name)}</b><span>${esc(l.text)}</span></div>`).join('') || '<p class="rempty">لسه مفيش كلام.</p>';
    box.scrollTop = box.scrollHeight;
  }

  const UI = {};
  const POSE = { sit: null, prop: null, propUntil: 0, cupboard: false };
  // things in the world that keep moving: screens, water, washing machines.
  // This is a second canvas laid over the plan, and it used to be the size of the whole map: 1.35 million
  // pixels of canvas to composite for a screenful of blinking, and 2.7 million once the map went to four
  // times the area, which is 10.8 MB held and blended on a phone for effects that are only ever drawn
  // where the camera is looking. So it is now the size of what the camera can see, it moves with the
  // camera, and it snaps to the art grid so its pixels land on the plan's pixels.
  let liveCv = null, liveCtx = null, liveGeom = null;
  function liveLayer() {
    if (liveCv) return liveCv;
    const plan = document.querySelector('canvas.plan');
    if (!plan || !window.ART_LIVE) return null;
    const cv = document.createElement('canvas');
    cv.className = 'live';
    cv.style.cssText = 'position:absolute;image-rendering:pixelated;pointer-events:none';
    // above every chunk of the ground, below anything the room appends later
    const chunks = plan.parentNode.querySelectorAll('.plan');
    plan.parentNode.insertBefore(cv, chunks[chunks.length - 1].nextSibling);
    // the night wash goes under the lights: it covers the ground and the wash of the live layer's
    // windows and lamps stays on top of it
    if (!nightEl) {
      const all = plan.parentNode.querySelectorAll('.plan:not(.rplan)');
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const el of all) {
        const l = parseFloat(el.style.left) || 0, t = parseFloat(el.style.top) || 0;
        const w = parseFloat(el.style.width) || 0, hh = parseFloat(el.style.height) || 0;
        x0 = Math.min(x0, l); y0 = Math.min(y0, t); x1 = Math.max(x1, l + w); y1 = Math.max(y1, t + hh);
      }
      if (x1 > x0 && y1 > y0) {
        nightEl = document.createElement('div');
        nightEl.className = 'night';
        nightEl.style.cssText = 'position:absolute;pointer-events:none;background:#0d1a33;opacity:0;' +
          'left:' + x0 + 'px;top:' + y0 + 'px;width:' + (x1 - x0) + 'px;height:' + (y1 - y0) + 'px';
        plan.parentNode.insertBefore(nightEl, cv);
      }
    }
    liveCv = cv; liveCtx = cv.getContext('2d');
    return cv;
  }
  // five canvases cover the ground now: the town and one per region. Only the ones the camera can see are
  // worth compositing, so the rest are hidden until the camera comes back to them.
  let chunks = null, cullKey = '';
  function cullChunks() {
    if (!chunks) chunks = [...document.querySelectorAll('.plan:not(.rplan)')];
    if (!chunks.length) return;
    const k = cam.k || 1, [vw, vh] = view$();
    const x0 = -cam.x / k, y0 = -cam.y / k, x1 = x0 + vw / k, y1 = y0 + vh / k;
    const city = inCity();
    const key = Math.round(x0) + '|' + Math.round(y0) + '|' + Math.round(k * 100) + '|' + (city ? 1 : 0);
    if (key === cullKey) return;
    cullKey = key;
    for (const el of chunks) {
      const w = parseFloat(el.style.width) || 0, h = parseFloat(el.style.height) || 0;
      const ex = parseFloat(el.style.left) || 0, ey = parseFloat(el.style.top) || 0;
      const v = city && !(ex > x1 || ey > y1 || ex + w < x0 || ey + h < y0) ? '' : 'hidden';
      if (el.style.visibility !== v) el.style.visibility = v;
    }
  }
  // ---- night --------------------------------------------------------------------------------------
  // The city had no evening at all: the session clock was already running (NPC.clock, 09:00 at the start
  // of a visit, a game minute a second) and only the people answered it. This is the street's own answer:
  // one flat wash over the ground that comes in at dusk and goes at dawn. It sits above the ground and
  // below the lights that keep burning - the windows, the screens and the crossing's lamp - so a shop at
  // night reads as lit rather than as a dark rectangle with a bright patch in it.
  let nightEl = null;
  function nightAmt(cm) {
    if (cm == null || !isFinite(cm)) return 0;
    const m = ((cm % 1440) + 1440) % 1440;
    if (m >= 360 && m < 1140) return 0;                 // 06:00 - 19:00 the sun is up
    if (m >= 1140 && m < 1260) return (m - 1140) / 120; // dusk
    if (m >= 1260 || m < 240) return 1;                 // 21:00 - 04:00
    return 1 - (m - 240) / 120;                         // dawn
  }
  function clockNowMin() {
    try { return (window.NPC && NPC.clock) ? NPC.clock() : null; } catch (e) { return null; }
  }

  // ---- the traffic light at the crossing ----------------------------------------------------------
  // The head is painted with all three lamps lit, and the only thing that ever moved was a highlight
  // running down it. It is a real light now: red, green, amber on one clock, and the cars that drive the
  // street read the same clock, so the light and the traffic can never disagree about which colour is
  // showing. The stop line is the near edge of the crossing, so a car waiting on red leaves the crossing
  // clear instead of standing on it.
  const LIGHT = { x: 355, stopX: 95, red: 9, green: 9, amber: 2 };
  const LIGHT_CYCLE = LIGHT.red + LIGHT.green + LIGHT.amber;
  function lightPhase(now) {
    const t = ((now == null ? performance.now() : now) / 1000) % LIGHT_CYCLE;
    if (t < LIGHT.red) return 'red';
    if (t < LIGHT.red + LIGHT.green) return 'green';
    return 'amber';
  }
  // the painted order down the head: red, amber, green
  function lightLamp(now) {
    const p = lightPhase(now);
    return p === 'red' ? 0 : p === 'amber' ? 1 : 2;
  }

  function liveTick(now) {
    const cv = liveLayer(); if (!cv) return;
    const g = liveCtx, PX = window.ART_PX || 6;
    // indoors the city is not on screen, so nothing moving in it is either
    if (!inCity()) {
      if (cv.style.visibility !== 'hidden') cv.style.visibility = 'hidden';
      if (nightEl && nightEl.style.display !== 'none') nightEl.style.display = 'none';
      return;
    }
    if (cv.style.visibility === 'hidden') cv.style.visibility = '';
    if (nightEl && nightEl.style.display === 'none') nightEl.style.display = '';
    // one read of the clock for the whole frame: the wash and the windows are the same darkness
    const dark = nightAmt(clockNowMin());
    if (nightEl) {
      const op = (dark * 0.58).toFixed(3);
      if (nightEl.dataset.op !== op) { nightEl.dataset.op = op; nightEl.style.opacity = op; }
    }
    const k = cam.k || 1;
    const [vw, vh] = view$();
    // the viewport in world units, plus two art pixels of margin a side so an item straddling the edge
    // is not cut in half while the camera glides
    const wW = (Math.ceil(vw / k / PX) + 4) * PX, wH = (Math.ceil(vh / k / PX) + 4) * PX;
    const ox = Math.floor((-cam.x / k) / PX) * PX - PX * 2;      // world x of the layer's left edge
    const oy = Math.floor((-cam.y / k) / PX) * PX - PX * 2;
    const cols = Math.round(wW / PX), rows = Math.round(wH / PX);
    if (!liveGeom || liveGeom.ox !== ox || liveGeom.oy !== oy || liveGeom.cols !== cols || liveGeom.rows !== rows) {
      if (cv.width !== cols || cv.height !== rows) { cv.width = cols; cv.height = rows; }
      cv.style.width = wW + 'px'; cv.style.height = wH + 'px';
      cv.style.left = ox + 'px'; cv.style.top = oy + 'px';
      liveGeom = { ox: ox, oy: oy, cols: cols, rows: rows };
    }
    const t = now / 1000;
    // A boat's place on the water advances whether or not it is in view. The position used to be written
    // inside the boat's draw branch, which the cull above skips, so a boat off the camera froze: from the
    // swim wall the one that is under way had not moved in four seconds. The clock runs for every boat;
    // the cull only decides whether it is painted.
    if (window.ART_LIVE) for (const b of window.ART_LIVE) {
      if (b.k !== 'boat') continue;
      b.x = b.bx + (b.swing ? Math.sin(t * 0.31 + b.ph) * b.swing : 0) + (b.run ? Math.sin(t * 0.055 + b.ph) * b.run : 0);
      b.y = b.by + Math.sin(t * 0.9 + b.ph) * 6;
    }
    g.clearRect(0, 0, cols, rows);
    for (const it of window.ART_LIVE) {
      const X = (it.x - ox) / PX, Y = (it.y - oy) / PX, W = it.w / PX, H = it.h / PX;
      if (X > cols || Y > rows || X + W < 0 || Y + H < 0) continue;
      if (it.k === 'screen') {
        g.fillStyle = 'rgba(120,205,235,' + (0.05 + 0.04 * Math.sin(t * 1.6 + X)).toFixed(3) + ')';
        g.fillRect(X, Y, W, H);
        const p = (t * 22) % (H + 6);
        g.fillStyle = 'rgba(255,255,255,.22)';
        g.fillRect(X, Y + H - p, W, 2);
      } else if (it.k === 'water') {
        for (let i = 0; i < 11; i++) {
          const px = X + ((i * 31 + t * 6) % W);
          const py = Y + ((i * 43 + Math.sin(t * 0.9 + i) * 9 + H) % H);
          g.fillStyle = 'rgba(255,255,255,' + (0.06 + 0.07 * Math.sin(t * 1.7 + i)).toFixed(3) + ')';
          g.fillRect(px, py, 7, 1);
        }
      } else if (it.k === 'boat') {
        // a boat rides the swell instead of sitting on it: it rises and falls with the water under it,
        // swings a little on its line, and the one under way runs along the coast and comes back. Its
        // rect is written back each frame, because the culling above reads the rect it was given.
        const bX = (it.x - ox) / PX, bY = (it.y - oy) / PX, bW = it.w / PX, bH = it.h / PX;
        if (bX < cols && bY < rows && bX + bW > 0 && bY + bH > 0) {
          g.fillStyle = 'rgba(16,40,58,.22)';
          g.beginPath(); g.ellipse(bX + bW * 0.5, bY + bH * 0.74, bW * 0.5, bH * 0.2, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#8a6444';
          g.beginPath();
          g.moveTo(bX + bW * 0.04, bY + bH * 0.42); g.lineTo(bX + bW * 0.96, bY + bH * 0.42);
          g.lineTo(bX + bW * 0.78, bY + bH * 0.86); g.lineTo(bX + bW * 0.22, bY + bH * 0.86);
          g.closePath(); g.fill();
          g.fillStyle = '#c9a06a'; g.fillRect(bX + bW * 0.06, bY + bH * 0.38, bW * 0.88, Math.max(1, bH * 0.10));
          g.fillStyle = '#f2eee2'; g.fillRect(bX + bW * 0.38, bY + bH * 0.16, bW * 0.24, bH * 0.24);
          g.fillStyle = '#6f8fa6'; g.fillRect(bX + bW * 0.41, bY + bH * 0.20, bW * 0.07, bH * 0.09);
          g.fillStyle = '#8a6444'; g.fillRect(bX + bW * 0.29, bY - bH * 0.42, Math.max(1, bW * 0.02), bH * 0.6);
          g.fillStyle = '#f6f2e6';
          g.beginPath(); g.moveTo(bX + bW * 0.30, bY - bH * 0.40); g.lineTo(bX + bW * 0.30, bY + bH * 0.08); g.lineTo(bX + bW * 0.10, bY + bH * 0.06); g.closePath(); g.fill();
          if (it.run) {
            g.fillStyle = 'rgba(255,255,255,.42)';
            g.fillRect(bX - bW * 0.55, bY + bH * 0.58, bW * 0.42, 1);
            g.fillRect(bX - bW * 0.95, bY + bH * 0.66, bW * 0.34, 1);
          }
        }
      } else if (it.k === 'window') {
        // a window is glass in the day and a light in it at night. The strength comes from the same
        // number the wash uses, so a window can never be lit on a street the sun is still on
        const bb = dark * (it.b == null ? 1 : it.b);
        if (bb > 0.02) {
          g.fillStyle = 'rgba(255,212,138,' + (0.40 * bb).toFixed(3) + ')';
          g.fillRect(X, Y, W, H);
          g.fillStyle = 'rgba(255,240,198,' + (0.28 * bb).toFixed(3) + ')';
          g.fillRect(X, Y, W, Math.max(1, Math.round(H * 0.2)));
        }
      } else if (it.k === 'lamp') {
        // a lamp on a wall is a light on the street, not a bright rectangle: the head glows and the
        // pavement under it catches a pool. Three ellipses rather than a gradient, because this layer
        // snaps to the art grid and a gradient would come out as a smooth smear in a pixel street.
        const lv = dark * (it.b == null ? 1 : it.b);
        if (lv > 0.02) {
          const PY = (it.py == null ? it.y + 120 : it.py - oy) / PX;
          const PW = (it.pw || 200) / PX, PH = (it.ph || 62) / PX;
          const cx = X + W / 2;
          for (let i = 3; i >= 1; i--) {
            const f = i / 3;
            g.fillStyle = 'rgba(255,206,128,' + (0.40 * lv * (1 - f * 0.6)).toFixed(3) + ')';
            g.beginPath(); g.ellipse(cx, PY, PW * 0.5 * f, PH * 0.5 * f, 0, 0, Math.PI * 2); g.fill();
          }
          g.fillStyle = 'rgba(255,232,172,' + (0.42 * lv).toFixed(3) + ')';
          g.fillRect(X - 1, Y - 1, W + 2, H + 2);
        }
      } else if (it.k === 'light') {
        // the three lamps are a third of the head each, measured in the same units as X and Y. They used
        // to be drawn 10px and 7px apart in CANVAS pixels while everything else here is world/PX, so the
        // highlight ran three lamps' worth down the pole and read as a white slab standing on the kerb.
        // The lamp that is on is now the one left alone and the other two are put out: a white wash on a
        // painted lamp reads as a pale bar, and all three painted lamps are lit at once.
        const on = lightLamp();
        // and at night it throws its colour on the road. A crossing you see the light of before you see
        // the head is what a street at night looks like; the pool is the same three colours the lamps
        // are painted, so the road and the head can never disagree
        if (dark > 0.05) {
          const ph0 = lightPhase();
          const col = ph0 === 'red' ? '216,69,58' : ph0 === 'amber' ? '224,121,63' : '95,154,99';
          const py = (it.y + 140 - oy) / PX, pw = 240 / PX, phh = 84 / PX, cx = X + W / 2;
          for (let i = 3; i >= 1; i--) {
            const f = i / 3;
            g.fillStyle = 'rgba(' + col + ',' + (0.22 * dark * (1 - f * 0.6)).toFixed(3) + ')';
            g.beginPath(); g.ellipse(cx, py, pw * 0.5 * f, phh * 0.5 * f, 0, 0, Math.PI * 2); g.fill();
          }
        }
        for (let i = 0; i < 3; i++) {
          if (i === on) continue;
          g.fillStyle = 'rgba(16,18,20,.66)';
          g.fillRect(X, Y + i * (H / 3), W, H / 3);
        }
        g.fillStyle = 'rgba(255,255,255,.14)';
        g.fillRect(X, Y + on * (H / 3), W, H / 3);
      } else if (it.k === 'vend') {
        const p2 = (t * 15) % (H + 8);
        g.fillStyle = 'rgba(255,255,255,.18)';
        g.fillRect(X, Y + H - p2, W, 2);
        g.fillStyle = 'rgba(140,235,160,' + (0.35 + 0.35 * Math.sin(t * 3)).toFixed(3) + ')';
        g.fillRect(X + W - 3, Y + H - 4, 3, 3);
      } else if (it.k === 'drum') {
        const cx = X + W / 2, cy = Y + H / 2, r = Math.min(W, H) / 2 - 3;
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2;
        g.beginPath(); g.arc(cx, cy, r, t * 2.6, t * 2.6 + 2.1); g.stroke();
      }
    }
  }
  let actBtn = null, nearest = null, cupboardEl = null;
  // One talk picker for both the label and the press. It is sticky on purpose: whoever the button is
  // naming stays the person it names while he is still in reach, so a neighbour who steps in front of
  // him cannot take the press, and the press cannot land on someone the player was never shown.
  // A walker used to keep walking under the button and the press went to whoever was nearest in the
  // frame it was clicked: سمير at 117 became منى at 79.
  let talkPick = null;
  const TALK_GET = 132, TALK_HOLD = 168;
  function pickTalk() {
    let best = null, bd = 1e9, held = null, hd = 1e9;
    for (const f of activeScene().targets()) {
      if (f.kind !== 'talk') continue;
      const d = Math.hypot(f.x - pos.x, f.y - pos.y);
      if (d >= TALK_HOLD) continue;
      if (talkPick && f.id === talkPick.id) { held = f; hd = d; }
      if (d < bd) { bd = d; best = f; }
    }
    // The nearest body in reach is the one the button names, and nothing outranks him. Two things used
    // to: the man holding your errand, and whoever the button named in the frame before. So a player who
    // walked up to عبده while نادية was still inside the reach was offered نادية at 102 against عبده at
    // 85, and pressing at عبده's face answered the woman he had left.
    // The errand no longer needs that rank: it has a button of its own, and it is offered while فؤاد is
    // in reach whoever else is nearer (the errand offer below beats a talk target). The press also names
    // the person the button showed, so a walker drifting under the button cannot take it.
    // What is left for the hold is the one thing it is good for: two people on the same spot must not
    // make the name flicker. Inside 8 units they are a tie, and the tie goes to the name already shown.
    if (held && hd < TALK_GET && hd - bd <= 8) return held;
    return (best && bd < TALK_GET) ? best : null;
  }
  // the one way a press on a person is answered, used by both buttons
  function answerTalk(f, deep) {
    if (!f) return false;
    const id = String(f.id);
    if (talkToGiver(id)) { if (window.NPC && NPC.meet) NPC.meet(id); return true; }
    // the street body was spawned without a say, but the city already knows the sentence he says when the
    // model rests: that is his script, and the ladder is only the silence under it
    if (window.NPC && NPC.attachScript && f.name) NPC.attachScript(id, STREET_SAY[f.name]);
    if (window.NPC && NPC.talkTo && NPC.talkTo(id)) return true;
    const te = document.querySelector('[data-rid="' + id + '"]') || document.querySelector('[data-staff="' + id + '"]');
    if (te) { faceToward(te, pos); sayTo(id, te, f.say); return true; }
    // the person the button named is gone this frame: answer whoever is really in reach rather than
    // letting a visible «اتكلم» do nothing at all
    if (!deep) { const again = pickTalk(); if (again && String(again.id) !== id) return answerTalk(again, true); }
    const meEl = els.get('me');
    if (meEl) bubble(meEl, 'مفيش حد سامعك دلوقتي.', 2200);
    return false;
  }
  // a machine that is washing is a machine you cannot load twice: each one keeps its own finish time,
  // keyed by the id the art published, so «wash-2» running says so and «wash-1» beside it still takes
  // your clothes
  const WASHING = {};
  // one slot is not enough in a shop: the cashier sat beside the till, so the only prompt was «افتح الكاشير»
  // and the person he was buying from could not be spoken to. A second button carries the person while the
  // first carries the furniture, and the way out of a room is a button of its own, not furniture at the door.
  let actBtn2 = null, talkNear = null, doorNear = null, exitBtn = null;
  // the world draws to the edge of the glass; the controls need their own quiet ground or a tree and a
  // lamppost come up through the menu button
  (function topScrim() {
    if (document.querySelector('.rscrim')) return;
    const d = document.createElement('div');
    d.className = 'rscrim'; d.setAttribute('aria-hidden', 'true');
    document.body.append(d);
  })();
  // every chair the art draws is a seat, so the list grows with the map instead of being hand kept
  let seatsReady = false;
  function seatTaken(f) {
    for (const [, r] of RT.remote) if (Math.hypot(r.x - f.x, r.y - f.y) < 26) return true;
    return false;
  }
  // ---------- drawers, cupboards and what you are carrying ----------
  const BOX_DEF = {
    desk: ['قلم', 'ورقة', 'مشبك ورق'],
    pantry: ['بسكوتة', 'شاي', 'كوباية'],
    cupboard: ['ملف', 'ختم', 'مفتاح'],
    kitchen: ['سكينة', 'طبق', 'معلقة'],
  };
  const loadJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v || d; } catch (e) { return d; } };
  const INV = loadJSON('room-inv', {});
  const BOXES = loadJSON('room-boxes', {});
  const boxOf = (id, kind) => {
    if (!BOXES[id]) BOXES[id] = (BOX_DEF[kind] || BOX_DEF.desk).slice();
    if (!BOX_SRC[id]) BOX_SRC[id] = (BOX_DEF[kind] || BOX_DEF.desk).slice();
    return BOXES[id];
  };
  // A cupboard that empties on the first visit and stays empty for ever is not a cupboard, it is a
  // receipt: a player who took the دوا out of دولاب الأدوية an hour ago cannot do the errand that asks
  // for دوا, and the same goes for every shelf, drawer and fridge in the city. So a box that runs out
  // refills itself after RESTOCK_MS, counted from the moment the last thing left it. Ten minutes: long
  // enough that emptying a shelf is not a free refill loop inside one visit, short enough that nothing
  // the player did earlier in the session can block him later.
  const RESTOCK_MS = 10 * 60 * 1000;
  const BOX_SRC = {};                    // what a box holds when it is full
  const BOX_AT = loadJSON('room-box-at', {});   // when it last ran out
  // the clock starts on the save that empties it, whichever hand took the last thing: the object layer's
  // panel, a shop's counter and the room's own panel all end here
  const saveInv = () => {
    const nowT = Date.now();
    for (const id of Object.keys(BOXES)) {
      const list = BOXES[id];
      if (list && list.length) { if (BOX_AT[id]) delete BOX_AT[id]; }
      else if (!BOX_AT[id]) BOX_AT[id] = nowT;
    }
    try {
      localStorage.setItem('room-inv', JSON.stringify(INV));
      localStorage.setItem('room-boxes', JSON.stringify(BOXES));
      localStorage.setItem('room-box-at', JSON.stringify(BOX_AT));
    } catch (e) {}
  };
  const invCount = () => Object.keys(INV).reduce((n, k) => n + INV[k], 0);
  // the clock is kept in the tab storage, so a second tab opened while this one ran does not hand the
  // player a full shelf the first tab already emptied: the older of the two stamps wins
  const syncBoxAt = () => {
    try {
      const s = JSON.parse(localStorage.getItem('room-box-at') || '{}');
      if (s) for (const k of Object.keys(s)) if (!BOX_AT[k] || s[k] < BOX_AT[k]) BOX_AT[k] = s[k];
    } catch (e) {}
  };
  function restock(id, def) {
    if (def && def.items && def.items.length) BOX_SRC[id] = def.items.slice();
    const list = BOXES[id];
    if (!list || list.length) return;
    syncBoxAt();
    const at = BOX_AT[id];
    if (!at) { BOX_AT[id] = Date.now(); return; }
    if (Date.now() - at < RESTOCK_MS) return;
    const src = BOX_SRC[id];
    if (!src || !src.length) return;
    BOXES[id] = src.slice();
    delete BOX_AT[id];
    saveInv();
  }

  // ---------- money ----------
  // A city where every shelf is free is a museum. A shop's stock carries a price, the player carries a
  // wallet, and taking from a shop's shelf is buying it. The free «خد» path stays for what is not for
  // sale: a quest hand-in, a sample, anything inside a public building. Only the buildings listed in
  // SELLING sell, so a shop that has not been given prices yet still works the way it works today.
  const PRICES = {
    'عيش': 1, 'لبان': 1, 'بسكوتة': 2, 'شاي': 2, 'مياه': 2, 'قهوة': 3, 'كحك': 3, 'جرنال': 3,
    'كوباية': 3, 'ورقة': 1, 'قلم': 2, 'مشبك ورق': 2, 'عصير': 4, 'ملف': 5, 'معلقة': 5,
    'كشكول': 6, 'دوا': 8, 'طبق': 10, 'مفتاح': 10, 'كتاب': 15, 'ختم': 12, 'سكينة': 15,
  };
  const priceOf = (name) => PRICES[name] || 5;
  const SELLING = { 'kiosk-sayed': 1, 'makhbaz': 1, 'saydalia': 1, 'shop-noor': 1, 'pharm-hosp': 1 };
  let WALLET = loadJSON('room-wallet', { n: 60 });
  // a purchase prints a receipt in a bubble. The shopkeeper's own chatter used to land on top of it in the
  // same second, and two bubbles on one spot read as one garbled block, so the character layer waits
  let buyQuietUntil = 0;
  if (typeof WALLET.n !== 'number') WALLET = { n: 60 };
  const walletN = () => Math.max(0, Math.round(WALLET.n));
  const saveWallet = () => { try { localStorage.setItem('room-wallet', JSON.stringify(WALLET)); } catch (e) {} };
  const shopHere = () => { const sc = activeScene(); return (sc.kind === 'room' && SELLING[sc.bid]) ? sc.bid : null; };

  const ICON_PATHS = {
    'قلم': 'M4 20l1-4 11-11 3 3-11 11zM14 6l3 3',
    'ورقة': 'M6 3h9l4 4v14H6zM15 3v4h4',
    'مشبك ورق': 'M8 12V8a4 4 0 0 1 8 0v8a3 3 0 0 1-6 0V9',
    'بسكوتة': 'M12 3a9 9 0 1 0 9 9 4 4 0 0 1-5-5 9 9 0 0 0-4-4zM9 10h.01M13 13h.01M9 15h.01',
    'شاي': 'M5 8h11v6a5 5 0 0 1-11 0zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2',
    'كوباية': 'M6 7h10l-1 12H7z',
    'ملف': 'M3 7h7l2 2h9v10H3z',
    'ختم': 'M8 20h8M7 17h10l-1-3H8zM10 14V7a2 2 0 1 1 4 0v7',
    'مفتاح': 'M15 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 13l-7 7M6 18l2 2',
    'سكينة': 'M4 20l9-9 3 3-9 9zM13 11l4-7 3 3-4 4',
    'طبق': 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M8 12a4 4 0 1 0 8 0',
    'معلقة': 'M12 3a3 3 0 0 1 0 7 3 3 0 0 1 0-7zM12 10v10',
    'جرنال': 'M4 5h12v14H4zM16 8h4v9a2 2 0 0 1-2 2h-2M7 9h6M7 13h6M7 17h4',
    'بطاقة صعود': 'M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM8 8v10',
    'لبان': 'M8 8h8v8H8zM9 12h.01M12 12h.01M15 12h.01',
    'قميص نضيف': 'M8 4l4 2 4-2 3 3-2 2v9H7v-9L5 7z',
    'عيش': 'M4 14a4 4 0 0 1 4-4h8a4 4 0 0 1 0 8H8a4 4 0 0 1-4-4zM7 10V8M12 10V7M17 10V8',
    'كحك': 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM9 11h.01M14 10h.01M10 15h.01M15 14h.01',
    'دوا': 'M7 13a4 4 0 0 1 0-6l0 0a4 4 0 0 1 6 0l4 4a4 4 0 0 1-6 6zM9 9l6 6',
    'قهوة': 'M6 8h10v5a5 5 0 0 1-10 0zM16 9h2a2 2 0 0 1 0 4h-2M9 4v2M13 3v3',
  };
  function itemIcon(name) {
    const d = ICON_PATHS[name] || 'M4 8l8-4 8 4v10l-8 4-8-4z';
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  }
  function itemTile(name, n) {
    return '<span class="rico">' + itemIcon(name) + '</span><span class="rnm">' + esc(name) + '</span>'
      + (n ? '<span class="rc">×' + n + '</span>' : '');
  }
  let cntEl = null, bagEl = null, cntOpen = false, cntOpenId = null;
  function closeContainer() { if (cntEl) { cntEl.remove(); cntEl = null; } }
  function drawBag() {
    if (!bagEl) {
      bagEl = document.createElement('button');
      bagEl.className = 'rbag'; bagEl.type = 'button';
      bagEl.onclick = () => openBag();
      document.body.append(bagEl);
    }
    bagEl.innerHTML = '<span class="rbagi"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></span><span class="rbagc">' + invCount() + '</span>';
    bagEl.hidden = invCount() === 0 && !cntEl;
  }
  function openContainer(f) {
    closeContainer();
    restock(f.id, f);
    const items = boxOf(f.id, f.kind2 || 'desk');
    cntEl = document.createElement('div');
    cntEl.className = 'rcnt';
    cntEl.innerHTML = '<h4>' + esc(f.label2 || 'الدرج') + '</h4><div class="rcntl"></div><button class="rcntx" type="button">اقفل</button>';
    const list = cntEl.querySelector('.rcntl');
    const paint = () => {
      list.innerHTML = items.length ? '' : '<p class="rempty">فاضي.</p>';
      items.forEach((it, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ritem'; b.innerHTML = itemTile(it, 0);
        b.onclick = () => {
          items.splice(i, 1); INV[it] = (INV[it] || 0) + 1; saveInv(); paint(); drawBag();
          const meNow = els.get('me');
          if (meNow && window.Actors && window.Actors.pickUp) window.Actors.pickUp(meNow, it, 260);
          // the tile he tapped is the only thing that said what he was taking, and it disappears under his
          // thumb. A player who taps a shelf and then opens the bag with no name in between cannot tell
          // bread from cake, which is exactly the report that came back.
          const meEl2 = els.get('me');
          if (meEl2) bubble(meEl2, 'خدت ' + it + '.', 3000);
        };
        list.append(b);
      });
    };
    paint();
    cntEl.querySelector('.rcntx').onclick = closeContainer;
    document.body.append(cntEl);
  }
  function openBag() {
    closeContainer();
    if (UI.pplShut) UI.pplShut();
    cntEl = document.createElement('div');
    cntEl.className = 'rcnt';
    const names = Object.keys(INV).filter((k) => INV[k] > 0);
    cntEl.innerHTML = '<h4>اللي معاك<span class="rmoney">' + walletN() + ' جنيه</span></h4><div class="rcntl"></div><button class="rcntx" type="button">اقفل</button>';
    const list = cntEl.querySelector('.rcntl');
    if (!names.length) list.innerHTML = '<p class="rempty">مفيش حاجة. افتح درج وخد اللي فيه.</p>';
    names.forEach((n) => {
      const row = document.createElement('div');
      row.className = 'rirow';
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ritem'; b.innerHTML = itemTile(n, INV[n]);
      b.onclick = () => {
        INV[n]--; if (INV[n] <= 0) delete INV[n];
        saveInv();
        const el = els.get('me');
        bubble(el, n === 'بسكوتة' ? 'أكلت بسكوتة، حلوة.' : (n === 'شاي' ? 'عملت شاي ساقع.' : 'استخدمت ' + n + '.'), 3200);
        openBag();
      };
      const d = document.createElement('button');
      d.type = 'button'; d.className = 'ridrop'; d.textContent = 'حطها';
      d.onclick = () => { dropItem(n); closeContainer(); drawBag(); };
      row.append(b, d);
      list.append(row);
    });
    cntEl.querySelector('.rcntx').onclick = closeContainer;
    document.body.append(cntEl);
    drawBag();
  }
  // ---------- closed buildings: a door you knock on, and a screen that opens over the city ----------
  // One screen for all of them: each building is a room description, not its own screen.
  const INTERIORS = {
    airport: {
      name: 'مطار النور',
      rooms: ['صالة السفر', 'الكاونتر', 'البوابة'],
      people: [
        { name: 'أ. هالة', job: 'خدمة العملاء', room: 'صالة السفر', line: 'لو مسافر، الكاونتر على الشمال والبوابة بعد الجوازات.' },
        { name: 'أ. كريم', job: 'موظف الحجز', room: 'الكاونتر', line: 'خد بطاقة الصعود، البوابة هتفتح بعد شوية.' },
        { name: 'ظابط الجوازات', job: 'الجوازات', room: 'البوابة', line: 'بطاقتك لو سمحت. اتفضل، رحلة سعيدة.' },
      ],
      shelves: [
        { name: 'كاونتر الحجز', room: 'الكاونتر', items: ['بطاقة صعود'] },
        { name: 'كشك المجلات', room: 'صالة السفر', items: ['جرنال'] },
      ],
      // a real departures board: each flight leaves on a clock, and the gate opens before it does
      gateRoom: 'البوابة',
      board: [
        { to: 'أسوان', gate: 'ب2', every: 180, off: 0, win: 40 },
        { to: 'الإسكندرية', gate: 'ب1', every: 180, off: 60, win: 40 },
        { to: 'الأقصر', gate: 'ب3', every: 180, off: 120, win: 40 },
      ],
    },
    'kiosk-sayed': {
      name: 'كشك عم سيد',
      rooms: ['الكشك'],
      people: [
        { name: 'عم سيد', job: 'صاحب الكشك', line: 'الجرايد وصلت النهاردة، خد واحدة واقرا الأخبار.' },
      ],
      shelves: [
        { name: 'رف الجرايد', items: ['جرنال'] },
        { name: 'علبة اللبان', items: ['لبان'] },
      ],
    },
    'shop-noor': {
      name: 'سوق النور',
      rooms: ['الصالة', 'المخزن'],
      people: [
        { name: 'الحاج عبده', job: 'صاحب السوق', room: 'الصالة', line: 'أهلاً يا فندم، نورت السوق. اللي تحتاجه هتلاقيه على الرفوف.' },
        { name: 'وليد', job: 'عامل المخزن', room: 'المخزن', line: 'الكرتونة اللي وصلت النهاردة لسه بتتفك، خد منها براحتك.' },
      ],
      shelves: [
        { name: 'رف البسكوت والشاي', room: 'الصالة', items: ['بسكوتة', 'شاي'] },
        { name: 'رف الأدوات', room: 'الصالة', items: ['قلم', 'ورقة'] },
        { name: 'كرتونة المخزن', room: 'المخزن', items: ['ملف', 'ختم'] },
      ],
    },
  };
  let intEl = null, intRoom = 0, intTimer = null, intFlight = null;
  function closeInterior() {
    if (intTimer) { clearInterval(intTimer); intTimer = null; }
    intFlight = null;
    if (intEl) { intEl.remove(); intEl = null; }
  }
  // every flight runs on a clock, so the board is true whether you are standing there or not
  const nowS = () => Math.floor(Date.now() / 1000);
  function flightState(f) {
    const t = ((nowS() + (f.off || 0)) % f.every + f.every) % f.every;
    const left = f.every - t;
    return { left: left, boarding: left <= (f.win || 40) };
  }
  const clockTxt = (sec) => String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  function paintFlight() {
    if (!intEl || !intFlight) return;
    if (intTimer) { clearInterval(intTimer); intTimer = null; }
    const f = intFlight;
    intEl.innerHTML = '<div class="rintb rflight"><h3>رحلة النور إلى ' + esc(f.to) + '</h3>'
      + '<div class="rfplane">✈</div><div class="rfbar"><i></i></div>'
      + '<p class="rintline">الطيران فوق المدينة…</p>'
      + '<button class="rfout" type="button" hidden>انزل المدينة</button></div>';
    const bar = intEl.querySelector('.rfbar i');
    const ln = intEl.querySelector('.rintline');
    const out = intEl.querySelector('.rfout');
    let pct = 0;
    intTimer = setInterval(() => {
      pct += 4;
      if (bar) bar.style.width = Math.min(100, pct) + '%';
      if (pct >= 50 && pct < 100 && ln) ln.textContent = 'فوق سحاب النور…';
      if (pct < 100) return;
      clearInterval(intTimer); intTimer = null;
      INV['بطاقة صعود'] = Math.max(0, (INV['بطاقة صعود'] || 0) - 1);
      INV['ختم الوصول'] = (INV['ختم الوصول'] || 0) + 1;
      saveInv(); drawBag();
      if (ln) ln.textContent = 'وصلت ' + f.to + '. ختم الوصول بقى في الشنطة.';
      if (out) {
        out.hidden = false;
        out.onclick = () => {
          const to = f.to;
          closeInterior();
          const meEl = els.get('me');
          if (meEl) bubble(meEl, 'وصلت ' + to + ' ورجعت المدينة.', 5000);
        };
      }
    }, 200);
  }
  // ---------- things in the world: an item you put down is still there when you come back ----------
  const WORLD_ITEMS = loadJSON('room-items', {});
  const saveItems = () => { try { localStorage.setItem('room-items', JSON.stringify(WORLD_ITEMS)); } catch (e) {} };
  const sceneKey = () => { const sc = activeScene(); return sc.kind === 'city' ? 'city' : sc.id; };
  const itemsOf = (k) => { if (!WORLD_ITEMS[k]) WORLD_ITEMS[k] = []; return WORLD_ITEMS[k]; };
  let itemEls = new Map(), itemTargets = [];
  function paintItems() {
    for (const el of itemEls.values()) el.remove();
    itemEls = new Map();
    itemTargets = [];
    const layer = (typeof actorLayer !== 'undefined' && actorLayer) ? actorLayer : document.body;
    const list = itemsOf(sceneKey());
    for (const it of list) {
      const el = document.createElement('span');
      el.className = 'rwi';
      el.innerHTML = itemIcon(it.name);
      el.title = it.name;
      layer.append(el);
      place(el, it.x, it.y);
      el.style.zIndex = Math.max(1, Math.round(it.y));
      itemEls.set(it.id, el);
      itemTargets.push({ id: 'wi:' + it.id, kind: 'take', label: 'التقط', name: it.name, x: it.x, y: it.y });
    }
  }
  function dropItem(name) {
    if (!INV[name]) return;
    INV[name]--; if (INV[name] <= 0) delete INV[name];
    // put it down in front of his feet, never on them: dropped on his own boots the sprite sat behind his
    // body, and the bag panel reopened over the spot, so a thing he had just put down was never on screen
    const spots = [
      { x: Math.round(pos.x), y: Math.round(pos.y + 30) },
      { x: Math.round(pos.x + 18), y: Math.round(pos.y + 26) },
      { x: Math.round(pos.x - 18), y: Math.round(pos.y + 26) },
      { x: Math.round(pos.x), y: Math.round(pos.y - 30) },
      { x: Math.round(pos.x), y: Math.round(pos.y + 6) },
    ];
    const at = spots.find((c) => !hits(c.x, c.y)) || spots[spots.length - 1];
    const it = { id: 'wi' + Date.now().toString(36), name: name, x: at.x, y: at.y };
    itemsOf(sceneKey()).push(it);
    saveInv(); saveItems(); drawBag(); paintItems();
    const meEl = els.get('me');
    // his hands are empty again, and the thing he let go of is drawn where he put it
    if (meEl && window.Actors && window.Actors.carry) window.Actors.carry(meEl, null);
    if (meEl) bubble(meEl, 'حطيت ' + name + ' على الأرض.', 3000);
  }
  function takeItem(f) {
    const list = itemsOf(sceneKey());
    const id = String(f.id).slice(3);
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    const it = list[i];
    list.splice(i, 1);
    INV[it.name] = (INV[it.name] || 0) + 1;
    saveInv(); saveItems(); drawBag(); paintItems();
    const meEl = els.get('me');
    // out of the world and into his hand: the rig paints what he carries into his own frame, so the
    // take path has to tell it. Without this the bottle was in the bag and the picture never changed
    if (meEl && window.Actors && window.Actors.pickUp) window.Actors.pickUp(meEl, it.name, 260);
    if (meEl) bubble(meEl, 'خدت ' + it.name + '.', 3000);
  }

  // ---------- scenes: one shape for the city and for every interior ----------
  // A scene owns its coordinate space, its walls, its targets, its people and the systems that run in it.
  // Entering pushes a scene; leaving pops it. Nothing outside a scene knows where a room sits.
  const cityClamp = window.clampCam;
  const cityScene = {
    id: 'city', kind: 'city', systems: ['quests', 'wash', 'train', 'cars', 'doors', 'live'],
    // a street you can walk but not speak in is a backdrop: the people on the pavement answer «اتكلم»
    // like the people indoors, from wherever they are standing this frame
    walls: () => wallsAll(),
    targets: () => FURN.concat(PEDS.filter((q) => !q.follow || q.name).map((q) => ({ id: 'ped-' + q.name, kind: 'talk', label: 'اتكلم', name: q.name, say: STREET_SAY[q.name] || 'أهلاً يا باشا.', x: q.x, y: q.y })))
      // the three platforms are places in the world, not a branch inside the button: anything outside the
      // city that wants to send someone to a station, or check that he stood on one, needs them in this
      // list with an id that does not move. The id is the station's own: st-uni, st-street, st-hosp
      // the station's own position, not the old east-leg platform: the five stations now stand on four
      // different legs of the ring, and a target pinned at x 2408 would send him into the city. 2408 is
      // only the fallback for a station that publishes no x.
      .concat((window.ART_STATIONS || []).map((st) => ({ id: st.id, kind: 'station', label: 'المحطة', name: st.name, sy: st.y, x: st.x != null ? st.x : 2408, y: (st.y != null ? st.y : 0) + 60 })))
      // the laundry's three machines are places in the world too, not a branch inside the button. They
      // were computed at press time from a formula, so the wash errand could not name one, could not see
      // that one was already running, and could not check that the player stood at a machine at all. The
      // art publishes them (ART_WASH), so the button and the picture can never disagree.
      .concat((window.ART_WASH || []).map((w) => ({ id: w.id, kind: 'wash', name: w.name, hw: w.w / 2, x: w.x + w.w / 2, y: w.y + w.h / 2 })))
      // the ball on the pitch is a thing in the world a player can press. The object layer owns where it
      // has rolled to, so the target is read fresh each frame instead of from a spot fixed at boot.
      .concat((() => { const pb = (window.Props && Props.pitchBall) ? Props.pitchBall() : null; return pb ? [{ id: pb.id, kind: 'kick', label: 'ارفس الكورة', name: 'الكورة', x: pb.x, y: pb.y }] : []; })()),
    // a person on the pavement is solid: hits() reads this list, and the list is the NPC layer's own
    // bodies. A getter, not an array: a snapshot taken at boot would stay empty for ever.
    get npcs() { return window.NPC ? NPC.bodies() : []; },
  };
  const STACK = [cityScene];
  const activeScene = () => STACK[STACK.length - 1];
  const inCity = () => activeScene().kind === 'city';
  const sceneHas = (id) => (activeScene().systems || []).indexOf(id) >= 0;

  // a building is a graph of rooms; a door is an exit that pushes the next room instead of popping to the city
  const BUILDINGS = {
    // the pharmacy by the hospital: one counter, one person behind it, and the medicine line
    'pharm-hosp': {
      name: 'صيدلية المستشفى', start: 'shop',
      rooms: {
        shop: {
          name: 'الصيدلية', w: 520, h: 340, floor: '#e8ece6', floor2: '#d8ded6',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'counter', x: 40, y: 30, w: 200, h: 96, id: 'hp-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['فكة', 'ورقة'] },
            { kind: 'shelf', x: 280, y: 26, w: 170, h: 112, id: 'hp-sh1', box: 'pantry', label: 'افتح الرف', label2: 'رف الدوا', items: ['دوا', 'دوا', 'شاي'] },
            { kind: 'chair', x: 60, y: 200, w: 36, h: 36 },
            { kind: 'chair', x: 110, y: 200, w: 36, h: 36 },
            { kind: 'plant', x: 476, y: 250, w: 34, h: 40 },
          ],
          people: [
            { name: 'د. سامية', job: 'صيدلانية', x: 150, y: 150, say: 'الدوا ده بعد الأكل، مرتين في اليوم، ولو الحرارة كملت يومين ارجع لي.' },
            { name: 'أم كريم', job: 'مستنية الدوا', x: 90, y: 236, sit: true, say: 'مستنية الدوا بتاع الضغط، الدكتورة قالت لي أعدي عليه النهاردة.' },
          ],
        },
      },
    },
    // a public toilet on the pavement by the park gate. The first place in the city where the answer to
    // «فين الحمام؟» is a room and not a sentence, and the room is built the way every other room is.
    'wc-public': {
      name: 'دورة المياه العامة', start: 'wc',
      rooms: {
        wc: {
          name: 'الحمام العام', w: 420, h: 320, floor: '#e4e7e0', floor2: '#d3d8d0',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'toilet', x: 60, y: 40, w: 64, h: 84, id: 'wc-t1', label: 'استخدم الحمام' },
            { kind: 'toilet', x: 170, y: 40, w: 64, h: 84, id: 'wc-t2', label: 'استخدم الحمام' },
            { kind: 'basin', x: 290, y: 46, w: 76, h: 70, id: 'wc-b1', label: 'اغسل إيديك' },
            { kind: 'rug', x: 120, y: 250, w: 180, h: 46 },
          ],
          people: [],
        },
      },
    },
    'shop-noor': {
      name: 'سوق النور', start: 'hall',
      rooms: {
        hall: {
          // 580x240 with its walls is exactly a phone frame at 1.34x: nothing is cropped in either direction
          name: 'صالة السوق', w: 580, h: 360, floor: '#efe7d6', floor2: '#e3d8c2',
          doors: [{ side: 's', at: 0.5 }, { side: 'w', at: 0.7, to: 'store', label: 'المخزن' }],
          furn: [
            { kind: 'rug', x: 110, y: 170, w: 240, h: 110 },
            { kind: 'shelf', x: 40, y: 26, w: 130, h: 118, id: 'rm-sh1', box: 'pantry', label: 'افتح الرف', label2: 'رف البسكوت والشاي', items: ['بسكوتة', 'شاي', 'بسكوتة'] },
            { kind: 'shelf', x: 186, y: 26, w: 130, h: 118, id: 'rm-sh2', box: 'pantry', label: 'افتح الرف', label2: 'رف الأدوات', items: ['قلم', 'ورقة', 'ملف'] },
            { kind: 'shelf', x: 332, y: 26, w: 130, h: 118, id: 'rm-sh3', box: 'pantry', label: 'افتح الرف', label2: 'رف الجرايد واللبان', items: ['جرنال', 'لبان'] },
            { kind: 'fridge', x: 470, y: 26, w: 96, h: 118, id: 'rm-fr', box: 'pantry', label: 'افتح التلاجة', label2: 'تلاجة المشروبات', items: ['مياه', 'عصير'] },
            // the till sat right across the drinks fridge with the keeper standing on it, so the fridge was
            // in the room and on the map and no player could reach it or read its name
            { kind: 'counter', x: 300, y: 210, w: 150, h: 82, id: 'rm-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['ورقة', 'قلم'] },
            { kind: 'table', x: 150, y: 220, w: 120, h: 54 },
            { kind: 'chair', x: 162, y: 278, w: 36, h: 36 },
            { kind: 'chair', x: 208, y: 278, w: 36, h: 36 },
            { kind: 'crate', x: 60, y: 296, w: 66, h: 52, say: 'صناديق لسه واصلة النهاردة، فيها بضاعة جديدة.' },
            { kind: 'plant', x: 536, y: 300, w: 34, h: 40 },
          ],
          people: [
            { name: 'الحاج عبده', job: 'صاحب السوق', x: 375, y: 244, say: 'أهلاً يا فندم، نورت السوق. اللي تحتاجه هتلاقيه على الرفوف.' },
            { name: 'أم خليل', job: 'زبونة', x: 105, y: 190, say: 'محتاجة بسكوتة للعيال، الرف اللي ورايا فيه بسكوت وشاي.' },
          ],
        },
        store: {
          name: 'مخزن السوق', w: 540, h: 340, floor: '#e7ddc9', floor2: '#dbceb4',
          doors: [{ side: 'e', at: 0.7, to: 'hall', label: 'الصالة' }],
          furn: [
            { kind: 'crate', x: 50, y: 60, w: 66, h: 56, say: 'الكرتونة دي فيها معلبات.' },
            { kind: 'crate', x: 126, y: 60, w: 66, h: 56, say: 'دي بضاعة الشهر الجاي.' },
            { kind: 'crate', x: 50, y: 132, w: 66, h: 56, say: 'مفيش حاجة هنا، فاضية.' },
            { kind: 'shelf', x: 290, y: 40, w: 130, h: 116, id: 'rm-st1', box: 'pantry', label: 'افتح الرف', label2: 'رف المخزن', items: ['ملف', 'ختم', 'ورقة'] },
            { kind: 'plant', x: 466, y: 150, w: 34, h: 40 },
          ],
          people: [
            { name: 'وليد', job: 'عامل المخزن', x: 250, y: 162, say: 'الكراتين اللي وصلت النهاردة لسه بتتفك، خد منها براحتك.' },
          ],
        },
      },
    },
    'airport': {
      name: 'مطار النور', start: 'hall',
      rooms: {
        hall: {
          name: 'صالة المطار', w: 580, h: 360, floor: '#e6e6e0', floor2: '#d8d8d0',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'counter', x: 40, y: 30, w: 200, h: 100, id: 'ap-c1', box: 'desk', label: 'افتح الكاشير', label2: 'كاونتر الحجز', items: ['تذكرة', 'ورقة'] },
            { kind: 'counter', x: 280, y: 30, w: 200, h: 100, id: 'ap-c2', box: 'desk', label: 'افتح الكاشير', label2: 'كاونتر الشنط', items: ['ورقة', 'استيكر'] },
            { kind: 'chair', x: 60, y: 158, w: 36, h: 36 },
            { kind: 'chair', x: 140, y: 158, w: 36, h: 36 },
            { kind: 'chair', x: 220, y: 158, w: 36, h: 36 },
            { kind: 'chair', x: 300, y: 158, w: 36, h: 36 },
            { kind: 'crate', x: 480, y: 158, w: 66, h: 56, say: 'شنطة سودة، محدش جه ياخدها.' },
            { kind: 'plant', x: 10, y: 158, w: 34, h: 40 },
          ],
          people: [
            { name: 'أستاذ كمال', job: 'موظف حجز', x: 140, y: 148, say: 'التذكرة لو سمحت، والرحلة بتتأخر نص ساعة.' },
            { name: 'هدى', job: 'مسافرة', x: 400, y: 172, say: 'أنا مستنية الرحلة من الصبح، في حد عنده خبر؟' },
          ],
        },
      },
    },
    // the kiosk is a place you can walk into, not a label on a wall
    'kiosk-sayed': {
      name: 'كشك عم سيد', start: 'shop',
      rooms: {
        shop: {
          // 560x260 is the room shape that a phone frame shows whole at 1.5x: the aspect matches the
          // viewport, so cover crops nothing and every fixture stays inside the frame from the doorway.
          name: 'الكشك من جوه', w: 560, h: 340, floor: '#e9e0cd', floor2: '#dcd0b6',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'counter', x: 40, y: 34, w: 210, h: 82, id: 'kk-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['فكة', 'ورقة'] },
            { kind: 'shelf', x: 280, y: 30, w: 96, h: 108, id: 'kk-sh1', box: 'pantry', label: 'افتح الرف', label2: 'رف السجاير والجرايد', items: ['جرنال', 'لبان', 'جرنال'] },
            { kind: 'fridge', x: 470, y: 36, w: 68, h: 100, id: 'kk-fr', box: 'pantry', label: 'افتح التلاجة', label2: 'تلاجة المشروبات', items: ['مياه', 'عصير'] },
            { kind: 'crate', x: 52, y: 152, w: 58, h: 52, say: 'كراتين اللبان اللي وصلت النهاردة.' },
            { kind: 'chair', x: 340, y: 140, w: 38, h: 38 },
            { kind: 'plant', x: 12, y: 140, w: 34, h: 40 },
          ],
          people: [
            { name: 'عم سيد', job: 'صاحب الكشك', x: 140, y: 130, say: 'اتفضل يا باشا، الجرايد لسه واصلة واللبان عندي.' },
            { name: 'سلمى', job: 'زبونة', x: 432, y: 164, say: 'عندك مياه ساقعة؟ الحر النهاردة صعب.' },
          ],
        },
      },
    },
    // three more shops on the same pavement, each one room you can stand in
    'makhbaz': {
      name: 'مخبز الحاج رجب', start: 'shop',
      rooms: {
        shop: {
          name: 'المخبز من جوه', w: 540, h: 340, floor: '#f0e2c6', floor2: '#e3d1ae',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'counter', x: 30, y: 30, w: 190, h: 104, id: 'bk-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['فكة', 'ورقة'] },
            { kind: 'shelf', x: 240, y: 26, w: 150, h: 114, id: 'bk-sh1', box: 'pantry', label: 'افتح الرف', label2: 'رف العيش والكحك', items: ['عيش', 'كحك', 'عيش'] },
            { kind: 'crate', x: 410, y: 148, w: 62, h: 54, say: 'شكارة الدقيق اللي وصلت الصبح، لسه مقفولة.' },
            { kind: 'chair', x: 110, y: 156, w: 36, h: 36 },
            { kind: 'plant', x: 12, y: 156, w: 34, h: 40 },
          ],
          people: [
            { name: 'الحاج رجب', job: 'صاحب المخبز', x: 140, y: 146, say: 'العيش لسه طالع، سخن وساقع. الرف اللي جنبي مليان.' },
            { name: 'أم سيد', job: 'زبونة', x: 470, y: 110, say: 'عايزة خمسة عيش وكحك للعيال، لو سمحت.' },
          ],
        },
      },
    },
    'saydalia': {
      name: 'صيدلية النور', start: 'shop',
      rooms: {
        shop: {
          name: 'الصيدلية من جوه', w: 540, h: 340, floor: '#e8ece6', floor2: '#d8ded6',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'counter', x: 30, y: 28, w: 190, h: 100, id: 'ph-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['فكة', 'ورقة'] },
            { kind: 'shelf', x: 240, y: 24, w: 150, h: 110, id: 'ph-sh1', box: 'pantry', label: 'افتح الرف', label2: 'رف الدوا', items: ['دوا', 'دوا', 'شاي'] },
            { kind: 'fridge', x: 410, y: 30, w: 66, h: 100, id: 'ph-fr', box: 'pantry', label: 'افتح التلاجة', label2: 'تلاجة الدوا', items: ['دوا', 'مياه'] },
            { kind: 'chair', x: 110, y: 154, w: 36, h: 36 },
            { kind: 'plant', x: 12, y: 154, w: 34, h: 40 },
          ],
          people: [
            { name: 'د. ماجدة', job: 'صيدلانية', x: 140, y: 144, say: 'الدوا ده بعد الأكل، مرتين في اليوم.' },
            { name: 'عم فتحي', job: 'زبون', x: 430, y: 252, say: 'عندك حاجة للبرد؟ بقالي يومين مش قادر.' },
          ],
        },
      },
    },
    'qahwa': {
      name: 'قهوة النور', start: 'shop',
      rooms: {
        shop: {
          name: 'القهوة من جوه', w: 540, h: 340, floor: '#e9dcc2', floor2: '#dccbaa',
          // three doors was one too many: the bathroom door went on the west wall and the counter stood
          // right across it, so the hall had a painted door nobody could press. The cafe's bathroom is at
          // the back now, off the kitchen, and the hall has the two doors it can actually walk through
          doors: [{ side: 's', at: 0.5 }, { side: 'e', at: 0.3, to: 'kitchen', label: 'المطبخ' }],
          furn: [
            { kind: 'counter', x: 30, y: 28, w: 190, h: 102, id: 'cf-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['فكة', 'قهوة'] },
            { kind: 'shelf', x: 240, y: 24, w: 150, h: 110, id: 'cf-sh1', box: 'pantry', label: 'افتح الرف', label2: 'رف القهوة والشاي', items: ['قهوة', 'شاي', 'كوباية'] },
            { kind: 'table', x: 50, y: 150, w: 110, h: 50 },
            { kind: 'chair', x: 60, y: 194, w: 36, h: 36 },
            { kind: 'chair', x: 126, y: 194, w: 36, h: 36 },
            { kind: 'fridge', x: 410, y: 118, w: 66, h: 92, id: 'cf-fr', box: 'pantry', label: 'افتح التلاجة', label2: 'تلاجة المشروبات', items: ['مياه', 'عصير'] },
            // the plant stood in the corner between the fridge and the new kitchen door, and the way
            // through was behind it. It sits by the table now, and the east lane to the kitchen is clear
            { kind: 'plant', x: 200, y: 250, w: 34, h: 40 },
          ],
          people: [
            { name: 'يوسف', job: 'صاحب القهوة', x: 140, y: 146, say: 'قهوة تركي ولا قهوة سادة؟ الاتنين على حساب البيت أول مرة.' },
            { name: 'كريم', job: 'قاعد', x: 460, y: 84, say: 'أنا هنا كل يوم بعد الشغل، أهو القعدة الحلوة.' },
          ],
        },
        // the back of the cafe: the first kitchen in the city. The door is on the east wall at 0.3
        // because the north wall is the counter and the shelf, and a door behind a counter is a door
        // nobody can walk through
        kitchen: {
          name: 'مطبخ القهوة', w: 560, h: 340, floor: '#e6e0d2', floor2: '#d6cfbe',
          doors: [{ side: 's', at: 0.75, to: 'shop', label: 'القهوة' }, { side: 'w', at: 0.55, to: 'wc', label: 'الحمام' }],
          furn: [
            { kind: 'oven', x: 40, y: 30, w: 96, h: 110, id: 'kt-oven', box: 'pantry', label: 'افتح الفرن', label2: 'الفرن', items: ['عيش', 'كحك'] },
            { kind: 'stove', x: 156, y: 30, w: 112, h: 96, id: 'kt-stove', label: 'اطبخ' },
            { kind: 'sink', x: 300, y: 30, w: 96, h: 96, id: 'kt-sink', label: 'اغسل' },
            // the counter sat at y150 and sealed the oven and the stove behind it: the kitchen's whole
            // north side was unreachable. Against the south wall it leaves a lane along the fixtures
            { kind: 'counter', x: 40, y: 250, w: 300, h: 70, id: 'kt-counter', box: 'desk', label: 'افتح الدرج', label2: 'درج المطبخ', items: ['سكينة', 'طبق'] },
            { kind: 'cupboard', x: 380, y: 30, w: 96, h: 120, id: 'kt-cup', box: 'pantry', label: 'افتح الدولاب', label2: 'دولاب المطبخ', items: ['كوباية', 'طبق'] },
          ],
          people: [
            { name: 'أم يوسف', job: 'بتطبخ', x: 100, y: 220, say: 'الفرن سخن، لو عايز حاجة تتشوى حطها على النار.' },
          ],
        },
        // the cafe's own bathroom: the second place that proves the fixture, so it is not a one-off
        wc: {
          name: 'حمام القهوة', w: 380, h: 300, floor: '#e6e8e2', floor2: '#d6dad2',
          doors: [{ side: 'e', at: 0.5, to: 'kitchen', label: 'المطبخ' }],
          furn: [
            { kind: 'toilet', x: 46, y: 40, w: 62, h: 82, id: 'cf-wc1', label: 'استخدم الحمام' },
            { kind: 'basin', x: 230, y: 44, w: 74, h: 68, id: 'cf-wc2', label: 'اغسل إيديك' },
            { kind: 'plant', x: 320, y: 210, w: 34, h: 40 },
          ],
          people: [],
        },
      },
    },
    // the two shops you cross the road for. The near side is the everyday street - bread, medicine,
    // coffee - so the far side is the two errands that are worth the trip, and both of them are rooms you
    // can stand in rather than a door painted on a wall
    'mobiles': {
      name: 'محل الموبايلات', start: 'shop',
      rooms: {
        shop: {
          name: 'المحل من جوه', w: 540, h: 340, floor: '#e7e4ec', floor2: '#d7d3df',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'counter', x: 26, y: 26, w: 150, h: 92, id: 'mb-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['فكة', 'ورقة'] },
            // a phone shop is a glass case of handsets, a pegboard of cases and screens, and a repair
            // bench you can see someone working at. The bookshop next door had the same counter, the same
            // two shelves and the same chair, so the two rooms were one room with two names.
            { kind: 'glass', x: 200, y: 30, w: 170, h: 88, id: 'mb-case', box: 'desk', label: 'بص في الفاترينة', label2: 'فاترينة الموبايلات', items: ['موبايل', 'موبايل', 'موبايل'] },
            { kind: 'peg', x: 396, y: 20, w: 120, h: 118, id: 'mb-peg', box: 'pantry', label: 'افتح لوحة الكفرات', label2: 'لوحة الكفرات والشاشات', items: ['كفر', 'كفر', 'شاشة'] },
            { kind: 'bench', x: 40, y: 200, w: 158, h: 64, id: 'mb-bench', box: 'desk', label: 'افتح طربيزة التصليح', label2: 'طربيزة التصليح', items: ['شاشة', 'سماعة', 'شاحن'] },
            { kind: 'chair', x: 62, y: 270, w: 34, h: 34 },
            { kind: 'plant', x: 486, y: 262, w: 34, h: 40 },
          ],
          people: [
            { name: 'عمرو', job: 'صاحب محل الموبايلات', x: 104, y: 142, say: 'الموبايلات كلها في الفاترينة، والكفرات معلقة على اللوحة.' },
            { name: 'هشام', job: 'زبون', x: 286, y: 150, say: 'الشاحن بتاعي باظ، عندك واحد زي اللي في إيدي؟' },
          ],
        },
      },
    },
    'maktaba': {
      name: 'مكتبة النور', start: 'shop',
      rooms: {
        shop: {
          name: 'المكتبة من جوه', w: 540, h: 340, floor: '#efe6cf', floor2: '#dfd2b4',
          doors: [{ side: 's', at: 0.5 }],
          furn: [
            { kind: 'counter', x: 26, y: 26, w: 150, h: 92, id: 'mk-cash', box: 'desk', label: 'افتح الكاشير', label2: 'درج الكاشير', items: ['فكة', 'ورقة'] },
            { kind: 'shelf', style: 'books', x: 200, y: 20, w: 176, h: 122, id: 'mk-sh1', box: 'pantry', label: 'افتح الرف', label2: 'رف الكتب', items: ['كتاب', 'كتاب', 'دفتر'] },
            { kind: 'shelf', x: 396, y: 20, w: 112, h: 122, id: 'mk-sh2', box: 'pantry', label: 'افتح الرف', label2: 'رف الأدوات', items: ['قلم', 'مسطرة', 'كشكول'] },
            // the middle of the shop was bare floor: shelves and the counter all along the top wall and
            // two people at the corners left the middle third empty. A reading table with a chair each
            // side gives the eye something at the centre of the room, and the walk round it stays open.
            { kind: 'table', x: 200, y: 178, w: 150, h: 60 },
            { kind: 'chair', x: 214, y: 244, w: 34, h: 34 },
            { kind: 'chair', x: 302, y: 244, w: 34, h: 34 },
            { kind: 'stack', x: 400, y: 206, w: 96, h: 62, id: 'mk-stack', box: 'pantry', label: 'افتح كدسة الكتب', label2: 'كدسة الكتب', items: ['كتاب', 'كتاب', 'كتاب'] },
            { kind: 'plant', x: 12, y: 254, w: 34, h: 40 },
          ],
          people: [
            { name: 'أستاذ كامل', job: 'صاحب المكتبة', x: 104, y: 142, say: 'الكتب المدرسية كلها على الرف اللي على يمينك، والأدوات جنبه.' },
            { name: 'نور', job: 'طالبة', x: 372, y: 190, say: 'محتاجة كشكول وقلم، والامتحان قرب خلاص.' },
          ],
        },
      },
    },
    // ---------- the university: the first real interior -----------------------------------------
    // Not a room with a door on it. A hall you come into from the street, a corridor off the hall with
    // three doors, two classrooms and a lecture hall with a board and a teacher in front of it, and a
    // stairwell that goes up to a second floor with one more classroom. Every door pushes the next
    // room; the stack remembers where you came from.
    'university': {
      name: 'جامعة النور', start: 'hall',
      rooms: {
        hall: {
          name: 'صالة الجامعة', w: 780, h: 460, floor: '#e7e2d4', floor2: '#d9d2c0',
          doors: [
            { side: 's', at: 0.5 },
            // the corridor door sits at 0.72, not 0.5: at 0.5 it opened straight into the back of the
            // notice shelf, so the way out of the hall was behind a piece of furniture
            { side: 'n', at: 0.72, to: 'corr', label: 'الممر' },
            { side: 'e', at: 0.55, to: 'stairs', label: 'السلم' },
          ],
          furn: [
            { kind: 'counter', x: 30, y: 30, w: 190, h: 100, id: 'u-recep', box: 'desk', label: 'افتح الكاشير', label2: 'درج الاستقبال', items: ['فكة', 'ورقة'] },
            { kind: 'shelf', x: 250, y: 26, w: 150, h: 110, id: 'u-notes', box: 'pantry', label: 'افتح الرف', label2: 'رف النشرات', items: ['ورقة', 'كتاب', 'ورقة'] },
            { kind: 'table', x: 90, y: 210, w: 130, h: 56 },
            { kind: 'chair', x: 104, y: 276, w: 34, h: 34 },
            { kind: 'chair', x: 176, y: 276, w: 34, h: 34 },
            { kind: 'bench', x: 560, y: 330, w: 180, h: 46 },
            { kind: 'rug', x: 360, y: 150, w: 220, h: 150 },
            { kind: 'plant', x: 736, y: 30, w: 34, h: 40 },
          ],
          people: [
            { name: 'أ. سلمى', job: 'شؤون الطلبة', x: 150, y: 160, say: 'التسجيل من هنا، والفصول في الممر اللي وراك.' },
            { name: 'محمود', job: 'طالب سنة أولى', x: 600, y: 260, say: 'أنا لسه جديد ومش عارف الفصل فين، هو الممر ده؟' },
          ],
        },
        corr: {
          name: 'ممر الكليات', w: 900, h: 240, floor: '#e2ddcf', floor2: '#d3cdbd',
          doors: [
            { side: 's', at: 0.5, to: 'hall', label: 'الصالة' },
            { side: 'n', at: 0.15, to: 'class1', label: 'فصل ١' },
            { side: 'n', at: 0.5, to: 'lecture', label: 'المدرج' },
            { side: 'n', at: 0.85, to: 'class2', label: 'فصل ٢' },
          ],
          furn: [
            { kind: 'bench', x: 60, y: 170, w: 150, h: 40 },
            { kind: 'bench', x: 690, y: 170, w: 150, h: 40 },
            // everything along the south side, so one clear lane runs the length of the corridor to the
            // three doors. The board used to stand in the middle and a player could not get past it
            { kind: 'table', x: 250, y: 170, w: 110, h: 40, say: 'لوحة الإعلانات: جدول المحاضرات، ومواعيد الامتحانات الشهر الجاي.' },
          ],
          people: [
            // she stood at 430,158 in the middle of the corridor, and a player could not walk past her
            // to any of the three doors. Against the south side the lane stays open
            { name: 'هدى', job: 'طالبة', x: 600, y: 196, say: 'المدرج على الشمال، وفصل ٢ في آخر الممر.' },
          ],
        },
        class1: {
          name: 'فصل ١', w: 700, h: 420, floor: '#e9e4d6', floor2: '#dad4c2',
          doors: [{ side: 's', at: 0.5, to: 'corr', label: 'الممر' }],
          furn: [
            { kind: 'desk', x: 30, y: 26, w: 160, h: 92, id: 'u-c1desk', box: 'desk', label: 'افتح الدرج', label2: 'درج المكتب', items: ['قلم', 'ورقة'] },
            { kind: 'table', x: 230, y: 24, w: 250, h: 28, say: 'السبورة: درس النهاردة في التاريخ، والامتحان الأسبوع الجاي.' },
            { kind: 'chair', x: 150, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 250, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 350, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 450, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 150, y: 260, w: 34, h: 34 },
            { kind: 'chair', x: 250, y: 260, w: 34, h: 34 },
            { kind: 'chair', x: 350, y: 260, w: 34, h: 34 },
            { kind: 'chair', x: 450, y: 260, w: 34, h: 34 },
            { kind: 'plant', x: 656, y: 30, w: 34, h: 40 },
          ],
          people: [
            { name: 'أ. عبد الرحمن', job: 'مدرس تاريخ', x: 300, y: 78, say: 'الدرس بدأ. اقعد في أي كرسي فاضي وافتح الكشكول.' },
            { name: 'سارة', job: 'طالبة', x: 167, y: 196, sit: true, say: 'أنا قاعدة في الفصل، والمدرس بيشرح من الصبح.' },
            { name: 'كريم', job: 'طالب', x: 267, y: 196, sit: true, say: 'مش فاهم الجزء الأخير، هستنى المحاضرة الجاية.' },
            { name: 'نادية', job: 'طالبة', x: 367, y: 196, sit: true, say: 'الكشكول خلص، محتاجة أنزل المكتبة.' },
            { name: 'عمر', job: 'طالب', x: 467, y: 286, sit: true, say: 'الامتحان قرب وأنا لسه بذاكر.' },
          ],
        },
        class2: {
          name: 'فصل ٢', w: 700, h: 420, floor: '#e6e6da', floor2: '#d7d7c7',
          doors: [{ side: 's', at: 0.5, to: 'corr', label: 'الممر' }],
          furn: [
            { kind: 'shelf', x: 30, y: 26, w: 150, h: 110, id: 'u-c2shelf', box: 'pantry', label: 'افتح الرف', label2: 'رف الكتب', items: ['كتاب', 'كشكول', 'قلم'] },
            { kind: 'table', x: 230, y: 24, w: 250, h: 28, say: 'السبورة: مسألة النهاردة في الرياضة، والحل على الورق.' },
            { kind: 'chair', x: 150, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 250, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 350, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 150, y: 260, w: 34, h: 34 },
            { kind: 'chair', x: 250, y: 260, w: 34, h: 34 },
            { kind: 'chair', x: 350, y: 260, w: 34, h: 34 },
            { kind: 'plant', x: 656, y: 30, w: 34, h: 40 },
          ],
          people: [
            { name: 'أ. هالة', job: 'مدرسة رياضة', x: 320, y: 78, say: 'المسألة على السبورة، واللي يخلص يرفع إيده.' },
            { name: 'ياسمين', job: 'طالبة', x: 167, y: 196, sit: true, say: 'أنا بذاكر هنا كل يوم بعد المحاضرة.' },
            { name: 'زياد', job: 'طالب', x: 267, y: 196, sit: true, say: 'الرياضة دي صعبة، محتاج حد يشرحلي تاني.' },
          ],
        },
        lecture: {
          name: 'المدرج', w: 820, h: 480, floor: '#e4dfd0', floor2: '#d5cfbd',
          doors: [{ side: 's', at: 0.5, to: 'corr', label: 'الممر' }],
          furn: [
            { kind: 'table', x: 220, y: 24, w: 380, h: 30, say: 'شاشة المدرج: محاضرة عامة النهاردة الساعة عشرة.' },
            { kind: 'chair', x: 140, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 240, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 340, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 440, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 540, y: 170, w: 34, h: 34 },
            { kind: 'chair', x: 140, y: 270, w: 34, h: 34 },
            { kind: 'chair', x: 240, y: 270, w: 34, h: 34 },
            { kind: 'chair', x: 340, y: 270, w: 34, h: 34 },
            { kind: 'chair', x: 440, y: 270, w: 34, h: 34 },
            { kind: 'chair', x: 540, y: 270, w: 34, h: 34 },
            { kind: 'plant', x: 776, y: 30, w: 34, h: 40 },
          ],
          people: [
            { name: 'د. فؤاد', job: 'محاضر', x: 400, y: 90, say: 'المحاضرة عن تاريخ المدينة، والورق اللي في إيدكم فيه الملخص.' },
            { name: 'منى', job: 'طالبة', x: 157, y: 196, sit: true, say: 'المدرج مليان النهاردة، المحاضرة شكلها مهمة.' },
            { name: 'حسن', job: 'طالب', x: 357, y: 296, sit: true, say: 'أنا قاعد في الصف التاني، الأوضة هنا أحسن من الفصل.' },
          ],
        },
        stairs: {
          name: 'سلم الجامعة', w: 520, h: 420, floor: '#dedacd', floor2: '#cfcabb',
          doors: [
            { side: 's', at: 0.5, to: 'hall', label: 'الصالة' },
            // the way up is at 0.85, not 0.5: the stair block fills the middle of the room, so a door at
            // 0.5 opened onto the back of the stairs and nobody could climb
            { side: 'n', at: 0.85, to: 'upper', label: 'الدور التاني' },
          ],
          furn: [
            { kind: 'stair', x: 180, y: 40, w: 160, h: 200 },
            { kind: 'plant', x: 40, y: 40, w: 34, h: 40 },
            { kind: 'table', x: 40, y: 300, w: 120, h: 46, say: 'لوحة السلم: الدور الأرضي فيه الصالة والممر والمدرج، والدور التاني فيه قاعة المحاضرات.' },
          ],
          people: [
            // the porter stood at 400,300 in the only lane up the east side of the stairs, and the way
            // to the second floor was sealed behind him
            { name: 'بواب الجامعة', job: 'عم فتحي', x: 200, y: 336, say: 'السلم ده بيطلع للدور التاني، خد بالك من الدرج.' },
          ],
        },
        upper: {
          name: 'دور تاني', w: 900, h: 240, floor: '#e5e0d2', floor2: '#d6d1c1',
          doors: [
            { side: 's', at: 0.5, to: 'stairs', label: 'السلم' },
            { side: 'n', at: 0.4, to: 'class3', label: 'قاعة المحاضرات' },
          ],
          furn: [
            { kind: 'bench', x: 560, y: 150, w: 180, h: 44 },
            { kind: 'plant', x: 40, y: 40, w: 34, h: 40 },
            { kind: 'table', x: 100, y: 34, w: 160, h: 52, say: 'إعلان: قاعة المحاضرات في آخر الدور التاني.' },
          ],
          people: [
            { name: 'أستاذ شريف', job: 'دكتور', x: 620, y: 120, say: 'قاعة المحاضرات جوه، والمحاضرة بعد شوية.' },
          ],
        },
        class3: {
          name: 'قاعة المحاضرات', w: 760, h: 440, floor: '#e3ded0', floor2: '#d4cebc',
          doors: [{ side: 's', at: 0.5, to: 'upper', label: 'الدور التاني' }],
          furn: [
            { kind: 'table', x: 200, y: 24, w: 360, h: 30, say: 'الشاشة: محاضرة عن تاريخ المدينة القديمة.' },
            { kind: 'chair', x: 140, y: 180, w: 34, h: 34 },
            { kind: 'chair', x: 240, y: 180, w: 34, h: 34 },
            { kind: 'chair', x: 340, y: 180, w: 34, h: 34 },
            { kind: 'chair', x: 440, y: 180, w: 34, h: 34 },
            { kind: 'chair', x: 140, y: 280, w: 34, h: 34 },
            { kind: 'chair', x: 240, y: 280, w: 34, h: 34 },
            { kind: 'chair', x: 340, y: 280, w: 34, h: 34 },
            { kind: 'chair', x: 440, y: 280, w: 34, h: 34 },
            { kind: 'shelf', x: 620, y: 30, w: 110, h: 120, id: 'u-c3shelf', box: 'pantry', label: 'افتح الرف', label2: 'رف المراجع', items: ['كتاب', 'كتاب', 'دفتر'] },
          ],
          people: [
            { name: 'د. ليلى', job: 'أستاذة', x: 380, y: 92, say: 'أهلاً بيك في القاعة، خد مكان وابدأ من الورق اللي على الرف.' },
            { name: 'أمينة', job: 'طالبة', x: 157, y: 206, sit: true, say: 'القاعة دي أحسن مكان للمراجعة، هادية على طول.' },
            { name: 'طارق', job: 'طالب', x: 357, y: 306, sit: true, say: 'أنا بسمع المحاضرة من هنا، الصوت واضح.' },
          ],
        },
      },
    },
    // ---------- the hospital: the building was drawn with a waiting room, ten chairs and a treatment
    // room behind a partition, and no way in that a player could find. The door on the map is at
    // (3324,-420), under the sign, at the top of the path from the park; this is what is behind it.
    'hospital': {
      name: 'مستشفى النور', start: 'lobby',
      rooms: {
        lobby: {
          name: 'استقبال المستشفى', w: 700, h: 440, floor: '#eef1ee', floor2: '#dfe6e1',
          doors: [
            { side: 's', at: 0.5 },
            // the two inner doors sit at 0.72 and 0.55 because the counter runs along the north-west
            // and the chairs fill the middle: a door behind either of them is a door nobody walks through
            { side: 'n', at: 0.72, to: 'treat', label: 'غرفة الكشف' },
            { side: 'e', at: 0.55, to: 'wc', label: 'الحمام' },
          ],
          furn: [
            { kind: 'counter', x: 30, y: 30, w: 210, h: 100, id: 'hp-recep', box: 'desk', label: 'افتح الكاشير', label2: 'درج الاستقبال', items: ['ورقة', 'قلم'] },
            { kind: 'shelf', x: 270, y: 26, w: 140, h: 110, id: 'hp-cab', box: 'pantry', label: 'افتح الدولاب', label2: 'دولاب الأدوية', items: ['دوا', 'دوا', 'شاش'] },
            // two rows of five, the way the building is drawn outside, with the lane between them left
            // open so the door on the east wall and the one on the north are both reachable
            { kind: 'chair', x: 40, y: 190, w: 36, h: 36 },
            { kind: 'chair', x: 100, y: 190, w: 36, h: 36 },
            { kind: 'chair', x: 160, y: 190, w: 36, h: 36 },
            { kind: 'chair', x: 220, y: 190, w: 36, h: 36 },
            { kind: 'chair', x: 280, y: 190, w: 36, h: 36 },
            { kind: 'chair', x: 40, y: 300, w: 36, h: 36 },
            { kind: 'chair', x: 100, y: 300, w: 36, h: 36 },
            { kind: 'chair', x: 160, y: 300, w: 36, h: 36 },
            { kind: 'chair', x: 220, y: 300, w: 36, h: 36 },
            { kind: 'chair', x: 280, y: 300, w: 36, h: 36 },
            { kind: 'bench', x: 40, y: 380, w: 160, h: 40, say: 'المقاعد هنا للانتظار، والكشف بيبدأ الساعة تسعة.' },
            { kind: 'plant', x: 640, y: 30, w: 34, h: 40 },
            { kind: 'plant', x: 636, y: 356, w: 34, h: 40 },
          ],
          people: [
            // she stands at her own counter, the way the shopkeeper stands at his: the counter is the
            // thing the main button names, and «اتكلم» is the second button beside it
            { name: 'أ. نورا', job: 'استقبال المستشفى', x: 140, y: 92, say: 'اتفضل، الكشف من هنا. اقعد على أي كرسي والتمريض هينادي عليك.' },
            { name: 'عم رفعت', job: 'مستني الكشف', x: 178, y: 318, sit: true, say: 'أنا مستني من الصبح، الدور لسه طويل.' },
          ],
        },
        treat: {
          name: 'غرفة الكشف', w: 560, h: 380, floor: '#f2f6f5', floor2: '#e3eae8',
          doors: [{ side: 's', at: 0.5, to: 'lobby', label: 'الاستقبال' }],
          furn: [
            { kind: 'bed', x: 60, y: 40, w: 180, h: 90 },
            { kind: 'shelf', x: 280, y: 26, w: 130, h: 110, id: 'hp-tcab', box: 'pantry', label: 'افتح الدولاب', label2: 'دولاب الشاش والدوا', items: ['شاش', 'دوا', 'مطهر'] },
            { kind: 'sink', x: 440, y: 26, w: 80, h: 90, id: 'hp-sink', label: 'اغسل إيدك' },
            { kind: 'desk', x: 40, y: 210, w: 150, h: 80, id: 'hp-desk', box: 'desk', label: 'افتح الدرج', label2: 'مكتب الدكتور', items: ['ورقة', 'قلم'] },
            { kind: 'chair', x: 210, y: 240, w: 34, h: 34 },
            { kind: 'plant', x: 500, y: 300, w: 34, h: 40 },
          ],
          people: [
            { name: 'د. كريم', job: 'طبيب', x: 330, y: 280, say: 'اتفضل، اقعد على السرير. الحرارة بسيطة، محتاج بس ترتاح يومين.' },
            { name: 'حسن', job: 'مريض', x: 150, y: 84, sit: true, say: 'أنا حاسس بتحسن، بس الدكتور قال لازم أستنى نتيجة التحليل.' },
          ],
        },
        wc: {
          name: 'حمام المستشفى', w: 300, h: 260, floor: '#e7eef0', floor2: '#d7e2e5',
          doors: [{ side: 'w', at: 0.5, to: 'lobby', label: 'الاستقبال' }],
          furn: [
            { kind: 'sink', x: 30, y: 30, w: 70, h: 80, id: 'wc-sink', label: 'اغسل إيدك' },
            { kind: 'toilet', x: 140, y: 40, w: 60, h: 70, say: 'الحمام نضيف، وفيه مناديل وصابون على الخزانة.' },
            { kind: 'shelf', x: 230, y: 30, w: 50, h: 90, id: 'wc-cab', box: 'pantry', label: 'افتح الخزانة', label2: 'خزانة الحمام', items: ['مناديل', 'صابون'] },
            { kind: 'plant', x: 244, y: 180, w: 34, h: 40 },
          ],
          people: [],
        },
      },
    },
    // ---------- the police station: drawn west of the office with a desk, a cell and a notice board,
    // and its walk comes up to the wall at (-500,150). The door is on the east wall at (-500,220).
    'police': {
      name: 'قسم الشرطة', start: 'hall',
      rooms: {
        hall: {
          name: 'قسم الشرطة من جوه', w: 700, h: 420, floor: '#eeece4', floor2: '#dfdcd2',
          doors: [
            { side: 's', at: 0.5 },
            { side: 'w', at: 0.45, to: 'cell', label: 'الحبس' },
            { side: 'n', at: 0.72, to: 'office', label: 'مكتب الضابط' },
          ],
          furn: [
            { kind: 'counter', x: 30, y: 30, w: 220, h: 100, id: 'ps-desk', box: 'desk', label: 'افتح الكاشير', label2: 'درج الاستقبال', items: ['ورقة', 'قلم', 'ختم'] },
            { kind: 'shelf', x: 280, y: 26, w: 140, h: 110, id: 'ps-files', box: 'pantry', label: 'افتح الرف', label2: 'رف الملفات', items: ['ملف', 'ملف', 'ورقة'] },
            { kind: 'chair', x: 60, y: 240, w: 36, h: 36 },
            { kind: 'chair', x: 120, y: 240, w: 36, h: 36 },
            { kind: 'chair', x: 180, y: 240, w: 36, h: 36 },
            { kind: 'chair', x: 240, y: 240, w: 36, h: 36 },
            { kind: 'table', x: 60, y: 340, w: 200, h: 40, say: 'لوحة الإعلانات: تعليمات المرور، ورقم الطوارئ ١٢٢، ومواعيد الشفتات.' },
            { kind: 'plant', x: 640, y: 340, w: 34, h: 40 },
          ],
          people: [
            { name: 'ظابط حسام', job: 'ضابط نوبتجي', x: 140, y: 92, say: 'اتفضل، إيه المشكلة؟ البطاقة لو سمحت واكتب المحضر هنا.' },
            { name: 'سعيد', job: 'واقف بيستفسر', x: 300, y: 320, say: 'أنا جاي أبلغ عن حاجة اتسرقت من العربية.' },
          ],
        },
        cell: {
          name: 'حبس القسم', w: 400, h: 300, floor: '#e6e4dc', floor2: '#d6d3c8',
          doors: [{ side: 'e', at: 0.5, to: 'hall', label: 'القسم' }],
          furn: [
            { kind: 'bench', x: 40, y: 40, w: 190, h: 70, say: 'دكة خشب، ومخدة قديمة، وسطل في الركن.' },
            { kind: 'shelf', x: 300, y: 30, w: 70, h: 90, id: 'ps-cab', box: 'pantry', label: 'افتح الرف', label2: 'رف الحاجيات', items: ['ملف', 'ورقة'] },
            { kind: 'crate', x: 300, y: 200, w: 60, h: 54, say: 'كرتونة فيها حاجيات اللي بيتحبسوا.' },
          ],
          people: [
            { name: 'عبده', job: 'محتجز', x: 150, y: 210, say: 'أنا هنا من امبارح، مستني المحضر يتكتب وأطلع.' },
          ],
        },
        office: {
          name: 'مكتب الضابط', w: 540, h: 340, floor: '#ebe8df', floor2: '#dbd7ca',
          doors: [{ side: 's', at: 0.5, to: 'hall', label: 'القسم' }],
          furn: [
            { kind: 'desk', x: 40, y: 30, w: 160, h: 90, id: 'ps-odesk', box: 'desk', label: 'افتح الدرج', label2: 'مكتب الضابط', items: ['ملف', 'قلم'] },
            { kind: 'chair', x: 70, y: 150, w: 34, h: 34 },
            { kind: 'shelf', x: 250, y: 26, w: 130, h: 110, id: 'ps-ocase', box: 'pantry', label: 'افتح الرف', label2: 'رف القضايا', items: ['ملف', 'ملف', 'ختم'] },
            { kind: 'table', x: 60, y: 240, w: 160, h: 46, say: 'خريطة المدينة على الترابيزة، وعليها علامات بالبنسل.' },
            { kind: 'plant', x: 480, y: 30, w: 34, h: 40 },
          ],
          people: [
            { name: 'ظابط ماهر', job: 'رئيس القسم', x: 400, y: 200, say: 'المحضر هيتكتب حالًا، وخلي بالك من حاجتك في الشارع.' },
          ],
        },
      },
    },
    // ---------- the bank, on the open field north of the office: a hall with two tellers, the vault
    // behind a door on the west wall and the manager's office on the east. Its door is at (1980,-380),
    // at the bottom of the path from the yard.
    'bank': {
      name: 'بنك النور', start: 'hall',
      rooms: {
        hall: {
          name: 'صالة البنك', w: 640, h: 420, floor: '#ece9df', floor2: '#ded9cc',
          doors: [
            { side: 's', at: 0.5 },
            { side: 'w', at: 0.5, to: 'vault', label: 'الخزنة' },
            { side: 'e', at: 0.5, to: 'office', label: 'مكتب المدير' },
          ],
          furn: [
            { kind: 'counter', x: 40, y: 30, w: 200, h: 100, id: 'bk-c1', box: 'desk', label: 'افتح الكاشير', label2: 'شباك التلر الأول', items: ['فكة', 'ورقة'] },
            { kind: 'counter', x: 280, y: 30, w: 200, h: 100, id: 'bk-c2', box: 'desk', label: 'افتح الكاشير', label2: 'شباك التلر التاني', items: ['فكة', 'ختم'] },
            { kind: 'shelf', x: 500, y: 26, w: 110, h: 110, id: 'bk-forms', box: 'pantry', label: 'افتح الرف', label2: 'رف الاستمارات', items: ['ورقة', 'ورقة', 'قلم'] },
            { kind: 'bench', x: 40, y: 250, w: 200, h: 40, say: 'المقاعد للانتظار، والرقم بيتنده من الشباك.' },
            { kind: 'chair', x: 280, y: 250, w: 36, h: 36 },
            { kind: 'chair', x: 340, y: 250, w: 36, h: 36 },
            { kind: 'plant', x: 592, y: 300, w: 34, h: 40 },
          ],
          people: [
            { name: 'أ. سامية', job: 'تلر البنك', x: 140, y: 92, say: 'اتفضل، الإيداع ولا السحب؟ الاستمارة على الرف اللي جنبك.' },
            { name: 'فؤاد', job: 'عميل', x: 400, y: 200, say: 'أنا مستني الرقم، جاي أودع شيك.' },
          ],
        },
        vault: {
          name: 'خزنة البنك', w: 420, h: 300, floor: '#e6e3d8', floor2: '#d6d2c4',
          doors: [{ side: 'e', at: 0.5, to: 'hall', label: 'الصالة' }],
          furn: [
            { kind: 'counter', x: 40, y: 30, w: 160, h: 110, id: 'bk-safe', box: 'pantry', label: 'افتح الخزنة', label2: 'خزنة البنك', items: ['فلوس', 'فلوس', 'مستندات'] },
            { kind: 'shelf', x: 290, y: 30, w: 90, h: 100, id: 'bk-ledger', box: 'pantry', label: 'افتح الرف', label2: 'رف الدفاتر', items: ['ملف', 'دفتر'] },
            { kind: 'crate', x: 60, y: 200, w: 66, h: 54, say: 'صناديق فاضية من نقل الفلوس الصبح.' },
          ],
          people: [
            { name: 'أمين الخزنة', job: 'حارس', x: 220, y: 220, say: 'الخزنة مفتوحة للبنك بس، لو محتاج حاجة كلم الشباك.' },
          ],
        },
        office: {
          name: 'مكتب المدير', w: 480, h: 340, floor: '#eae6da', floor2: '#dad5c6',
          doors: [{ side: 'w', at: 0.5, to: 'hall', label: 'الصالة' }],
          furn: [
            { kind: 'desk', x: 40, y: 30, w: 170, h: 90, id: 'bk-mdesk', box: 'desk', label: 'افتح الدرج', label2: 'مكتب المدير', items: ['ملف', 'قلم'] },
            { kind: 'chair', x: 60, y: 150, w: 34, h: 34 },
            { kind: 'shelf', x: 260, y: 26, w: 130, h: 110, id: 'bk-files', box: 'pantry', label: 'افتح الرف', label2: 'رف الملفات', items: ['ملف', 'ملف', 'ختم'] },
            { kind: 'plant', x: 430, y: 40, w: 34, h: 40 },
          ],
          people: [
            { name: 'أ. مديحة', job: 'مديرة البنك', x: 400, y: 210, say: 'اتفضل اقعد، موضوع القرض بياخد يومين وبيتكتب هنا.' },
          ],
        },
      },
    },
  };
  // ---------- the houses behind the district's gates. Every gate used to open one shared villa: eight
  // front doors onto the same hallway, and the same family sitting in the same chair in all of them.
  // Each plot now has its own family, its own rooms and its own cupboards. One template and eight rows
  // of data, because the layout belongs in one place and what makes two houses on the same avenue
  // different is a name, a trade, a colour, and what is actually in the shelf when you open it.
  const VILLA_PLOTS = [
    { x: -2014, fam: 'بيت عبد الرحمن', who: 'أ. عبد الرحمن', job: 'محاسب', say: 'اتفضل، البيت بيتك. الحي هادي بعد المغرب.', wall: '#efe7dc', wall2: '#e2d6c6', pantry: ['شاي', 'بسكوتة'], study: true, second: false, kid: null },
    { x: -1558, fam: 'بيت فتحي', who: 'أ. فتحي', job: 'مدرس', say: 'الولاد في الجنينة ورا، لو شفتهم قولهم ينزلوا.', wall: '#f0eae0', wall2: '#e3d9c9', pantry: ['قهوة', 'سكر'], study: false, second: true, kid: 'ياسين' },
    { x: -856, fam: 'بيت سليم', who: 'م. سليم', job: 'مهندس', say: 'أنا لسه راجع من الشغل، سيبلي دقيقة.', wall: '#eceee9', wall2: '#dde2dc', pantry: ['عيش', 'جبنة'], study: true, second: false, kid: null },
    { x: -386, fam: 'بيت كمال', who: 'د. كمال', job: 'طبيب', say: 'لو حد في الحي تعبان قول له يعدي عليّا.', wall: '#f2ece6', wall2: '#e5dbd1', pantry: ['لبن', 'تمر'], study: false, second: true, kid: 'مريم' },
    { x: 344, fam: 'بيت منصور', who: 'أ. منصور', job: 'تاجر', say: 'السوق شغال من الصبح، تعال شوف المحل وقت ما تحب.', wall: '#efe7dc', wall2: '#e2d6c6', pantry: ['شاي', 'نعناع'], study: true, second: false, kid: null },
    { x: 890, fam: 'بيت شاكر', who: 'أ. شاكر', job: 'موظف', say: 'الحي ده أحسن حاجة فيه إنه ساكت بالليل.', wall: '#f0eae0', wall2: '#e3d9c9', pantry: ['قهوة', 'حلاوة'], study: false, second: false, kid: null },
    { x: 1544, fam: 'بيت رفعت', who: 'كابتن رفعت', job: 'مدرب كورة', say: 'الملعب قريب، أنا رايح بعد شوية، تحب تيجي؟', wall: '#eceee9', wall2: '#dde2dc', pantry: ['عصير', 'بسكوتة'], study: false, second: true, kid: 'حمادة' },
    { x: 2114, fam: 'بيت نبيل', who: 'أ. نبيل', job: 'صاحب ورشة', say: 'الورشة على أول الشارع، أي حاجة بايظة هاتها.', wall: '#f2ece6', wall2: '#e5dbd1', pantry: ['مياه', 'تمر'], study: true, second: false, kid: null },
  ];
  const villaPlan = (p, i) => {
    const k = 'vh' + i + '-';
    const rooms = {
      hall: {
        // the hall is signed with the family's name, so a player who walks in off the avenue can see
        // whose house he is standing in without opening a door or talking to anyone
        name: 'مدخل ' + p.fam, w: 620, h: 420, floor: p.wall, floor2: p.wall2,
        doors: [
          { side: 's', at: 0.5 },
          { side: 'n', at: 0.5, to: 'living', label: 'الصالة' },
          { side: 'e', at: 0.5, to: 'kitchen', label: 'المطبخ' },
          { side: 'w', at: 0.5, to: 'bedroom', label: 'أوضة النوم' },
          { side: 's', at: 0.14, to: 'wc', label: 'الحمام' },
        ],
        furn: [
          { kind: 'shelf', x: 30, y: 26, w: 150, h: 110, id: k + 'console', box: 'desk', label: 'افتح الدرج', label2: 'درج المدخل', items: ['مفتاح', 'ورقة'] },
          { kind: 'plant', x: 560, y: 26, w: 34, h: 40 },
          { kind: 'plant', x: 556, y: 356, w: 34, h: 40 },
          { kind: 'bench', x: 396, y: 340, w: 170, h: 40, say: p.say },
        ],
        people: [],
      },
      living: {
        name: 'صالة البيت', w: 680, h: 440, floor: p.wall, floor2: p.wall2,
        doors: [{ side: 's', at: 0.5, to: 'hall', label: 'المدخل' }],
        furn: [
          { kind: 'shelf', x: 30, y: 26, w: 190, h: 100, id: k + 'tv', box: 'pantry', label: 'افتح الرف', label2: 'رف الصالة', items: ['كتاب', 'شاحن'] },
          { kind: 'table', x: 250, y: 180, w: 180, h: 100 },
          { kind: 'chair', x: 226, y: 146, w: 36, h: 36 },
          { kind: 'chair', x: 420, y: 146, w: 36, h: 36 },
          { kind: 'chair', x: 226, y: 292, w: 36, h: 36 },
          { kind: 'chair', x: 420, y: 292, w: 36, h: 36 },
          { kind: 'bench', x: 40, y: 330, w: 180, h: 40, say: p.say },
          { kind: 'plant', x: 622, y: 30, w: 34, h: 40 },
          { kind: 'plant', x: 618, y: 380, w: 34, h: 40 },
        ],
        people: [{ name: p.who, job: p.job, x: 330, y: 236, say: p.say }],
      },
      kitchen: {
        name: 'المطبخ', w: 480, h: 360, floor: '#eceee9', floor2: '#dee2db',
        doors: [{ side: 'w', at: 0.5, to: 'hall', label: 'المدخل' }],
        furn: [
          { kind: 'counter', x: 30, y: 26, w: 190, h: 90, id: k + 'kcab', box: 'pantry', label: 'افتح الدولاب', label2: 'دولاب المطبخ', items: p.pantry },
          { kind: 'fridge', x: 240, y: 26, w: 90, h: 100, id: k + 'fridge', box: 'pantry', label: 'افتح التلاجة', label2: 'تلاجة المطبخ', items: ['مياه', 'عصير'] },
          { kind: 'sink', x: 360, y: 26, w: 80, h: 90, id: k + 'sink', label: 'اغسل إيدك' },
          { kind: 'table', x: 190, y: 230, w: 160, h: 90 },
          { kind: 'chair', x: 210, y: 200, w: 36, h: 36 },
          { kind: 'chair', x: 300, y: 200, w: 36, h: 36 },
          { kind: 'plant', x: 30, y: 250, w: 34, h: 40 },
        ],
        people: [],
      },
      bedroom: {
        name: 'أوضة النوم', w: 520, h: 380, floor: p.wall, floor2: p.wall2,
        doors: [{ side: 'e', at: 0.5, to: 'hall', label: 'المدخل' }],
        furn: [
          { kind: 'bed', x: 40, y: 40, w: 180, h: 90 },
          { kind: 'shelf', x: 300, y: 26, w: 150, h: 110, id: k + 'ward', box: 'pantry', label: 'افتح الدولاب', label2: 'دولاب الهدوم', items: ['قميص نضيف', 'كتاب'] },
          { kind: 'desk', x: 40, y: 220, w: 150, h: 80, id: k + 'desk', box: 'desk', label: 'افتح الدرج', label2: 'مكتب الغرفة', items: ['ورقة', 'قلم'] },
          { kind: 'chair', x: 210, y: 244, w: 34, h: 34 },
          { kind: 'plant', x: 460, y: 320, w: 34, h: 40 },
        ],
        people: [],
      },
      wc: {
        name: 'الحمام', w: 300, h: 260, floor: '#e7eef0', floor2: '#d7e2e5',
        doors: [{ side: 'n', at: 0.5, to: 'hall', label: 'المدخل' }],
        furn: [
          { kind: 'sink', x: 30, y: 30, w: 70, h: 80, id: k + 'wsink', label: 'اغسل إيدك' },
          { kind: 'toilet', x: 140, y: 40, w: 60, h: 70, say: 'الحمام نضيف، وفيه مناديل وصابون على الخزانة.' },
          { kind: 'shelf', x: 230, y: 30, w: 50, h: 90, id: k + 'wcab', box: 'pantry', label: 'افتح الخزانة', label2: 'خزانة الحمام', items: ['مناديل', 'صابون'] },
          { kind: 'plant', x: 244, y: 190, w: 34, h: 40 },
        ],
        people: [],
      },
    };
    if (p.study) {
      // the plot with a study gets a room the others do not have, off the living room's east wall
      rooms.study = {
        name: 'مكتب البيت', w: 460, h: 360, floor: p.wall, floor2: p.wall2,
        doors: [{ side: 'w', at: 0.5, to: 'living', label: 'الصالة' }],
        furn: [
          { kind: 'desk', x: 40, y: 40, w: 160, h: 80, id: k + 'sdesk', box: 'desk', label: 'افتح الدرج', label2: 'درج المكتب', items: ['ورقة', 'قلم'] },
          { kind: 'chair', x: 210, y: 64, w: 34, h: 34 },
          { kind: 'shelf', x: 290, y: 30, w: 140, h: 120, id: k + 'books', box: 'pantry', label: 'افتح الرف', label2: 'رف الكتب', items: ['كتاب', 'دفتر'] },
          { kind: 'plant', x: 396, y: 286, w: 34, h: 40 },
        ],
        people: [],
      };
      rooms.living.doors.push({ side: 'e', at: 0.5, to: 'study', label: 'المكتب' });
    }
    if (p.second) {
      // and the plots with children have two rooms off the hall instead of one
      rooms.bedroom2 = {
        name: 'أوضة الولاد', w: 480, h: 360, floor: p.wall, floor2: p.wall2,
        doors: [{ side: 'w', at: 0.5, to: 'hall', label: 'المدخل' }],
        furn: [
          { kind: 'bed', x: 40, y: 40, w: 160, h: 80 },
          { kind: 'bed', x: 240, y: 40, w: 160, h: 80 },
          { kind: 'shelf', x: 40, y: 200, w: 150, h: 100, id: k + 'kids', box: 'pantry', label: 'افتح الرف', label2: 'رف الولاد', items: ['كتاب', 'لعبة'] },
          { kind: 'desk', x: 290, y: 220, w: 140, h: 70, id: k + 'kdesk', box: 'desk', label: 'افتح الدرج', label2: 'مكتب الولاد', items: ['قلم', 'كراسة'] },
        ],
        people: p.kid ? [{ name: p.kid, job: 'تلميذ', x: 200, y: 300, say: 'بابا في الصالة، ادخل من هنا.' }] : [],
      };
      rooms.hall.doors.push({ side: 's', at: 0.86, to: 'bedroom2', label: 'أوضة الولاد' });
    }
    return { name: p.fam, start: 'hall', rooms };
  };
  VILLA_PLOTS.forEach((p, i) => { BUILDINGS['villa-house-' + i] = villaPlan(p, i); });

  const SOLID = { shelf: 1, counter: 1, table: 1, fridge: 1, crate: 1, bed: 1, stair: 1 };

  function buildRoom(bid, rid) {
    const b = BUILDINGS[bid], r = b.rooms[rid];
    if (!r) return null;
    const built = window.buildRoomScene({ x: 0, y: 0, w: r.w, h: r.h, floor: r.floor, floor2: r.floor2, furn: r.furn, doors: r.doors });
    // only the room's own walls stop you. Furniture used to carry an invisible box too, and in a room
    // this small those boxes plus the 16px player radius left one diagonal lane of walkable floor.
    const walls = built.walls.slice();
    const targets = [];
    for (const f of (r.furn || [])) {
      if (f.box) {
        if (!BOXES[f.id]) BOXES[f.id] = (f.items || ['قلم']).slice();
        // what the box holds when it is full, kept for the refill: the room's own list, not a generic one
        // the room's own list always wins: boxOf() fills a generic desk list the first time anything asks
        // for the box, and a guarded assignment here left the refill restocking the medicine cabinet with
        // ورقة وقلم from the reception desk instead of its own دوا and شاش
        if (f.items && f.items.length) BOX_SRC[f.id] = f.items.slice();
        else if (!BOX_SRC[f.id]) BOX_SRC[f.id] = ['قلم'];
        // the button carries the name of the thing, not its type: a shop's three shelves all said
        // «افتح الرف», so a player could not tell which shelf the button meant, and the shelf next door
        // was near enough to hold the button while the one in front of him was already open
        targets.push({ id: f.id, kind: 'drawer', kind2: f.box, label: f.label2 ? 'افتح ' + f.label2 : (f.label || 'افتح'), label2: f.label2 || 'الرف', hw: f.w / 2, x: f.x + f.w / 2, y: f.y + f.h - 16 });
      }
      if (f.kind === 'chair') targets.push({ id: 'rmc' + targets.length, kind: 'sit', label: 'اقعد', x: f.x + f.w / 2, y: f.y + f.h - 8 });
      // a toilet and a basin are things you use, not things you open: the press has to land on the fixture
      if (f.kind === 'toilet') targets.push({ id: f.id || ('wc' + targets.length), kind: 'toilet', label: f.label || 'استخدم الحمام', say: f.say, x: f.x + f.w / 2, y: f.y + f.h - 10 });
      if (f.kind === 'basin') targets.push({ id: f.id || ('bs' + targets.length), kind: 'sink', label: f.label || 'اغسل إيديك', x: f.x + f.w / 2, y: f.y + f.h - 10 });
      // a stove and a sink are things you press, so they have to answer when you press them
      if (f.kind === 'stove') targets.push({ id: f.id || 'stv', kind: 'cook', label: f.label || 'اطبخ', x: f.x + f.w / 2, y: f.y + f.h - 16 });
      if (f.kind === 'sink') targets.push({ id: f.id || 'snk', kind: 'sink', label: f.label || 'اغسل', x: f.x + f.w / 2, y: f.y + f.h - 16 });
      // the drawn fixtures belong to the object layer; ask for one where the plain box would be
      if (window.Props && window.Props.fixture && ['oven', 'stove', 'sink'].indexOf(f.kind) >= 0) window.Props.fixture(f.kind, f.x, f.y, f.w, f.h);
      // «بص» on a piece of furniture is a look, not a conversation: it used to be a talk target whose id
      // matched no element, so the press did nothing at all. A prompt that answers is a promise.
      if (f.say) targets.push({ id: 'rmt' + targets.length, kind: 'look', label: 'بص', say: f.say, x: f.x + f.w / 2, y: f.y + f.h });
    }
    const npcs = [], els2 = [];
    for (const p of (r.people || [])) {
      const el = actorEl({ id: 'rmp-' + bid + rid + p.x, name: p.name, job: p.job }, false);
      el.classList.add('rin');
      place(el, p.x, p.y);
      // a student sitting in a lesson is a body in a chair, not a person standing behind one
      if (p.sit) applyPose(el, 'sit', { x: p.x, y: p.y });
      els2.push(el);
      npcs.push({ el: el, x: p.x, y: p.y, r: 24 });
      // the person standing in this room is a body the NPC layer owns: he turns to face you, flinches when
      // you walk into him, and runs out of patience when you stand in front of his counter
      // scriptFloor: the line he was given is what he says to a stranger, not a life sentence. Pressing
      // «اتكلم» twice on د. كريم used to answer with the same sentence twice, because indoors the script
      // was the whole answer for ever. The street bodies got the ladder in 0014; this is the same rule
      // for the people in the rooms, with his own line still the first thing a stranger hears.
      if (window.NPC) NPC.spawn({ id: el.dataset.rid, name: p.name, job: p.job, el: el, x: p.x, y: p.y, r: 24, kind: 'person', scene: bid + '/' + rid, say: p.say, scriptFloor: true });
      targets.push({ id: el.dataset.rid, kind: 'talk', label: 'اتكلم', name: p.name, say: p.say, x: p.x, y: p.y + 40 });
    }
    let entry = { x: r.w / 2, y: r.h - 60 };
    (r.doors || []).forEach((d, i) => {
      const g = built.doors[i];
      if (!g) return;
      const ins = {
        x: g.cx + (g.side === 'w' ? 46 : g.side === 'e' ? -46 : 0),
        y: g.cy + (g.side === 'n' ? 46 : g.side === 's' ? -46 : 0),
      };
      if (d.to) targets.push({ id: 'door' + i, kind: 'door', to: d.to, label: d.label || 'ادخل', x: ins.x, y: ins.y });
      else { targets.push({ id: 'out' + i, kind: 'leave', label: 'اطلع للمدينة', x: g.cx, y: g.cy }); entry = ins; }
    });
    const sign = document.createElement('span');
    sign.className = 'rlabel rsign';
    sign.textContent = r.name;
    // the room's name is a title for the frame, not a thing on the floor: it sat at the room canvas's
    // top-left corner, which is also where «اطلع للمدينة» lives, so walking into the university or the
    // police station put the name of the room behind the button that leaves it. It is fixed to the
    // screen now, centred, at the same height as the exit button and under it in the stack, so the two
    // can never cover each other whatever the room's size or the camera's position
    sign.style.cssText = 'position:fixed;left:50%;top:calc(64px + env(safe-area-inset-top, 0px));transform:translateX(-50%);z-index:8100';
    return { id: bid + ':' + rid, bid: bid, rid: rid, kind: 'room', systems: [], canvas: built.canvas, walls: walls, targets: () => targets, npcs: npcs, els: els2, sign: sign, entry: entry, w: r.w, h: r.h };
  }

  // the animated city layer, the train and the cars belong to the street: they go quiet indoors
  function hideCityBits(hide) {
    const bits = document.querySelectorAll('canvas.live, .rvh, .wlk[data-staff], .wlk.rped, .rlabel:not(.rsign), .rsign-city, .desk');
    for (const b of bits) b.style.visibility = hide ? 'hidden' : '';
  }

  // keep the room in the frame: centre it when it is smaller than the view, otherwise never show past its edge
  function fitRoomCam(sc) {
    const vw = view$()[0], vh = view$()[1];
    const rw = sc.w * cam.k, rh = sc.h * cam.k;
    cam.x = rw <= vw ? Math.round((vw - rw) / 2) : Math.min(0, Math.max(vw - rw, cam.x));
    cam.y = rh <= vh ? Math.round((vh - rh) / 2) : Math.min(0, Math.max(vh - rh, cam.y));
    applyCam();
  }
  function pushRoom(bid, rid, from) {
    const sc = buildRoom(bid, rid);
    if (!sc) return;
    sc.saved = { x: pos.x, y: pos.y, k: cam.k };
    STACK.push(sc);
    const world = document.querySelector('.world');
    if (world) { sc.canvas.classList.add('rnow'); sc.sign.classList.add('rnow'); world.classList.add('inroom'); world.append(sc.canvas); document.body.append(sc.sign); }
    const city = document.querySelector('.plan:not(.rplan)');
    if (city) city.style.visibility = 'hidden';
    hideCityBits(true);
    const mapEl2 = document.querySelector('.map');
    if (mapEl2) mapEl2.classList.add('inroom');
    // every frame the camera follows the player; in a room it must also stay inside the room,
    // or the frame shows the empty black past the room's edge
    window.clampCam = function () {
      const scn = activeScene();
      if (!scn || scn.kind !== 'room') return;
      const vw2 = view$()[0], vh2 = view$()[1], rw2 = scn.w * cam.k, rh2 = scn.h * cam.k;
      cam.x = rw2 <= vw2 ? Math.round((vw2 - rw2) / 2) : Math.min(0, Math.max(vw2 - rw2, cam.x));
      cam.y = rh2 <= vh2 ? Math.round((vh2 - rh2) / 2) : Math.min(0, Math.max(vh2 - rh2, cam.y));
    };
    WALLS = sc.walls;
    try { drawQuestChip(); } catch (e) {}
    for (const [id, el] of els) if (id !== 'me') el.hidden = true;
    pos.x = (from && from.x) || sc.entry.x;
    pos.y = (from && from.y) || sc.entry.y;
    if (hits(pos.x, pos.y)) { const f = freeNear(pos.x, pos.y, 170); if (f) { pos.x = f.x; pos.y = f.y; } }
    POSE.sit = null;
    const meEl = els.get('me');
    // the bubble that said «طلعت للمدينة» stayed on him into the next shop: a line the screen can
    // disprove is the same lie whether the model says it or the game does
    if (meEl) bubble(meEl, '');
    if (meEl) { meEl.style.opacity = ''; applyPose(meEl, 'stand'); place(meEl, pos.x, pos.y); }
    const vw = view$()[0], vh = view$()[1];
    // cover the view with the room: a room never sits in the middle of a black frame
    // a room must fill the frame: a small room centred in a black field reads as broken. The camera
    // clamps to the room edge every frame, so filling one axis only means the room scrolls, never gaps.
    // indoors the camera covers the viewport and crops: a room scaled to fit becomes a stamp on black.
    // the 2x ceiling is there because a 300x220 kiosk would need 2.8x to cover an 844x390 frame, and at
    // that zoom you lose the counter and the door: past 2x the room's own floor fills the sides in shadow.
    // the 52 is the two wall bands: cover the frame with the room *and* its walls, so the wall you
    // came in through is inside the frame too and nothing of the room is cut off.
    // cover the width, never crop the height. Covering both axes cut the top of every short room: on an
    // 844x390 frame a 340-tall room needed 1.38x and 78px of it, wall included, sat above the frame, so
    // the oven and the stove along the north wall were invisible from the middle of the kitchen. A room
    // that fits vertically is a room you can see all of; one that does not scrolls sideways, which is
    // what a thumb expects anyway
    const coverK = Math.min(2, Math.max(vw / (sc.w + 52), vh / (sc.h + 52)));
    const fitHK = vh / (sc.h + 52);
    cam.k = Math.max(0.85, Math.min(coverK, fitHK));
    centerCam(pos.x, pos.y);
    fitRoomCam(sc);
    paintItems();
    // A room that shows nothing to press is indistinguishable from a room with nothing in it: the
    // playtester walked into the bakery and reported no shelf, no counter and no drawer, because from
    // the doorway nothing is in reach and the room says nothing about itself. So the room names what
    // can be opened, once, as he walks in.
    const openables = [];
    const bldDef = BUILDINGS[bid];
    const rmDef = bldDef && bldDef.rooms ? bldDef.rooms[rid] : null;
    for (const f of ((rmDef && rmDef.furn) || [])) {
      const lbl = f.label2 || f.label || '';
      if (f.id && f.box && lbl && !openables.includes(lbl)) openables.push(lbl);
    }
    if (openables.length && meEl) setTimeout(() => { const e0 = els.get('me'); if (e0 && activeScene() === sc) bubble(e0, 'في المكان ده: ' + openables.join('، '), 6200); }, 700);
  }

  function popScene() {
    if (STACK.length < 2) return;
    const sc = STACK.pop();
    if (sc.canvas) sc.canvas.remove();
    if (sc.sign) sc.sign.remove();
    for (const el of (sc.els || [])) el.remove();
    const prev = activeScene();
    if (prev.kind === 'city') {
      const city = document.querySelector('.plan:not(.rplan)');
      if (city) city.style.visibility = '';
      const w3 = document.querySelector('.world');
      if (w3) w3.classList.remove('inroom');
      hideCityBits(false);
      const mapEl3 = document.querySelector('.map');
      if (mapEl3) mapEl3.classList.remove('inroom');
      window.clampCam = cityClamp;
      WALLS = null;
      try { drawQuestChip(); } catch (e) {}
      for (const [id, el] of els) if (id !== 'me') el.hidden = false;
    } else {
      WALLS = prev.walls;
    }
    if (sc.saved) { pos.x = sc.saved.x; pos.y = sc.saved.y; cam.k = sc.saved.k; }
    const meEl = els.get('me');
    // a pose that takes movement away must not survive a scene change. Leaving a room while seated
    // put the player on the pavement still sitting: «قوم» was his only control and five drags east
    // moved him zero, which reads as a frozen game, not as a chair.
    POSE.sit = null;
    if (meEl) applyPose(meEl, 'stand');
    if (meEl) { place(meEl, pos.x, pos.y); bubble(meEl, prev.kind === 'city' ? 'طلعت للمدينة.' : 'رجعت ' + (prev.rid || ''), 3000); }
    centerCam(pos.x, pos.y);
    paintItems();
  }

  // the district's gates are published one per plot as 'villa-gate-<plot x>'; the x names the plot, and
  // the plot names its house. A gate that matches no plot falls back to the first one rather than
  // leaving the press with nowhere to go
  const VILLA_GATE = /^villa-gate-(-?\d+)$/;

  function villaFor(id) {
    const m = String(id).match(VILLA_GATE);
    const i = m ? VILLA_PLOTS.findIndex((p) => p.x === +m[1]) : -1;
    const n = i >= 0 ? i : 0;
    return { bid: 'villa-house-' + n, b: BUILDINGS['villa-house-' + n] };
  }

  function enterBuilding(id) {
    const v = VILLA_GATE.test(String(id)) ? villaFor(id) : null;
    const b = v ? v.b : BUILDINGS[id];
    if (!b) { openInterior(id); return; }
    closeInterior(); closeContainer();
    pushRoom(v ? v.bid : id, b.start);
  }

  function openInterior(id) {
    const it = INTERIORS[id];
    if (!it) return;
    closeInterior();
    intEl = document.createElement('div');
    intEl.className = 'rint';
    const rooms = it.rooms || ['الغرفة'];
    const paint = () => {
      const idx = ((intRoom % rooms.length) + rooms.length) % rooms.length;
      const rm = rooms[idx];
      const people = (it.people || []).filter((p) => !p.room || p.room === rm);
      const shelves = (it.shelves || []).filter((x) => !x.room || x.room === rm);
      if (intTimer) { clearInterval(intTimer); intTimer = null; }
      const board = it.board || [];
      const atGate = it.gateRoom && rm === it.gateRoom;
      intEl.innerHTML = '<div class="rintb"><header><h3>' + esc(it.name) + '</h3>'
        + '<button class="rintx" type="button">اطلع للمدينة</button></header>'
        + '<nav>' + rooms.map((r, i) => '<button type="button" class="' + (i === idx ? 'on' : '') + '" data-rm="' + i + '">' + esc(r) + '</button>').join('') + '</nav>'
        + (board.length ? '<div class="rboard"></div>' : '')
        + '<div class="rintl">'
        + people.map((p, i) => '<button type="button" class="rp" data-p="' + i + '"><b>' + esc(p.name) + '</b><span>' + esc(p.job || '') + '</span></button>').join('')
        + shelves.map((x, i) => '<button type="button" class="rs" data-s="' + i + '"><b>' + esc(x.name) + '</b><span>خد حاجة منه</span></button>').join('')
        + (atGate ? '<button type="button" class="rgate"><b>اصعد الطيارة</b><span class="rgsub"></span></button>' : '')
        + '</div><p class="rintline"></p></div>';
      const line = intEl.querySelector('.rintline');
      intEl.querySelector('.rintx').onclick = closeInterior;
      intEl.querySelectorAll('nav button').forEach((b) => { b.onclick = () => { intRoom = Number(b.dataset.rm); paint(); }; });
      intEl.querySelectorAll('.rp').forEach((b) => { b.onclick = () => { const p = people[Number(b.dataset.p)]; line.textContent = p.name + ': ' + p.line; }; });
      intEl.querySelectorAll('.rs').forEach((b) => { b.onclick = () => {
        const sh = shelves[Number(b.dataset.s)];
        const thing = sh.items[0];
        INV[thing] = (INV[thing] || 0) + 1;
        saveInv(); drawBag();
        line.textContent = 'خدت ' + thing + ' من ' + sh.name + '.';
      }; });
      const paintBoard = () => {
        const box = intEl && intEl.querySelector('.rboard');
        if (!box) return;
        box.innerHTML = '<div class="rbh"><b>مواعيد الرحلات</b><i>الرحلة</i><i>الحالة</i><i>فاضل</i></div>'
          + board.map((f) => {
            const st = flightState(f);
            return '<div class="rbr' + (st.boarding ? ' on' : '') + '">'
              + '<b>' + esc(f.to) + '</b><i>بوابة ' + esc(f.gate) + '</i>'
              + '<span>' + (st.boarding ? 'الصعود الآن' : 'في الميعاد') + '</span>'
              + '<em>' + clockTxt(st.left) + '</em></div>';
          }).join('');
        const gb = intEl.querySelector('.rgate');
        if (!gb) return;
        const open = board.filter((f) => flightState(f).boarding);
        const sub = gb.querySelector('.rgsub');
        if (!open.length) { gb.disabled = true; gb.dataset.to = ''; sub.textContent = 'مفيش رحلة بتصعد دلوقتي'; }
        else { gb.disabled = false; gb.dataset.to = open[0].to; sub.textContent = 'رحلة ' + open[0].to + ' من بوابة ' + open[0].gate; }
      };
      const gb = intEl.querySelector('.rgate');
      if (gb) gb.onclick = () => {
        if (!(INV['بطاقة صعود'] > 0)) { line.textContent = 'محتاج بطاقة صعود الأول. كاونتر الحجز جنب صالة السفر.'; return; }
        intFlight = { to: gb.dataset.to || 'أسوان' };
        paintFlight();
      };
      paintBoard();
      if (board.length) intTimer = setInterval(paintBoard, 1000);
    };
    paint();
    document.body.append(intEl);
  }

  // ---------- quests: a real thing to do, given by a person, finished in the world ----------
  const QUESTS = [
    { id: 'q1', from: 'sf-guard', need: 'ورقة', title: 'وصّل الورقة لمكتب المدير', hint: 'اطبع ورقة من الاستقبال، وسلّمها لمكتب المدير في آخر الممر الشمالي', tx: 1075, ty: 250, r: 80 },
    { id: 'q2', from: 'sf-eat1', title: 'هات كوباية شاي من البانتري', hint: 'البانتري ورا الممر اللي في النص', tx: 866, ty: 330, r: 80 },
    { id: 'q3', from: 'sf-clean', title: 'روح شوف غرفة الأمن وصلّح الكرسي', hint: 'غرفة الأمن على يمين المبنى', tx: 1950, ty: 846, r: 90 },
  ];
  // the office quests are "walk to a spot". This one needs a thing in your bag, so the errand has a
  // middle: cross the pavement, open the bakery shelf, take the bread, come back and hand it over.
  // Two steps, not two errands: فؤاد sends you to the bakery first, and the bakery is what tells him
  // the next thing he needs. The second step lands in a building you have not walked yet, so the map
  // teaches itself instead of a tutorial explaining it.
  const SQ = {
    steps: [
      { id: 'sq-bread', need: 'عيش', reward: 'كحك',
        title: 'هات عيش من مخبز الحاج رجب',
        hint: 'المخبز على نفس الرصيف غرب السوق. افتح رف العيش، خد عيشة، وارجع لفؤاد.',
        thanks: 'تسلم إيدك يا بطل، خد كحكة على حسابي.',
        nextSay: 'الحاج رجب في المخبز عيّان شوية. خدله دوا من صيدلية النور، هي على نفس الرصيف.' },
      { id: 'sq-med', need: 'دوا', reward: 'شاي',
        title: 'هات دوا من صيدلية النور',
        hint: 'الصيدلية على نفس الرصيف، بعد المخبز غربًا. افتح رف الدوا، خد دوا، وارجع لفؤاد.',
        thanks: 'ربنا يخليك يا صاحبي. خد الشاي ده عليّا، وابقى عدي عليّا تاني.',
        nextSay: '' },
    ],
    giver: 'فؤاد' };
  const QS = loadJSON('room-quests', {});
  const saveQ = () => { try { localStorage.setItem('room-quests', JSON.stringify(QS)); } catch (e) {} };
  let qEl = null;
  function drawQuestChip() {
    const act = QUESTS.filter((q) => QS[q.id] === 'active');
    const st = sqStage();
    // the bread errand is a street errand. Standing in the phone shop, هشام had «هات عيش من مخبز الحاج رجب»
    // printed over his head: it was this chip, a HUD panel, sitting on a person who has nothing to do with it.
    // A quest the player cannot do where he is standing is not shown there.
    if (st && activeScene().kind === 'city') act.unshift({ title: st.title, hint: st.hint });
    if (!qEl) {
      qEl = document.createElement('div');
      qEl.className = 'rq';
      document.body.append(qEl);
      // finishing has to leave a mark. When the last step is handed in the «مهمة» button goes away, and
      // the only thing that said done was a bubble at that second: a player who looked away had no way
      // to know he had finished. This card stays until he taps it.
      qEl.onclick = () => {
        if (!qEl.classList.contains('done')) return;
        try { localStorage.setItem('room-quests-done-seen', '1'); } catch (e) {}
        drawQuestChip();
      };
    }
    let seen = false;
    try { seen = localStorage.getItem('room-quests-done-seen') === '1'; } catch (e) {}
    const doneCard = !act.length && !seen && activeScene().kind === 'city' && sqAllDone();
    qEl.hidden = act.length === 0 && !doneCard;
    qEl.classList.toggle('done', doneCard);
    if (act.length) qEl.innerHTML = '<b>مهمة</b><span>' + esc(act[0].title) + '</span><i>' + esc(act[0].hint) + '</i>';
    else if (doneCard) qEl.innerHTML = '<b>تم</b><span>خلصت مهمة فؤاد</span><i>العيش بقى كحك، والدوا بقى شاي. اضغط تشيل الكارت.</i>';
  }
  const bubbleHold = new Map();
  function offerQuest(id) {
    const q = QUESTS.find((x) => x.from === id);
    if (!q || QS[q.id]) return false;
    QS[q.id] = 'active';
    saveQ();
    drawQuestChip();
    const el = document.querySelector('[data-staff="' + id + '"]');
    if (el) { bubbleHold.set(id, Date.now() + 6500); bubble(el, 'خد المهمة: ' + q.title, 6000); }
    return true;
  }
  function questTick() {
    if (!pos || !inCity()) return;
    for (const q of QUESTS) {
      if (QS[q.id] !== 'active') continue;
      if (Math.hypot(q.tx - pos.x, q.ty - pos.y) < q.r) {
        // standing in the right place with empty hands is not the errand: the paper has to be in the bag
        if (q.need && !(INV[q.need] > 0)) {
          const meEl0 = els.get('me');
          if (meEl0 && bubbleHold.get('need:' + q.id) !== 1) { bubbleHold.set('need:' + q.id, 1); bubble(meEl0, 'محتاج ' + q.need + ' الأول. ' + q.hint, 4200); setTimeout(() => bubbleHold.delete('need:' + q.id), 9000); }
          continue;
        }
        if (q.need) { INV[q.need]--; if (INV[q.need] <= 0) delete INV[q.need]; saveInv(); drawBag(); }
        QS[q.id] = 'done';
        saveQ();
        drawQuestChip();
        const meEl = els.get('me');
        if (meEl) bubble(meEl, 'خلصت المهمة: ' + q.title, 5000);
        const from = document.querySelector('[data-staff="' + q.from + '"]');
        if (from) setTimeout(function () { bubble(from, 'تسلم إيدك، شكرًا.', 4500); }, 1200);
      }
    }
  }
  setInterval(questTick, 500);
  const pedEl = (name) => document.querySelector('.wlk[data-rid="ped-' + name + '"]');
  // the step you are on right now, or null when the chain is finished
  function sqStage() {
    for (const st of SQ.steps) {
      if (QS[st.id] === 'active') return st;
      if (!QS[st.id]) return null;   // not offered yet: the earlier step has not been handed in
    }
    return null;
  }
  const sqAllDone = () => SQ.steps.every((st) => QS[st.id] === 'done');
  function sqOffer() {
    if (window.Quests && Quests.offer && Quests.offer(SQ.giver)) return true;
    if (QS[SQ.steps[0].id]) return false;
    QS[SQ.steps[0].id] = 'active'; saveQ(); drawQuestChip();
    const g = pedEl(SQ.giver);
    if (g) { bubbleHold.set(SQ.giver, Date.now() + 7000); bubble(g, 'خد المهمة: ' + SQ.steps[0].title, 6000); }
    return true;
  }
  // «اتكلم» is the button a player presses on the man with an errand, so it is the one that has to hand
  // the thing over. Only the errand button was doing it, and the talk press answered with street chatter:
  // a player holding the bread, standing in front of فؤاد, pressed «اتكلم» five times and the quest stayed
  // open. Both presses go through here now, and talking to him before the errand exists offers it.
  function talkToGiver(id) {
    if (!inCity() || String(id).indexOf(SQ.giver) < 0) return false;
    const te = document.querySelector('[data-rid="' + id + '"]');
    if (te) faceToward(te, pos);
    if (sqTalk()) return true;
    return sqOffer();
  }
  function sqTalk() {
    const g = pedEl(SQ.giver);
    if (!g) return false;
    const st = sqStage();
    if (st && (INV[st.need] || 0) > 0) {
      if (window.Quests && Quests.progress && Quests.progress(st.id, { act: 'hand-in', item: st.need })) return true;
      INV[st.need]--; if (INV[st.need] <= 0) delete INV[st.need];
      INV[st.reward] = (INV[st.reward] || 0) + 1;
      saveInv(); drawBag();
      QS[st.id] = 'done';
      const i = SQ.steps.indexOf(st);
      const nxt = SQ.steps[i + 1];
      if (nxt) QS[nxt.id] = 'active';
      saveQ(); drawQuestChip();
      bubble(els.get('me'), 'خلصت المهمة: ' + st.title, 5200);
      setTimeout(() => {
        const gg = pedEl(SQ.giver);
        if (!gg) return;
        bubble(gg, st.thanks, 5200);
        if (nxt && st.nextSay) setTimeout(() => { const g2 = pedEl(SQ.giver); if (g2) bubble(g2, st.nextSay, 6400); }, 5600);
      }, 1000);
      return true;
    }
    if (st) { bubble(g, 'لسه مستني ' + st.need + ' من ' + (st.id === 'sq-bread' ? 'المخبز' : 'الصيدلية') + ' يا صاحبي.', 4200); return true; }
    if (sqAllDone()) { bubble(g, 'تسلم يا صاحبي، شوف شغلك وأنا هنا لو احتجتني.', 4200); return true; }
    return false;
  }
  // a painted plate cannot say anything, so the words a street sign carries live in the DOM beside it:
  // the art publishes ART_SIGNS and this hangs the words over the plate, inside the world layer so the
  // label walks with the camera. Nothing here is a target: a sign is read, not pressed.
  let signsReady = false;
  function mergeSigns() {
    if (signsReady || !window.ART_SIGNS || !window.ART_SIGNS.length) return;
    signsReady = true;
    const layer = (typeof actorLayer !== 'undefined' && actorLayer) ? actorLayer : document.body;
    const seen = new Set();
    for (const s of window.ART_SIGNS) {
      if (!s || !s.text) continue;
      // the city art is drawn again on a re-entry and publishes the same plate twice: one plate, one label
      const key = Math.round(s.x) + ',' + Math.round(s.y) + ',' + s.text;
      if (seen.has(key)) continue;
      seen.add(key);
      const el = document.createElement('div');
      el.className = 'wsign';
      el.textContent = String(s.text);
      el.style.cssText = 'position:absolute;left:0;top:0;transform:translate3d(' + Math.round(s.x - 60) + 'px,' + Math.round(s.y - 46) + 'px,0);' +
        'font:600 12px/1.3 system-ui,sans-serif;color:#f3ecd8;background:rgba(35,30,24,.85);padding:2px 6px;border-radius:3px;' +
        'white-space:nowrap;pointer-events:none;z-index:2600;direction:rtl;box-shadow:0 1px 3px rgba(0,0,0,.35)';
      layer.append(el);
    }
  }
  function mergeSeats() {
    if (seatsReady || !window.ART_SEATS) return;
    seatsReady = true;
    const have = new Set(FURN.filter((f) => f.kind === 'sit').map((f) => Math.round(f.x) + ',' + Math.round(f.y)));
    (window.ART_SEATS || []).forEach(([x, y], i) => {
      const k = Math.round(x) + ',' + Math.round(y);
      if (have.has(k)) return;
      have.add(k);
      FURN.push({ id: 'ch' + i, kind: 'sit', x: x, y: y, label: 'اقعد' });
    });
    // everything else the art drew: if it is on screen it is touchable, no hand-picked list to fall behind
    const near = (x, y, d) => FURN.some((f) => Math.hypot(f.x - x, f.y - y) < d);
    (window.ART_PROPS || []).forEach((p, i) => {
      if (near(p.x, p.y, 52)) return;
      if (p.k === 'sofa') FURN.push({ id: 'sf' + i, kind: 'sit', x: p.x, y: p.y + 6, label: 'اقعد' });
      else if (p.k === 'plant') FURN.push({ id: 'pl' + i, kind: 'look', x: p.x, y: p.y, label: 'بص على الزرعة', say: 'الزرعة مروية وورقها أخضر.' });
      else if (p.k === 'tv') FURN.push({ id: 'tv' + i, kind: 'look', x: p.x, y: p.y, label: 'بص على التلفزيون', say: 'التلفزيون شغال على نشرة الأخبار.' });
      else if (p.k === 'sink') FURN.push({ id: 'sk' + i, kind: 'water', x: p.x, y: p.y, label: 'اشرب مياه' });
    });
    // a drawer in every desk, and the cupboards that already exist become real containers
    if (Array.isArray(window.SLOTS)) {
      window.SLOTS.forEach((sl, i) => FURN.push({ id: 'dr' + i, kind: 'drawer', kind2: 'desk', label: 'افتح الدرج', label2: 'درج المكتب', x: sl[0] + 30, y: sl[1] + 96 }));
    }
    FURN.push({ id: 'cup1', kind: 'drawer', kind2: 'cupboard', label: 'افتح الدولاب', label2: 'الدولاب', x: 700, y: 330 });
    FURN.push({ id: 'kit1', kind: 'drawer', kind2: 'kitchen', label: 'افتح الدرج', label2: 'درج المطبخ', x: 800, y: 940 });
    FURN.push({ id: 'pan1', kind: 'drawer', kind2: 'pantry', label: 'افتح الدولاب', label2: 'دولاب البانتري', x: 866, y: 300 });
    // the university keeps its own things
    FURN.push({ id: 'ulock', kind: 'drawer', kind2: 'cupboard', label: 'افتح الدولاب', label2: 'دواليب الجامعة', x: 2762, y: 420 });
    FURN.push({ id: 'uclass', kind: 'drawer', kind2: 'desk', label: 'افتح الدرج', label2: 'درج القاعة', x: 3870, y: 540 });
    // the park: benches you can sit on and a fountain you can drink from
    FURN.push({ id: 'pk1', kind: 'sit', x: 3400, y: -140, label: 'اقعد' });
    FURN.push({ id: 'pk2', kind: 'sit', x: 3400, y: -30, label: 'اقعد' });
    FURN.push({ id: 'pk3', kind: 'sit', x: 2900, y: -140, label: 'اقعد' });
    FURN.push({ id: 'pk4', kind: 'sit', x: 2900, y: -30, label: 'اقعد' });
    FURN.push({ id: 'pkw', kind: 'water', x: 3465, y: 60, label: 'اشرب مياه' });
    // the hospital
    FURN.push({ id: 'hcab', kind: 'drawer', kind2: 'cupboard', label: 'افتح الدولاب', label2: 'دولاب الأدوية', x: 3660, y: -780 });
    FURN.push({ id: 'hbed', kind: 'sit', x: 3420, y: -760, label: 'اقعد' });
    FURN.push({ id: 'hw', kind: 'water', x: 3300, y: -560, label: 'اشرب مياه' });
    // the police station
    FURN.push({ id: 'plock', kind: 'drawer', kind2: 'cupboard', label: 'افتح الدولاب', label2: 'دولاب القسم', x: -730, y: 380 });
    FURN.push({ id: 'pdesk', kind: 'drawer', kind2: 'desk', label: 'افتح الدرج', label2: 'درج الاستقبال', x: -1140, y: -20 });
    FURN.push({ id: 'pw', kind: 'water', x: -683, y: 210, label: 'اشرب مياه' });
    // the laundry
    FURN.push({ id: 'lbas', kind: 'drawer', kind2: 'pantry', label: 'افتح السلة', label2: 'سلة الغسيل', x: -677, y: 920 });
    FURN.push({ id: 'lct', kind: 'sit', x: -620, y: 950, label: 'اقعد' });
    drawBag();
  }

  const RT = { ws: null, ref: 1, ready: false, seq: 0, lastSend: 0, remote: new Map(), retry: 0 };

  function rtSend(o) { try { if (RT.ws && RT.ws.readyState === 1) RT.ws.send(JSON.stringify(o)); } catch (e) {} }
  function rtPub(event, payload) {
    rtSend({ topic: 'realtime:room', event: 'broadcast', payload: { type: 'broadcast', event, payload }, ref: String(RT.ref++) });
  }
  function rtConnect() {
    if (!me) return;
    if (RT.ws && (RT.ws.readyState === 0 || RT.ws.readyState === 1)) return;
    try { RT.ws = new WebSocket(RT_URL); } catch (e) { return; }
    RT.ws.onopen = () => {
      RT.retry = 0;
      rtSend({ topic: 'realtime:room', event: 'phx_join', payload: { config: { broadcast: { self: false }, presence: { key: me.id } }, access_token: RT_KEY }, ref: String(RT.ref++) });
      RT.ready = true;
      rtPub('pos', { id: me.id, name: me.name, job: me.job, x: Math.round(pos.x), y: Math.round(pos.y), s: ++RT.seq });
    };
    RT.ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.event === 'broadcast' && m.payload) rtOn(m.payload.event, m.payload.payload || {});
    };
    RT.ws.onclose = () => { RT.ready = false; RT.retry = Math.min(RT.retry + 1, 6); setTimeout(rtConnect, 400 * RT.retry); };
    RT.ws.onerror = () => { RT.ready = false; };
  }
  function rtOn(event, p) {
    if (!me || !p || p.id === me.id) return;
    if (event === 'pos') {
      let el = els.get(p.id);
      if (!el) { el = actorEl({ id: p.id, name: p.name || 'زائر', job: p.job || '' }, false); els.set(p.id, el); place(el, p.x, p.y); }
      const now = performance.now();
      const r = RT.remote.get(p.id) || { x: p.x, y: p.y, px: p.x, py: p.y, t: now, vx: 0, vy: 0, s: -1, seen: 0 };
      // a late or reordered packet must never drag the character backwards
      if (typeof p.s === 'number') { if (p.s <= r.s) return; r.s = p.s; }
      const gap = Math.max(16, now - r.t);
      if (r.seen) {
        const ivx = (p.x - r.px) / gap * 1000, ivy = (p.y - r.py) / gap * 1000;
        r.vx = r.vx * 0.6 + ivx * 0.4; r.vy = r.vy * 0.6 + ivy * 0.4;
      }
      r.px = p.x; r.py = p.y; r.tx = p.x; r.ty = p.y; r.t = now; r.seen = 1;
      if (Math.hypot(r.x - p.x, r.y - p.y) > 300) { r.x = p.x; r.y = p.y; place(el, p.x, p.y); NET.lastSnap++; }
      RT.remote.set(p.id, r);
      if (NET.last) { NET.gaps.push(now - NET.last); if (NET.gaps.length > 600) NET.gaps.shift(); }
      NET.last = now; NET.n++;
    } else if (event === 'act') {
      let el = els.get(p.id);
      if (!el) { el = actorEl({ id: p.id, name: p.name || 'زائر', job: p.job || '' }, false); els.set(p.id, el); }
      applyPose(el, p.kind, p);
    } else if (event === 'say') {
      const el = els.get(p.id);
      if (el) bubble(el, p.text, 6000);
      logLine(p.name || 'زائر', p.text);
    } else if (event === 'bye') {
      const el = els.get(p.id); if (el) { el.remove(); els.delete(p.id); } RT.remote.delete(p.id);
    }
  }

  const hashOf = (s) => { let x = 7; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };
  const sprIdx = (s) => hashOf(s) % 6;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const readXY = (el) => { const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(el.style.transform || ''); return m ? { x: +m[1] + 48, y: +m[2] + 96 } : null; };

  function actorEl(p, isMe) {
    const el = document.createElement('div');
    el.className = 'wlk amb room' + (isMe ? ' me' : '');
    el.dataset.rid = p.id;
    el.style.setProperty('--loff', (hashOf(p.id) % 3) * 13 + 'px');
    el.innerHTML = `<span class="wfig"><span class="spr" style="background-position:${sprPos(sprIdx(p.name), 'down', 0)}"></span><span class="hand"></span></span>
      ${isMe ? '' : `<span class="wnm amb"><span class="nmx">${esc(p.name)}</span><span class="tag">${esc(p.job || '')}</span></span>`}
      <span class="rbub" hidden></span>`;
    actorLayer.append(el);
    return el;
  }
  function place(el, x, y) {
    el.style.transform = `translate3d(${Math.round(x - 48)}px,${Math.round(y - 96)}px,0)`;
    // depth sorting by feet, but the player himself is never buried behind a counter or a passer-by:
    // losing your own character on a phone screen is worse than any amount of correct occlusion
    const mine = el.classList.contains('me');
    el.style.zIndex = Math.max(1, Math.round(y)) + (mine ? 9000 : 4000);
  }
  function bubble(el, text, ms) {
    let b = el.querySelector('.rbub');
    if (!b) { b = document.createElement('span'); b.className = 'rbub'; b.hidden = true; el.append(b); }
    if (!text) { b.hidden = true; el.classList.remove('speaking'); return; }
    b.hidden = false; b.textContent = text;
    // whoever is talking comes to the front: a line of dialogue covered by someone else's nameplate
    // is the same bug as a line covered by a button
    el.classList.add('speaking');
    clearTimeout(b._t); b._t = setTimeout(() => { b.hidden = true; el.classList.remove('speaking'); }, ms || 4200);
  }

  // ---------- the street has people on it ----------
  // They walk the pavement, stop at shop doors, cross at the crossing and wait outside the shop.
  // The route comes from a coarse grid built out of the same walls the player collides with, so a
  // pedestrian never walks through a wall; a person in the way stops them rather than being walked over.
  const PEDS = [];
  const PG = { x0: -960, y0: 1060, cell: 32, cols: 0, rows: 0, ok: null };
  function pedFree(x, y) {
    if (window.Vehicles && window.Vehicles.hit(x, y, 20)) return false;
    for (const w of wallsAll()) {
      const cx = Math.max(w[0], Math.min(x, w[0] + w[2])), cy = Math.max(w[1], Math.min(y, w[1] + w[3]));
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < 200) return false;
    }
    return true;
  }
  function buildPedGrid() {
    PG.cols = Math.ceil((1420 - PG.x0) / PG.cell); PG.rows = Math.ceil((1900 - PG.y0) / PG.cell);
    PG.ok = new Uint8Array(PG.cols * PG.rows);
    for (let r = 0; r < PG.rows; r++) for (let c = 0; c < PG.cols; c++)
      PG.ok[r * PG.cols + c] = pedFree(PG.x0 + c * PG.cell + PG.cell / 2, PG.y0 + r * PG.cell + PG.cell / 2) ? 1 : 0;
  }
  function pedPath(x, y, tx, ty) {
    if (!PG.ok) buildPedGrid();
    const idx = (c, r) => r * PG.cols + c, inside = (c, r) => c >= 0 && r >= 0 && c < PG.cols && r < PG.rows;
    const snap = (c, r) => {
      if (inside(c, r) && PG.ok[idx(c, r)]) return [c, r];
      for (let d = 1; d < 7; d++) for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++)
        if (inside(c + a, r + b) && PG.ok[idx(c + a, r + b)]) return [c + a, r + b];
      return null;
    };
    const s0 = snap(Math.floor((x - PG.x0) / PG.cell), Math.floor((y - PG.y0) / PG.cell));
    const e0 = snap(Math.floor((tx - PG.x0) / PG.cell), Math.floor((ty - PG.y0) / PG.cell));
    if (!s0 || !e0) return null;
    const prev = new Int32Array(PG.cols * PG.rows).fill(-1);
    const start = idx(s0[0], s0[1]), goal = idx(e0[0], e0[1]);
    const q = [start]; prev[start] = start;
    for (let h = 0; h < q.length && h < 24000; h++) {
      const cur = q[h]; if (cur === goal) break;
      const cc = cur % PG.cols, rr = (cur - cc) / PG.cols;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = cc + dc, nr = rr + dr;
        if (!inside(nc, nr)) continue;
        const ni = idx(nc, nr);
        if (prev[ni] !== -1 || !PG.ok[ni]) continue;
        prev[ni] = cur; q.push(ni);
      }
    }
    if (prev[goal] === -1) return null;
    const path = []; let cur = goal;
    while (cur !== prev[cur] && path.length < 400) {
      const cc = cur % PG.cols, rr = (cur - cc) / PG.cols;
      path.push({ x: PG.x0 + cc * PG.cell + PG.cell / 2, y: PG.y0 + rr * PG.cell + PG.cell / 2 });
      cur = prev[cur];
    }
    path.reverse(); return path;
  }
  // places people actually go: the doors on this street, the crossing, the office, both ends of the walk
  const PED_SPOTS = [
    { x: 322, y: 1634 }, { x: 646, y: 1684 }, { x: -135, y: 1634 }, { x: -395, y: 1634 },
    { x: -655, y: 1634 }, { x: 235, y: 1560 }, { x: 400, y: 1600 }, { x: 60, y: 1600 },
    { x: 900, y: 1600 }, { x: -820, y: 1600 }, { x: 760, y: 1600 }, { x: -200, y: 1600 },
  ];
  const PED_CAST = [
    { name: 'حسن', job: 'عامل نظافة', speed: 30 },
    { name: 'منى', job: 'رايحة الشغل', speed: 46 },
    { name: 'سعيد', job: 'سواق', speed: 40 },
    { name: 'نادية', job: 'زبونة', speed: 44 },
    { name: 'عبده', job: 'عيل البلد', speed: 58 },
    { name: 'سمير', job: 'ماشي مع مراته', speed: 38 },
    { name: 'هانم', job: 'مرات سمير', speed: 38, follow: 'سمير' },
    { name: 'فؤاد', job: 'واقف قدام السوق', speed: 30, stand: { x: 360, y: 1620 } },
    // the pitch was a field with nobody on it: a park that talks about football needs someone standing on
    // the grass. The coach holds the centre circle, the kid walks the touchline with a ball, and both are
    // kept off the street's path grid on purpose - that grid is the pavement, and it does not reach here
    // the court between the fifth and sixth plots had a lit bench and nobody on it. He holds the bench
    // by the fountain all evening; a person who keeps one spot is what makes a small square a place
    // people use rather than paving between two walls
    { name: 'الحاج عبده', job: 'قاعد على الدكة', speed: 24, stand: { x: 768, y: -1682 } },
    // and two people on the avenue itself, which was the one street in the city where nobody was ever
    // outside. They hold their spots in the daytime the way the bench does in the evening: a man with a
    // bucket at his gate and a woman coming back from the market.
    { name: 'عم رشدي', job: 'بيغسل العربية', speed: 24, stand: { x: 470, y: -1970 } },
    { name: 'أم ياسر', job: 'رجّاعة من السوق', speed: 26, stand: { x: 1622, y: -1964 } },
    // three more along the avenue, spread out so no stretch of it is empty. The avenue is the longest
    // straight the player walks, and two people on it only covered the middle
    { name: 'حسن الفران', job: 'راجع من الفرن', speed: 24, stand: { x: -980, y: -1968 } },
    { name: 'سلمى', job: 'مستنية صحبتها', speed: 26, stand: { x: -190, y: -1966 } },
    { name: 'عم زكي', job: 'بيسقي الزرع', speed: 22, stand: { x: 1080, y: -1968 } },
    // the kiosk on the kerb needs someone behind it, or it is a shed with a light on
    { name: 'عم سيد', job: 'قاعد في الكشك', speed: 20, stand: { x: 1352, y: -1972 } },
    // the three places the avenue gained this week had nobody at them, and an empty cart, an empty stall
    // and an empty shop read as scenery rather than as a street people use. One person at each, standing
    // where you would actually stand: at the cart's counter, at the stall's crates, and walking off with
    // the shopping from the shop's door
    { name: 'مينا', job: 'واقف على الشاي', speed: 24, stand: { x: -352, y: -1970 } },
    { name: 'هدى', job: 'بتشتري من العربية', speed: 26, stand: { x: 1486, y: -1968 } },
    { name: 'أنور', job: 'راجع بالبقالة', speed: 26, stand: { x: 1978, y: -1966 } },
    // and someone waiting at the stop, because a bus stop with nobody at it is a pole with a sign
    { name: 'عم جابر', job: 'مستني الميكروباص', speed: 24, stand: { x: 236, y: -1966 } },
    // the barrow and the tuk-tuk had nobody at them, and a cart with no vendor is a pile of boxes. The
    // baker moves east a little so the barrow's own man has the space behind it
    { name: 'الحاج محمود', job: 'بيبيع الخضار', speed: 22, stand: { x: -1105, y: -1966 } },
    { name: 'أسطى سامي', job: 'واقف جنب التوك توك', speed: 24, stand: { x: 972, y: -1968 } },
    // and the فول cart's own man, in front of his counter. A cart of hot food with nobody behind it is a
    // stove somebody left on the pavement
    { name: 'عم متولي', job: 'واقف على عربية الفول', speed: 24, stand: { x: 84, y: -1966 } },
    // the east end of the avenue: the corner shop and the kiosk were lit and had nobody in front of
    // them, so the two of them read as lit boxes rather than as shops. One buying, one waiting his turn
    { name: 'الحاج سليمان', job: 'بيشتري من البقالة', speed: 24, stand: { x: 2024, y: -1966 } },
    { name: 'عم قنديل', job: 'مستني دوره على الكشك', speed: 26, stand: { x: 1408, y: -1968 } },
    // the court between بيت منصور and بيت شاكر had a fountain, two benches and nobody in it. Two men over
    // a طاولة board at its north end, where the pavement walks past it
    { name: 'عم بشير', job: 'بيلعب طاولة', speed: 22, stand: { x: 745, y: -1858 } },
    { name: 'الحاج عوض', job: 'مستني دوره في الطاولة', speed: 22, stand: { x: 855, y: -1858 } },
    // the two ends of the avenue that still had nobody in them: the stretch west of the tea cart, and the
    // pavement by بيت شاكر where the walk from the shop to the court is the longest empty bit of the street
    { name: 'عم رزق', job: 'قاعد يستريح', speed: 22, stand: { x: -460, y: -1966 } },
    { name: 'أم خالد', job: 'رجّاعة بالسوق', speed: 26, stand: { x: 1200, y: -1968 } },
    // the tea cart had two stools and nobody sitting on them, which reads as furniture left out. The two
    // regulars stand at it with a شيشة by their feet, and they are the only thing on that stretch at night
    // that is not a cart
    { name: 'عم فوزي', job: 'واقف على عربية الشاي', speed: 22, stand: { x: -300, y: -1966 } },
    { name: 'حسنين', job: 'واقف يشرب شاي', speed: 22, stand: { x: -238, y: -1966 } },
    // the bakery on the street the player lands on had a lit window and nobody in front of it. Two
    // people queueing for bread at nine in the evening is the one thing every street in this city has
    { name: 'أم إبراهيم', job: 'مستنية العيش', speed: 22, stand: { x: -150, y: 1600 } },
    { name: 'عاطف', job: 'واقف ياخد عيش', speed: 22, stand: { x: -88, y: 1600 } },
    // and the man taking the stock off the pavement in front of سوق النور, where the crates are stacked
    { name: 'عم رمضان', job: 'بينزّل الطلبيات', speed: 22, stand: { x: 528, y: 1602 } },
    // and someone waiting at the pharmacy's door on the landing street, where the chair and the cat are
    { name: 'أم مصطفى', job: 'مستنية الروشتة', speed: 22, stand: { x: -300, y: 1602 } },
    { name: 'كابتن رجب', job: 'مدرب الفريق', speed: 22, pitch: true, stand: { x: 3140, y: -150 } },
    { name: 'مروان', job: 'شايل الكورة', speed: 26, pitch: true, loop: [{ x: 2890, y: -200 }, { x: 3460, y: -200 }, { x: 3460, y: 40 }, { x: 2890, y: 40 }] },
  ];
  // two people standing on the exact same tile read as one person with two nameplates, and one press
  // makes both of them talk at once: a spot is only free when nobody else is already standing on it
  function spotFree(p, s) {
    for (const q of PEDS) if (q !== p && Math.hypot(q.x - s.x, q.y - s.y) < 46) return false;
    return true;
  }
  // ---- the needs layer's map of the street -------------------------------------------------------
  // The character layer never reads this map: it asks for the places that mean something to a need and
  // for the one way to get there, and the walking stays here. A route is a destination plus the path
  // this city already knows how to walk; nothing here is a position written onto a body mid-step.
  //
  // Ported from the other Instinct's slice 5, corrected in three places, each marked FIX.
  const NEED_ARRIVE = 46;        // the same number npc.js counts as standing at a place
  // Every place a need points at is a point these walkers already use, so the route to it is a route
  // the street knows how to walk. FIX: the old drink point was (646,1684), inside the kiosk's own
  // footprint, and its second company point was a tile the market's cleaner never leaves. Both are off
  // the pavement line now, and every seat is checked against the same pedFree the walkers use before it
  // is ever offered, so a place inside a wall can never become a destination.
  const NEED_SEATS = [
    { id: 'n-food',    kind: 'food',   x: -135, y: 1634, name: 'باب المخبز' },
    { id: 'n-food2',   kind: 'food',   x: -395, y: 1634, name: 'جنب المخبز' },
    { id: 'n-drink',   kind: 'drink',  x: 700,  y: 1608, name: 'قدام كشك عم سيد' },
    { id: 'n-drink2',  kind: 'drink',  x: -655, y: 1634, name: 'قهوة النور' },
    { id: 'n-rest',    kind: 'rest',   x: 235,  y: 1560, name: 'قعدة السوق' },
    { id: 'n-rest2',   kind: 'rest',   x: 60,   y: 1600, name: 'قعدة جنب السوق' },
    { id: 'n-rest3',   kind: 'rest',   x: -200, y: 1600, name: 'في الضل' },
    { id: 'n-people',  kind: 'people', x: 400,  y: 1600, name: 'نص السوق' },
    { id: 'n-people2', kind: 'people', x: 900,  y: 1600, name: 'آخر السوق' },
    // a street of ten people with two places to drink sends five of them to one counter, which reads as
    // a queue at a café and not as a city: every need keeps more than one place to go to
    { id: 'n-food3',   kind: 'food',   x: -820, y: 1600, name: 'طرف السوق' },
    { id: 'n-drink3',  kind: 'drink',  x: 760,  y: 1600, name: 'الرصيف الشرقي' },
    { id: 'n-rest4',   kind: 'rest',   x: -292, y: 1620, name: 'قعدة المخبز' },
    { id: 'n-people3', kind: 'people', x: -67,  y: 1588, name: 'قدام المحل' },
  ];
  let NEED_SEATS_OK = null;
  function needSeats() {
    if (!NEED_SEATS_OK) {
      NEED_SEATS_OK = NEED_SEATS.filter((s) => pedFree(s.x, s.y)).map((s) => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, name: s.name, scene: 'city' }));
      // a filter that removes every seat of one kind would leave that need with nowhere to go for the
      // whole session: the kind keeps its first seat whatever the grid says, and the 22-second give-up
      // in npc.js is what stops a body walking at it for ever
      for (const kind of ['food', 'drink', 'rest', 'people']) {
        if (NEED_SEATS_OK.some((s) => s.kind === kind)) continue;
        const first = NEED_SEATS.find((s) => s.kind === kind);
        if (first) NEED_SEATS_OK.push({ id: first.id, kind: first.kind, x: first.x, y: first.y, name: first.name, scene: 'city' });
      }
    }
    return NEED_SEATS_OK;
  }
  // FIX: a person's own door is a place only he goes to, so the night sends each one home instead of to
  // a bench. The old patch built this list and then never exposed it, so the night rule could not fire.
  function needSpotsNow() {
    const out = needSeats().map((s) => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, name: s.name, scene: 'city' }));
    for (const p of PEDS) {
      if (p.pitch || !p.post) continue;
      out.push({ id: 'home-' + p.name, kind: 'home', for: 'ped-' + p.name, x: p.post.x, y: p.post.y, name: 'بيته', scene: 'city' });
    }
    return out;
  }
  function pedById(id) {
    const s = String(id);
    const nm = s.indexOf('ped-') === 0 ? s.slice(4) : s;
    for (const q of PEDS) if (q.name === nm) return q;
    return null;
  }
  function routeTo(id, to) {
    const p = pedById(id);
    if (!p || !to || !isFinite(to.x) || !isFinite(to.y)) return false;
    // the two on the pitch walk their own loop on grass that is not on this grid: routing one of them
    // by the pavement path walked the coach off his own centre circle
    if (p.pitch) return false;
    p.needAt = to.id || null;
    p.hold = { x: to.x, y: to.y };     // he stays where the need sent him instead of wandering off
    if (Math.hypot(to.x - p.x, to.y - p.y) < NEED_ARRIVE) { p.path = []; p.pause = 1.2; p.waiting = false; return true; }
    const path = pedPath(p.x, p.y, to.x, to.y);
    if (!path || !path.length) { p.hold = null; p.needAt = null; return false; }
    p.goal = { x: to.x, y: to.y };
    p.path = path;
    p.pause = 0; p.waiting = false; p.stuck = 0;
    return true;
  }
  function backToPost(id) {
    const p = pedById(id);
    if (!p) return false;
    const home = p.post || p.stand;
    p.hold = null;                     // back to his own habits
    p.needAt = null;
    if (!home) return true;
    if (Math.hypot(home.x - p.x, home.y - p.y) < NEED_ARRIVE) { p.path = []; p.pause = 1.2; p.waiting = false; return true; }
    const path = pedPath(p.x, p.y, home.x, home.y);
    if (!path || !path.length) return true;
    p.goal = { x: home.x, y: home.y };
    p.path = path;
    p.pause = 0; p.waiting = false; p.stuck = 0;
    return true;
  }
  // a walker who has reached the place a need sent him stands there: re-pathing at a spot he cannot
  // stand exactly on is how a man ends up pacing at a wall for ever
  function heldAtGoal(p) {
    if (!p.hold) return false;
    if (Math.hypot(p.hold.x - p.x, p.hold.y - p.y) > NEED_ARRIVE) return false;
    p.path = []; p.pause = 1.2; return true;
  }
  function pedLeg(p) {
    if (heldAtGoal(p)) return;
    let spot;
    if (p.hold) spot = p.hold;          // a need put him here; he does not drift off it
    else if (p.stand) spot = p.stand;
    else if (p.follow) {
      const lead = PEDS.find((q) => q.name === p.follow);
      spot = lead ? { x: lead.x + 26, y: lead.y + 18 } : PED_SPOTS[Math.floor(Math.random() * PED_SPOTS.length)];
    } else {
      let tries = 0;
      do { spot = PED_SPOTS[Math.floor(Math.random() * PED_SPOTS.length)]; tries++; }
      while (tries < 8 && (Math.hypot(spot.x - p.x, spot.y - p.y) < 150 || !spotFree(p, spot)));
      p.goal = spot;
    }
    // a spot the grid cannot reach must not leave someone standing there for ever: try another
    let path = pedPath(p.x, p.y, spot.x, spot.y);
    for (let k = 0; !path && k < 6; k++) {
      const alt = PED_SPOTS[Math.floor(Math.random() * PED_SPOTS.length)];
      path = pedPath(p.x, p.y, alt.x, alt.y);
    }
    p.path = path || [];
    p.pause = path ? 0 : 1.2; p.waiting = false;   // set off straight away; the wait belongs at the end
  }
  function initPeds() {
    if (PEDS.length) return;
    // nobody on the street wears the player's palette, and no two of them share one: the sheet has six
    // characters, so the fifth and sixth get a hue shift on top of their own instead of a clone.
    const meIdx = sprIdx(me.name);
    // rows before hue: two people sharing a sprite row still read as one person however far the hue moves,
    // so the eight walkers take the six rows in an order that never gives the same row to neighbours,
    // then hue, light and saturation separate the pairs that do meet
    const ROWS = [1, 3, 5, 0, 2, 4, 5, 1, 2, 4];
    const HUES = [-28, 26, -16, 34, -22, 18, -32, 30, -12, 40];
    const SATS = [0.82, 1.24, 0.94, 1.34, 0.78, 1.16, 1.02, 1.28, 0.88, 1.2];
    const BRIS = [0.94, 1.06, 1.0, 1.1, 0.9, 1.02, 0.96, 1.08, 1.04, 0.92];
    PED_CAST.forEach((c, i) => {
      const el = actorEl({ id: 'ped-' + c.name, name: c.name, job: c.job }, false);
      el.classList.add('rped');
      let si = ROWS[i % ROWS.length];
      if (si === meIdx) si = (si + 2) % 6;
      const wfig = el.querySelector('.wfig');
      const h = HUES[i % HUES.length];
      const sa = SATS[i % SATS.length], br = BRIS[i % BRIS.length];
      if (wfig) wfig.style.filter = 'hue-rotate(' + h + 'deg) saturate(' + sa.toFixed(2) + ') brightness(' + br.toFixed(2) + ')';
      const p = { name: c.name, job: c.job, el: el, si: si, speed: c.speed, follow: c.follow, stand: c.stand, pitch: !!c.pitch, loop: c.loop || null, li: 0, path: [], pause: 0, x: 0, y: 0, stuck: 0, post: null, needAt: null, hold: null };
      let spot = c.stand || (c.loop ? c.loop[0] : null);
      for (let k = 0; !spot && k < 12; k++) { const s0 = PED_SPOTS[Math.floor(Math.random() * PED_SPOTS.length)]; if (spotFree(p, s0)) spot = s0; }
      spot = spot || PED_SPOTS[0];
      p.x = spot.x; p.y = spot.y; p.post = { x: spot.x, y: spot.y }; place(el, p.x, p.y);
      PEDS.push(p);
    });
  }
  // ---------- nameplates: yours, plus the two people nearest you ----------
  // nine plates at once covered half the phone screen and sat across cars and walls. A plate is for the
  // person you are dealing with, so it appears when he is close and disappears when he walks away.
  let lastPlate = 0;
  function tickPlates(nowP) {
    if (nowP - lastPlate < 200) return;
    lastPlate = nowP;
    const near = [];
    for (const el of document.querySelectorAll('.wlk.amb')) {
      if (el.hidden || el.style.display === 'none') continue;
      if (el.classList.contains('me')) { el.classList.remove('nopl'); continue; }
      const p = readXY(el);
      if (!p) continue;
      near.push({ el: el, d: Math.hypot(p.x - pos.x, p.y - pos.y) });
    }
    near.sort((a, b) => a.d - b.d);
    // hysteresis: a plate that appears at 150px and disappears at 151 flickers while he walks along the
    // counter, and a box that flickers reads as a bug. It comes in at 150 and only leaves past 178.
    // at the zoomed-out camera four plates covered the four people they named, so both the reach and the
    // number come down with the zoom: two at most, and only the people you are actually dealing with
    const zoomT = Math.max(0.58, cam.k / 1.5);
    const lim0 = Math.round(150 * zoomT), lim1 = Math.round(178 * zoomT);
    for (let i = 0; i < near.length; i++) {
      const el2 = near[i].el;
      const shownNow = !el2.classList.contains('nopl');
      const lim = shownNow ? lim1 : lim0;
      el2.classList.toggle('nopl', !(i < 2 && near[i].d < lim));
    }
    // a person mostly off the top of the glass is a man cut in half, and the camera here is tight enough
    // that it reads as a mistake rather than as the edge of the view: fade him out as he leaves
    for (const el of document.querySelectorAll('.wlk.amb')) {
      if (el.classList.contains('me') || el.hidden) continue;
      const rb = el.getBoundingClientRect();
      if (rb.width < 2) continue;
      // every edge, not just the top: a person half off the right of the glass read as a mistake too
      const vw = window.innerWidth;
      const visY = (rb.bottom - 10) / (rb.height * 0.5);
      const visR = (vw - rb.left - 8) / (rb.width * 0.45);
      const visL = (rb.right - 8) / (rb.width * 0.45);
      const vis = Math.max(0, Math.min(1, visY, visR, visL));
      if (vis < 0.98) el.style.opacity = String(Math.max(0.10, vis).toFixed(2));
      else if (el.style.opacity) el.style.opacity = '';
    }
    // two plates that land on each other read as one unreadable smear, so the nearer keeps the spot
    const kept = [];
    for (const n of near) {
      if (n.el.classList.contains('nopl')) continue;
      const nm = n.el.querySelector('.wnm');
      if (!nm) continue;
      const r = nm.getBoundingClientRect();
      if (r.width < 2) continue;
      if (kept.some((k) => !(r.right <= k.left || r.left >= k.right || r.bottom <= k.top || r.top >= k.bottom))) { n.el.classList.add('nopl'); continue; }
      kept.push(r);
    }
    // and a plate never sits under the quest chip or the action button: two things fighting for the
    // same corner read as a smear, and the chip is the one that has to win
    const hud = [];
    const qc = document.querySelector('.rq'); if (qc && !qc.hidden) hud.push(qc.getBoundingClientRect());
    // every button in that corner, not just the action button: the plate was going under the chat bubble,
    // which sits right below the action button, and a name you cannot read is the same bug either way
    for (const sel of ['.ract', '.rmsgbtn', '.rpplbtn', '.rfull']) {
      const hb = document.querySelector(sel);
      if (!hb || hb.hidden) continue;
      const hr = hb.getBoundingClientRect();
      if (hr.width < 2) continue;
      hud.push(hr);
    }
    for (const n of near) {
      const nm = n.el.querySelector('.wnm');
      if (!nm) continue;
      if (n.el.classList.contains('nopl')) { nm.style.transform = ''; nm.style.opacity = ''; continue; }
      const r = nm.getBoundingClientRect();
      if (r.width < 2) { nm.style.transform = ''; nm.style.opacity = ''; continue; }
      // a name half outside the glass is a name you cannot read: the person you are about to talk to stood
      // at the right kerb and her plate was cut by the edge of the screen while the button sat on it
      const vw = window.innerWidth;
      let dx = 0;
      if (r.left < 6) dx = 6 - r.left;
      else if (r.right > vw - 6) dx = (vw - 6) - r.right;
      const tr = (y) => 'translate(calc(-50% + ' + Math.round(dx) + 'px), ' + Math.round(y) + 'px)';
      // two buttons stacked in the same corner need the plate lifted over both, so keep lifting until
      // nothing is on it rather than stepping over the first thing it meets
      let dy2 = 0;
      let cur = r;
      for (let g = 0; g < 4 && hud.length; g++) {
        const hit = hud.find((h) => !(cur.right <= h.left || cur.left >= h.right || cur.bottom <= h.top || cur.top >= h.bottom));
        if (!hit) break;
        const up = cur.bottom - hit.top + 6;
        dy2 -= up;
        cur = { left: cur.left, right: cur.right, top: cur.top - up, bottom: cur.bottom - up };
      }
      // a name is not deleted because a quest is running: it moves out of the way, and if there is
      // nowhere to go it stays on the body and fades instead of disappearing
      if (!dy2) { nm.style.transform = dx ? tr(0) : ''; nm.style.opacity = ''; continue; }
      if (cur.top > 64) { nm.style.transform = tr(dy2 - 6); nm.style.opacity = ''; }
      else { nm.style.transform = tr(0); nm.style.opacity = '0.4'; }
    }
    dodgeBubbles();
  }
  // a line of dialogue half-covered by the action button reads as a layout bug, so the bubble steps
  // out of the button's way instead of the button moving: the button is where his thumb already is
  function dodgeBubbles() {
    const a = actBtn && !actBtn.hidden ? actBtn.getBoundingClientRect() : null;
    for (const b of document.querySelectorAll('.rbub')) {
      if (b.hidden) continue;
      b.style.setProperty('--dy', '0px'); b.style.setProperty('--dx', '0px');
      if (!a) continue;
      let r = b.getBoundingClientRect();
      // a line belonging to someone off the screen is not a layout problem on this screen
      if (r.bottom < 8 || r.top > window.innerHeight - 8) continue;
      const overlaps = !(r.right < a.left - 4 || r.left > a.right + 4 || r.bottom < a.top - 4 || r.top > a.bottom + 4);
      if (!overlaps) continue;
      const up = r.bottom - a.top + 8;
      if (r.top - up > 70) { b.style.setProperty('--dy', -Math.round(up) + 'px'); continue; }
      const left = r.right - a.left + 8;
      b.style.setProperty('--dx', -Math.round(left) + 'px');
    }
    // a plate never sits on a line of dialogue: while someone is talking, the words are the label
    for (const b of document.querySelectorAll('.rbub')) {
      if (b.hidden) continue;
      const br = b.getBoundingClientRect();
      if (br.width < 2) continue;
      for (const nm of document.querySelectorAll('.wlk:not(.speaking) .wnm')) {
        const nr = nm.getBoundingClientRect();
        if (nr.width < 2) continue;
        if (!(nr.right <= br.left || nr.left >= br.right || nr.bottom <= br.top || nr.top >= br.bottom)) nm.closest('.wlk').classList.add('nopl');
      }
    }
    // and a line that would run off the top of the glass comes back down over the speaker
    for (const b of document.querySelectorAll('.rbub')) {
      if (b.hidden) continue;
      const r = b.getBoundingClientRect();
      if (r.top >= 64 || r.bottom < 8) continue;
      const dy = parseFloat(b.style.getPropertyValue('--dy') || '0') || 0;
      b.style.setProperty('--dy', Math.round(dy + (64 - r.top)) + 'px');
    }
  }

  function tickPeds(dt) {
    if (!inCity()) return;
    initPeds();
    // the person the button is naming holds still: he is being addressed, and a walker who steps out
    // from under the label is a press that lands on someone else
    if (talkPick) { const held = PEDS.find((q) => 'ped-' + q.name === talkPick.id); if (held) held.pause = Math.max(held.pause, 0.4); }
    const nowP = performance.now();
    // every walker is handed to the NPC layer once: the walking stays here, but the body, the turning and
    // the patience are that layer's, and its list is the one the player collides with
    for (const p of PEDS) {
      if (window.NPC && !p.npc) p.npc = NPC.spawn({ id: 'ped-' + p.name, name: p.name, job: p.job, el: p.el, r: 20, kind: 'street', scene: 'city' });
    }
    for (const p of PEDS) {
      // someone you walk up to stops and faces you. A person who keeps walking out from under the talk
      // prompt is a person you cannot talk to: هانم walked a pavement with a nameplate and never answered.
      // The turning and the noticing are the NPC layer's now; the walker holds still while it says so.
      const st = (window.NPC && p.npc) ? NPC.state(p.npc) : null;
      if (st && st.notice) { p.pause = Math.max(p.pause, 0.45); continue; }
      // the pitch is not on the pavement grid, so its two bodies walk themselves: the coach stands where
      // he stands, the kid goes round the corners slowly and never wanders off the grass
      if (p.pitch) {
        if (p.stand) { place(p.el, p.x, p.y); continue; }
        if (!p.loop || !p.loop.length) continue;
        const g2 = p.loop[p.li % p.loop.length];
        const ddx = g2.x - p.x, ddy = g2.y - p.y, dd = Math.hypot(ddx, ddy);
        if (dd < 12) { p.li = (p.li + 1) % p.loop.length; continue; }
        const stp = Math.min(p.speed * dt, dd);
        p.x += (ddx / dd) * stp; p.y += (ddy / dd) * stp;
        const dir2 = Math.abs(ddx) > Math.abs(ddy) ? (ddx < 0 ? 'left' : 'right') : (ddy < 0 ? 'up' : 'down');
        const spr2 = p.el.querySelector('.spr');
        if (spr2) spr2.style.backgroundPosition = sprPos(p.si, dir2, [0, 1, 0, 2][Math.floor(nowP / 150) % 4]);
        place(p.el, p.x, p.y);
        continue;
      }
      if (p.pause > 0) { p.pause -= dt; if (p.pause <= 0) pedLeg(p); continue; }
      const tgt = p.path[0];
      if (!tgt) {
        if (!p.waiting) { p.waiting = true; p.pause = p.stand ? 6 : 1.5 + Math.random() * 4; }
        continue;
      }
      const dx = tgt.x - p.x, dy = tgt.y - p.y, d = Math.hypot(dx, dy);
      if (d < 8) { p.path.shift(); continue; }
      const stepD = Math.min(p.speed * dt, d);
      const nx = p.x + (dx / d) * stepD, ny = p.y + (dy / d) * stepD;
      let blocked = false;
      for (const q of PEDS) if (q !== p && Math.abs(q.x - nx) < 22 && Math.abs(q.y - ny) < 22) { blocked = true; break; }
      // other people are in the way. This loop used to walk the room's elements and do nothing with them,
      // so a walker went straight through the player; the NPC layer's bodies are the one list of where
      // everyone actually stands, and a walker's own body is the one entry it must not be stopped by
      if (!blocked && window.NPC) for (const b of NPC.bodies()) {
        if (Math.abs(b.x - p.x) < 1 && Math.abs(b.y - p.y) < 1) continue;
        if (Math.abs(b.x - nx) < 22 && Math.abs(b.y - ny) < 22) { blocked = true; break; }
      }
      if (blocked || !pedFree(nx, ny)) {
        p.stuck += dt;
        if (p.stuck > 2.5) { p.stuck = 0; pedLeg(p); } else p.pause = 0.35;
        continue;
      }
      p.x = nx; p.y = ny; p.stuck = 0;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      const spr = p.el.querySelector('.spr');
      if (spr) spr.style.backgroundPosition = sprPos(p.si, dir, [0, 1, 0, 2][Math.floor(nowP / 150) % 4]);
      place(p.el, p.x, p.y);
    }
  }

  // ---------- header: no AI-copies chrome, no duplicate title ----------
  function cleanHeader(n) {
    document.querySelectorAll('.top .btn.sm, .top a.tlink, .top span.role, .top button.link, .top .brand').forEach((el) => el.remove());
    for (const el of document.querySelectorAll('h1, h2, div, span, p')) {
      const t = (el.textContent || '').trim();
      if (/^\d+\s*نسخ في المكتب$/.test(t) && el.children.length === 0) el.textContent = n ? n + ' متصل' : '';
    }
    // in landscape the strip is empty: one short line so the room always shows who is online
    const top = document.querySelector('.top');
    if (top) {
      let line = top.querySelector('.rtopline');
      if (!line) { line = document.createElement('span'); line.className = 'rtopline'; top.append(line); }
      line.textContent = 'المكتب ' + (n || 1) + ' - متصل';
    }
  }

  // ---------- join ----------
  function joinModal() {
    const m = document.createElement('div');
    m.className = 'rjoin';
    m.innerHTML = `<div class="rcard">
      <h2>ادخل المكتب</h2>
      <p>اختار اسم ووظيفة. اللي تكتبه بيظهر فوق شخصيتك لكل اللي في المكتب، وبيتمسح بعد شوية.</p>
      <input id="rname" type="text" maxlength="14" placeholder="اسمك" autocomplete="off">
      <div id="rjobs" class="rjobs"></div>
      <div id="rerr" class="rerr"></div>
      <button id="rgo">دخول</button>
      <span class="rnote">من غير تسجيل ومن غير بيانات شخصية.</span>
    </div>`;
    document.body.append(m);
    let job = JOBS[1];
    const box = m.querySelector('#rjobs');
    JOBS.forEach((j) => {
      const b = document.createElement('button');
      b.className = 'rjob' + (j === job ? ' on' : '');
      b.textContent = j;
      b.onclick = () => { job = j; [...box.children].forEach((c) => c.classList.toggle('on', c === b)); };
      box.append(b);
    });
    const go = async () => {
      const name = m.querySelector('#rname').value.trim();
      const err = m.querySelector('#rerr');
      if (!name) { err.textContent = 'اكتب اسم الأول'; return; }
      const r = await fetch('/api/room/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, job, x: SPAWN.x, y: SPAWN.y }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) { err.textContent = 'الاسم مش مناسب، جرّب اسم تاني'; return; }
      sessionStorage.setItem('room-id', d.id); sessionStorage.setItem('room-name', name); sessionStorage.setItem('room-job', job);
      m.remove(); begin(d.id, name, job);
    };
    m.querySelector('#rgo').onclick = go;
    m.querySelector('#rname').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }

  // a player who cannot find the way out has no city: signs where they are needed, not decoration
  function citySigns() {
    const world = document.querySelector('.world');
    if (!world || document.querySelector('.rsign-city')) return;
    const put = (text, x, y, w) => {
      const el = document.createElement('span');
      el.className = 'rlabel rsign-city';
      el.textContent = text;
      el.style.cssText = 'left:' + x + 'px;top:' + y + 'px;z-index:4200;font-weight:700' + (w ? ';min-width:' + w + 'px;text-align:center' : '');
      world.append(el);
    };
    put('الشارع ⬇', 336, 1036);          // beside the front door (x 186..300 on the south wall), not on top of it
    put('المحلات والجامعة ⟶', 1250, 1330);  // on the street, pointing east to the shop and the university
    put('المستشفى والحديقة ⟵', 900, 1330);  // west along the street
    // the hospital's door, named on the strip a player walks from the park, pointing at the gap in its
    // wall: the plate over the door sits on the facade above head height and reads as part of the building
    put('مستشفى النور ⟵', 3356, -392, 150);
    // every building door carries its own name, in the same plate as the street signs: the street
    // teaches itself instead of needing a tutorial
    // a shop's name goes above the doorway, not across it: at y-44 the plate sat at head height and
    // whoever stood at the door (his own player most of all) wiped out the middle of the name, so the
    // phone shop read «محل» and stopped. It now clears the top of a head standing on the step.
    for (const d of (window.ART_DOORS || [])) {
      if (!d || !d.name) continue;
      put(d.name, Math.round(d.x) - 74, Math.round(d.y) - 106, 148);
    }
  }

  // ---- a deploy must not throw the player out of the game ------------------------------------------
  // The room reloads an open tab when the server's build string moves, so that nobody plays stale code.
  // That reload used to land him at the street start - mid-ride, mid-swim, or three thousand units from
  // where he was standing - with no word and nothing to undo: a push was an eviction. The place he stood
  // and the room he was in are kept for the length of the reload and put back once he is in the city
  // again. The record expires on its own, so a tab reopened an hour later still starts at the street.
  const RESUME_KEY = 'room-resume';
  // While he is riding, his position is the train's: it is moved every frame to the carriage he is standing
  // in. Saving that point meant a reload put him down on the rails, with no train and no way to board from
  // there. The ride cannot be rebuilt from a saved point, so what is kept instead is the platform of the
  // station the train is standing at, or the one it is running toward: a place he can stand on and board
  // from when the page comes back.
  function platformWhileRiding() {
    try {
      if (!window.Vehicles || !Vehicles.riding || !Vehicles.riding()) return null;
      const list = window.ART_STATIONS || [];
      const mine = (Vehicles.trains ? Vehicles.trains() : []).find((t) => t && t.riding);
      if (!mine) return null;
      let s = mine.atId ? list.find((q) => q.id === mine.atId) : null;
      if (!s && mine.next) s = list.find((q) => q.name === mine.next);
      return s && s.x != null && s.y != null ? { x: s.x, y: s.y } : null;
    } catch (e) { return null; }
  }
  function saveResume() {
    try {
      const stack = STACK.slice(1).map((sc) => (sc && sc.kind === 'room' ? { bid: sc.bid, rid: sc.rid } : null)).filter(Boolean);
      const at = platformWhileRiding();
      sessionStorage.setItem(RESUME_KEY, JSON.stringify({ t: Date.now(), x: at ? at.x : pos.x, y: at ? at.y : pos.y, stack, ride: !!at }));
    } catch (e) {}
  }
  function restoreResume(tries) {
    let r = null;
    try { r = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null'); } catch (e) { r = null; }
    if (!r) return;
    if (!r.t || Date.now() - r.t > 180000) { try { sessionStorage.removeItem(RESUME_KEY); } catch (e) {} return; }
    // the city is not built yet on the first pass: come back for it rather than dropping the place
    if (!document.querySelector('.world')) { if (tries > 0) setTimeout(() => restoreResume(tries - 1), 300); return; }
    try { sessionStorage.removeItem(RESUME_KEY); } catch (e) {}
    if (STACK.length > 1) return;
    for (const s of (r.stack || [])) { try { pushRoom(s.bid, s.rid, { x: r.x, y: r.y }); } catch (e) {} }
    pos.x = r.x; pos.y = r.y;
    const e = els.get('me');
    if (e) { place(e, pos.x, pos.y); try { applyPose(e, 'stand'); } catch (e2) {} }
    centerCam(pos.x, pos.y);
  }
  function begin(id, name, job) {
    if (joined) return;
    joined = true;
    me = { id, name, job };
    pos = { x: SPAWN.x, y: SPAWN.y };
    const el = actorEl({ id, name, job }, true);
    els.set('me', el); place(el, pos.x, pos.y);
    // the player is the one figure the eye must find in a glance: his row is his alone (the walkers skip
    // it), and the light on him is the only one on the street at full strength
    const meFig = el.querySelector('.wfig');
    if (meFig) meFig.style.filter = 'saturate(1.3) brightness(1.08)';
    try { follow = 'me'; userMoved = true; } catch (e) {}
    bindMap(); buildControls(); drawCupboard(); buildEdge(); paintItems(); citySigns();
    // a deploy reloads every open tab; it must not also throw the player out of the game
    restoreResume(6);
    // A plain reload - the player pulling the page down, or the phone dropping the tab - was never
    // saved at all: the record was only written on the deploy-reload path, so a refresh put him back at
    // the street start while his session came back. Save the place continuously and again as the page
    // goes away, so a reload keeps him where he stands, on a platform as much as on a street.
    try { saveResume(); } catch (e) {}
    setInterval(() => { if (joined) { try { saveResume(); } catch (e) {} } }, 2000);
    addEventListener('pagehide', () => { try { saveResume(); } catch (e) {} });
    addEventListener('beforeunload', () => { try { saveResume(); } catch (e) {} });
    // a reload must not lose the errand he is in the middle of: the chip comes back with the page
    try { drawQuestChip(); } catch (e) {}
    // the street is the thing that has to be impressive, not the person: at 1.5 the frame held three
    // people and one wall, which is a room, not a street. Half of that shows a whole building with its
    // roof, the pavement, the road and everyone walking on it.
    setTimeout(() => { try { cam.k = streetK(); centerCam(pos.x, pos.y); } catch (e) {} }, 400);
    rtConnect();
    setInterval(() => rtSend({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(RT.ref++) }), 25000);
    setInterval(rtConnect, 4000);
    addEventListener('pagehide', () => { try { rtPub('bye', { id: me.id }); } catch (e) {} });
    setInterval(poll, 1500);
    setInterval(sendPos, 80);
    addEventListener('visibilitychange', sendPos);
    setInterval(() => fetch('/api/room/ping', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {}), 5000);
    requestAnimationFrame(loop);
  }

  // ---------- input: joystick only, pinch zoom ----------
  function bindMap() {
    const map = document.querySelector('.map');
    if (!map || map.dataset.roomTap) return;
    map.dataset.roomTap = '1';
    map.style.touchAction = 'none';
    // desks used to open the old copy panel; in the room a desk is just furniture
    document.addEventListener('click', (e) => {
      if (e.target.closest?.('.deskbtn, .wbtn')) { e.stopPropagation(); e.preventDefault(); }
    }, { capture: true });
    // the app lets you drag the map; that drag is what felt like the view walking off on its own
    ['pointerdown', 'pointermove', 'pointerup'].forEach((ev) =>
      map.addEventListener(ev, (e) => {
        if (e.target.closest?.('.rppl, .rpplbtn, .rpad, .rfull, .rmsgbtn, .rcomp')) return;
        e.stopPropagation();
      }, { capture: true }));
  }

  function buildControls() {
    if (document.querySelector('.rpad')) return;
    const pad = document.createElement('div');
    pad.className = 'rpad';
    pad.innerHTML = '<span class="rknob"></span>';
    document.body.append(pad);
    const knob = pad.querySelector('.rknob');
    let drag = false, cx = 0, cy = 0, pid = null;
    const JR = 54;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
    // any way the finger can leave the pad must zero the stick, or the player keeps drifting
    const end = () => { drag = false; pid = null; joy = { x: 0, y: 0 }; setKnob(0, 0); pad.classList.remove('dragging'); };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault(); drag = true; pid = e.pointerId; pad.classList.add('dragging');
      try { pad.setPointerCapture(e.pointerId); } catch (err) {}
      const r = pad.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      move(e);
    });
    pad.addEventListener('pointermove', (e) => { if (drag && e.pointerId === pid) move(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => addEventListener(ev, end));
    addEventListener('blur', end);
    document.addEventListener('visibilitychange', () => { if (document.hidden) end(); });
    function move(e) {
      const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / JR);
      joy = { x: (dx / d) * k, y: (dy / d) * k };
      setKnob((dx / d) * Math.min(JR, d), (dy / d) * Math.min(JR, d));
    }

    // pinch to zoom, and a wider range than the app default
    const map = document.querySelector('.map');
    let pinch = null;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    map.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch = { d: dist(e.touches), k: cam.k }; }, { passive: true });
    map.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinch) {
        const f = dist(e.touches) / pinch.d;
        const lo = Math.max(0.3, fitK() * 0.55), hi = 3.0;
        const k = Math.max(lo, Math.min(hi, pinch.k * f));
        const r = map.getBoundingClientRect();
        const sx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, sy = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
        const ratio = k / cam.k; cam.x = sx - (sx - cam.x) * ratio; cam.y = sy - (sy - cam.y) * ratio; cam.k = k;
        clampCam(); applyCam();
      }
    }, { passive: true });
    map.addEventListener('touchend', () => { pinch = null; }, { passive: true });

    // fullscreen / expand
    const full = document.createElement('button');
    full.className = 'rfull'; full.type = 'button';
    full.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    full.setAttribute('aria-label', 'تكبير'); full.title = 'تكبير';
    document.body.append(full);
    full.onclick = async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
          if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape').catch(() => {});
        } else await document.exitFullscreen?.();
      } catch (err) {}
      setTimeout(() => { fitLayout(); centerCam(pos.x, pos.y); }, 300);
    };

    // ---- messages: a button, a composer that rides above the keyboard, a send button ----
    const msgBtn = document.createElement('button');
    msgBtn.className = 'rmsgbtn'; msgBtn.type = 'button';
    msgBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.2A3.2 3.2 0 0 1 7.2 3h9.6A3.2 3.2 0 0 1 20 6.2v6.1a3.2 3.2 0 0 1-3.2 3.2H10.4l-4.6 3.6A.9.9 0 0 1 4 18.4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="8.6" cy="9.4" r="1.1" fill="currentColor"/><circle cx="12" cy="9.4" r="1.1" fill="currentColor"/><circle cx="15.4" cy="9.4" r="1.1" fill="currentColor"/></svg>';
    msgBtn.setAttribute('aria-label', 'اكتب رسالة'); msgBtn.title = 'اكتب رسالة';
    document.body.append(msgBtn);

    const comp = document.createElement('div');
    comp.className = 'rcomp'; comp.hidden = true;
    comp.innerHTML = '<input class="rin" type="text" maxlength="60" dir="rtl" autocomplete="off" enterkeyhint="send" placeholder="اكتب حاجة تظهر فوق شخصيتك…">'
      + '<button class="rsend" type="button">إرسال</button><button class="rx" type="button" aria-label="إغلاق">✕</button><div class="rcerr"></div>';
    document.body.append(comp);
    const inp = comp.querySelector('.rin'), errEl = comp.querySelector('.rcerr');

    function placeComposer() {
      if (comp.hidden) return;
      const vv = window.visualViewport;
      const kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      comp.style.bottom = (kb > 40 ? kb + 10 : 16) + 'px';
    }
    const openComp = () => {
      comp.hidden = false; msgBtn.style.display = 'none'; document.body.classList.add('typing');
      placeComposer();
      setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }, 80);
    };
    const closeComp = () => {
      try { inp.blur(); } catch (e) {}
      comp.hidden = true; msgBtn.style.display = ''; document.body.classList.remove('typing');
      inp.value = ''; errEl.textContent = ''; comp.style.bottom = '';
    };
    const sendMsg = async () => {
      const t = inp.value.trim();
      if (!t) { errEl.textContent = 'اكتب حاجة الأول'; return; }
      if (!me) return;
      try {
        const r = await fetch('/api/room/say', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, text: t }) });
        const d = await r.json().catch(() => ({}));
        if (d && d.gone) { errEl.textContent = 'اتفصلت من المكتب، بترجع تاني…'; setTimeout(() => location.reload(), 1200); return; }
        if (!r.ok || !d.ok) { errEl.textContent = 'الرسالة دي مش مناسبة، جرّب كلام تاني'; return; }
        const el = els.get('me'); if (el) bubble(el, d.text || t, 6000);
        rtPub('say', { id: me.id, name: me.name, text: d.text || t });
        logLine(me.name, d.text || t);
        closeComp();
      } catch (e) { errEl.textContent = 'النت قطع، جرّب تاني'; }
    };
    msgBtn.onclick = openComp;
    UI.openComp = openComp; UI.closeComp = closeComp;
    comp.querySelector('.rsend').onclick = sendMsg;
    comp.querySelector('.rx').onclick = closeComp;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendMsg(); } });
    if (window.visualViewport) { visualViewport.addEventListener('resize', placeComposer); visualViewport.addEventListener('scroll', placeComposer); }
    addEventListener('orientationchange', () => setTimeout(placeComposer, 350));

    // chat log: a small button on the left, a scrollable panel when opened
    const logBtn = document.createElement('button');
    logBtn.className = 'rlogbtn'; logBtn.type = 'button';
    // an emoji here is a font bet: on a phone without that glyph it draws an empty box, so the icon is
    // a shape like every other button in the game
    logBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    logBtn.setAttribute('aria-label', 'سجل الكلام');
    const logPanel = document.createElement('div');
    logPanel.className = 'rlog'; logPanel.hidden = true;
    logPanel.innerHTML = '<h3>سجل الكلام<button class="rlogx" type="button" aria-label="غلق السجل">✕</button></h3><div class="rlogrows"></div>';
    document.body.append(logBtn, logPanel);
    const shut = () => { logPanel.hidden = true; };
    logBtn.onclick = (e) => { e.stopPropagation(); logPanel.hidden = !logPanel.hidden; if (!logPanel.hidden) renderLog(); };
    UI.logToggle = () => { logPanel.hidden = !logPanel.hidden; if (!logPanel.hidden) renderLog(); };
    UI.logShut = () => { logPanel.hidden = true; };
    logPanel.querySelector('.rlogx').onclick = (e) => { e.stopPropagation(); shut(); };
    document.addEventListener('click', (e) => {
      if (logPanel.hidden) return;
      if (e.target.closest?.('.rlog, .rlogbtn')) return;
      shut();
    }, true);

    // the one contextual button
    actBtn = document.createElement('button');
    actBtn.className = 'ract'; actBtn.type = 'button'; actBtn.hidden = true;
    document.body.append(actBtn);
    // the person in reach gets his own button: a shop where the only prompt is the till has no shopkeeper
    actBtn2 = document.createElement('button');
    actBtn2.className = 'ract ract2'; actBtn2.type = 'button'; actBtn2.hidden = true;
    document.body.append(actBtn2);
    actBtn2.onclick = () => {
      if (actBtn2.dataset.want === 'door' && doorNear) { enterBuilding(doorNear.id); return; }
      if (!me) return;
      // the press answers the person the label named, resolved the same way the label was
      answerTalk(talkPick || talkNear);
    };
    // the way out is in the corner of the room from the moment he walks in, not a prompt that appears
    // only when he happens to walk back down to the doorway
    exitBtn = document.createElement('button');
    exitBtn.className = 'rexit'; exitBtn.type = 'button'; exitBtn.hidden = true;
    exitBtn.textContent = 'اطلع للمدينة';
    document.body.append(exitBtn);
    exitBtn.onclick = () => { if (activeScene().kind === 'room') popScene(); };
    // A way out that always exists. Every rescue above is a clever thing that can fail; this one is a
    // button that is always on the screen and cannot: in a room it takes him out to the street, and on
    // the street it puts him back at the start. If anything ever holds him again, he reloads nothing.
    const rescue = document.createElement('button');
    rescue.className = 'rescue'; rescue.type = 'button'; rescue.textContent = '⌂';
    rescue.setAttribute('aria-label', 'رجعني للبداية');
    document.body.append(rescue);
    const toStart = () => {
      pos.x = SPAWN.x; pos.y = SPAWN.y; POSE.sit = null;
      const eR = els.get('me');
      if (eR) { place(eR, pos.x, pos.y); applyPose(eR, 'stand'); }
      centerCam(pos.x, pos.y);
      bubble(eR || els.get('me'), 'رجعت للبداية.', 2500);
    };
    // a brush of the thumb is not a press: it has to be held for a moment, so nothing fires while he is
    // dragging the joystick or reaching past the corner of the screen
    let resDown = 0;
    rescue.addEventListener('pointerdown', () => { resDown = performance.now(); });
    rescue.addEventListener('pointercancel', () => { resDown = 0; });
    rescue.onclick = () => {
      const held = resDown ? performance.now() - resDown : 999;
      resDown = 0;
      if (held < 110) return;
      if (activeScene().kind === 'room') {
        popScene();
        // never land in a pocket: if the street spot he left from is one, the start is the answer
        if (pocketExit()) toStart();
        return;
      }
      toStart();
      // the start itself must be open ground, and if the map ever moves under it, keep him out of a pocket
      if (pocketExit()) { const f = freeNear(pos.x, pos.y, 600); if (f) { pos.x = f.x; pos.y = f.y; const e2 = els.get('me'); if (e2) place(e2, pos.x, pos.y); centerCam(pos.x, pos.y); } }
    };
    actBtn.onclick = () => {
      const f = nearest; if (!f || !me) return;
      if (f.kind === 'wash') {
        const elW = els.get('me');
        const mid = f.id || 'wash-1';
        const who = f.name || 'الغسالة';
        // the same press twice must not buy two shirts: a running machine answers instead of starting
        // again, and it says which machine is running, because the player cannot see a timer on it
        if ((WASHING[mid] || 0) > Date.now()) {
          bubble(elW, who + ' لسه شغالة، فاضل ' + Math.max(1, Math.ceil((WASHING[mid] - Date.now()) / 1000)) + ' ثانية.', 3200);
          return;
        }
        WASHING[mid] = Date.now() + 6500;
        bubble(elW, 'حطيت الهدوم في ' + who + '، استنى شوية.', 3400);
        setTimeout(() => {
          INV['قميص نضيف'] = (INV['قميص نضيف'] || 0) + 1;
          saveInv(); drawBag();
          delete WASHING[mid];
          bubble(els.get('me'), 'الغسيل اللي في ' + who + ' خلص. خد قميص نضيف.', 4200);
        }, 6500);
        return;
      }
      if (f.kind === 'enter') { enterBuilding(f.id); return; }
      if (f.kind === 'door') {
        const sc0 = activeScene();
        const fromRid = sc0.rid;
        // a door between two rooms of the same building swaps the room instead of stacking a new one,
        // otherwise "اطلع للمدينة" walks back through every room you have been in
        if (sc0.kind === 'room') popScene();
        pushRoom(sc0.bid, f.to, { x: f.x, y: f.y });
        // you arrive on the far side of the door you walked through, inside the new room,
        // not on the door of the room you just left
        const back = activeScene().targets().find((t) => t.kind === 'door' && t.to === fromRid);
        if (back) {
          pos.x = back.x; pos.y = back.y + 44;
          const meD = els.get('me'); if (meD) place(meD, pos.x, pos.y);
          centerCam(pos.x, pos.y);
          fitRoomCam(activeScene());
        }
        return;
      }
      if (f.kind === 'leave') { popScene(); return; }
      if (f.kind === 'take') { takeItem(f); return; }

      if (f.kind === 'look') { const eL = els.get('me'); bubble(eL, f.say || 'بصيت.', 3400); rtPub('act', { id: me.id, kind: 'look' }); return; }
      // a bathroom is a place you use and walk out of, not a container: no panel, a line, and the door
      // behind you stays the way it was
      if (f.kind === 'toilet') { const eW = els.get('me'); bubble(eW, f.say || 'قضيت حاجتك، والحمد لله.', 3800); rtPub('act', { id: me.id, kind: 'toilet' }); return; }
      if (f.kind === 'talk') { answerTalk(talkPick && String(talkPick.id) === String(f.id) ? talkPick : f); return; }
      // a car or the ambulance: near() said what the button offers, act() does it
      if (f.kind === 'vehicle') {
        const spot = (window.Vehicles ? Vehicles.act(f.id) : null);
        if (spot) { pos.x = spot.x; pos.y = spot.y; const eV = els.get('me'); if (eV) { eV.style.opacity = ''; place(eV, pos.x, pos.y); } centerCam(pos.x, pos.y); }
        return;
      }
      // the ball: a boot, not a dialogue. It leaves along the line from him to the ball, so it goes where
      // he was facing when he pressed, and it rolls itself to a stop. Pressing again kicks it again.
      if (f.kind === 'kick') {
        const eK = els.get('me');
        let kx = f.x - pos.x, ky = f.y - pos.y;
        const km = Math.hypot(kx, ky);
        // standing on top of it: there is no line to kick along, so it goes the way he is facing
        if (km < 2) { kx = (POSE.dir === 'left' ? -1 : 1); ky = 0; }
        if (window.Props && Props.kick) Props.kick(f.id, kx, ky, 300);
        bubble(eK, 'شوط!', 1200);
        rtPub('act', { id: me.id, kind: 'kick', x: f.x, y: f.y });
        return;
      }
      if (f.kind === 'stand') { POSE.sit = null; applyPose(els.get('me'), 'stand'); rtPub('act', { id: me.id, kind: 'stand' }); return; }
      if (f.kind === 'sit') {
        if (seatTaken(f)) { bubble(els.get('me'), 'الكرسي ده مشغول.', 3000); return; }
        pos.x = f.x; pos.y = f.y + 6; POSE.sit = f.id;
        place(els.get('me'), pos.x, pos.y);
        applyPose(els.get('me'), 'sit', { x: pos.x, y: pos.y });
        rtPub('act', { id: me.id, kind: 'sit', x: pos.x, y: pos.y });
        // someone in the room answers him sitting down. The wrong name was worse, but silence is not the
        // fix: a seat with nobody noticing you sat in it is a chair, not a place.
        // whoever is nearest answers him sitting down, whether that is someone on the street or someone
        // standing in the room: room people are not street staff, which is why the seat was silent.
        let near = null, nd = 220;
        for (const el2 of document.querySelectorAll('.wlk, .rin')) {
          const q2 = readXY(el2); if (!q2) continue;
          if (el2 === els.get('me')) continue;
          const dd = Math.hypot(q2.x - pos.x, q2.y - pos.y);
          if (dd < nd) { nd = dd; near = el2; }
        }
        if (near && near.dataset.staff) sayTo(near.dataset.staff, near);
        else if (near) {
          const scS = activeScene();
          const tid = near.dataset.rid || '';
          const tg = (scS.targets ? scS.targets() : []).find((t) => t.kind === 'talk' && tid && t.id === tid);
          bubble(near, (tg && tg.say) || 'اتفضل، اقعد معانا.', 4600);
        } else bubble(els.get('me'), 'قعدت أرتاح شوية.', 2600);
        return;
      }
      if (f.kind === 'water' || f.kind === 'print') {
        const prop = f.kind === 'water' ? 'cup' : 'paper';
        POSE.prop = prop; POSE.propUntil = performance.now() + 6000;
        applyPose(els.get('me'), 'prop', { prop, ms: 6000 });
        rtPub('act', { id: me.id, kind: 'prop', prop, ms: 6000 });
        if (f.kind === 'print') {
          // a paper that shows on his body and not in his bag is a lie the player will catch
          INV['ورقة'] = (INV['ورقة'] || 0) + 1;
          saveInv(); drawBag();
          bubble(els.get('me'), 'الورقة طلعت. بقت في اللي معاك.', 3400);
        }
        if (f.kind === 'water') {
          POSE.sips = (POSE.sips || 0) + 1;
          const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
          const n = String(POSE.sips).split('').map((d) => AR[+d] || d).join('');
          bubble(els.get('me'), 'شربت مياه · كوب ' + n, 2800);
        }
        return;
      }
      if (f.kind === 'quest') { offerQuest(f.from); return; }
      if (f.kind === 'squest') { if (!sqOffer()) sqTalk(); return; }
      if (f.kind === 'cook') {
        // the drawing answers the button: the burners light for as long as he is cooking
        if (window.Props && window.Props.fixtureUse) window.Props.fixtureUse(window.Props.fixtureEl('stove'), true, 4000);
        const meC = els.get('me');
        if (!INV['عيش']) { if (meC) bubble(meC, 'مفيش حاجة أطبخها. محتاج عيش.', 3200); return; }
        INV['عيش']--; if (INV['عيش'] <= 0) delete INV['عيش'];
        INV['ساندويتش'] = (INV['ساندويتش'] || 0) + 1;
        saveInv(); drawBag();
        if (meC) bubble(meC, 'شويت العيش وعملت ساندويتش.', 3200);
        if (meC && window.Actors && window.Actors.pickUp) window.Actors.pickUp(meC, 'ساندويتش', 260);
        return;
      }
      if (f.kind === 'sink') {
        if (window.Props && window.Props.fixtureUse) window.Props.fixtureUse(window.Props.fixtureEl('sink'), true, 3000);
        const meS = els.get('me');
        if (meS) bubble(meS, 'فتحت الحنفية وغسلت إيدك.', 3000);
        return;
      }
      if (f.kind === 'drawer') { if (cntOpenId && cntOpenId === f.id) closeContainer(); else openContainer(f); return; }
      if (f.kind === 'cupboard') {
        POSE.cupboard = !POSE.cupboard;
        applyPose(null, 'cupboard', { open: POSE.cupboard });
        rtPub('act', { id: me.id, kind: 'cupboard', open: POSE.cupboard });
      }
    };

    // people panel
    const btn = document.createElement('button');
    btn.className = 'rpplbtn'; btn.type = 'button';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="17.5" cy="9.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.6 20c0-2.6 1.6-4.6 3.9-4.6 1.6 0 2.9 1 3.5 2.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    btn.setAttribute('aria-label', 'الناس'); btn.title = 'الناس';
    document.body.append(btn);
    const panel = document.createElement('div');
    panel.className = 'rppl'; panel.hidden = true;
    document.body.append(panel);
    btn.onclick = () => { panel.hidden = !panel.hidden; document.body.classList.toggle('pplopen', !panel.hidden); paintPeople(panel); };
    UI.pplShut = () => { panel.hidden = true; document.body.classList.remove('pplopen'); };
    if (new URLSearchParams(location.search).get('panel')) { panel.hidden = false; document.body.classList.add('pplopen'); setTimeout(() => paintPeople(panel), 1500); }
  }

  function paintPeople(panel) {
    const rows = [];
    for (const [id, el] of els) {
      const p = readXY(el); const nm = el.querySelector('.nmx')?.textContent || '';
      const jb = el.querySelector('.tag')?.textContent || '';
      rows.push({ id, nm, jb, x: p?.x, y: p?.y, kind: id === 'me' ? 'أنت' : 'لاعب' });
    }
    for (const el of document.querySelectorAll('.wlk.amb[data-staff]')) {
      const p = readXY(el); const nm = el.querySelector('.nmx')?.textContent || '';
      const jb = el.querySelector('.tag')?.textContent || '';
      rows.push({ id: 'staff:' + el.dataset.staff, nm, jb, x: p?.x, y: p?.y, kind: 'شخصية' });
    }
    panel.innerHTML = `<h3>اللي في المكتب</h3><div class="rview"><button data-act="all">عرض الكل</button><button data-act="in">تكبير +</button><button data-act="out">تصغير −</button></div>` + rows.map((r) => `<button data-id="${esc(r.id)}" data-x="${Math.round(r.x || 0)}" data-y="${Math.round(r.y || 0)}"><b>${esc(r.nm)}</b><span>${esc(r.jb)}</span><i>${r.kind}</i></button>`).join('') + (rows.length ? '' : '<p>لسه مفيش حد.</p>');
    panel.querySelectorAll('.rview button').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.act === 'all') { goFit(); return; }
        const v = view$();
        zoomAt(b.dataset.act === 'in' ? 1.25 : 0.8, v[0] / 2, v[1] / 2);
      };
    });
    panel.querySelectorAll('button[data-id]').forEach((b) => {
      b.onclick = () => {
        const x = +b.dataset.x, y = +b.dataset.y;
        tweenCam(camFor(x, y, Math.max(cam.k, 1.1), view$()[0] / 2, view$()[1] / 2), 500);
        const el = b.dataset.id.startsWith('staff:') ? document.querySelector(`.wlk.amb[data-staff="${b.dataset.id.slice(6)}"]`) : els.get(b.dataset.id);
        if (el) { el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 2200); }
      };
    });
  }

  function applyPose(el, kind, d) {
    if (!el && kind !== 'cupboard') return;
    if (kind === 'sit') { el.classList.add('sit'); place(el, d.x, d.y); }
    else if (kind === 'stand') el.classList.remove('sit');
    else if (kind === 'prop') {
      let p = el.querySelector('.rprop');
      if (!p) { p = document.createElement('span'); p.className = 'rprop'; el.append(p); }
      p.textContent = d.prop === 'paper' ? '📄' : '☕';
      clearTimeout(p._t);
      p._t = setTimeout(() => p.remove(), d.ms || 6000);
    } else if (kind === 'cupboard') {
      if (cupboardEl) cupboardEl.classList.toggle('open', !!d.open);
    }
  }

  function drawCupboard() {
    if (cupboardEl || !document.querySelector('.world')) return;
    cupboardEl = document.createElement('div');
    cupboardEl.className = 'rcup';
    cupboardEl.style.left = '676px'; cupboardEl.style.top = '268px';
    document.querySelector('.world').append(cupboardEl);
  }

  function centerCam(x, y) {
    const [w, h] = view$();
    cam.x = w / 2 - x * cam.k; cam.y = h / 2 - (y - 60) * cam.k;
    // inside a room the camera must not leave the room, or the frame shows black past its edge
    const scn = activeScene();
    if (scn && scn.kind === 'room') {
      const rw = scn.w * cam.k, rh = scn.h * cam.k;
      cam.x = rw <= w ? Math.round((w - rw) / 2) : Math.min(0, Math.max(w - rw, cam.x));
      cam.y = rh <= h ? Math.round((h - rh) / 2) : Math.min(0, Math.max(h - rh, cam.y));
    }
    applyCam();
  }

  const ICON_DRAWER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 11h16M9 8.5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  const ACT_ICON = {
    'مهمة': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v3H8zM6 7h12v14H6zM9 12h6M9 16h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    'افتح الدرج': ICON_DRAWER,
    'استخدم الحمام': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v6a5 5 0 0 1-10 0zM9 15h6M12 15v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    'اغسل إيديك': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12l-1 8H7zM9 12V7a2 2 0 0 1 4 0v5M17 12V6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    'افتح الدولاب': ICON_DRAWER,
    'اقعد': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v5M5 11h14v6H5zM6 17v3M18 17v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    'قوم': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6 12l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    'اشرب مياه': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10l-1.2 14a2 2 0 0 1-2 1.8h-3.6a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.6 10h8.8" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    'اطبع ورقة': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5M7 18H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7 14h10v6H7z" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    'افتح الدولاب': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18H5zM12 3v18" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9.5" cy="12" r="1" fill="currentColor"/><circle cx="14.5" cy="12" r="1" fill="currentColor"/></svg>',
  };

  // ---------- two of them talking, and the ones who ask you something ----------
  const EXCH = [
    ['إيه الأخبار؟', 'ماشي الحال، الحمد لله.'],
    ['شفت الاجتماع الصبح؟', 'أيوه، كان طويل بجد.'],
    ['هتغدى فين النهاردة؟', 'هاكل في الكافيتيريا وأرجع.'],
    ['النت عندك شغال؟', 'شغال، بس بطيء شوية.'],
    ['فاضل كتير على آخر اليوم؟', 'ساعتين وبس، خلاص.'],
  ];
  const exchAt = new Map();
  function exchangeTick() {
    const staff = [...document.querySelectorAll('.wlk.amb[data-staff]')]
      .map((el) => ({ el, id: el.dataset.staff, p: readXY(el) })).filter((o) => o.p);
    const now = Date.now();
    for (let i = 0; i < staff.length; i++) for (let j = i + 1; j < staff.length; j++) {
      const A = staff[i], B = staff[j];
      if (Math.hypot(A.p.x - B.p.x, A.p.y - B.p.y) > 175) continue;
      const key = [A.id, B.id].sort().join('|');
      if (now - (exchAt.get(key) || 0) < 55000) continue;
      exchAt.set(key, now);
      const line = EXCH[Math.floor(Math.random() * EXCH.length)];
      faceToward(A.el, B.p); bubble(A.el, line[0], 3800);
      setTimeout(() => { if (B.el.isConnected) { faceToward(B.el, A.p); bubble(B.el, line[1], 3800); } }, 1750);
      return;
    }
  }
  const QUESTIONS = {
    'sf-guard': { q: 'إنت جديد هنا؟', a: [
      ['أيوه، أول مرة', 'أهلاً بيك. لو احتجت حاجة أنا على الباب.'],
      ['لأ، بقالي فترة', 'طيب تمام، أنا مش واخد بالي بصراحة.'],
      ['أنا من قسم تاني', 'خلاص، عدّي عادي بس خلي البادج معاك.'],
    ] },
    'sf-eat1': { q: 'نازل معانا القهوة؟', a: [
      ['أيوه، جاي', 'يلا بينا، الماكينة لسه معمولة.'],
      ['لأ شكرًا، أنا مستعجل', 'خلاص، متتأخرش على شغلك.'],
      ['القهوة هنا حلوة؟', 'أحلى حاجة في المكتب بصراحة.'],
    ] },
  };
  const askedAt = new Map();
  let qaEl = null, qaFor = null, qaAt = null;
  function closeQa() { if (qaEl) qaEl.remove(); qaEl = null; qaFor = null; qaAt = null; }
  function showQa(id, el, Q) {
    qaFor = id; qaAt = { x: pos.x, y: pos.y }; faceToward(el, pos); bubble(el, Q.q, 9000);
    qaEl = document.createElement('div'); qaEl.className = 'rqa';
    const t = document.createElement('p'); t.textContent = Q.q; qaEl.append(t);
    for (const [label, reply] of Q.a) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      // if the person who asked has walked out of the room, his answer still has to land somewhere:
      // it goes over the player rather than into a node that is no longer on the page
      b.onclick = (e) => { e.stopPropagation(); bubble(el.isConnected ? el : els.get('me'), reply, 7000); closeQa(); };
      qaEl.append(b);
    }
    document.body.append(qaEl);
    // the panel used to sit for twenty seconds and stayed through a walk across the room: it is a question
    // asked by someone standing beside you, so it goes when he walks away and it goes on its own quickly
    // a backstop only, for a panel nobody touched: a minute, not eight seconds
    setTimeout(() => { if (qaFor === id) closeQa(); }, 60000);
  }
  function askTick() {
    if (!pos) return;
    if (qaEl) {
      // the question belongs to the player, not to the person who asked it. A guard who carried on his
      // round took the choices off the screen in about a second, and a choice that is on screen for a
      // second is a choice that does not exist. It now goes when HE picks an answer or when HE walks
      // away, and not because the person who asked wandered off.
      const walked = qaAt && Math.hypot(pos.x - qaAt.x, pos.y - qaAt.y) > 150;
      if (walked) closeQa();
      return;
    }
    const now = Date.now();
    for (const id of Object.keys(QUESTIONS)) {
      const el = document.querySelector('[data-staff="' + id + '"]'); if (!el) continue;
      const q = readXY(el); if (!q) continue;
      if (Math.hypot(q.x - pos.x, q.y - pos.y) > 95) continue;
      if (now < (bubbleHold.get(id) || 0)) continue;
      if (now - (askedAt.get(id) || 0) < 180000) continue;
      askedAt.set(id, now);
      showQa(id, el, QUESTIONS[id]);
      return;
    }
  }
  function routineTick() { exchangeTick(); askTick(); }

  // ---------- edge arrow: which way is the way out ----------
  let edgeEl = null;
  function buildEdge() {
    if (edgeEl) return;
    edgeEl = document.createElement('div');
    edgeEl.className = 'redge'; edgeEl.innerHTML = '<span>➤</span>';
    document.body.append(edgeEl);
  }
  function edgeTick(el) {
    if (!edgeEl) return;
    const inside = pos.x > 0 && pos.x < 1600 && pos.y > 0 && pos.y < 1100;
    const cands = inside ? [[225, 1093], [1584, 342]] : [[225, 1093]];
    let tg = cands[0], td = 1e9;
    for (const c of cands) { const d = Math.hypot(c[0] - pos.x, c[1] - pos.y); if (d < td) { td = d; tg = c; } }
    const r = el.getBoundingClientRect(), k = r.width / 96;
    const sx = r.left + 48 + (tg[0] - pos.x) * k, sy = r.top + 96 + (tg[1] - pos.y) * k;
    const W = innerWidth, H = innerHeight, m = 34;
    const on = td > 360;
    const cx = Math.min(W - m, Math.max(m, sx)), cy = Math.min(H - m, Math.max(m, sy));
    const visible = Math.abs(cx - sx) < 1 && Math.abs(cy - sy) < 1;
    if (!on || visible) { if (!edgeEl.hidden) edgeEl.hidden = true; return; }
    const a = Math.atan2(sy - H / 2, sx - W / 2) * 180 / Math.PI;
    edgeEl.hidden = false;
    edgeEl.style.transform = `translate(${Math.round(cx)}px,${Math.round(cy)}px) translate(-50%,-50%) rotate(${Math.round(a)}deg)`;
  }

  // ---------- loop ----------
  function loop() {
    requestAnimationFrame(loop);
    if (!me || !pos) return;
    const el = els.get('me'); if (!el) return;
    const nowMs = performance.now();
    let dt = (nowMs - (loop.last || nowMs)) / 1000; loop.last = nowMs;
    dt = Math.min(Math.max(dt, 0.001), 0.05);
    cullChunks();
    liveTick(nowMs);
    // the animation layer and the character layer advance here, on the same clock as everything else
    if (window.Actors) Actors.tick(nowMs);
    if (window.NPC) NPC.tick(dt);
    tickPeds(dt);
    tickPlates(nowMs);
    // the vehicle layer drives the player while he is in a car, and hands back where he ended up
    let inVehicle = false;
    if (window.Vehicles) {
      const vp = Vehicles.tick(dt, { x: pos.x, y: pos.y, jx: joy.x, jy: joy.y });
      inVehicle = !!Vehicles.driving() || !!Vehicles.riding();
      if (vp) {
        pos.x = vp.x; pos.y = vp.y;
        place(el, pos.x, pos.y);
        // the metro runs on the viaduct, above everything on the street: in its doorway he has to be
        // drawn above the carriage, or the ride is a camera following an empty train
        if (Vehicles.riding()) el.style.zIndex = String(Math.round(pos.y) + 6000);
        if (nowMs - lastPost > 180) {
          lastPost = nowMs;
          fetch('/api/room/move', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, x: pos.x, y: pos.y }) }).catch(() => {});
        }
      }
    }
    const mag = POSE.sit ? 0 : Math.hypot(joy.x, joy.y);
    // in the sea he swims: slower than he walks, and the water is drawn over him to the chest
    const wet = !!(window.ART_WATER && window.ART_WATER(pos.x, pos.y));
    if (mag > 0.14 && !inVehicle) {
      const sp = SPEED * (wet ? 0.55 : 1) * Math.min(1, mag) * dt;
      // a thumb a little off-axis is still a press in one direction: never carry the player
      // sideways on an axis they did not ask for
      let jx = joy.x, jy = joy.y;
      const jax = Math.abs(jx), jay = Math.abs(jy);
      if (jax > jay * 1.8) jy = 0; else if (jay > jax * 1.8) jx = 0;
      const bx0 = pos.x, by0 = pos.y;
      stepTo(pos.x + jx * sp, pos.y + jy * sp);
      // if pressing does nothing at all for long enough to feel broken, put him back at the room's
      // entrance and let him carry on. No dialog, no drama: a stuck player must never need a reload.
      if (Math.hypot(pos.x - bx0, pos.y - by0) < 0.5) {
        if (!stuckSince) stuckSince = performance.now();
        else if (performance.now() - stuckSince > 900) {
          const scn = activeScene();
          const f = freeNear(pos.x, pos.y, 220) || (scn && scn.entry) || null;
          if (f) { pos.x = f.x; pos.y = f.y; const e2 = els.get('me'); if (e2) place(e2, pos.x, pos.y); }
          stuckSince = 0;
        }
      } else stuckSince = 0;
      const dir = Math.abs(joy.x) > Math.abs(joy.y) ? (joy.x < 0 ? 'left' : 'right') : (joy.y < 0 ? 'up' : 'down');
      el.querySelector('.spr').style.backgroundPosition = sprPos(sprIdx(me.name), dir, [0, 1, 0, 2][Math.floor(performance.now() / 130) % 4]);
      const now = performance.now();
      if (now - lastPost > 180) {
        lastPost = now;
        fetch('/api/room/move', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, x: pos.x, y: pos.y }) }).catch(() => {});
      }
      place(el, pos.x, pos.y);
    }
    // a wake at his feet while he is in the water: two rings breathing out, so a swimmer reads as moving
    // through water and not as a man standing in it
    {
      // sunk to the chest whenever he is in the water, standing still or swimming: the waterline is the
      // same line whether he is moving or not
      const sp0 = el.querySelector('.spr');
      // cut him off at the waist rather than moving him down: the water is drawn behind him, so the
      // part of him below the surface is the part that is not there. Moving him down instead left the
      // whole body on top of the water and he read as a man standing in a puddle.
      // how much of him is under the water follows the depth under his feet: ankle at the edge, chest
      // out where it is deep, so the waterline is the ground's own waterline and not a fixed guess
      const dep = wet && window.ART_WATER_DEPTH ? window.ART_WATER_DEPTH(pos.x, pos.y) : 0;
      // A swimmer is not a man in a puddle. The cut used to top out at 45%, which kept his whole body
      // above the water and made him read as standing in it. It now climbs faster with depth, and while
      // he is actually stroking it goes further still, so what a player sees in the sea is a head, a
      // shoulder and the arm that is reaching, with the rest of him under the water.
      const rigStep = (function () { try { const st = window.CHARS && window.CHARS.stateOf(el); return st ? String(st.step) : ''; } catch (e) { return ''; } })();
      const stroking = /^swim/.test(rigStep);
      // the swim drawing is gone (Amr cancelled it), so what is in the water is the ordinary rig on its
      // feet: the cut is what stops him standing on the sea floor, and it has to scale with the depth or
      // his legs show through the surface. 45% at the deepest is the limit: past that he is a torso.
      const cut = Math.min(0.45, 0.12 + dep * 0.5);
      // the body the player sees is not always the old .spr: once the character system draws him, the
      // swimmer is on .chcv, and a clip on .spr alone left the whole body above the water. Cut whichever
      // of them is drawing him, and put both back when he is dry.
      const cutCss = wet ? 'inset(0 0 ' + Math.round(cut * 100) + '% 0)' : '';
      const drawn = [sp0, el.querySelector('.chcv')].filter(Boolean);
      for (const dn of drawn) { dn.style.clipPath = cutCss; }
      if (sp0) sp0.style.transform = '';
      let wake = el.querySelector('.wake');
      if (wet && !wake) {
        wake = document.createElement('span'); wake.className = 'wake';
        wake.style.cssText = 'position:absolute;left:50%;bottom:-4px;width:104px;height:38px;margin-left:-52px;border-radius:50%;pointer-events:none;z-index:-1;background:radial-gradient(ellipse at center,rgba(255,255,255,.62),rgba(255,255,255,.10) 55%,rgba(255,255,255,0) 72%)';
        el.append(wake);
      }
      if (wake) {
        wake.hidden = !wet;
        if (wet) {
          // a swimmer drags a long wake behind him, so the ring is stretched the way he is going and
          // pushed back past his feet; treading water only gets the small ring
          const k = 1 + 0.1 * Math.sin(performance.now() / 200);
          const sdir = (function () { try { const st = window.CHARS.stateOf(el); return st ? st.dir : 'down'; } catch (e) { return 'down'; } })();
          const sideways = sdir === 'left' || sdir === 'right';
          wake.style.width = stroking ? (sideways ? '168px' : '120px') : '104px';
          wake.style.height = stroking ? (sideways ? '46px' : '150px') : '38px';
          wake.style.marginLeft = stroking && sideways ? (sdir === 'left' ? '-34px' : '-134px') : '-52px';
          // the ring is his waterline, not his feet: once he is cut off at the chest the ripple has to
          // rise with the cut, or it reads as a ring floating below a man who is not in it
          wake.style.bottom = Math.round(cut * 92 - 8) + 'px';
          wake.style.transform = 'scale(' + k.toFixed(3) + ')';
        }
      }
    }
    // one contextual button, for the nearest thing only
    if (actBtn) {
      // resolved before the target loop, so the label and the press read the same person
      talkPick = pickTalk();
      let best = null, bd = 1e9;
      if (inCity()) { mergeSeats(); mergeSigns(); }
      for (const f of (itemTargets.length ? activeScene().targets().concat(itemTargets) : activeScene().targets())) {
        // a door out of the room wins over whatever furniture happens to sit beside the doorway
        // a shelf or a drawer he has walked up to beats the person standing beside it: otherwise the one
        // button offered «اتكلم» while he was facing the biscuit shelf, and the shop read as having one
        // unit you can open and three you cannot.
        const isBox = f.kind === 'drawer' || f.kind === 'cupboard' || f.kind === 'take';
        // a thing lying on the floor he is standing on gets the same arm as a drawer. It used to get none,
        // so a bottle put down beside a shop's door lost the button to «اطلع للمدينة» and the player lost
        // the thing he had just put there
        // a shelf answers the person standing in front of it, not the nearest corner of it: four boxes
        // along one wall sit 60px apart, so by plain distance the neighbour always won the button and the
        // drinks fridge the shopkeeper talks about could never be the thing the button named
        // the horizontal gap, measured from the near edge of a box and from the point of anything else:
        // a target with no width used to fall to ox = 0, which threw the sideways distance away and let a
        // chair or a person answer from the far end of the room as long as they shared the player's height
        // the platform answers with the train's own «اركب» when the train is standing there, not with
        // a station button that can do nothing while it is still coming in
        if (f.kind === 'station') continue;
        const fdx = Math.abs(pos.x - f.x);
        const ox = f.hw ? Math.max(0, fdx - f.hw) : fdx;
        let d = Math.hypot(ox, f.y - pos.y) - (f.kind === 'leave' || f.kind === 'door' ? 40 : isBox ? 30 : 0);
        // the box he already has open stays the button until he walks away from it
        if (f.kind === 'drawer' && cntOpenId && f.id === cntOpenId) d -= 40;
        // talking starts further out than touching: at 0.78 an 80px reach meant walking into someone's
        // chest before the button offered a conversation
        // a room is small and its furniture is along the walls: at the street's reach a player standing
        // in the middle of a shop had nothing to press. Inside a room the furniture answers from further
        // out, so walking in shows him the room has something in it.
        const inRoomNow = activeScene().kind === 'room';
        // only the things you open got a longer arm. The way out did not: giving every target the room's
        // reach put «اطلع للمدينة» live in the middle of the bakery floor, where it is the last thing a
        // thumb should find, and that is half of why the room read as empty.
        const lim = f.kind === 'talk' ? 132
          : (f.kind === 'leave' || f.kind === 'door') ? 95
          : (f.kind === 'drawer' || f.kind === 'cupboard') ? (inRoomNow ? 175 : 95)
          : f.kind === 'take' ? 110
          : (f.kind === 'water' || f.kind === 'look' || f.kind === 'print') ? (inRoomNow ? 140 : 70)
          : f.kind === 'toilet' ? (inRoomNow ? 140 : 70)
          : f.kind === 'kick' ? 78
          : 95;
        if (d >= lim || d >= bd) continue;
        // one talk target per frame: the person the picker is holding. Two talk entries in the list is
        // how the main button and «اتكلم» came to name two different people
        if (f.kind === 'talk' && (!talkPick || String(f.id) !== String(talkPick.id))) continue;
        if (f.kind === 'sit' && POSE.sit !== f.id && seatTaken(f)) continue;
        // an open drawer offers to close itself, so the button and the panel agree about what is open
        bd = d; best = (f.kind === 'drawer' && cntOpenId && f.id === cntOpenId) ? Object.assign({}, f, { label: 'اقفل', closing: 1 })
          // in a shop the same press is a purchase, and the button has to say so before he taps it
          : (f.kind === 'drawer' && shopHere()) ? Object.assign({}, f, { label: 'اشتري' }) : f;
      }
      // a person with something for you is offered like anything else in the world
      if (sceneHas('quests')) for (const q of QUESTS) {
        if (QS[q.id]) continue;
        const pel = document.querySelector('[data-staff="' + q.from + '"]');
        const pp = pel && readXY(pel);
        if (!pp) continue;
        const dq = Math.hypot(pp.x - pos.x, pp.y - pos.y);
        // he has something for you: that offer takes the button, not «اتكلم» to the same face
        const sameFace = best && best.kind === 'talk' && String(best.id).indexOf(q.from) >= 0;
        if (dq < 92 && (dq < bd || sameFace)) { bd = dq; best = { id: 'quest:' + q.from, kind: 'quest', from: q.from, label: 'مهمة' }; }
      }
      // فؤاد stands by the shop door with an errand, and he is the one who takes the bread back
      if (inCity() && !sqAllDone()) {
        const g = pedEl(SQ.giver); const gp = g && readXY(g);
        if (gp) {
          const dg = Math.hypot(gp.x - pos.x, gp.y - pos.y);
          // standing in front of him must offer the errand, even when his own «اتكلم» measures the same
          // distance: that tie was leaving a clean player with nothing but street chatter
          const sameFace = best && best.kind === 'talk' && String(best.id).indexOf(SQ.giver) >= 0;
          // a walker who drifts up to him must not take the button: the man you are doing the errand
          // for beats any passer-by who happens to be nearer, or the hand-in silently goes to a
          // stranger and the player presses again and again at the face that is holding his bread
          const beatsWalker = best && best.kind === 'talk';
          // the errand answers from as far as his own «اتكلم» does. At 92 the button vanished a step
          // before the talk button appeared, so a player standing in front of فؤاد saw only «اتكلم»
          if (dg < 132 && (dg < bd || sameFace || beatsWalker)) { bd = Math.min(bd, dg); best = { id: 'sq', kind: 'squest', label: 'مهمة' }; }
        }
      }
      if (sceneHas('doors')) for (const d of (window.ART_DOORS || [])) {
        const dd = Math.hypot(d.x - pos.x, d.y - pos.y);
        // a door answers from its own doorstep, and it says whose door it is
        if (dd < (d.r || 95) && dd < bd) { bd = dd; best = { id: d.id, kind: 'enter', label: 'ادخل', name: d.name }; }
      }
      // a car to drive, or the way out of the one he is already in
      if (window.Vehicles) {
        const vn = Vehicles.near(pos.x, pos.y);
        // inside one, «انزل» is the only thing the button can mean. On foot a car he is standing at beats
        // everything: a walker passing behind him was taking the button off the car he had walked up to,
        // and a car you cannot get into because someone strolled past is a car you cannot get into
        // on the train the button is the way off it, or nothing: the platform's own targets are all
        // still in reach of the door, and none of them can be pressed from inside a moving carriage
        if (Vehicles.riding()) best = vn ? { id: 'train', kind: 'vehicle', label: vn.label } : null;
        else if (vn && (vn.action === 'out' || vn.d < 48 || vn.d < bd)) best = { id: vn.id, kind: 'vehicle', label: vn.label };
      }
      if (POSE.sit) best = { id: POSE.sit, kind: 'stand', label: 'قوم' };
      // the button names the machine he is standing at, and a machine mid-cycle says so. Three identical
      // «اغسل» buttons on three machines is the shop's three shelves again: he presses one and the clothes
      // come out of whichever the maths picked
      if (best && best.kind === 'wash') {
        const run = (WASHING[best.id] || 0) > Date.now();
        best = Object.assign({}, best, { label: run ? (best.name + ' شغالة') : ('اغسل في ' + best.name) });
      }
      nearest = best;
      // whoever is in reach is offered beside the furniture, never behind it: the till and the shopkeeper
      // are both at the counter, and a player buying something must be able to talk to the seller
      talkNear = talkPick;
      if (talkNear && best && best.kind === 'talk' && best.id === talkNear.id) talkNear = null;
      // the one-slot problem the other way round: a person standing on a shop's frontage holds the main
      // button, so the door behind him is never offered and the shop looks like paint. If the main button
      // is a person, the door within reach gets the second slot.
      doorNear = null;
      if (best && best.kind === 'talk' && sceneHas('doors')) {
        let dd0 = 1e9;
        for (const d of (window.ART_DOORS || [])) {
          const dd = Math.hypot(d.x - pos.x, d.y - pos.y);
          if (dd < (d.r || 95) && dd < dd0) { dd0 = dd; doorNear = d; }
        }
      }
      if (actBtn2) {
        if (doorNear && doorNear.name) {
          const lbl = 'ادخل ' + doorNear.name;
          // the label names the door it will actually open, so it has to be redrawn when the door changes
          // and not only when the button changes kind: walking from the pharmacy to the bakery used to
          // leave the pharmacy's neighbour's name on the button
          if (actBtn2.hidden || actBtn2.dataset.want !== 'door' || actBtn2.dataset.door !== String(doorNear.id)) {
            actBtn2.hidden = false; actBtn2.dataset.want = 'door'; actBtn2.dataset.door = String(doorNear.id);
            actBtn2.innerHTML = '<span class="racti">' + (ACT_ICON['ادخل'] || ICON_DRAWER) + '</span><span>' + lbl + '</span>';
          }
        } else if (talkNear) {
          const nm = talkNear.name ? String(talkNear.name) : '';
          const lbl = nm ? 'اتكلم مع ' + nm : 'اتكلم';
          if (actBtn2.hidden || actBtn2.dataset.want !== 'اتكلم' || actBtn2.dataset.talk !== String(talkNear.id)) {
            actBtn2.hidden = false; actBtn2.dataset.want = 'اتكلم'; actBtn2.dataset.talk = String(talkNear.id);
            actBtn2.innerHTML = '<span class="racti">' + (ACT_ICON['اتكلم'] || ICON_DRAWER) + '</span><span>' + esc(lbl) + '</span>';
          }
        } else { actBtn2.dataset.talk = ''; if (!actBtn2.hidden) actBtn2.hidden = true; }
      }
      if (exitBtn) exitBtn.hidden = activeScene().kind !== 'room';
      let want = best ? (best.kind === 'stand' ? 'قوم' : best.label) : '';      let iconKey = want;
      // the label the player reads and the word the press means are two different things: «ادخل سوق
      // النور» and «اتكلم مع هانم» are labels, while the press itself is still «ادخل» and «اتكلم»
      let label = want;
      if (best && best.kind === 'enter' && best.name) { label = 'ادخل ' + best.name; want = label; iconKey = 'ادخل'; }
      // a press on a person names him: whoever the button names is the one the press answers
      if (best && best.kind === 'talk' && best.name) { label = 'اتكلم مع ' + best.name; iconKey = 'اتكلم'; want = 'اتكلم'; }
      if (label) {
        if (actBtn.hidden || actBtn.dataset.want !== want || actBtn.dataset.label !== label) {
          actBtn.hidden = false; actBtn.dataset.want = want; actBtn.dataset.label = label;
          actBtn.innerHTML = '<span class="racti">' + (ACT_ICON[iconKey] || ICON_DRAWER) + '</span><span>' + esc(label) + '</span>';
        }
      }
      else if (!actBtn.hidden) actBtn.hidden = true;
    }
    if (POSE.prop && performance.now() > POSE.propUntil) POSE.prop = null;
    edgeTick(el);

    // glide everyone else: advance by real elapsed time, keep walking briefly on the last heading
    for (const [id, r] of RT.remote) {
      const rel = els.get(id); if (!rel) continue;
      const nowG = performance.now();
      const age = Math.min((nowG - r.t) / 1000, 0.2);
      const gx = r.tx + (r.vx || 0) * age, gy = r.ty + (r.vy || 0) * age;
      const k = 1 - Math.exp(-dt * 14);
      r.x += (gx - r.x) * k; r.y += (gy - r.y) * k;
      if (Math.abs(gx - r.x) < 0.3 && Math.abs(gy - r.y) < 0.3) { r.x = gx; r.y = gy; }
      place(rel, r.x, r.y);
    }

    const [w, h] = view$();
    const tx = w / 2 - pos.x * cam.k, ty = h / 2 - (pos.y - 60) * cam.k;
    if (Math.abs(tx - cam.x) > 0.4 || Math.abs(ty - cam.y) > 0.4) {
      cam.x += (tx - cam.x) * 0.16; cam.y += (ty - cam.y) * 0.16;
      // this loop owns the camera, so the room fit has to run here or it never sticks
      const scn0 = activeScene();
      if (scn0 && scn0.kind === 'room') fitRoomCam(scn0); else applyCam();
    }
  }

  async function poll() {
    if (!me) return;
    try {
      const r = await fetch('/api/room/state?id=' + encodeURIComponent(me.id));
      const d = await r.json();
      // a tab left open across a deploy runs old code and always looks choppy: pull it forward once
      if (d.v && d.v !== BUILD) {
        const last = +(sessionStorage.getItem('room-build-reload') || 0);
        if (Date.now() - last > 60000) { saveResume(); sessionStorage.setItem('room-build-reload', String(Date.now())); location.reload(); }
        return;
      }
      const seen = new Set();
      // a room has its own coordinates, so street players are not placed while we are inside one
      if (!inCity()) return;
      for (const p of d.players || []) {
        seen.add(p.id);
        // the server lists me among the players; drawing that copy puts a second me on the pavement,
        // half a step behind, with a second nameplate over my head. A reload or a second join replaces
        // my row under a new id, so the row carrying my name is me even when the id has moved.
        if (me && p.id === me.id) continue;
        if (me && p.name && String(p.name).toLowerCase() === String(me.name).toLowerCase()) {
          const mineEl = els.get('me');
          if (mineEl) { mineEl.dataset.rid = p.id; place(mineEl, pos.x, pos.y); }
          me.id = p.id; RT.remote.delete(p.id);
          const ghost = els.get(p.id); if (ghost) { ghost.remove(); els.delete(p.id); }
          continue;
        }
        let el = els.get(p.id);
        if (!el) { el = actorEl(p, false); els.set(p.id, el); place(el, p.x, p.y); }
        const rt = RT.remote.get(p.id);
        if (!rt || performance.now() - rt.t > 2000) { RT.remote.set(p.id, { x: p.x, y: p.y, px: p.x, py: p.y, tx: p.x, ty: p.y, t: performance.now(), vx: 0, vy: 0, s: -1, seen: 0 }); place(el, p.x, p.y); }
        bubble(el, p.text);
        if (p.text && lastText.get(p.id) !== p.text) { lastText.set(p.id, p.text); logLine(p.name, p.text); }
        const nmEl = el.querySelector('.nmx'), tgEl = el.querySelector('.tag');
        if (nmEl) nmEl.textContent = p.name;
        if (tgEl) tgEl.textContent = p.job || '';
      }
      for (const [id, el] of [...els]) if (id !== 'me' && (!seen.has(id) || id === (me && me.id))) { el.remove(); els.delete(id); RT.remote.delete(id); }
      cleanHeader(seen.size + 1);
      pollN++;
      if (pollN % 4 === 0) { const panel = document.querySelector('.rppl'); if (panel && !panel.hidden) paintPeople(panel); }
    } catch {}
  }

  // two of the five get a line from the model; the rest stay on script so the room reads right
  // with the model switched off. One failure and that character is on script for the rest of the visit.
  const AI_STAFF = new Set(['sf-guard', 'sf-eat1']);
  const aiState = new Map(), aiLast = new Map();
  const AI_SID = (() => {
    let v = sessionStorage.getItem('room-ai-sid');
    if (!v) { v = Math.random().toString(36).slice(2, 12); sessionStorage.setItem('room-ai-sid', v); }
    return v;
  })();
  const AI_SOFT = new Set(['gap', 'ceiling', 'visitor', 'resting', 'session']);
  // the model does not get to invent the world: before every line it is handed the facts the game
  // itself knows (the buildings, the room it is standing in, what is in that room, the live quests,
  // what the player is carrying) and told that anything not on that list is something it does not know.
  // The doorman invented opening hours that do not exist, and the playtester believed them.
  const FURN_AR = { counter: 'كاشير', shelf: 'رف', fridge: 'تلاجة', crate: 'كرتونة', table: 'ترابيزة', desk: 'مكتب', bed: 'سرير', oven: 'فرن', machine: 'ماكينة', board: 'لوحة' };
  // the office is painted on the street plan, so as far as the scene knows a guard at his desk is out in
  // the street. The plan carries its own room names; a person standing in a named room reports that name.
  function streetPlaceAt(x, y) {
    const W = (typeof WORLD !== 'undefined' && WORLD) ? WORLD : null;
    const L = (typeof LABELS !== 'undefined' && Array.isArray(LABELS)) ? LABELS : [];
    if (!W || !L.length) return null;
    if (x < 0 || y < 0 || x > W.W || y > W.H) return null; // outside the office plan: the street
    let best = null, bd = 1e9;
    for (const row of L) {
      const d = Math.hypot(row[1] - x, row[2] - y);
      if (d < bd) { bd = d; best = row[0]; }
    }
    return bd <= 320 ? best : null;
  }
  function aiPlaceName() {
    const sc = activeScene();
    if (sc.kind === 'city') {
      const at = pos ? streetPlaceAt(pos.x, pos.y) : null;
      return at || 'الشارع';
    }
    const b = BUILDINGS[sc.bid], rm = b && b.rooms[sc.rid];
    return (b ? b.name : '') + (rm ? ' - ' + rm.name : '');
  }
  function aiFacts(sp) {
    const sc = activeScene();
    const b = sc.bid ? BUILDINGS[sc.bid] : null;
    const rm = b && sc.rid ? b.rooms[sc.rid] : null;
    const out = { buildings: [], where: 'الشارع بره المباني', here: [], quests: [], bag: [] };
    for (const id of Object.keys(BUILDINGS)) {
      const bb = BUILDINGS[id];
      out.buildings.push(bb.name + ': ' + Object.keys(bb.rooms).map((k) => bb.rooms[k].name).join('، '));
    }
    if (b) out.where = b.name + ' - ' + (rm ? rm.name : '');
    // a person inside the office's own plan is in a room that has a name, not «الشارع بره المباني»
    if (!b && sp) { const at = streetPlaceAt(sp.x, sp.y); if (at) out.where = at; }
    if (sc.kind === 'city') {
      // Who is actually standing on this street, by name and job, the way the shelves are listed. Three
      // characters in a row told a player the street was empty while five people were on it, and «there is
      // nobody here» is the one line that makes a player put the phone down. A model that is given the
      // people cannot say that: it is not a mood, it is a list of names.
      const seen = new Set();
      const near = [];
      const names = [];
      // on screen, not somewhere in the city: at 0.78 the glass is about 1080 by 500 world pixels, so
      // anything further than half of that is a person the player cannot see and would be told is beside him
      const onScreen = (x, y) => Math.abs(x - pos.x) < 560 && Math.abs(y - pos.y) < 330;
      for (const p of PEDS) {
        if (!p.name || seen.has(p.name)) continue;
        if (!onScreen(p.x, p.y)) continue;
        seen.add(p.name);
        names.push(p.name);
        near.push(p.name + (p.job ? ' - ' + p.job : ''));
      }
      for (const el of document.querySelectorAll('.wlk.amb[data-staff]')) {
        const nm = (el.querySelector('.nmx') || {}).textContent || '';
        const tg = (el.querySelector('.tag') || {}).textContent || '';
        if (!nm || seen.has(nm)) continue;
        const q = readXY(el);
        if (q && !onScreen(q.x, q.y)) continue;
        seen.add(nm);
        names.push(nm);
        near.push(nm + (tg ? ' - ' + tg : ''));
      }
      out.here = near.length ? near : ['مفيش حد قريب منك دلوقتي'];
      out.people = names;
    }
    if (rm) {
      // only what a player can actually open: a piece of furniture with no id and no box is a picture,
      // and a picture that the model names is a promise the world does not keep. The model started
      // naming shelves that answer «بص» and do nothing, which is the doorman's lie made specific.
      // the rule is the shelf, not the shop: a person may name the things on the piece of furniture he is
      // standing beside, and nothing else. The room-wide list let عمرو at the counter name a charger that
      // sits on the repair bench across the room, which is still a thing the player cannot see beside him.
      const spx = (sp && isFinite(sp.x)) ? sp.x : null, spy = (sp && isFinite(sp.y)) ? sp.y : null;
      // Every surface keeps its own list. One flat list of the room's things is what let كريم stand a
      // water bottle on a bare table, د. ماجدة put the cash drawer's فكة and ورقة on the table beside her,
      // and الحاج عبده sell biscuits a shop does not stock: the items were all real, the surface was not.
      // A surface with nothing on it is handed over as empty, so a character has nothing to say about it.
      const surfaces = [];
      for (const f of (rm.furn || [])) {
        const lbl = f.label2 || FURN_AR[f.kind];
        if (!lbl) continue;
        const close = spx === null || Math.hypot(f.x + f.w / 2 - spx, f.y + f.h / 2 - spy) < 140;
        if (!close) continue;
        const its = (f.items || []).filter((x) => x);
        if (f.id && f.box) out.here.push(lbl + (its.length ? ' (فيه: ' + its.join('، ') + ')' : ''));
        surfaces.push(lbl + (its.length ? ': ' + its.join('، ') : ': فاضي، مفيش حاجة عليه'));
      }
      out.beside = surfaces;
      for (const p of (rm.people || [])) out.here.push(p.name + ' - ' + p.job);
      // a shelf is the whole world of things in this room. عمرو told a player his shelf was full of chargers
      // and headphones while the only shelf in the building held كفر، شاشة، كفر: the empty street again, one
      // fact list later. The exact contents go to the model as a closed list, and the prompt forbids anything
      // outside it - the same way the street hands over the people who are actually on the screen.
      const things = [];
      for (const f of (rm.furn || [])) for (const it of (f.items || [])) if (!things.includes(it)) things.push(it);
      out.items = things;
      out.people = (rm.people || []).map((p) => p.name);
    }
    const step = sqStage();
    if (step) out.quests.push(step.title + ' — ' + step.hint);
    out.bag = Object.keys(INV).filter((k) => INV[k] > 0).map((k) => k + ' ×' + INV[k]);
    return out;
  }
  function aiSay(el, id) {
    if (!AI_STAFF.has(id) || aiState.get(id) === 'dead') return;
    const now = Date.now();
    if (now - (aiLast.get(id) || 0) < 30000) return;
    aiLast.set(id, now);
    const nm = el.querySelector('.nmx'), tg = el.querySelector('.tag');
    const PLACE_AR = { gd: 'الاستقبال', smoke: 'مكان التدخين', aq0: 'الكافيتريا', aq1: 'الكافيتريا', aq2: 'الكافيتريا', ca: 'الكافيتريا', wc: 'دورة المياه' };
    const place = PLACE_AR[el.dataset.stop] || 'المكتب';
    const body = { staff: id, sid: AI_SID, name: nm ? nm.textContent : '', job: tg ? tg.textContent : '', to: (me && me.name) || '', place: place, facts: aiFacts() };
    fetch('/api/room/ai-line', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => r.json())
      .then((d) => {
        if (d && d.line) { aiState.set(id, 'ok'); bubble(el, d.line, 6000); return; }
        // the model has a cost guard (one line every few seconds, a few lines per visit, a daily cap).
        // A guard is invisible from the player's side: the sixth line of a visit is not silence, it is
        // this person saying something in their own voice from the script they always had.
        aiState.set(id, 'script');
        const pool = LINES[id] || [];
        if (pool.length) bubble(el, pool[Math.floor(Math.random() * pool.length)], 5000);
      })
      .catch(() => {
        aiState.set(id, 'script');
        const pool = LINES[id] || [];
        if (pool.length) bubble(el, pool[Math.floor(Math.random() * pool.length)], 5000);
      });
  }
  function greetTick() {
    const meEl = els.get('me'); if (!meEl) return;
    const p = readXY(meEl); if (!p) return;
    for (const el of document.querySelectorAll('.wlk.amb[data-staff]')) {
      const q = readXY(el); if (!q) continue;
      const id = el.dataset.staff;
      if (Math.hypot(p.x - q.x, p.y - q.y) < 150) {
        const now = Date.now();
        if (now - (lastGreet.get(id) || 0) > 18000) {
          lastGreet.set(id, now);
          faceToward(el, p);
          if (now > (bubbleHold.get(id) || 0)) bubble(el, nextLine(id), 5000);
          aiSay(el, id);
        }
      }
    }
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('.wlk.amb[data-staff]');
    if (!el) return;
    if (offerQuest(el.dataset.staff)) return;
    // a press on a person is answered by the layer that owns him; only one it was never handed falls back
    if (window.NPC && NPC.interact(el.dataset.staff, 'click')) return;
    const meEl = els.get('me');
    if (meEl) faceToward(el, readXY(meEl));
    bubble(el, nextLine(el.dataset.staff), 6000);
  });

  // landscape-first: rotate prompt in portrait, real fullscreen on the first tap
  function orientationBits() {
    if (document.querySelector('.rrot')) return;
    const o = document.createElement('div');
    o.className = 'rrot';
    o.innerHTML = `<div class="rrcard"><h2>لف الموبايل</h2><p>المكتب مصمم بالعرض. لف التليفون عشان تشوف المكان كله.</p><button id="rskip">أكمل بالطول</button></div>`;
    document.body.append(o);
    o.querySelector('#rskip').onclick = () => { sessionStorage.setItem('room-portrait-ok', '1'); o.remove(); };
    if (sessionStorage.getItem('room-portrait-ok')) o.remove();
    const once = () => {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      removeEventListener('pointerdown', once);
    };
    addEventListener('pointerdown', once, { once: true });
  }

  // make the room fill the screen: header keeps its own height, the map takes the rest
  function fitLayout() {
    const top = document.querySelector('.top'), map = document.querySelector('.map'), wrap = document.querySelector('.wrap');
    if (!top || !map || !wrap) return;
    Object.assign(wrap.style, { padding: '0', margin: '0', height: '100dvh', maxHeight: '100dvh', display: 'block', background: '#2b2116' });
    Object.assign(map.style, { margin: '0', borderRadius: '0', minHeight: '0' });
    // the header is no longer a bar: the room name sits over the game, so the office reaches the top edge
    Object.assign(top.style, {
      position: 'fixed', top: '0', left: '0', right: '0', height: 'auto', minHeight: '0', maxHeight: '34px',
      background: 'transparent', border: '0', boxShadow: 'none', padding: '4px 10px', zIndex: '8400',
      pointerEvents: 'none', overflow: 'hidden', display: 'block',
    });
    // never zero the map out while the composer is open: a height of auto collapses the world to nothing
    map.style.height = Math.max(180, window.innerHeight) + 'px';
  }

  function boot() {
    if (!document.querySelector('.office-page')) return;
    cleanHeader(document.querySelectorAll('.wlk.amb.room').length);
    fitLayout();
    if (joined) return;
    const q = new URLSearchParams(location.search);
    if (q.get('rname') && !sessionStorage.getItem('room-id')) {
      fetch('/api/room/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: q.get('rname'), job: q.get('rjob') || JOBS[1], x: SPAWN.x, y: SPAWN.y }) })
        .then((r) => r.json()).then((d) => { if (d.ok) { sessionStorage.setItem('room-id', d.id); sessionStorage.setItem('room-name', q.get('rname')); sessionStorage.setItem('room-job', q.get('rjob') || JOBS[1]); boot(); } });
      return;
    }
    const id = sessionStorage.getItem('room-id');
    if (id) {
      // a stale id (tab was closed long enough for the room to drop it) must not become a ghost
      fetch('/api/room/ping', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) })
        .then((r) => r.json())
        .then((d) => {
          if (d && d.ok) begin(id, sessionStorage.getItem('room-name') || 'زائر', sessionStorage.getItem('room-job') || JOBS[1]);
          else { sessionStorage.removeItem('room-id'); if (!document.querySelector('.rjoin')) joinModal(); }
        })
        .catch(() => begin(id, sessionStorage.getItem('room-name') || 'زائر', sessionStorage.getItem('room-job') || JOBS[1]));
      return;
    }
    else if (!document.querySelector('.rjoin')) joinModal();
  }
  // small read-only hook so the room can be inspected while testing
  // ---- the module boundary ----------------------------------------------------------------------
  // The animation layer (public/actors.js, actors.css) and the object layer (public/props.js, props.css)
  // live in their own files and are somebody else's to change. This is the only place the city hands
  // them anything, and it is frozen: a change here has to be told to Main first, because another
  // builder works on the other side of it.
  if (window.Actors) window.Actors.use({
    make: (p) => actorEl(p, false),
    pose: (el, name, opts) => applyPose(el, name, opts),
  });
  if (window.Props) window.Props.use({
    // what is inside a container right now: the drawer, the shelf, the fridge
    contents: (id, kind) => boxOf(id, kind || 'desk').slice(),
    // the state that has to survive a reload: what he carries, and what every container holds
    snapshot: () => ({ inv: Object.assign({}, INV), boxes: JSON.parse(JSON.stringify(BOXES)) }),
    restore: (st) => {
      if (!st) return null;
      for (const k of Object.keys(INV)) delete INV[k];
      Object.assign(INV, st.inv || {});
      for (const k of Object.keys(BOXES)) delete BOXES[k];
      Object.assign(BOXES, st.boxes || {});
      saveInv(); drawBag(); paintItems();
      return true;
    },
  });
  // ---- wiring: the city's own calls now go to the two modules -----------------------------------
  // Everything above hands the modules the city's data. Everything here points the city's own calls at
  // them: the rig makes the actors, the object layer opens the containers. The city's code is untouched.
  const furnRect = (id) => {
    const scan = (arr) => { for (const f of (arr || [])) if (f && f.id === id) return f; return null; };
    const sc = activeScene();
    if (!sc) return null;
    if (sc.kind === 'city') return scan(FURN);
    for (const b of Object.keys(BUILDINGS)) {
      const rooms = (BUILDINGS[b] && BUILDINGS[b].rooms) || {};
      for (const r of Object.keys(rooms)) { const hit = scan(rooms[r].furn); if (hit) return hit; }
    }
    return null;
  };
  if (window.Props && window.Props.city) window.Props.city({
    contents: (id, kind) => boxOf(id, kind || 'desk').slice(),
    setContents: (id, list) => { BOXES[id] = (list || []).slice(); saveInv(); },
    furnRect: furnRect,
    // out of the shelf and into his hand: the bag, the line, and the drawn item in the fist
    give: (name) => {
      INV[name] = (INV[name] || 0) + 1;
      saveInv(); drawBag();
      const meEl = els.get('me');
      if (!meEl) return;
      bubble(meEl, 'خدت ' + name + '.', 3000);
      if (window.Actors && window.Actors.carry) window.Actors.carry(meEl, name);
    },
  });
  if (window.Actors && window.Actors.city) window.Actors.city({});
  // ---- the vehicle layer -------------------------------------------------------------------------
  // Cars and the ambulance belong to public/vehicles.js. It gets the stage, the walls, the people and the
  // player's own element, and it gives back where the player ends up while he is sitting in one.
  if (window.Vehicles) window.Vehicles.city({
    // a function, not the div: app.js builds the layers on its own boot, which can land after this file
    // runs, so the stage has to be asked for when a car is drawn and not once at hand-over
    layer: () => (typeof actorLayer !== 'undefined' && actorLayer) ? actorLayer : (document.querySelector('.layer.actors') || document.body),
    hits: (x, y) => hits(x, y),
    inCity: () => inCity(),
    bounds: () => bounds(),
    playerEl: () => els.get('me') || null,
    // where the people on the pavement stand this frame, so the street's own traffic can stop for them
    // instead of driving through them
    people: () => PEDS.map((q) => ({ x: q.x, y: q.y })),
    // the crossing's light, so a car driving the lane stops on red and goes on green
    light: () => ({ phase: lightPhase(), x: LIGHT.x, stopX: LIGHT.stopX }),
    // how dark it is, 0 in daylight and 1 in the middle of the night, so the traffic can thin out and
    // put its headlights on
    night: () => nightAmt(clockNowMin()),
    bubble: (text, ms) => { const e = els.get('me'); if (e) bubble(e, text, ms); },
    sfxAt: (name, x, y, o) => { if (window.Props && Props.sfxAt) Props.sfxAt(name, x, y, o); },
    // a car that reaches a walker shoves him clear and he flinches. Nobody is driven through: the push
    // keeps going until he is outside the car's own footprint, and he stands still a moment after it
    nudge: (x, y, r, vx, vy) => {
      const nowN = performance.now();
      for (const p of PEDS) {
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
        if (d > r) continue;
        const ux = dx / d, uy = dy / d;
        for (let step = 0; step < 10; step++) {
          const nx = p.x + ux * 6, ny = p.y + uy * 6;
          if (!pedFree(nx, ny)) break;
          p.x = nx; p.y = ny;
          if (!window.Vehicles.hit(p.x, p.y, 18)) break;
        }
        p.pause = Math.max(p.pause, 1.2);
        place(p.el, p.x, p.y);
        if (window.NPC && !(p.bumpedAt && nowN - p.bumpedAt < 900)) {
          p.bumpedAt = nowN;
          NPC.react('ped-' + p.name, 'bump');
        }
      }
    },
  });

  const cityActorEl = actorEl;
  actorEl = (p, isMe) => {
    const el = (window.Actors && window.Actors.make) ? window.Actors.make(p, isMe) : cityActorEl(p, isMe);
    // the city expects actorEl to have put the figure on the stage, not just to have built it
    const stage = (typeof actorLayer !== 'undefined' && actorLayer) ? actorLayer : document.body;
    if (el && el.parentNode !== stage) stage.append(el);
    return el;
  };
  const cityApplyPose = applyPose;
  applyPose = (el, kind, d) => {
    // the paper and the cup used to be an emoji pinned to the sprite; the rig draws what he holds
    if (kind === 'prop') { if (window.Actors && window.Actors.cityPose) window.Actors.cityPose(el, 'prop', d); return; }
    cityApplyPose(el, kind, d);
    if (window.Actors && window.Actors.cityPose) window.Actors.cityPose(el, kind, d);
  };
  // things lying on the ground are the object layer's: a drawn sprite standing on the point it was put
  // down at, and a «التقط» target beside it so a thing he put down is never lost
  paintItems = () => {
    for (const el of itemEls.values()) el.remove();
    itemEls = new Map(); itemTargets = [];
    const list = itemsOf(sceneKey());
    for (const it of list) {
      const el = (window.Props && window.Props.itemEl) ? window.Props.itemEl(it.name, it.x, it.y) : null;
      if (!el) continue;
      itemEls.set(it.id, el);
      itemTargets.push({ id: 'wi:' + it.id, kind: 'take', label: 'التقط', name: it.name, x: it.x, y: it.y });
    }
  };
  const cityCloseContainer = closeContainer;
  // the object layer draws the container now, so the city's own cntEl stays null and the act button had
  // no way to know a drawer was open: it said «افتح الرف» at a shelf that was already open
  closeContainer = () => { cityCloseContainer(); cntOpen = false; cntOpenId = null; if (window.Props && window.Props.closeContainer) window.Props.closeContainer(); };
  openContainer = (f) => {
    cityCloseContainer();
    // a box that has been empty long enough is full again by the time the player looks in it: the refill
    // has to happen before the panel reads its contents, or he sees the empty shelf he emptied last visit
    if (f) restock(f.id, f);
    cntOpen = !!f; cntOpenId = f ? f.id : null;
    if (window.Props && window.Props.openContainer) return window.Props.openContainer(f);
    return null;
  };

  // ---------- the shop counter ----------
  // Props draws the container panel for every drawer in the city, and it hands the stock over. A shop
  // that sells gets this panel instead: the same shelf, the same items, with a price on each and the
  // wallet at the top. It lives here so the object layer keeps drawing what it draws and the money sits
  // in one place. A building that is not in SELLING keeps the free panel it has today.
  let shopEl = null;
  const shopClose = () => { if (shopEl) { shopEl.remove(); shopEl = null; } };
  const chip = (text, bg, fg) => '<span style="float:left;font-size:12px;font-weight:700;color:' + fg + ';background:' + bg + ';border-radius:999px;padding:2px 8px;margin-inline-start:6px">' + esc(text) + '</span>';
  const openShop = (f) => {
    shopClose();
    const items = boxOf(f.id, f.kind2 || 'desk');
    const el = document.createElement('div');
    el.className = 'rcnt';
    el.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);width:min(92vw,340px);z-index:20000;background:#fbf6ea;border:2px solid #241c14;border-radius:14px;padding:12px;direction:rtl;box-shadow:0 10px 30px rgba(0,0,0,.25)';
    const paint = () => {
      el.innerHTML = '<h4 style="margin:0 0 8px;font-size:14px;font-weight:700">' + esc(f.label2 || 'الرف') + chip('معاك ' + walletN() + ' جنيه', '#e7efe6', '#3f6b58') + '</h4>';
      const grid = document.createElement('div');
      grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;max-height:42vh;overflow:auto';
      if (!items.length) { const p = document.createElement('p'); p.style.cssText = 'margin:4px 0;font-size:12px;color:#6b5a45'; p.textContent = 'الرف فضي.'; grid.append(p); }
      items.forEach((it, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ritem';
        b.style.cssText = 'position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;width:84px;padding:10px 6px 8px;background:#fff;border:1px solid #d8cdb6;border-radius:10px';
        b.innerHTML = itemTile(it, 0) + '<span style="position:absolute;top:4px;left:4px;font-size:10px;font-weight:700;color:#7a4a12;background:#f6e6c8;border-radius:999px;padding:1px 6px">' + priceOf(it) + ' ج</span>';
        b.onclick = () => {
          const pr = priceOf(it);
          const meEl = els.get('me');
          // the errand's bread is never something he can be priced out of: فؤاد sent him for it, and a
          // player standing at the counter with no money and an open errand is a dead end the game built
          const st = sqStage();
          if (st && st.need === it && (INV[it] || 0) === 0) {
            items.splice(i, 1); INV[it] = (INV[it] || 0) + 1; saveInv(); paint(); drawBag();
            buyQuietUntil = performance.now() + 3200;
            if (meEl && window.Actors && window.Actors.pickUp) window.Actors.pickUp(meEl, it, 260);
            if (meEl) bubble(meEl, 'خد ' + it + '، حسابه على فؤاد.', 3600);
            return;
          }
          // the shelf does not become free because he cannot pay. He is told the price and keeps his money
          if (walletN() < pr) { if (meEl) bubble(meEl, it + ' بـ' + pr + ' جنيه، ومعاك ' + walletN() + '. مش كفاية يا باشا.', 3600); return; }
          WALLET.n = walletN() - pr; saveWallet();
          items.splice(i, 1); INV[it] = (INV[it] || 0) + 1; saveInv(); paint(); drawBag();
          buyQuietUntil = performance.now() + 3200;
          if (meEl && window.Actors && window.Actors.pickUp) window.Actors.pickUp(meEl, it, 260);
          if (meEl) bubble(meEl, 'اشتريت ' + it + ' بـ' + pr + ' جنيه. فاضل معاك ' + walletN() + '.', 3600);
        };
        grid.append(b);
      });
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'rcntx';
      x.style.cssText = 'margin-top:10px;width:100%;padding:8px;font:inherit;font-weight:700;background:#241c14;color:#fbf6ea;border:0;border-radius:10px';
      x.textContent = 'اقفل'; x.onclick = () => { shopClose(); cntOpen = false; cntOpenId = null; };
      el.append(grid, x);
    };
    paint();
    document.body.append(el);
    shopEl = el;
    return el;
  };
  const baseCloseAll = closeContainer;
  closeContainer = () => { shopClose(); baseCloseAll(); };
  const baseOpenAny = openContainer;
  openContainer = (f) => {
    shopClose();
    if (shopHere() && f) return openShop(f);
    return baseOpenAny(f);
  };
  if (window.NPC) window.NPC.use({
    // who is standing where, for the character layer to reason about
    here: () => PEDS.map((q) => ({ id: 'ped-' + q.name, name: q.name, x: q.x, y: q.y })),
    // what the city already says when you talk to someone, as the floor the layer can improve on
    say: (id, line) => {
      if (performance.now() < buyQuietUntil) return true;   // a receipt is on screen: the shopkeeper waits
      const el = document.querySelector('[data-rid="' + id + '"]'); if (el && line) bubble(el, line, 5000); return !!el;
    },
    // what the layer may do to a person: a bubble, a turn, a place, a pose
    bubble: (el, text, ms) => { if (performance.now() < buyQuietUntil) return; bubble(el, text, ms); },
    faceToward: (el, p) => faceToward(el, p),
    readXY: (el) => readXY(el),
    place: (el, x, y) => place(el, x, y),
    // ---- the needs layer's map of the street, and the only way a body is moved by it ----------
    // A place that means something (an oven door, a kiosk, a bench, the middle of the market, and each
    // body's own corner), and a route that is this city's own path. The layer picks the destination;
    // the gliding stays here.
    spots: () => needSpotsNow(),
    route: (id, to) => routeTo(id, to),
    post: (id) => backToPost(id),
    pose: (el, kind, d) => applyPose(el, kind, d),
    // what it may know: the facts the model already gets, the walls, the player, the scene
    facts: (sp) => aiFacts(sp),
    walls: () => wallsAll(),
    // the office page has no walking player yet: the host says so instead of handing over the city's
    player: () => (window.__office && window.__office.mounted() ? window.__office.player() : pos),
    scene: () => (window.__office && window.__office.mounted() ? { kind: 'office', bid: 'office', rid: 'floor' } : activeScene()),
    // would answering talk here swallow an errand the player is carrying to this person?
    handInPending: (id) => {
      if (!inCity() || String(id).indexOf(SQ.giver) < 0) return false;
      const st = sqStage();
      return !!(st && (INV[st.need] || 0) > 0);
    },
    // who the player is, and what the city can vouch for about a person's errands: the acquaintance
    // ledger reads these and nothing else, so a host that cannot answer simply leaves the input out
    playerName: () => (me && me.name) || '',
    // a count, because the ledger climbs by one each time: the quest layer answers for the errands it
    // generates and the city answers for the hand-written chain, and a person neither knows gets zero
    questDone: (id) => {
      let n = 0;
      if (window.Quests && typeof Quests.questDone === 'function') { try { if (Quests.questDone(id)) n = 1; } catch (e) {} }
      const own = String(id).indexOf(SQ.giver) >= 0 ? SQ.steps.filter((st) => QS[st.id] === 'done').length : 0;
      return Math.max(n, own);
    },
    hasErrand: (id) => {
      if (window.Quests && typeof Quests.hasErrand === 'function') { try { if (Quests.hasErrand(id)) return true; } catch (e) {} }
      return !!(String(id).indexOf(SQ.giver) >= 0 && sqStage());
    },
    // the model seam: this slice answers from script, and the next one turns this on and the same say()
    // goes out through it, with the facts and the line to avoid
    modelCall: null,
    // patience and mood across a reload, in the tab storage the room already keeps
    // a new tab is a new session, and the ledger is meant to outlive it: someone he met an hour ago in
    // another tab still knows his name when he comes back
    persist: {
      get: () => localStorage.getItem('room-npc'),
      set: (v) => localStorage.setItem('room-npc', v),
    },
  });
  if (window.Quests) window.Quests.use({
    // the hand-written chain that exists today. `state` is the quest layer's own slot and it registers
    // its own; the city only offers the stage, which is a different thing and nobody else claims it
    stage: () => { const st = sqStage(); return st ? st.id : null; },
  });
  if (window.Quests && window.Quests.city) window.Quests.city({
    // the bag is this closure's own. A quest that hands a bottle over has to take it out of his hand,
    // so the layer gets the bag to write as well as to read, and both mouths to speak with
    bag: () => Object.assign({}, INV),
    setBag: (inv) => { for (const k of Object.keys(INV)) delete INV[k]; Object.assign(INV, inv || {}); saveInv(); drawBag(); },
    say: (id, text, ms) => { const el = document.querySelector('[data-rid="' + id + '"]'); if (el) { bubbleHold.set(id, Date.now() + (ms || 5200)); bubble(el, text, ms || 5200); } },
    bubbleMe: (text, ms) => { const el = els.get('me'); if (el) bubble(el, text, ms || 3200); },
  });
  // the collision world, so anything the object layer moves can ask instead of copying it
  window.WorldAPI = {
    solids: () => wallsAll(),
    at: (x, y) => hits(x, y),
  };

  window.__room = { build: BUILD, light: () => lightPhase(), night: () => nightAmt(clockNowMin()), clock: () => clockNowMin(), wallet: (n) => { if (typeof n === 'number') { WALLET.n = n; saveWallet(); } return walletN(); }, shop: () => shopHere(), price: (n) => priceOf(n), hit: (x, y) => hits(x, y), inner: () => roomInner(activeScene()), nwalls: () => sceneWalls().length, facts: () => aiFacts(), scene: () => { const sc = activeScene(); return { kind: sc.kind, bid: sc.bid || null, rid: sc.rid || null, depth: STACK.length, w: sc.w || null, h: sc.h || null }; }, tgt: () => activeScene().targets().map((f) => ({ id: f.id, kind: f.kind, x: Math.round(f.x), y: Math.round(f.y), label: f.label, to: f.to || null })), walls: () => wallsAll().length, wallList: () => wallsAll(), net: () => { const g = NET.gaps.slice(-400); const s = g.slice().sort((a, b) => a - b); const avg = g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0; return { n: NET.n, samples: g.length, avgMs: Math.round(avg), p95Ms: s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]) : 0, worstMs: s.length ? Math.round(s[s.length - 1]) : 0, ratePerSec: avg ? +(1000 / avg).toFixed(1) : 0, snaps: NET.lastSnap, remotes: RT.remote.size }; }, tp: (x, y) => { if (pos) { pos.x = x; pos.y = y; const e = els.get('me'); if (e) place(e, x, y); } }, step: (dx, dy) => { if (pos) stepTo(pos.x + dx, pos.y + dy); }, act: () => actBtn && actBtn.click(), rt: () => ({ ready: RT.ready, sent: RT.seq, remotes: [...RT.remote.entries()].map(([k, v]) => ({ id: k, age: Date.now() - v.t, tx: v.tx, ty: v.ty, x: v.x, y: v.y })) }), me: () => me, pos: () => pos, cam: () => ({ x: Math.round(cam.x), y: Math.round(cam.y), k: +cam.k.toFixed(3) }) };

  // desktop only: keys for the log and the composer. A phone keeps its buttons and gains nothing here.
  if (matchMedia('(pointer: fine)').matches && !('ontouchstart' in window)) {
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = (e.key || '').toLowerCase();
      if (k === 'l') { e.preventDefault(); UI.logToggle && UI.logToggle(); }
      else if (k === 't' || k === '/') { e.preventDefault(); UI.openComp && UI.openComp(); }
      else if (k === 'escape') { UI.closeComp && UI.closeComp(); UI.logShut && UI.logShut(); }
    });
  }

  orientationBits();
  addEventListener('resize', fitLayout);
  addEventListener('orientationchange', () => setTimeout(fitLayout, 200));
  new MutationObserver(boot).observe(document.getElementById('app'), { childList: true, subtree: false });
  addEventListener('load', boot);
  setInterval(boot, 1200);
})();
