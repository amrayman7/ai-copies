// npc.js — the people in the world, and what they do when you walk into them.
// The city hands this file one host object at boot (NPC.use) and then talks to it in five verbs:
// spawn, tick, interact, bodies, say. Everything about the world arrives through that host — where a
// body stands, what a bubble looks like, where the walls are, who the player is. This file owns the
// per-character state instead: patience, mood, who was noticed, what was said last.
// It never builds an element, never adds or removes a class, never reads the map. A host callback that
// is missing or throws costs a behaviour for one frame; it never costs the frame.
//
// The five behaviours this slice is built on:
//   solid      bodies() is the list the player collides with, so a person is not scenery
//   notice     a body turns to face the player who stops in front of it, and holds still while he does
//   make room  a body the player walks at slides aside instead of being walked through
//   react      walking into a body makes it flinch and costs it a little patience
//   impatient  a player who stands in the way long enough sees the patience run out, in the face and
//              then in the words, and the body gives way by itself
(function () {
  'use strict';

  // ---- the seam ----------------------------------------------------------------------------------
  const HOST = {};
  let USED = false;
  const CHAR = new Map();        // id -> character, in spawn order
  const ORDER = [];
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const hashOf = (s) => { let x = 7; for (const ch of String(s)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };

  // every call into the city goes through here: a callback the city did not pass, or one that throws,
  // returns undefined and the behaviour that needed it is skipped for this frame
  function call(name, ...args) {
    const f = HOST[name];
    if (typeof f !== 'function') return undefined;
    try { return f(...args); } catch (e) { return undefined; }
  }

  // ---- tunables ----------------------------------------------------------------------------------
  const NOTICE_IN = 96;      // how near the player has to be before a body turns to look at him
  const NOTICE_OUT = 138;    // ... and how far he walks away before that body stops noticing
  const MAKE_ROOM = 34;      // how near the player gets before a body starts sliding out of the way
  const PLAYER_R = 15;       // the player's radius, for the two places this file needs it on its own
  const PRESS_S = 0.20;      // this long in contact is walking into someone, not past them
  const BUMP_GAP = 1300;     // ms between two reactions to the same shoving
  const WAIT_MS = 3600;      // standing in someone's face this long is when it starts to show
  const PATIENCE_S = 11;     // ... and this much longer before the patience runs out and he gives way
  const PATIENCE_BACK = 2.4; // patience comes back this much faster than it drains
  const EASE = 7;            // how fast a body slides aside, per second
  const STOP_SPEED = 34;     // px/s: a player slower than this is standing, not walking
  const FLINCH_MS = 340;     // how long the flinch shows on the body
  const SAVE_EVERY = 4000;   // ms between two writes to the city's storage
  const MEET_GAP = 1500;     // ms: two presses inside this are one conversation, not two meetings
  const NEAR_SAY_GAP = 9000; // ms between two glad-of-company lines from a warm body
  const BEAT_MS = 1200;      // a press owns this long: no other mouth speaks on the same beat
  const KNOWS_AT = 8;        // meetings before a body admits he knows the player's name

  // ---- the words ---------------------------------------------------------------------------------
  // Short scripted reactions, in the voice the rest of the street talks in. Every list holds more than
  // one line so the avoid-the-last-line rule has somewhere to go: a body that repeats itself reads as
  // a body that was never listening.
  const SAY = {
    notice: ['أهلاً.', 'محتاج حاجة؟', 'أيوه؟', 'تفضل.', 'خير يا باشا؟'],
    warm: ['نورت يا باشا.', 'أنا مبسوط إنك هنا.', 'اقعد شوية، أنا فاضي.', 'خيرك سابق.'],
    nod: ['أهلاً تاني.', 'رجعت؟ أهلاً.', 'عامل إيه.'],
    ask: ['محتاج منك حاجة تانية لو فاضي.', 'عندي طلب صغير لو تحب.'],
    talk: ['أنا سامعك.', 'قول اللي في دماغك.', 'أنا مش مستعجل، خد وقتك.', 'اتفضل، أنا واقف.'],
    click: ['أيوه؟', 'نعم؟', 'قول.', 'أنا هنا.'],
    bump: ['خد بالك.', 'أنا واقف هنا.', 'شوية شوية يا باشا.', 'معلش، الطريق ضيق.'],
    wait: ['ممكن أعدي؟', 'أنا واقف هنا من شوية.', 'لو خلصت حاجة قولي.'],
    cross: ['طيب أنا ماشي، سلام.', 'أنا مش هستنى أكتر.', 'خلاص، هروح من هنا.'],
    ignored: ['ماشي.', 'زي ما تحب.'],
    doorway: ['أنا واقف على الباب، لو سمحت.', 'ممكن أخرج؟ أنا مستعجل.'],
    // the four need lines. They are moods, not conversations: a hungry man mutters them to nobody, so
    // they never go through say() and never spend a model call (see needsTick).
    hungry: ['جعان والله، هعدي على المخبز.', 'ريحة العيش وصلت لحد هنا.'],
    thirsty: ['عايز حاجة أشربها.', 'الحر ده، محتاج مية.'],
    tired: ['أنا خلاص، رجليّا بتوجعني.', 'محتاج أقعد شوية.'],
    lonely: ['مفيش حد هنا النهاردة.', 'الشارع فاضي كده ليه؟'],
    counter: ['أنا ورا الكاشير، مش هقدر أتحرك.', 'لو خلصت طلبك قولي.'],
  };
  const pick = (list) => (list && list.length ? list[Math.floor(Math.random() * list.length)] : '');

  // ---- the ladder ---------------------------------------------------------------------------------
  // A rung is an ordered sequence, not a pool. The first press of a meeting count gets the first line
  // of that rung, the second the second, and a rung only wraps once its lines are spent. A line this
  // body already said to this player is skipped while the rung still has one he has not heard, so the
  // same sentence does not come back inside one conversation. A stranger's first line is a greeting:
  // the notice rung has no warm line and no "take your time" line in it, and it never falls back to
  // the talk pool, which is what used to put «أنا مش مستعجل» in a first meeting.
  const LADDER = {
    notice: ['أهلاً.', 'محتاج حاجة؟', 'أيوه؟', 'تفضل.', 'خير يا باشا؟'],
    nod: ['أهلاً تاني.', 'عامل إيه؟', 'إيه الأخبار؟', 'نورت تاني.', 'رجعت؟ أهلاً.'],
    known: [
      (n) => 'نورت يا ' + n + '.',
      (n) => 'يا ' + n + '، عامل إيه.',
      (n) => 'أهلاً يا ' + n + '، جبت العيش؟',
    ],
    ask: ['محتاج منك حاجة تانية لو فاضي.', 'عندي طلب صغير لو تحب.'],
  };
  // A face you know says something about where he is standing, not the same pavement line wherever he is:
  // «جبت العيش؟» in a pharmacy is a line from a body that has not noticed the shelves. The known rung
  // leads with the place he is in and the name lines answer after it, so familiarity lands somewhere.
  const PLACE_KNOWN = {
    'saydalia': ['الرف اللي ورايا فيه اللي بيسأل عليه الناس، قولي وأنا أدور.', 'لو الدوا ناقص قولي، أطلبه وأنا هنا.',
      'الطابور الصبح طويل، لو روشتة جديدة هاتها وأنا أجهزها.', 'التلاجة اللي جنبك فيها اللي بيحتاج تثليج، خده منها.'],
    'shop-noor': ['الرف التاني فيه اللي بيخلص بسرعة، خده قبل ما يخلص.', 'أنا فاتح من الصبح، لو ناقص حاجة قولي.',
      'شوالات الرز والسكر ورا، قولي عايز كام وأنا أطلعلك.', 'العربية بتيجي تحمل بعد العصر، لو حاجة ناقصة بتيجي معاها.'],
    'kiosk-sayed': ['الكشك ده بيقف هنا من سنين، عارفه حاجة حاجة.', 'اللي بيطلب حاجة الصبح بيلاقيها عندي.',
      'الجرايد بتوصل بدري، لو بتحب واحدة معينة قولي أخليها.', 'الشباك صغير بس كل حاجة بتلاقيها فيه.'],
    'makhbaz': ['العيش سخن دلوقتي، خده وأنت خارج.', 'الفرن ولع من بدري، ريحة العيش في الشارع كله.',
      'العجين بيقوم قبل الفجر، والسخن بيخلص أول ما يطلع.', 'الصينية اللي على الرف لسه طالعة، استنى دقيقة.'],
    'qahwa': ['اقعد على الطرابيزة اللي جنب الشباك، أحسن قعدة.', 'الشاي هنا على النار طول اليوم، قولي لو عايز كباية.',
      'الطرابيزة اللي ورا هادية، لو عايز تقعد لوحدك.', 'القهوة عندنا على الرملة، طعمها غير أي حتة تانية.'],
    'maktaba': ['الرف اللي فوق فيه الكتب القديمة، لو بتدور على حاجة قولي.', 'الورق والقلم عندي، خد اللي محتاجه.',
      'الموسم بيبدأ أول الدراسة، والكشاكيل بتخلص بسرعة.', 'الكتب المدرسية وصلت، لو ناقص كتاب قولي.'],
    'hospital': ['الطبيب اللي في الأوضة الجوه مشغول دلوقتي، استنى شوية.', 'لو حد تعبان قولي بسرعة، أنا هنا.',
      'الطابور على الشباك، والملف لازم يكون معاك.', 'التمريض بيعدي كل شوية، لو محتاج حاجة نده.'],
    'university': ['المحاضرة بعد شوية، لو جاي تسأل عن قاعة قولي.', 'أنا في الكلية دي من الصبح، عارف الطرق كلها.',
      'المدرج الكبير على الناحية التانية، والصوت بيوصل لآخره.', 'الامتحان الأسبوع الجاي، والمكتبة مليانة.'],
    'police': ['لو حصل حاجة في الشارع قولي، أنا واقف هنا.', 'القسم ده مفتوح، خد راحتك.',
      'المكتب اللي جنب الباب هو اللي بيكتب المحضر، قولي وأنا أوديك.', 'الأوراق بتحتاج وقت، لو جاي تقدم حاجة هاتها معاك.'],
    'bank': ['الشباك اللي جنبي بيفتح بدري، لو جاي تحسب حاجة.', 'الفلوس في الخزنة، وأنا على الشباك لو محتاج.',
      'الخزنة بتقفل بعد العصر، لو جاي تحط حاجة تعالى قبلها.', 'المدير في المكتب اللي فوق، لو محتاج قرض اسأله.'],
    'mobiles': ['الأجهزة اللي في الفترينة جديدة، لو عايز تشوف حاجة قولي.', 'لو الموبايل باظ هاته، بشوفه.',
      'الشواحن والجرابات على الرف اللي جنبك، خد اللي يناسبك.', 'التصليح بياخد يوم، لو مستعجل قولي.'],
    'airport': ['الطيارة بتقوم بعد شوية، خد بالك من الوقت.', 'الرحلة اللي جاية على البوابة اللي جنبنا.',
      'الشنطة لازم تتوزن قبل البوابة، والشباك على الناحية التانية.', 'لو الرحلتك اتأخرت، اللوحة اللي فوق بتقول كل حاجة.'],
  };
  const PLACE_PITCH = ['أنا واقف هنا على الملعب كل يوم، الكورة في العربية.', 'الملعب ده أحسن حاجة في الحتة، تعال العب.'];
  // what he can see where he stands, from the same facts the model would be handed
  function placeLines(c) {
    const bid = String(c.scene || '').split('/')[0];
    if (PLACE_KNOWN[bid]) return PLACE_KNOWN[bid];
    if (bid && bid !== 'city') return null;
    let where = '';
    try {
      const F = call('facts', { x: bodyX(c), y: bodyY(c) });
      where = F && F.where ? String(F.where) : '';
    } catch (e) { where = ''; }
    if (/ملعب|بيتشر|جنينة|حديقة|بارك|pitch|park/i.test(where)) return PLACE_PITCH;
    return null;
  }
  // the rung's own order first, then the lines that carry the name
  function knownLines(c) {
    const out = [];
    const place = placeLines(c);
    if (place) for (const l of place) out.push(l);
    for (const l of LADDER.known) out.push(l);
    return out;
  }

  // A person the city gave a line to says that line. The ladder is the silence filler for the people
  // who have nothing scripted, and it never talks over a shopkeeper with a sentence to say: د. سامية's
  // «الدوا ده بعد الأكل...» is her answer, not a random line from the pool and not a neighbour's.
  function scriptOf(c) {
    if (c.say) return String(c.say);
    if (c.lines && c.lines.length) {
      const n = c.scriptAt || 0;
      const w = c.lines[n % c.lines.length];
      c.scriptAt = (n + 1) % c.lines.length;
      return w ? String(w) : '';
    }
    return '';
  }
  const SPOKEN = { talk: 1, click: 1, notice: 1, nod: 1, known: 1, ask: 1 };
  const RUNG = (kind) => (kind === 'notice' || kind === 'nod' || kind === 'known' || kind === 'ask') ? kind : null;
  function rungLine(c, rung, name) {
    let list = rung === 'known' ? knownLines(c) : (LADDER[rung] || LADDER.notice);
    // his own street line comes back as one of the rung's lines rather than as the whole answer
    if (c.streetScript && c.say && rung !== 'notice') list = list.concat([c.say]);
    const at = (c.rungAt && c.rungAt[rung]) || 0;
    for (let i = 0; i < list.length; i++) {
      const k = (at + i) % list.length;
      const words = typeof list[k] === 'function' ? list[k](name || '') : list[k];
      if (!words) continue;
      // a line he already said this session is skipped; when the whole rung is spent it starts over below
      if (c.told && c.told[words]) continue;
      c.rungAt[rung] = (k + 1) % list.length;
      if (!c.told) c.told = {};
      c.told[words] = 1;
      return words;
    }
    // every line on this rung has been said this session: start the rung over rather than parking on its
    // last line, which is how a man who knew you spent the rest of the evening saying one sentence
    if (c.told) {
      let cleared = false;
      for (const l of list) {
        const w = typeof l === 'function' ? l(name || '') : l;
        if (w && c.told[w]) { delete c.told[w]; cleared = true; }
      }
      if (cleared) return rungLine(c, rung, name);
    }
    return '';
  }

  // ---- temperament -------------------------------------------------------------------------------
  // Not everyone takes the same thing the same way. The trait changes what happens, not only what is
  // said: a warm body is glad of company, an irritable one runs out of patience in half the time and
  // says so, an indifferent one neither notices nor gets in the way. It is read from the person, not
  // rolled: a shopkeeper and a gate guard are not the same man.
  const TEMPER = {
    warm: { noticeIn: 108, drain: 0.7, back: 1.6, bumpGap: 1800, nearMs: 2200, regard: 0.06, cross: false, mute: false },
    ordinary: { noticeIn: 96, drain: 1, back: 2.4, bumpGap: 1300, nearMs: 0, regard: 0, cross: false, mute: false },
    irritable: { noticeIn: 96, drain: 2.2, back: 1.6, bumpGap: 800, nearMs: 0, regard: -0.03, cross: true, mute: false },
    indifferent: { noticeIn: 0, drain: 0, back: 2.4, bumpGap: 0, nearMs: 0, regard: 0, cross: false, mute: true },
  };
  const temper = (c) => TEMPER[c && c.trait] || TEMPER.ordinary;
  const TRAIT_BY_NAME = {
    'أم خليل': 'warm', 'عم صابر': 'warm', 'هالة': 'warm', 'عم مجدي': 'warm', 'هانم': 'warm', 'سمير': 'warm',
    'عم فتحي': 'irritable', 'ظابط حسام': 'irritable', 'سامي': 'irritable', 'د. كريم': 'irritable', 'حسن': 'irritable',
    'منى': 'indifferent', 'نور': 'indifferent', 'يوسف': 'indifferent', 'د. ليلى': 'indifferent', 'عبده': 'indifferent',
  };
  const TRAIT_BY_JOB = [
    [/بقال|جزار|فرن|خبز|عطار|قهوة|سوق|بائع/, 'warm'],
    [/أمن|شرطة|حارس|مغسلة|نظافة/, 'irritable'],
    [/طالب|طالبة/, 'indifferent'],
  ];
  function traitFor(c) {
    if (c.name && TRAIT_BY_NAME[c.name]) return TRAIT_BY_NAME[c.name];
    const hay = String((c.job || '') + ' ' + (c.name || ''));
    for (let i = 0; i < TRAIT_BY_JOB.length; i++) if (TRAIT_BY_JOB[i][0].test(hay)) return TRAIT_BY_JOB[i][1];
    return 'ordinary';
  }

  // ---- a character -------------------------------------------------------------------------------
  function blank(id) {
    return {
      id: id, name: '', job: '', kind: 'body', scene: null, el: null,
      x: 0, y: 0, home: { x: 0, y: 0 }, r: 20, wroteX: null, wroteY: null,
      off: { x: 0, y: 0 }, offTarget: { x: 0, y: 0 }, yield: null, painted: '', makeWayAt: 0,
      facing: null, noticed: false, noticeAt: 0,
      touch: 0, bumpAt: 0, flinchAt: 0, waitAt: 0, blockAt: 0,
      patience: 1, mood: 'calm', regard: 0, trait: 'ordinary', nearAt: 0, talkAt: 0, nearSaidAt: 0,
      led: { meets: 0, knows: false, favour: '', shoved: 0, questDone: 0, lastSeen: 0 },
      rungAt: { notice: 0, nod: 0, known: 0, ask: 0 }, told: {},
      lastLine: '', lastLineAt: 0, said: 0, lines: null, say: '',
      model: false, dirty: false, savedAt: 0,
    };
  }

  function spawn(def) {
    if (!def) return null;
    const id = String(def.id != null ? def.id : (def.name != null ? def.name : 'npc' + (ORDER.length + 1)));
    let c = CHAR.get(id);
    if (!c) { c = blank(id); CHAR.set(id, c); ORDER.push(id); }
    // the same person spawned again is a person who moved room: take the new handle and the new spot,
    // keep the mood, because a shopkeeper who was annoyed a second ago is still that shopkeeper
    if (def.el) { c.el = def.el; c.wroteX = null; c.wroteY = null; }
    if (def.name != null) c.name = String(def.name);
    if (def.job != null) c.job = String(def.job);
    if (def.kind != null) c.kind = String(def.kind);
    if (def.trait != null) c.trait = String(def.trait); else c.trait = traitFor(c);
    if (PENDING && PENDING.chars) {
      for (let i = 0; i < PENDING.chars.length; i++) {
        if (String(PENDING.chars[i] && PENDING.chars[i].id) === id) { applyRec(c, PENDING.chars[i]); break; }
      }
    }
    if (def.scene != null) c.scene = String(def.scene);
    if (isFinite(def.x)) { c.x = +def.x; c.home.x = +def.x; }
    if (isFinite(def.y)) { c.y = +def.y; c.home.y = +def.y; }
    if (isFinite(def.r)) c.r = +def.r;
    if (isFinite(def.patience)) c.patience = clamp01(def.patience);
    if (def.lines && def.lines.length) c.lines = def.lines.slice();
    if (def.say) c.say = String(def.say);
    // a line given to a body in a room is the floor for a stranger, the same as a street body's: the
    // city asks for it with scriptFloor, and the ladder takes over from the nod rung with his line
    // back as one of the rung's own
    if (def.scriptFloor) c.streetScript = true;
    if (def.model) c.model = !!def.model;
    BODIES_STALE = true;
    return id;
  }

  // where the body is, in the world's own coordinates. A body the city moves (a walker with an element)
  // is read back from the city every frame; a body that stands still keeps its own spot. The check
  // against the last position this file wrote is what stops a body sliding away from itself: if the
  // city put the element back where the walker is, that is the new base; if the element is still
  // where we left it, the base has not changed and the offset must not be counted twice.
  function sync(c) {
    if (!c.el) return;
    const p = call('readXY', c.el);
    if (!p || !isFinite(p.x) || !isFinite(p.y)) return;
    if (c.wroteX === null || Math.abs(p.x - c.wroteX) > 0.6 || Math.abs(p.y - c.wroteY) > 0.6) {
      c.x = p.x; c.y = p.y;
      c.wroteX = null; c.wroteY = null;
    }
  }

  const bodyX = (c) => c.x + c.off.x;
  const bodyY = (c) => c.y + c.off.y;

  // ---- the player, as this file sees him ----------------------------------------------------------
  const PLAYER = { x: null, y: null, vx: 0, vy: 0, speed: 0, still: 0 };
  function trackPlayer(dt) {
    const p = call('player');
    if (!p || !isFinite(p.x) || !isFinite(p.y)) { PLAYER.x = null; PLAYER.speed = 0; return null; }
    if (PLAYER.x === null) {
      PLAYER.x = p.x; PLAYER.y = p.y; PLAYER.vx = 0; PLAYER.vy = 0; PLAYER.speed = 0; PLAYER.still = 0;
      return p;
    }
    const dx = p.x - PLAYER.x, dy = p.y - PLAYER.y;
    const d = Math.hypot(dx, dy);
    const inst = dt > 0 ? d / dt : 0;
    PLAYER.x = p.x; PLAYER.y = p.y;
    PLAYER.vx = dt > 0 ? dx / dt : 0; PLAYER.vy = dt > 0 ? dy / dt : 0;
    PLAYER.speed = PLAYER.speed * 0.55 + inst * 0.45;
    if (PLAYER.speed < STOP_SPEED) PLAYER.still += dt; else PLAYER.still = 0;
    return p;
  }

  // the scene the player is in, in the same words the city spawns characters with
  function sceneKey() {
    const sc = call('scene');
    if (!sc) return null;
    if (sc.kind === 'city') return 'city';
    if (sc.kind === 'office') return 'office';
    return (sc.bid || '?') + '/' + (sc.rid || '?');
  }

  function dirTo(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return null;
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  }

  // ---- what the city is allowed to see on a body ---------------------------------------------------
  // npc.js never adds a class, so "visibly impatient" is carried on data attributes and one custom
  // property, and npc.css decides what those look like. A host that would rather draw its own mood
  // sets HOST.mood and this file stops touching the element.
  function paint(c) {
    if (!c.el) return;
    const flinching = nowMs() - c.flinchAt < FLINCH_MS;
    const pat = Math.round(c.patience * 100) / 100;
    if (c.painted === c.mood + '|' + pat + '|' + (flinching ? 1 : 0)) return;
    c.painted = c.mood + '|' + pat + '|' + (flinching ? 1 : 0);
    if (typeof HOST.mood === 'function') { call('mood', c.el, c.mood, c.patience); return; }
    try {
      if (c.el.dataset) {
        if (c.el.dataset.npcMood !== c.mood) c.el.dataset.npcMood = c.mood;
        c.el.dataset.npcPatience = '1';
        const flinch = flinching ? '1' : '';
        if ((c.el.dataset.npcFlinch || '') !== flinch) {
          if (flinch) c.el.dataset.npcFlinch = '1'; else delete c.el.dataset.npcFlinch;
        }
      }
      if (c.el.style && c.el.style.setProperty) c.el.style.setProperty('--npc-patience', c.patience.toFixed(3));
    } catch (e) {}
  }

  function setMood(c, name) {
    if (c.mood === name) return;
    c.mood = name;
    c.dirty = true;
    paint(c);
  }

  function face(c, p) {
    if (!p || !c.el) return;
    const d = dirTo({ x: bodyX(c), y: bodyY(c) }, p);
    if (!d || d === c.facing) return;
    c.facing = d;
    call('faceToward', c.el, p);
  }

  function setPose(c, kind, d) { if (c.el) call('pose', c.el, kind, d); }

  // one way to make a character say something: the element it owns, or the city's own printer by id
  function speak(c, words, ms) {
    if (!words) return;
    // one press, one voice: while the press's bubble is up only the body it named may speak. This is the
    // single funnel every scripted line goes through, so a greet, a warm line, a doorway line or a shove
    // from anybody else is dropped here rather than hunted down one caller at a time.
    if (inHold(nowMs()) && c.id !== BEAT.id) return;
    if (c.el) { call('bubble', c.el, words, ms); return; }
    call('say', c.id, words);
  }

  // ---- the press owns the beat -------------------------------------------------------------------
  // One press is one conversation turn, and the person it was addressed to owns it. Everything else
  // that would have spoken in that moment - a neighbour's approach greeting, a warm body's
  // glad-of-company line, the flinch of someone shoved on the way, the counter line of a body being
  // leaned on - waits. Without this a press at one person was answered by two or three of them.
  const BEAT = { at: -1e9, id: null };
  const inBeat = (now) => (now - BEAT.at) < BEAT_MS;
  // the beat is the moment; the hold is the bubble. A neighbour greeting a second and a half after the
  // press is still speaking over the answer the player is reading, so for as long as the press's bubble
  // is up no other body speaks at all, however far inside the notice radius it stands.
  const BEAT_HOLD = 5200;
  const inHold = (now) => (BEAT.until || 0) > now;
  function ownBeat(c, ms) { BEAT.at = nowMs(); BEAT.id = c ? c.id : null; BEAT.until = BEAT.at + (ms || BEAT_HOLD); }

  // ---- say: script now, the model later -----------------------------------------------------------
  // One place decides what a body says, and it owns the rule that a body never repeats the line it
  // just said while it has another one to say. This slice answers from script. The next one flips
  // `model` on a character and the same call goes out through host.modelCall with the facts the city
  // already hands the model today, plus the line to avoid.
  function pool(c, kind) {
    const out = [];
    if (kind === 'talk' || kind === 'click') {
      if (c.say) out.push(c.say);
      if (c.lines) for (const l of c.lines) if (l) out.push(l);
      for (const l of SAY[kind] || []) out.push(l);
    } else if (kind === 'doorway' || kind === 'counter') {
      for (const l of SAY[kind]) out.push(l);
      for (const l of SAY.wait) out.push(l);
    } else if (SAY[kind]) {
      for (const l of SAY[kind]) out.push(l);
    }
    return out.filter(Boolean);
  }

  // the one tail every spoken answer runs: remember it, count it, and let the model improve on it later
  function spoken(c, words, ctx) {
    c.lastLine = words;
    c.lastLineAt = nowMs();
    c.said += 1;
    c.dirty = true;
    if (c.model) askModel(c, ctx);
    return words;
  }

  function say(id, ctx) {
    const kind0 = ctx && ctx.kind;
    const c = CHAR.get(id);
    if (!c) return '';
    ctx = ctx || {};
    // one place decides what a body says on a press, and familiarity outranks the script: a shopkeeper
    // who knows the player talks about the shop and then about the thing he sells, one bubble a press.
    // Below knows the script is the whole answer, because that is what the shop says to someone it does
    // not know, and a body with no script at all uses the ladder.
    if (SPOKEN[kind0]) {
      const knows = !!(c.led && c.led.knows);
      const place = knows ? placeLines(c) : null;
      const scripted = !!(c.say || (c.lines && c.lines.length));
      // a street body's own line is the floor for a stranger. Once the rung moves past notice the ladder
      // speaks, with his line back as one of the rung's lines - a man you have met eighteen times does
      // not open with the sentence he uses on strangers.
      // a place that knows you keeps talking about the place: the shop's own lines outrank the ladder
      // whether the body was scripted by the street or by the room it stands in
      const floor = scripted && ((place && place.length) ? true : !(c.streetScript && (RUNG(kind0) || 'notice') !== 'notice'));
      if (floor && place && place.length) {
        if (!c.placeTurn) {
          const words = place[(c.placeAt || 0) % place.length];
          if (words) {
            c.placeAt = (c.placeAt || 0) + 1;
            c.placeTurn = 1;
            return spoken(c, words, ctx);
          }
        }
        c.placeTurn = 0;
        const script = scriptOf(c);
        if (script) return spoken(c, script, ctx);
      } else if (floor) {
        const script = scriptOf(c);
        if (script) return spoken(c, script, ctx);
      }
    }
    // a rung is an ordered ladder, not a pool: the meeting count picks the rung and the rung's own
    // order picks the line, so a second meeting is never the first one again
    const rung = RUNG(kind0);
    if (rung) {
      // every press spends the next line of the rung, so six presses are six sentences and not the same
      // sentence six times. A press never drops to the talk pool either: the pool is what put «أنا مش
      // مستعجل» in a stranger's first meeting after the approach had already counted the meeting.
      const words = rungLine(c, rung, ctx.name ? String(ctx.name) : '');
      if (words) {
        c.lastLine = words;
        c.lastLineAt = nowMs();
        c.said += 1;
        c.dirty = true;
        if (c.model) askModel(c, ctx);
        return words;
      }
    }
    const avoid = [c.lastLine, ctx.avoid || ''].filter(Boolean);
    const list = pool(c, ctx.kind || 'talk');
    const fresh = list.filter((l) => avoid.indexOf(l) < 0);
    let words = fresh.length ? pick(fresh) : '';
    // only when a body has exactly one line to its name does it have to say it again; it says it in a
    // different way so the repetition is not the same sentence twice
    if (!words) words = list.length ? list[0] : 'أهلاً.';
    c.lastLine = words;
    c.lastLineAt = nowMs();
    c.said += 1;
    c.dirty = true;
    if (c.model) askModel(c, ctx);
    return words;
  }

  function askModel(c, ctx) {
    if (typeof HOST.modelCall !== 'function') return;
    let out;
    try {
      out = HOST.modelCall({
        npc: c.id, name: c.name, job: c.job, kind: ctx.kind || 'talk',
        facts: call('facts', { x: bodyX(c), y: bodyY(c) }) || {},
        avoid: [c.lastLine, ctx.avoid || ''].filter(Boolean), n: c.said,
      });
    } catch (e) { return; }
    if (!out || typeof out.then !== 'function') return;
    out.then((r) => {
      const line = typeof r === 'string' ? r : (r && (r.line || r.words));
      if (!line || line === c.lastLine) return;
      c.lastLine = line; c.lastLineAt = nowMs(); c.dirty = true;
      speak(c, line, 7000);
    }).catch(() => {});
  }

  // ---- the behaviours -----------------------------------------------------------------------------
  function makeRoom(c, p, dt) {
    const dx = bodyX(c) - p.x, dy = bodyY(c) - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const near = d < MAKE_ROOM + c.r + PLAYER_R * 0.5;
    const walking = PLAYER.speed > STOP_SPEED;
    // the player has to be coming at the body, not walking past the end of the street
    const closing = walking && (PLAYER.vx * dx + PLAYER.vy * dy) > 0;
    const now = nowMs();
    if (closing) c.makeWayAt = now;
    const makingWay = closing || (c.makeWayAt && now - c.makeWayAt < 700);
    if (c.yield && d < NOTICE_OUT) {
      // this body has already given way once: it does not step back into the doorway it just left
      c.offTarget.x = c.yield.x; c.offTarget.y = c.yield.y;
    } else if (c.yield) {
      c.yield = null; c.offTarget.x = 0; c.offTarget.y = 0;
    } else if (near && makingWay) {
      // step to the side of the player's own line, on the side the body is already on, so it never
      // crosses in front of him to get out of the way
      const len = Math.hypot(PLAYER.vx, PLAYER.vy) || 1;
      const px = -PLAYER.vy / len, py = PLAYER.vx / len;
      const side = (px * dx + py * dy) >= 0 ? 1 : -1;
      const need = Math.max(0, MAKE_ROOM + c.r + PLAYER_R * 0.5 - d);
      c.offTarget.x = px * side * Math.min(22, need + 8);
      c.offTarget.y = py * side * Math.min(22, need + 8);
    } else {
      c.offTarget.x = 0; c.offTarget.y = 0;
    }
    const k = Math.min(1, EASE * dt);
    c.off.x += (c.offTarget.x - c.off.x) * k;
    c.off.y += (c.offTarget.y - c.off.y) * k;
    if (Math.abs(c.off.x) < 0.05 && Math.abs(c.off.y) < 0.05 && !c.offTarget.x && !c.offTarget.y) {
      c.off.x = 0; c.off.y = 0;
    }
    if (c.el && (c.off.x || c.off.y || c.offTarget.x || c.offTarget.y)) {
      c.wroteX = c.x + c.off.x; c.wroteY = c.y + c.off.y;
      call('place', c.el, c.wroteX, c.wroteY);
    }
  }

  // ---- acquaintance -------------------------------------------------------------------------------
  // What the player and this body have between them, kept per person and carried across a reload: how
  // many times you have met, whether he knows your name, what you last did for him, and what he thinks
  // of you. The greeting is read off the ledger, so the second visit is not the first one again.
  // A greeting is not an answer. It used to be spoken through the same ladder, so every hello on the way
  // in spent one of the rung's lines: on a carried ledger a press then landed on the last nod line -
  // a welcome-back to a stranger. The greet has its own short line per rung and never touches the
  // ladder's order, so the press always gets the first line of the rung it is on.
  const GREET = {
    notice: ['أهلاً.', 'أهلاً وسهلاً.', 'مساء الخير.', 'خير، اتفضل.'],
    nod: ['أهلاً تاني.', 'رجعت؟ أهلاً.', 'أهلاً يا باشا.'],
    known: [(n) => 'نورت يا ' + n + '.', (n) => 'يا ' + n + '، أهلاً.'],
    ask: ['أهلاً، أنا لسه فاضي.'],
  };
  function greet(c, p) {
    if (!countMeeting(c)) return;
    const list = GREET[ladder(c)] || GREET.notice;
    const at = c.greetAt || 0;
    c.greetAt = (at + 1) % list.length;
    const w = list[at % list.length];
    const words = typeof w === 'function' ? w(call('playerName') || '') : w;
    speak(c, words, 4600);
    c.dirty = true;
  }

  // One meeting, counted once, wherever it came from: the approach, a press the city answered itself,
  // or a press this layer answers. Two presses inside MEET_GAP are one conversation.
  function countMeeting(c) {
    const L = c.led, t = nowMs();
    c.talkAt = t;
    // a lastSeen in the future is a clock from another page, not a conversation: it must not swallow
    // every meeting after it
    if (L.lastSeen && t >= L.lastSeen && t - L.lastSeen < MEET_GAP) return false;
    L.lastSeen = t;
    L.meets += 1;
    c.dirty = true;
    return true;
  }

  // The rung he is on, read off the ledger, and the one place that decides it. It used to be decided
  // only inside greet(), which runs on the approach: a player who stood still and pressed the talk
  // button never left the rung he arrived on, so meets stopped moving, knows never turned true and no
  // body ever said his name. Fouad is the case that showed it: the city answers his press with its own
  // errand line, so this layer was never asked at all.
  function ladder(c) {
    const L = c.led;
    // a favour the host can vouch for moves the ledger; if it cannot say, this input is simply absent
    const done = call('questDone', c.id);
    if (typeof done === 'number' && done > L.questDone) {
      L.questDone = done;
      L.favour = 'errand';
      c.regard = Math.max(-1, Math.min(1, c.regard + 0.25));
    }
    if (L.meets >= KNOWS_AT && c.regard > 0.1 && !L.knows) { L.knows = true; L.favour = L.favour || 'met'; }
    if (L.meets >= 5 && c.regard > 0.3 && call('hasErrand', c.id)) return 'ask';
    if (L.knows) return 'known';
    if (L.meets >= 2) return 'nod';
    return 'notice';
  }

  // a press the city answers with its own line is still a meeting: this layer is told, and it keeps the
  // ledger without speaking over the quest
  function meet(id) {
    const c = CHAR.get(String(id));
    if (!c) return false;
    // the quest layer answered this press with his own line, so this mouth owns the moment too: without
    // it the neighbour standing beside the giver greeted the player in the same breath as the answer
    ownBeat(c);
    if (countMeeting(c)) c.regard = Math.min(1, c.regard + 0.04);
    ladder(c);
    c.dirty = true;
    return true;
  }

  function bump(c, fromCity) {
    const now = nowMs();
    const T = temper(c);
    if (T.mute) return false;
    if (now - c.bumpAt < T.bumpGap) return false;
    c.bumpAt = now;
    c.flinchAt = now;
    c.patience = clamp01(c.patience - 0.09);
    setMood(c, c.patience < 0.35 ? 'cross' : 'waiting');
    setPose(c, 'hurt');
    c.dirty = true;
    // a shove still shows on the body and still costs patience, but on the beat of a press it says
    // nothing and costs no regard: the press must not be cancelled by the contact it caused
    if (inBeat(now)) return true;
    c.led.shoved += 1;
    c.regard = Math.max(-1, Math.min(1, c.regard - 0.06));
    c.regard = Math.max(-1, c.regard - 0.05);
    const words = say(c.id, { kind: 'bump' });
    speak(c, words, 3400);
    return true;
  }

  function nearWall(c) {
    const walls = call('walls');
    if (!walls || !walls.length) return false;
    const x = bodyX(c), y = bodyY(c);
    for (const w of walls) {
      if (!w || w.length < 4) continue;
      const cx = Math.max(w[0], Math.min(x, w[0] + w[2]));
      const cy = Math.max(w[1], Math.min(y, w[1] + w[3]));
      if (Math.hypot(x - cx, y - cy) < 54) return true;
    }
    return false;
  }

  function blocked(c, p, dt) {
    const T = temper(c);
    if (T.mute) return;
    const d = Math.hypot(bodyX(c) - p.x, bodyY(c) - p.y);
    const close = d < c.r + 30;
    const now = nowMs();
    if (!close || PLAYER.speed > STOP_SPEED) {
      if (c.blockAt && d > c.r + 44) { c.blockAt = 0; c.waitAt = 0; }
      c.patience = clamp01(c.patience + (dt / PATIENCE_S) * T.back);
      if (c.patience > 0.75 && c.mood !== 'calm') setMood(c, 'calm');
      return;
    }
    if (!c.blockAt) { c.blockAt = now; return; }
    const held = now - c.blockAt;
    if (held < WAIT_MS) return;
    c.patience = clamp01(c.patience - (dt / PATIENCE_S) * T.drain);
    if (!T.cross) c.patience = Math.max(c.patience, 0.22);
    if (c.mood === 'calm') {
      setMood(c, 'waiting');
      if (now - c.waitAt > 5000) {
        c.waitAt = now;
        // leaning on someone to speak to him is not him asking to get past
        if (!inBeat(now)) {
          const words = say(c.id, { kind: nearWall(c) ? 'doorway' : 'counter' });
          speak(c, words, 3800);
        }
      }
    }
    if (c.patience <= 0.001 && T.cross) {
      setMood(c, 'cross');
      c.blockAt = 0;
      const words = say(c.id, { kind: 'cross' });
      speak(c, words, 4200);
      setPose(c, 'stand');
      // the body has run out of patience and gets out of its own way rather than waiting for ever
      const side = (bodyX(c) - p.x) >= 0 ? 1 : -1;
      c.yield = { x: side * 26, y: 0 };
      c.offTarget.x = c.yield.x; c.offTarget.y = 0;
      c.patience = 0.45;
      c.regard = Math.max(-1, c.regard - 0.1);
      c.dirty = true;
    }
  }

  // the city keeps its own list of who is on the street and hands it over as host.here(). A character it
  // names and this file has never been handed is adopted here: it has no element, so it cannot be turned
  // or moved, but it is a body, it has patience and it can answer. That is what makes the layer work even
  // if the city's walker loop is not one of the call sites their builder applies.
  function adopt() {
    if (typeof HOST.here !== 'function') return;
    const list = call('here');
    if (!list || !list.length) return;
    for (const b of list) {
      if (!b || b.id == null) continue;
      const id = String(b.id);
      if (CHAR.has(id)) continue;
      spawn({ id: id, name: b.name, job: b.job, x: b.x, y: b.y, r: b.r, kind: b.kind || 'street', scene: b.scene || 'city' });
    }
  }

  function tick(dt) {
    if (!USED) return false;
    dt = Math.min(Math.max(+dt || 0, 0.001), 0.1);
    adopt();
    needsTick(dt);
    const p = trackPlayer(dt);
    const here = sceneKey();
    const now = nowMs();
    for (let i = 0; i < ORDER.length; i++) {
      const c = CHAR.get(ORDER[i]);
      if (!c) continue;
      sync(c);
      const mine = !c.scene || !here || c.scene === here;
      if (!mine || !p) { c.noticed = false; continue; }

      const d = Math.hypot(bodyX(c) - p.x, bodyY(c) - p.y);

      const T = temper(c);

      // 1. notice: close enough to talk to, and close enough that a person would look up. A body that
      // takes no interest in you (indifferent) never turns, however close you stand.
      if (T.noticeIn > 0 && !c.noticed && d < T.noticeIn) {
        c.noticed = true; c.noticeAt = now; face(c, p);
        // he still turns to look, but a press in this moment owns the words
        if (!T.mute && !inBeat(now)) greet(c, p);
      }
      else if (c.noticed && d > NOTICE_OUT) c.noticed = false;
      else if (c.noticed && T.noticeIn > 0) face(c, p);

      // 1b. a warm body treats company as company: stand near him for a moment and he greets you and
      // warms to you, which is the trait doing something rather than saying something. He has to have
      // noticed you, he does not talk over a press, and he does not run it on a loop: every 2.2 s for
      // as long as you stood there is what put four street lines in a row over the answer to a press.
      if (T.nearMs && p && c.noticed && now - (c.talkAt || 0) > 3200 && d < T.noticeIn + 30) {
        if (!c.nearAt) c.nearAt = now;
        else if (!inBeat(now) && now - c.nearAt > T.nearMs && now - (c.nearSaidAt || 0) > NEAR_SAY_GAP) {
          c.nearAt = now;
          c.nearSaidAt = now;
          c.regard = Math.max(-1, Math.min(1, c.regard + T.regard));
          c.dirty = true;
          // company is where the ladder gets heard: once he knows the name, the line he says standing
          // next to you is the one with the name in it
          speak(c, say(c.id, { kind: c.led.knows ? 'known' : 'warm', name: call('playerName') }), 4200);
        }
      } else c.nearAt = 0;

      // 2. make room, for the bodies the city does not walk itself
      if (!T.mute) makeRoom(c, p, dt);

      // 3. react to being walked into. The city's collision holds the player at exactly the two radii,
      // so contact that lasts is contact the player is pushing: that is a bump, not a brush past.
      // contact that lasts is contact the player is pushing. A player standing still in someone's
      // face is talking to him, not shoving him: without the speed test the shove line came back
      // every second and a half while he stood there reading the answer.
      if (d < c.r + PLAYER_R + 9 && PLAYER.speed > STOP_SPEED) {
        c.touch += dt;
        if (c.touch > PRESS_S) bump(c, false);
      } else c.touch = 0;

      // 4. patience, and the body that has had enough
      blocked(c, p, dt);

      // 5. the flinch is on a clock, and the mood comes back down with the patience
      if (c.flinchAt && now - c.flinchAt > FLINCH_MS) { c.flinchAt = 0; paint(c); }
      paint(c);
    }
    BODIES_STALE = true;
    if (now - (tick.savedAt || 0) > SAVE_EVERY) { tick.savedAt = now; persistSave(); }
    return true;
  }

  // ---- the five verbs the city calls ---------------------------------------------------------------
  function interact(id, how) {
    const c = CHAR.get(String(id));
    if (!c) return false;
    how = how || 'talk';
    const p = call('player');
    if (how === 'talk' || how === 'click') {
      face(c, p);
      // the press owns the beat: for the next moment this is the only mouth that may speak
      ownBeat(c);
      // a press is a meeting too: the ladder is asked on the press, not only on the approach
      const fresh = countMeeting(c);
      const rung = ladder(c);
      // the press answers on the rung it stands on, fresh meeting or not: gating the answer on freshness
      // handed a press to the talk pool, and a line repeated while its bubble is still up reads as a
      // dead button because nothing on the screen changes.
      const words = say(c.id, { kind: rung, name: call('playerName'), fresh: fresh });
      speak(c, words, how === 'click' ? 6000 : 5200);
      c.patience = clamp01(c.patience + 0.2);
      c.regard = Math.min(1, c.regard + 0.04);
      if (c.patience > 0.5) setMood(c, 'calm');
      return true;
    }
    if (how === 'bump') return bump(c, true);
    if (how === 'blocked') {
      const words = say(c.id, { kind: c.patience < 0.35 ? 'cross' : 'wait' });
      speak(c, words, 4000);
      setMood(c, c.patience < 0.35 ? 'cross' : 'waiting');
      return true;
    }
    if (how === 'ignored') {
      // the player walked off in the middle of an exchange: it costs a little, it does not insult
      c.patience = clamp01(c.patience - 0.07);
      c.regard = Math.max(-1, c.regard - 0.03);
      const words = say(c.id, { kind: 'ignored' });
      speak(c, words, 2600);
      return true;
    }
    return false;
  }

  // The list the player's own collision walks. It is rebuilt once a frame, not once per collision test:
  // hits() asks for it for every step of every move, and eight objects a call is eight objects a call.
  let BODIES = [], BODIES_STALE = true;
  function bodies() {
    if (!BODIES_STALE) return BODIES;
    BODIES_STALE = false;
    const here = sceneKey();
    const out = [];
    for (let i = 0; i < ORDER.length; i++) {
      const c = CHAR.get(ORDER[i]);
      if (!c) continue;
      if (c.scene && here && c.scene !== here) continue;
      out.push({ x: bodyX(c), y: bodyY(c), r: c.r });
    }
    BODIES = out;
    return BODIES;
  }

  function state(id) {
    if (id == null) {
      const all = [];
      for (const k of ORDER) { const s = state(k); if (s) all.push(s); }
      return all;
    }
    const c = CHAR.get(String(id));
    if (!c) return null;
    sync(c);
    return {
      id: c.id, name: c.name, job: c.job, kind: c.kind, scene: c.scene,
      x: bodyX(c), y: bodyY(c), r: c.r, facing: c.facing,
      patience: +c.patience.toFixed(3), mood: c.mood, regard: +c.regard.toFixed(3),
      notice: !!c.noticed, touching: c.touch > 0, lastLine: c.lastLine,
      trait: c.trait, regard: +c.regard.toFixed(2),
      ledger: { meets: c.led.meets, knows: c.led.knows, favour: c.led.favour, shoved: c.led.shoved, lastSeen: c.led.lastSeen || null },
      rung: ladder(c), rungAt: Object.assign({}, c.rungAt), told: Object.keys(c.told || {}).length,
      waiting: !!c.blockAt && nowMs() - c.blockAt > WAIT_MS,
    };
  }

  // ---- what the world remembers -------------------------------------------------------------------
  // Patience and mood are the only things here that mean anything across a reload: where a body stands
  // belongs to the city, and is asked for again when the room is built.
  function snapshot() {
    const chars = [];
    for (const k of ORDER) {
      const c = CHAR.get(k);
      if (!c) continue;
      chars.push({
        id: c.id, x: Math.round(bodyX(c)), y: Math.round(bodyY(c)),
        patience: +c.patience.toFixed(3), mood: c.mood, regard: +c.regard.toFixed(3),
        lastLine: c.lastLine, led: c.led,
      });
    }
    return { v: 1, at: Date.now(), chars: chars };
  }

  let PENDING = null;   // the last saved record set, waiting for the city to spawn the bodies it names
  function applyRec(c, r) {
    if (!c || !r) return false;
    if (isFinite(r.patience)) c.patience = clamp01(r.patience);
    if (isFinite(r.regard)) c.regard = +r.regard;
    if (r.lastLine) c.lastLine = String(r.lastLine);
    if (r.mood) setMood(c, String(r.mood));
    if (isFinite(r.x) && !c.el) { c.x = +r.x; c.y = +r.y; }
    if (r.led) {
      // lastSeen is the clock of the page that saved it, and this page's clock starts at zero. A value
      // from a longer session sits in the future here, so every press looked like the same conversation
      // and meets stopped moving for the whole visit: knows never turned true and the ladder never
      // climbed. A saved time that has not happened yet on this clock is no time at all.
      const seen = +r.led.lastSeen || 0;
      c.led = { meets: +r.led.meets || 0, knows: !!r.led.knows, favour: String(r.led.favour || ''), shoved: +r.led.shoved || 0, questDone: +r.led.questDone || 0, lastSeen: seen > nowMs() ? 0 : seen };
    }
    paint(c);
    return true;
  }

  function restore(s) {
    if (!s || !s.chars) return 0;
    let n = 0;
    for (const r of s.chars) {
      const c = CHAR.get(String(r && r.id));
      if (!c) continue;
      applyRec(c, r);
      n += 1;
      continue;
      if (isFinite(r.patience)) c.patience = clamp01(r.patience);
      if (isFinite(r.regard)) c.regard = +r.regard;
      if (r.lastLine) c.lastLine = String(r.lastLine);
      if (r.led) { c.led = { meets: +r.led.meets || 0, knows: !!r.led.knows, favour: String(r.led.favour || ''), shoved: +r.led.shoved || 0, questDone: +r.led.questDone || 0, lastSeen: +r.led.lastSeen || 0 }; }
      if (r.mood) setMood(c, String(r.mood));
      if (isFinite(r.x) && !c.el) { c.x = +r.x; c.y = +r.y; }
      paint(c);
      n += 1;
    }
    return n;
  }

  function persistLoad() {
    const p = HOST.persist;
    if (!p) return;
    let raw = null;
    try { raw = typeof p.get === 'function' ? p.get() : (typeof p.load === 'function' ? p.load() : null); } catch (e) { raw = null; }
    if (!raw) return;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      PENDING = parsed;
      restore(parsed);
    } catch (e) {}
  }
  function persistSave() {
    const p = HOST.persist;
    if (!p) return;
    const s = snapshot();
    let any = false;
    for (const c of s.chars) if (c.patience < 0.999 || c.mood !== 'calm' || c.regard || (c.led && c.led.meets)) { any = true; break; }
    if (!any) return;
    try {
      if (typeof p.set === 'function') p.set(JSON.stringify(s));
      else if (typeof p.save === 'function') p.save(s);
    } catch (e) {}
  }

  // ---- boot ---------------------------------------------------------------------------------------
  // One handover, once. The city calls this next to Actors.use and Props.use; a second call is the same
  // handover again (a reload in the same tab rebuilds the host) and is accepted, not queued.
  function use(host) {
    if (!host || typeof host !== 'object') return false;
    for (const k of Object.keys(host)) HOST[k] = host[k];
    USED = true;
    if (!use.ready) {
      use.ready = true;
      persistLoad();
      // a reload must not eat the last few seconds of what the player did: save when the tab goes away
      try {
        addEventListener('pagehide', persistSave);
        document.addEventListener('visibilitychange', () => { if (document.hidden) persistSave(); });
      } catch (e) {}
    }
    return true;
  }

  // ---- the needs layer: a clock, four appetites, and the place each one points at ----------------
  // A hungry body does not appear somewhere else: this layer picks a destination and asks the host to
  // walk him, and the host's own walker does the gliding. Nothing here writes a position. If the host
  // has no places to offer, or cannot route, the need still shows in what he says, and the body keeps
  // his post: a person standing where he stands with a stomach is still a person.
  //
  // Ported from the other Instinct's slice 5 and corrected against our own review of it. Four things
  // were wrong there and are fixed here, each marked FIX below.
  const NEED = {
    hunger:  { rise: 1 / 260, spot: 'food',   line: 'hungry' },
    thirst:  { rise: 1 / 190, spot: 'drink',  line: 'thirsty' },
    tired:   { rise: 1 / 380, spot: 'rest',   line: 'tired' },
    company: { rise: 1 / 320, spot: 'people', line: 'lonely' },
  };
  const NEED_KEYS = Object.keys(NEED);
  // what standing at a place answers. FIX: a kind this table does not name answers nothing. The old
  // rule was `find(...) || 'hunger'`, so every place without a need of its own fed the man's stomach:
  // a body that went to bed at midnight had dinner instead of sleep and never got tired again.
  const NEED_AT = { food: 'hunger', drink: 'thirst', rest: 'tired', people: 'company', home: 'tired' };
  const NEED_ARRIVE = 46;        // close enough to a place to be standing at it, in world px
  const NEEDS = new Map();
  let NEEDS_ON = true;
  // The city's own day, and it starts in the morning. A clock read off the device put anyone who opened
  // the game at 4am in a city where every body was already tired and heading home to bed, and it made
  // the city a different place depending on when he happened to look at it. The day belongs to the
  // session now: 09:00 when he arrives, one game minute a second, so a 24-minute visit is a full day.
  const CLOCK_START = 9 * 60;
  const CLOCK_PER_SEC = 1;
  let CLOCK_MIN = null;
  let CLOCK_LAST = 0;

  function needOf(c) {
    let n = NEEDS.get(c.id);
    if (!n) {
      // a person starts the day with whatever he already carries, and not everyone the same. FIX: the
      // seed was `c.id.length`, which gave every name of the same length the same four appetites; it is
      // the id's hash now, so حسن and منى are not hungry at the same minute.
      const seed = 0.10 + (hashOf(c.id) % 17) / 100;
      n = { v: { hunger: seed, thirst: seed * 0.8, tired: seed * 0.6, company: seed * 0.5 }, at: null, asked: 0, said: 0 };
      NEEDS.set(c.id, n);
    }
    return n;
  }
  function clockMin() { if (CLOCK_MIN == null) CLOCK_MIN = CLOCK_START; return CLOCK_MIN; }
  function needSpots() {
    const s = call('spots');
    return Array.isArray(s) && s.length ? s : null;
  }
  function dominantNeed(n) {
    let k = null, v = -1;
    for (const key of NEED_KEYS) if (n.v[key] > v) { v = n.v[key]; k = key; }
    return { key: k, v: v };
  }

  function needsTick(dt) {
    if (!NEEDS_ON) return;
    const now = nowMs();
    if (CLOCK_LAST) CLOCK_MIN = (clockMin() + (now - CLOCK_LAST) / 1000 * CLOCK_PER_SEC) % 1440;
    CLOCK_LAST = now;
    const cm = clockMin();
    const night = cm >= 1320 || cm < 330;
    // FIX: the places and the taken seats are built once a tick, not once a tick per body. The old
    // version rebuilt the whole spots array and a Set per character every frame, ten bodies deep.
    const spots = needSpots();
    const taken = new Set();
    for (const id2 of ORDER) { const o = NEEDS.get(id2); if (o && o.at) taken.add(o.at); }
    for (let i = 0; i < ORDER.length; i++) {
      const c = CHAR.get(ORDER[i]);
      if (!c) continue;
      const n = needOf(c);
      for (const key of NEED_KEYS) {
        const rate = NEED[key].rise * (key === 'tired' && night ? 2.6 : 1);
        n.v[key] = Math.min(1, n.v[key] + rate * dt);
      }
      // standing at the place that answers a need answers it
      if (n.at && spots) {
        const s = spots.find((x) => x.id === n.at);
        if (s && Math.hypot(bodyX(c) - s.x, bodyY(c) - s.y) < NEED_ARRIVE) {
          const k2 = NEED_AT[s.kind];
          if (k2) n.v[k2] = Math.max(0, n.v[k2] - dt * 0.22);
        }
      }
      const top = dominantNeed(n);
      // where this need points. A place can belong to one body (his own door), so a spot that names
      // someone else is not on this person's list, and a seat another body already took is not either.
      const want = spots ? spots.filter((s) => {
        if (s.for && s.for !== c.id) return false;
        if (s.id === n.avoid && now < (n.avoidUntil || 0)) return false;
        if (!(NEED[top.key].spot === s.kind || (night && top.key === 'tired' && s.kind === 'home'))) return false;
        if (s.id !== n.at && taken.has(s.id)) return false;
        return true;
      }) : [];
      // at night a tired body goes home to bed, not to the bench he sat on all afternoon
      if (night && top.key === 'tired') { const homes = want.filter((s) => s.kind === 'home'); if (homes.length) want = homes; }
      // a route that never arrives is not a route: after a while he gives up, goes back to his own
      // post, and that place is not offered to him again for a minute. He is not left at a wall.
      if (n.at && now - (n.routeAt || n.asked || now) > 22000) {
        const sp0 = spots ? spots.find((x) => x.id === n.at) : null;
        if (!sp0 || Math.hypot(bodyX(c) - sp0.x, bodyY(c) - sp0.y) > NEED_ARRIVE) {
          n.avoid = n.at; n.avoidUntil = now + 60000; n.at = null; n.asked = now; n.routeAt = 0;
          call('post', c.id);
        }
      }
      if (top.v > 0.62 && want.length && now - n.asked > 6000) {
        // the nearest place that answers it, so a hungry man goes to the bakery he is standing beside
        let best = null, bd = 1e9;
        for (const s of want) { const d = Math.hypot(s.x - c.x, s.y - c.y); if (d < bd) { bd = d; best = s; } }
        if (best && !(n.at === best.id && bd < NEED_ARRIVE)) {
          n.asked = now;
          if (n.at !== best.id) n.routeAt = now;
          if (call('route', c.id, best)) { n.at = best.id; taken.add(best.id); }
        }
      } else if (top.v < 0.22 && n.at && now - n.asked > 6000) {
        n.asked = now;
        if (call('post', c.id)) { n.at = null; n.routeAt = 0; }
      }
      // the need is worn, not hidden: he mutters it now and then. FIX: this went through say(), which
      // counted the line as something said TO the player and bumped c.lastLine, so a hungry man's
      // muttering could swallow the greeting the player was about to get, and it handed the line to the
      // model ladder, which would have billed a request every fourteen seconds for the whole session.
      if (top.v > 0.7 && now - (n.said || 0) > 14000) {
        n.said = now;
        speak(c, pick(SAY[NEED[top.key].line]), 3600);
      }
    }
  }
  function needsSnapshot() {
    const out = { on: NEEDS_ON, clock: Math.round(clockMin()), chars: [] };
    for (const id of ORDER) {
      const c = CHAR.get(id); if (!c) continue;
      const n = NEEDS.get(c.id); if (!n) continue;
      const top = dominantNeed(n);
      out.chars.push({ id: c.id, x: Math.round(bodyX(c)), y: Math.round(bodyY(c)), at: n.at,
        hunger: +n.v.hunger.toFixed(2), thirst: +n.v.thirst.toFixed(2), tired: +n.v.tired.toFixed(2), company: +n.v.company.toFixed(2),
        top: top.key, topV: +top.v.toFixed(2) });
    }
    return out;
  }

  window.NPC = {
    use: use,
    spawn: spawn,
    tick: tick,
    interact: interact,
    bodies: bodies,
    say: say,
    state: state,
    snapshot: snapshot,
    restore: restore,
    // ---- the names the city's own npc.js header already froze (c29c59d) ----
    // The city calls talkTo and tick; a react event maps onto the same reactions. make() answers null on
    // purpose: this layer does not build elements, the city's rig does. relationship() reads the regard
    // this layer already keeps, so the ledger has a way out when the next slice wants it.
    // a talk that would swallow a pending hand-in is not this layer's to answer: the city's own
    // quest path runs first, and the host says whether one is pending. No quest state is read here.
    talkTo: function (id) { if (call('handInPending', id)) return false; return interact(id, 'talk'); },
    // a body spawned without a line of its own still has one: the city keeps the sentence it says when
    // the model rests, and that sentence is his script, not the ladder's. The talk path hands it in
    // before the press is answered, so the spawner never has to remember to attach it.
    attachScript: function (id, line) {
      const c = CHAR.get(String(id));
      const w = line ? String(line) : '';
      if (!c || !w || c.say || (c.lines && c.lines.length)) return false;
      c.say = w;
      // his own line is what he says to a stranger, not a life sentence: the notice rung and the greet
      // use it, and from the nod rung on the ladder takes over with his line as one of its lines
      c.streetScript = true;
      c.dirty = true;
      return true;
    },
    // the city answered the press itself (an errand, a hand-in) and said its own line: the meeting
    // still counts, so the ledger hears about it without this layer speaking over the quest
    meet: meet,
    react: function (id, event) {
      const e = String(event || '');
      if (e === 'bump') return interact(id, 'bump');
      if (e === 'block') return interact(id, 'blocked');
      if (e === 'greet') return interact(id, 'click');
      if (e === 'approach') { const c = CHAR.get(String(id)); if (c) { face(c, call('player')); return true; } }
      return false;
    },
    make: function () { return null; },
    relationship: function (a, b) {
      const c = CHAR.get(String(a));
      if (!c) return { known: false, warmth: 0, lastSeen: null };
      return { known: c.said > 0, warmth: c.regard, lastSeen: c.lastLineAt || null };
    },

    // a couple of small things the city is allowed to ask about the same people, kept separate from
    // the frozen seven so nothing above has to grow a shape it does not need
    // the needs layer's own handles: read it, set the clock to measure a time of day, seed an appetite
    // to measure a destination rule, and turn the whole thing off to compare against the city without it
    needs: () => needsSnapshot(),
    clock: (m) => { if (typeof m === 'number' && isFinite(m)) { CLOCK_MIN = ((m % 1440) + 1440) % 1440; CLOCK_LAST = nowMs(); } return Math.round(clockMin()); },
    seed: (id, obj) => { const c = CHAR.get(String(id)); if (!c || !obj) return false; const n = needOf(c); for (const k of NEED_KEYS) if (typeof obj[k] === 'number') n.v[k] = Math.max(0, Math.min(1, obj[k])); n.asked = 0; return true; },
    needsOff: () => { NEEDS_ON = false; return true; },
    needsOn: () => { NEEDS_ON = true; CLOCK_LAST = nowMs(); return true; },
    has: (id) => CHAR.has(String(id)),
    count: () => ORDER.length,
    reset: function () { CHAR.clear(); ORDER.length = 0; BODIES = []; BODIES_STALE = true; NEEDS.clear(); CLOCK_MIN = null; CLOCK_LAST = 0; },
  };
})();
