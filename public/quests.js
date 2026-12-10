/* quests.js - quests that come out of a situation rather than a list: an offer from a character who has
 * a reason, stages that check the act and not the arrival, and chains that carry state between stages.
 *
 * Owner: the quest layer. This file and quests.css are its to change.
 *
 * The city (public/room-client.js) calls only this, and the call sites are frozen:
 *   Quests.offer(npcId)          -> a character has something to ask. Return true if the layer offered
 *                                   something (it then owns the card and the line), false to let the
 *                                   city's own chain run.
 *   Quests.accept(id)            -> the player took it
 *   Quests.progress(id, event)   -> an act happened: { act: 'hand-in', item: 'عيش' } and so on. Return
 *                                   true if the layer consumed the event, false to let the city finish it
 *   Quests.questState(id)        -> 'offered' | 'active' | 'done' | 'failed' | null
 *   Quests.snapshot() / restore(s)
 *
 * And the city hands the layer the bag itself, because a quest that asks for a bottle has to take it
 * out of the player's hand, not just look at it:
 *   Quests.city({ bag(), setBag(inv), say(npcId, text, ms), bubbleMe(text, ms) })
 *
 * Until the layer lands every hook answers false/empty, so the chain that exists today is untouched.
 */
(function () {
  // `state` is deliberately not in this list: the quest layer registers its own state getter there,
  // and a second meaning on the same name is how two halves of one surface disagree. The city asks
  // about one quest by id with questState(id), which is a different question from "what is the state"
  const impl = { offer: null, accept: null, progress: null, questState: null, state: null, snapshot: null, restore: null, city: null };
  let CITY = null;
  window.Quests = {
    version: 1,
    use(i) { for (const k of Object.keys(impl)) if (i && typeof i[k] === 'function') impl[k] = i[k]; },
    offer(npcId) { return impl.offer ? !!impl.offer(npcId) : false; },
    accept(id) { return impl.accept ? impl.accept(id) : false; },
    progress(id, event) { return impl.progress ? !!impl.progress(id, event) : false; },
    questState(id) { return impl.questState ? impl.questState(id) : null; },
    snapshot() { return impl.snapshot ? impl.snapshot() : null; },
    restore(s) { return impl.restore ? impl.restore(s) : null; },
    city(api) { CITY = api; if (impl.city) impl.city(api); },
    get bag() { return CITY && CITY.bag ? CITY.bag() : {}; },
    setBag(inv) { return CITY && CITY.setBag ? CITY.setBag(inv) : false; },
    say(id, text, ms) { return CITY && CITY.say ? CITY.say(id, text, ms) : false; },
    bubbleMe(text, ms) { return CITY && CITY.bubbleMe ? CITY.bubbleMe(text, ms) : false; },
  };
})();

(function () {
  'use strict';

  const TICK_MS = 220;
  const STATE_KEY = 'q2-state';
  const ATLAS_KEY = 'q2-atlas';
  const CITY_INV = 'room-inv';       // where the city persists the bag, read-only fallback
  const CITY_BOXES = 'room-boxes';   // where the city persists every container it has seeded

  const now = () => Date.now();
  const LOG = (m) => { try { console.warn('[Quests] ' + m); } catch (e) {} };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  // a container is a list of names; the bag is a map of name -> how many. One counter for both.
  const counts = (v) => {
    if (Array.isArray(v)) { const m = {}; for (const x of v) m[x] = (m[x] || 0) + 1; return m; }
    return (v && typeof v === 'object') ? v : {};
  };
  const gone = (a, b) => { const A = counts(a), B = counts(b), out = []; for (const k of Object.keys(A)) { const d = (A[k] || 0) - (B[k] || 0); for (let i = 0; i < d; i++) out.push(k); } return out; };
  const clone = (o) => { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } };
  const AR = (n) => String(n).split('').map((d) => '٠١٢٣٤٥٦٧٨٩'[+d] || d).join('');

  // ---------- the city's handover, and the fallbacks when it is not wired yet ----------
  const CITY = { bag: null, setBag: null, say: null, bubbleMe: null };
  function city(h) {
    if (!h) return false;
    for (const k of Object.keys(CITY)) if (typeof h[k] === 'function') CITY[k] = h[k];
    return true;
  }

  // the hand-written chain's own state, when the city hands it over. Read only, and only so a generated
  // errand never steps on a chain the player is already in the middle of.
  const HAND = { state: null, stage: null };
  function use(h) {
    if (!h) return false;
    for (const k of Object.keys(HAND)) if (typeof h[k] === 'function') HAND[k] = h[k];
    return true;
  }
  // the city pushes the hand-written chain's own state in through use(), which lands on the same name as
  // this layer's status hook. Either way of reaching it says the same thing: is a chain already running.
  function handBusy() {
    const busy = (fn) => {
      try {
        const st = fn && fn();
        if (!st || typeof st !== 'object') return false;
        for (const k of Object.keys(st)) if (st[k] === 'active') return true;
      } catch (e) {}
      return false;
    };
    if (busy(HAND.state)) return true;
    // the city keeps its own chain in localStorage and no longer hands it over, so read it where it lives.
    // Read only: nothing here writes that key.
    return busy(() => load('room-quests', {}));
  }

  // ---------- the world, read only ----------
  const W = {
    room() { try { return window.__room || null; } catch (e) { return null; } },
    pos() { const r = this.room(); try { return r && r.pos ? r.pos() : null; } catch (e) { return null; } },
    scene() { const r = this.room(); try { return r && r.scene ? r.scene() : null; } catch (e) { return null; } },
    targets() { const r = this.room(); try { const t = r && r.tgt ? r.tgt() : null; return t || []; } catch (e) { return []; } },
    ready() { return !!(this.pos() && this.scene()); },
    key() { const sc = this.scene(); if (!sc) return null; return sc.kind === 'city' ? 'city' : (sc.bid + '/' + sc.rid); },
    // the bag: the handover when the city gave us one, otherwise the copy the city itself saves on every
    // change. Reading the saved copy is not a second truth: it is the same object, written by the city.
    bag() {
      try { if (CITY.bag) return CITY.bag() || {}; } catch (e) { LOG('bag read failed'); }
      return load(CITY_INV, {});
    },
    writeBag(mut) {
      if (!CITY.setBag) return false;
      try { const inv = this.bag(); mut(inv); for (const k of Object.keys(inv)) if (!(inv[k] > 0)) delete inv[k]; CITY.setBag(inv); return true; } catch (e) { LOG('bag write failed'); return false; }
    },
    // every container the city has ever seeded, by id, with what is in it right now. The ids come from the
    // atlas (places the player has stood in) as well as the city's own saved map, because a container the
    // player is looking at must have a baseline before he takes anything out of it.
    boxes() {
      const out = load(CITY_BOXES, {});
      for (const key of Object.keys(atlas)) {
        const A = atlas[key]; if (!A || !A.containers) continue;
        for (const id of Object.keys(A.containers)) if (!out[id]) out[id] = [];
      }
      try { const P = window.Props; if (P && P.contents) for (const id of Object.keys(out)) { const c = P.contents(id); if (c && c.length !== undefined) out[id] = c.slice(); } } catch (e) {}
      return out;
    },
    contents(id) {
      try { const P = window.Props; if (P && P.contents) { const c = P.contents(id); if (c && c.length !== undefined) return c.slice(); } } catch (e) {}
      const b = load(CITY_BOXES, {}); return (b[id] || []).slice();
    },
    doors() { try { return (window.ART_DOORS || []).slice(); } catch (e) { return []; } },
  };

  // a spot the atlas only learns by using it: the city computes these targets instead of listing them
  function learnActSpot(kind, want) {
    try {
      const key = W.key(), p = W.pos();
      if (!key || !p) return;
      const A = atlas[key] || (atlas[key] = { name: '', containers: {}, people: {}, doors: {}, spots: {}, at: 0 });
      const sp = A.spots || (A.spots = {});
      const id = kind + '@' + Math.round(p.x) + ',' + Math.round(p.y);
      sp[id] = { kind, label: want, name: '', x: Math.round(p.x), y: Math.round(p.y), at: now() };
      save(ATLAS_KEY, atlas);
    } catch (e) { LOG('learnActSpot: ' + e); }
  }

  function personName(id) {
    const s = String(id);
    if (s.indexOf('ped-') === 0) return s.slice(4);
    try { const el = document.querySelector('[data-rid="' + s.replace(/["\\]/g, '\\$&') + '"] .nmx'); if (el && el.textContent) return el.textContent.trim(); } catch (e) {}
    return s;
  }
  function personJob(id) {
    try { const el = document.querySelector('[data-rid="' + String(id).replace(/["\\]/g, '\\$&') + '"] .tag'); if (el && el.textContent) return el.textContent.trim(); } catch (e) {}
    return '';
  }

  // ---------- the atlas: what the player has seen, so a quest can be planned from the world ----------
  // Nothing here is invented. A container exists in the atlas because the player stood in that room and
  // the room's furniture was in front of him; the contents are the city's own live lists.
  const atlas = load(ATLAS_KEY, {});
  let atlasDirty = false;

  function sceneName(key) {
    if (!key) return '';
    if (key === 'city') return 'الشارع';
    const A = atlas[key];
    if (A && A.name) return A.name;
    const bid = String(key).split('/')[0];
    const d = W.doors().find((x) => x.id === bid);
    return d ? d.name : 'جوه';
  }
  function bidOf(key) { return key && key !== 'city' ? String(key).split('/')[0] : null; }

  function scanScene() {
    const sc = W.scene(); if (!sc) return;
    const key = W.key(); if (!key) return;
    const A = atlas[key] || (atlas[key] = { name: '', kind: sc.kind, bid: sc.bid || null, rid: sc.rid || null, containers: {}, people: {}, doors: {}, at: 0 });
    A.at = now(); A.kind = sc.kind; A.bid = sc.bid || null; A.rid = sc.rid || null;
    if (sc.kind === 'city') A.name = 'الشارع';
    else {
      const d = W.doors().find((x) => x.id === sc.bid);
      A.name = d ? d.name : (A.name || 'جوه');
    }
    for (const t of W.targets()) {
      if (t.kind === 'drawer') {
        const c = A.containers[t.id] || (A.containers[t.id] = {});
        c.label = String(t.label || 'افتح').replace(/^افتح\s*/, '') || 'الرف';
        c.x = t.x; c.y = t.y; c.at = now();
        const items = W.contents(t.id);
        if (items.length || !c.items) c.items = items;
        atlasDirty = true;
      } else if (t.kind === 'talk') {
        const p = A.people[t.id] || (A.people[t.id] = {});
        const nm = personName(t.id);
        p.name = nm; p.job = personJob(t.id) || p.job || '';
        p.x = t.x; p.y = t.y; p.at = now();
        atlasDirty = true;
      } else if (t.kind === 'sit' || t.kind === 'water' || t.kind === 'print' || t.kind === 'board' || t.kind === 'car' || t.kind === 'station') {
        const sp = A.spots || (A.spots = {});
        sp[t.id] = { kind: t.kind, label: t.label || '', name: t.name || '', x: t.x, y: t.y, at: now() };
        atlasDirty = true;
      } else if (t.kind === 'door') {
        A.doors[t.id] = { to: t.to, label: t.label || '', x: t.x, y: t.y };
      }
    }
    if (atlasDirty) { atlasDirty = false; save(ATLAS_KEY, atlas); }
  }

  // every container we know, wherever it is
  function sourcesFor(item) {
    const out = [];
    for (const key of Object.keys(atlas)) {
      const A = atlas[key]; if (!A || !A.containers) continue;
      for (const id of Object.keys(A.containers)) {
        const c = A.containers[id]; if (!c) continue;
        const live = W.contents(id);
        const items = live.length ? live : (c.items || []);
        if (items.indexOf(item) >= 0) out.push({ key, id, label: c.label || 'الرف', item, items });
      }
    }
    return out;
  }
  // the city's own station list, by id: the target list drops the name, the art layer keeps it
  function stationName(id) {
    try {
      const a = window.ART_STATIONS || [];
      for (const st of a) if (st && st.id === id) return st.name || '';
    } catch (e) {}
    return '';
  }

  // the places where a thing can only be finished by doing it: a seat, a water point, a printer
  function spotsFor(kind, notKey) {
    const out = [];
    for (const key of Object.keys(atlas)) {
      if (notKey && key === notKey) continue;
      const A = atlas[key]; if (!A || !A.spots) continue;
      for (const id of Object.keys(A.spots)) {
        const sp = A.spots[id];
        if (sp && sp.kind === kind) out.push({ key, id, label: sp.label, name: sp.name || stationName(id), x: sp.x, y: sp.y, kind });
      }
    }
    return out;
  }
  function peopleKnown() {
    const out = [];
    for (const key of Object.keys(atlas)) {
      const A = atlas[key]; if (!A || !A.people) continue;
      for (const id of Object.keys(A.people)) {
        const p = A.people[id]; if (!p || !p.name) continue;
        out.push({ key, id, name: p.name, job: p.job || '', x: p.x, y: p.y, at: p.at || 0 });
      }
    }
    return out;
  }
  // where that person is right now, but only if he is in the room the player is standing in
  function personPos(id) {
    for (const t of W.targets()) if (t.kind === 'talk' && t.id === id) return { x: t.x, y: t.y };
    return null;
  }

  // ---------- what the world did, in events ----------
  const queue = [];
  let lastBag = null, lastBoxes = null, lastKey = null, lastWorld = null, quietUntil = 0;

  function feed(ev) {
    if (!ev || !ev.k) return;
    queue.push(ev);
    if (queue.length > 40) queue.shift();
    const q = S.q;
    if (!q || q.st !== 'active') return;
    const st = q.stages[q.i]; if (!st) return;
    const K = KIND[st.k];
    if (K && K.on) {
      const res = K.on(st, q, ev);
      if (res) { react(q, st, res); return; }
    }
    // a thing leaving his hand is a fact about the whole errand, not one stage: remember it, and unless this
    // stage is the one that used the thing up, go back to where he can pick it up again
    if (ev.k === 'lose' && ev.item && q.ev && q.ev.took && q.ev.took.item === ev.item) {
      q.ev.lost = true;
      if (st.item === ev.item && !(K && K.uses)) broke(q, st);
    }
  }

  function react(q, st, res) {
    if (!res) return;
    if (res === 'done') advance(q);
    else if (res === 'broken') broke(q, st);
    else if (typeof res === 'string' && res.indexOf('wrong:') === 0) {
      const got = res.slice(6);
      note(q, 'ده ' + got + ' مش ' + st.item + '. ' + st.item + ' هو اللي مطلوب.');
    }
  }

  function scan() {
    if (!W.ready()) return;
    scanScene();
    const key = W.key();
    if (key !== lastKey) { const sc = W.scene() || {}; const from = lastKey; lastKey = key; feed({ k: 'scene', key, bid: sc.bid || null, from, at: now() }); }

    const bag = W.bag();
    const boxes = W.boxes();
    const world = (function () { try { const P = window.Props; return P && P.snapshot ? P.snapshot() : null; } catch (e) { return null; } })();

    // a container lost something, or gained something: one event each, so a take can be paired with the bag
    if (boxes && lastBoxes) {
      for (const id of Object.keys(boxes)) {
        const a = lastBoxes[id] || [], b = boxes[id] || [];
        for (const item of gone(a, b)) feed({ k: 'take', container: id, item, at: now() });
        for (const item of gone(b, a)) feed({ k: 'put', container: id, item, at: now() });
      }
    }
    if (bag && lastBag && now() > quietUntil) {
      for (const item of gone(bag, lastBag)) feed({ k: 'bag', item, d: -1, at: now() });
      for (const item of gone(lastBag, bag)) feed({ k: 'bag', item, d: 1, at: now() });
      // something left his hands without a container taking it: dropped, eaten, or used. Either way he is
      // not carrying it any more, which is the only thing a stage needs to know.
      for (const item of gone(lastBag, bag)) {
        const intoBox = boxes && Object.keys(boxes).some((id) => (counts(boxes[id])[item] || 0) > (counts((lastBoxes || {})[id])[item] || 0));
        if (!intoBox) feed({ k: 'lose', item, at: now() });
      }
    }
    // a thing appeared on the ground where he is standing: that is what a drop looks like from outside
    if (world && lastWorld) {
      const before = lastWorld.length, after = world.length;
      if (after > before) { const p = W.pos(); for (const o of world) if (p && dist(o.x, o.y, p.x, p.y) < 70) feed({ k: 'lose', item: o.item, at: now() }); }
    }

    lastBag = clone(bag); lastBoxes = clone(boxes); lastWorld = world ? world.slice() : null;
    pollStages();
  }

  // stages that are proved by standing still and holding on, rather than by an event
  function pollStages() {
    const q = S.q;
    if (!q || q.st !== 'active') return;
    const st = q.stages[q.i]; if (!st) return;
    const K = KIND[st.k];
    if (K && K.poll) react(q, st, K.poll(st, q));
  }

  // ---------- the twelve stage kinds ----------
  // on(st, q, ev) -> 'done' | 'broken' | 'wrong:<item>' | null     (an event arrived)
  // poll(st, q)   -> 'done' | 'broken' | null                      (checked on the tick)
  // text(st)      -> the line on the card for this stage
  // hint(st)      -> what to do about it, in one line
  const KIND = {
    take: {
      text: (st) => 'خد ' + st.item + ' من ' + st.label,
      hint: (st) => (st.sceneName ? st.sceneName + ': ' : '') + 'افتح ' + st.label + ' وخد ' + st.item + '.',
      on: (st, q, ev) => {
        if (ev.k !== 'take' || ev.container !== st.container) return null;
        if (ev.item !== st.item) return 'wrong:' + ev.item;
        q.ev.took = { item: st.item, container: st.container, at: now() };
        q.ev.lost = false;
        return 'done';
      },
    },
    carry: {
      text: (st) => 'وصّل ' + st.item + ' لـ' + st.name,
      hint: (st) => (st.place ? st.place + ': ' : '') + 'روح لـ' + st.name + ' وهو معاك.',
      poll: (st, q) => {
        if (q.ev.lost) return 'broken';
        if (!q.ev.took || q.ev.took.item !== st.item) return null;
        const bag = W.bag() || {};
        if (!(bag[st.item] > 0)) return 'broken';
        if (W.key() !== st.scene) return null;
        const p = W.pos(), pp = personPos(st.person);
        if (!p || !pp) return null;
        return dist(p.x, p.y, pp.x, pp.y) < 130 ? 'done' : null;
      },
    },
    give: {
      text: (st) => 'سلّم ' + st.item + ' لـ' + st.name,
      hint: (st) => 'اقف قصاد ' + st.name + ' واضغط «اتكلم».',
      on: (st, q, ev) => {
        if (ev.k !== 'act' || ev.want !== 'اتكلم') return null;
        if (!ev.target || ev.target.id !== st.person) return null;
        // the proof is the thing still in his hand at the moment he presses it, and it having been taken
        // from where the quest said, not from somewhere else on the way
        if (!q.ev.took || q.ev.took.item !== st.item || q.ev.lost) return 'broken';
        const bag = W.bag() || {};
        if (!(bag[st.item] > 0)) return 'broken';
        const handed = W.writeBag((inv) => { inv[st.item] = (inv[st.item] || 0) - 1; if (st.reward) inv[st.reward] = (inv[st.reward] || 0) + 1; });
        quietUntil = now() + 1200;   // our own write is not the player losing the thing
        if (handed) lastBag = clone(W.bag());
        // a man who took the thing answers as the man who has it from now on, and the errand is not
        // finished until the giver has heard about it
        if (st.deliver) {
          q.ev.delivered = { to: st.person, at: now() };
          if (!S.delivered) S.delivered = {};
          S.delivered[st.person] = { text: 'وصل ' + st.item + '، قول لـ' + (st.giverName || 'صاحبه') + ' إنه في إيدي.', until: now() + 20 * 60000 };
          saveState();
        }
        return 'done';
      },
    },
    report: {
      // the last leg of a return errand: he has to come back and say it, and the only proof that there is
      // anything to report is that the thing left his hand into the other man's
      text: (st) => 'ارجع قول لـ' + st.name + ' إن ' + st.item + ' وصل',
      hint: (st) => (st.place ? st.place + ': ' : '') + 'روح لـ' + st.name + ' واضغط «اتكلم» وقوله إن ' + st.item + ' وصل.',
      on: (st, q, ev) => {
        if (ev.k !== 'act' || ev.want !== 'اتكلم') return null;
        if (!ev.target || ev.target.id !== st.person) return null;
        if (!q.ev || !q.ev.delivered) return null;   // he has not handed it over yet
        const bag = W.bag() || {};
        if (bag[st.item] > 0) return null;           // still carrying it: nothing was delivered
        if (st.reward) {
          W.writeBag((inv) => { inv[st.reward] = (inv[st.reward] || 0) + 1; });
          quietUntil = now() + 1200;
          lastBag = clone(W.bag());
        }
        return 'done';
      },
    },
    talk: {
      text: (st) => 'اتكلم مع ' + st.name,
      hint: (st) => (st.place ? st.place + ': ' : '') + 'روح لـ' + st.name + ' واضغط «اتكلم».',
      on: (st, q, ev) => (ev.k === 'act' && ev.want === 'اتكلم' && ev.target && ev.target.id === st.person) ? 'done' : null,
    },
    enter: {
      text: (st) => 'ادخل ' + (st.place || 'جوه'),
      hint: (st) => (st.place ? 'الباب بتاع ' + st.place + ' على الشارع.' : 'روح للمكان اللي فيه ' + (st.item || 'الحاجة') + '.'),
      on: (st, q, ev) => {
        if (!st.bid) return (ev.k === 'scene') ? 'done' : null;
        return (ev.k === 'scene' && ev.bid && ev.bid === st.bid) ? 'done' : null;
      },
      // the door event is one proof; standing in the place is the other, and it is the one that holds when
      // the step is only "get out to the street" and there is no door id to name
      poll: (st) => (st.scene && W.key() === st.scene) ? 'done' : null,
    },
    sit: {
      text: (st) => 'اقعد شوية' + (st.label && st.label !== 'اقعد' ? ' على ' + st.label : ''),
      hint: () => 'دوس «اقعد»، واستنى شوية، وبعدين «قوم».',
      on: (st, q, ev) => {
        if (ev.k !== 'act') return null;
        if (ev.want === 'اقعد') { st._sat = now(); st._x = (W.pos() || {}).x; st._y = (W.pos() || {}).y; return null; }
        if (ev.want === 'قوم' && st._sat) return (now() - st._sat > 1800) ? 'done' : null;
        return null;
      },
      poll: (st, q) => {
        if (!st._sat) return null;
        const p = W.pos(); if (!p) return null;
        if (dist(p.x, p.y, st._x, st._y) > 40) { st._sat = 0; }   // he stood up and walked off: that is not sitting
        return null;
      },
    },
    drink: {
      text: () => 'اشرب مياه',
      hint: () => 'الحنفية أو المبرد اللي جنبك.',
      on: (st, q, ev) => (ev.k === 'act' && ev.want === 'اشرب مياه') ? 'done' : null,
    },
    print: {
      text: () => 'اطبع ورقة',
      hint: () => 'الطابعة في المكتب.',
      on: (st, q, ev) => {
        if (ev.k !== 'act' || ev.want !== 'اطبع ورقة') return null;
        st._asked = now(); return null;
      },
      poll: (st, q) => {
        if (!st._asked || now() - st._asked > 4000) return null;
        const bag = W.bag() || {};
        if (!(bag['ورقة'] > 0)) return null;
        // it came out of the printer into his hand: from here the chain can carry it and hand it over
        q.ev = { took: { item: 'ورقة', at: now() }, lost: false };
        st.item = 'ورقة';
        return 'done';
      },
    },
    wash: {
      text: (st) => (st.item ? 'اغسل وهات ' + st.item : 'اغسل الهدوم'),
      hint: () => 'الغسالات في المغسلة، على نفس الرصيف.',
      on: (st, q, ev) => {
        // the button may say «اغسل» or «اغسل في الغسالة ١»: what matters is that it was a machine
        if (ev.k === 'act' && String(ev.want).indexOf('اغسل') === 0) { st._asked = now(); return null; }
        return null;
      },
      poll: (st, q) => {
        if (!st._asked || now() - st._asked > 9000) return null;
        const bag = W.bag() || {};
        if (!(bag['قميص نضيف'] > 0)) return null;
        q.ev = { took: { item: 'قميص نضيف', at: now() }, lost: false };
        st.item = 'قميص نضيف';
        return 'done';
      },
    },
    ride: {
      // the act button says «اركب» and «انزل» and never names the station, so the proof is the ride itself:
      // he got on at one place, the train put him down far from it, and he got off there
      text: (st) => (st.leg === 'alight' ? 'انزل في محطة تانية' : 'اركب القطر من ' + (st.name || 'المحطة')),
      hint: (st) => (st.leg === 'alight'
        ? 'استنى القطر يقف في المحطة اللي بعدها وانزل.'
        : 'المحطة على الجسر. استنى القطر يقف قصادك واركب.'),
      on: (st, q, ev) => {
        if (ev.k !== 'act') return null;
        const p = W.pos() || { x: 0, y: 0 };
        if (st.leg !== 'alight') {
          if (ev.want !== 'اركب') return null;
          q.ev.board = { x: p.x, y: p.y, at: now(), station: st.spot || '' };
          return 'done';
        }
        if (ev.want !== 'انزل' || !q.ev.board) return null;
        return (dist(p.x, p.y, q.ev.board.x, q.ev.board.y) > 400) ? 'done' : null;
      },
    },
    drive: {
      text: (st) => (st._in ? 'سوق العربية شوية' : 'اركب عربية'),
      hint: () => 'فيه عربيات واقفة على الرصيف. اركب واحدة، سوقها، وانزل.',
      on: (st, q, ev) => {
        if (ev.k !== 'act') return null;
        const p = W.pos() || { x: 0, y: 0 };
        if (ev.want === 'اسوق') { st._in = true; st._x = p.x; st._y = p.y; return null; }
        if (ev.want === 'انزل' && st._in) {
          st._in = false;
          return (dist(p.x, p.y, st._x, st._y) > 180) ? 'done' : null;
        }
        return null;
      },
    },
    eat: {
      uses: true,
      // a bottle is drunk, a biscuit is eaten: the card should say the thing a person would say
      text: (st) => (DRINK[st.item] ? 'اشرب ' : 'كل ') + (st.item || 'حاجة'),
      hint: (st) => 'افتح الشنطة واضغط على ' + (st.item || 'الأكل') + '.',
      on: (st, q, ev) => {
        if (ev.k !== 'lose' || !ev.item) return null;
        if (st.item && ev.item !== st.item) return null;
        return FOOD[ev.item] ? 'done' : null;
      },
    },
  };
  const FOOD = { 'بسكوتة': 1, 'كحك': 1, 'عيش': 1, 'شاي': 1, 'قهوة': 1, 'عصير': 1, 'مياه': 1 };
  const DRINK = { 'شاي': 1, 'قهوة': 1, 'عصير': 1, 'مياه': 1 };

  // ---------- the generator ----------
  // What a person wants comes from what he does, and what can be fetched comes from the atlas. A chain is
  // only built from parts the atlas can actually support, so a quest is never a promise the world cannot
  // keep.
  const WANTS = {
    shopper: ['مياه', 'عصير', 'شاي', 'بسكوتة', 'عيش', 'كحك', 'قهوة', 'دوا', 'لبان'],
    worker: ['ورقة', 'قلم', 'ملف', 'ختم', 'شاحن', 'شاشة', 'سماعة', 'كتاب', 'كشكول', 'مفتاح', 'دوا', 'قهوة', 'مياه'],
    any: ['مياه', 'عصير', 'شاي', 'بسكوتة', 'عيش', 'كحك', 'قهوة', 'دوا', 'ورقة', 'قلم', 'كتاب', 'كشكول', 'ملف', 'ختم', 'شاحن', 'شاشة', 'سماعة', 'مفتاح', 'لبان', 'جرنال', 'قميص نضيف'],
  };
  function wants(job) {
    const j = String(job || '');
    if (/زبون|طالب|مسافر|قاعد|رايح|عيل|ست|راجل/.test(j)) return WANTS.shopper;
    if (/صاحب|صيدلان|موظف|عامل|سواق|مطور|مدرس|دكتور|مهندس/.test(j)) return WANTS.worker;
    return WANTS.any;
  }
  function rewardFor(key) {
    const A = atlas[key];
    if (!A || !A.containers) return '';
    for (const id of Object.keys(A.containers)) {
      const items = W.contents(id);
      const it = items.find((x) => FOOD[x]);
      if (it) return it;
    }
    return '';
  }

  // the chain: the thing, where it comes from, who it goes to, and the stages that prove each part
  function buildStages(spec, fromKey) {
    const st = [];
    // an act, then what follows from it: a printed paper is carried back and handed over, a chair and a
    // glass of water are finished by themselves
    if (spec.shape === 'eat') {
      if (spec.src.key !== fromKey) st.push({ k: 'enter', bid: bidOf(spec.src.key), scene: spec.src.key, place: sceneName(spec.src.key) });
      st.push({ k: 'take', item: spec.item, container: spec.src.id, label: spec.src.label, scene: spec.src.key, sceneName: sceneName(spec.src.key) });
      st.push({ k: 'eat', item: spec.item, scene: spec.src.key });
      return st;
    }
    if (spec.shape === 'print' || spec.shape === 'wash' || spec.shape === 'drink' || spec.shape === 'sit' || spec.shape === 'ride' || spec.shape === 'drive') {
      if (spec.src.key !== fromKey) st.push({ k: 'enter', bid: bidOf(spec.src.key), scene: spec.src.key, place: sceneName(spec.src.key) });
      st.push({ k: spec.shape, scene: spec.src.key, spot: spec.src.id, label: spec.src.label, name: spec.src.name || '', item: spec.item || '' });
      if (spec.shape === 'ride') {
        st[st.length - 1].leg = 'board';
        st.push({ k: 'ride', leg: 'alight', scene: spec.src.key, spot: spec.src.id, label: spec.src.label, name: spec.src.name || '' });
      }
      if (spec.shape === 'drive') st.push({ k: 'drive', scene: spec.src.key, spot: spec.src.id, label: spec.src.label });
      if (spec.dest && spec.dest.key) {
        if (spec.dest.key !== spec.src.key) st.push({ k: 'enter', bid: bidOf(spec.dest.key), scene: spec.dest.key, place: sceneName(spec.dest.key) });
        if (spec.item) {
          st.push({ k: 'carry', item: spec.item, person: spec.dest.id, name: spec.dest.name, scene: spec.dest.key, place: sceneName(spec.dest.key) });
          st.push({ k: 'give', item: spec.item, person: spec.dest.id, name: spec.dest.name, scene: spec.dest.key, reward: spec.reward || '' });
        } else {
          st.push({ k: 'talk', person: spec.dest.id, name: spec.dest.name, place: sceneName(spec.dest.key) });
        }
      }
      return st;
    }
    // a return errand: the thing goes to a second person, and the errand only closes when he comes back
    // and tells the giver it arrived. Delivering it is not the end of it
    if (spec.shape === 'return') {
      if (spec.src.key !== fromKey) st.push({ k: 'enter', bid: bidOf(spec.src.key), scene: spec.src.key, place: sceneName(spec.src.key) });
      st.push({ k: 'take', item: spec.item, container: spec.src.id, label: spec.src.label, scene: spec.src.key, sceneName: sceneName(spec.src.key) });
      if (spec.dest.key !== spec.src.key) st.push({ k: 'enter', bid: bidOf(spec.dest.key), scene: spec.dest.key, place: sceneName(spec.dest.key) });
      st.push({ k: 'carry', item: spec.item, person: spec.dest.id, name: spec.dest.name, scene: spec.dest.key, place: sceneName(spec.dest.key) });
      st.push({ k: 'give', item: spec.item, person: spec.dest.id, name: spec.dest.name, scene: spec.dest.key, reward: '', deliver: true, giverName: spec.giver.name });
      if (spec.dest.key !== fromKey) st.push({ k: 'enter', bid: bidOf(fromKey), scene: fromKey, place: sceneName(fromKey) });
      st.push({ k: 'report', item: spec.item, person: spec.giver.id, name: spec.giver.name, scene: fromKey, place: sceneName(fromKey), reward: spec.reward || '' });
      return st;
    }
    if (spec.src.key !== fromKey) st.push({ k: 'enter', bid: bidOf(spec.src.key), scene: spec.src.key, place: sceneName(spec.src.key) });
    st.push({ k: 'take', item: spec.item, container: spec.src.id, label: spec.src.label, scene: spec.src.key, sceneName: sceneName(spec.src.key) });
    if (spec.dest.key !== spec.src.key) st.push({ k: 'enter', bid: bidOf(spec.dest.key), scene: spec.dest.key, place: sceneName(spec.dest.key) });
    st.push({ k: 'carry', item: spec.item, person: spec.dest.id, name: spec.dest.name, scene: spec.dest.key, place: sceneName(spec.dest.key) });
    st.push({ k: 'give', item: spec.item, person: spec.dest.id, name: spec.dest.name, scene: spec.dest.key, reward: spec.reward || '' });
    return st;
  }

  function planFrom(giverId, giverName, giverJob) {
    const here = W.key();
    if (!here) return null;
    const cands = [];
    const people = peopleKnown().filter((p) => p.id !== giverId);

    // (1) carry something to somebody else: the shape Amr named first. The person has to be one the atlas
    // knows, and the thing has to come from a place other than the one he is standing in, or there is no
    // carrying to do.
    for (const dest of people) {
      const list = wants(dest.job);
      for (const item of list) {
        for (const src of sourcesFor(item)) {
          if (src.key === dest.key) continue;
          cands.push({ shape: 'deliver', item, src, dest, weight: 3 + (src.key === here ? 2 : 0) + (dest.key !== 'city' ? 1 : 0) });
          // the same trip, but the errand is not over when the thing leaves his hand: he has to come back
          // and say it arrived. Weighted below a plain delivery so the two do not become the same errand
          cands.push({ shape: 'return', item, src, dest, weight: 2.4 + (src.key === here ? 1.4 : 0) + (dest.key !== 'city' ? 0.6 : 0) });
        }
      }
    }
    // (2) fetch it for the man asking, when the atlas has no second person yet
    for (const item of wants(giverJob)) {
      for (const src of sourcesFor(item)) {
        if (src.key === here) continue;   // he can reach it himself; that is not an errand
        cands.push({ shape: 'fetch', item, src, dest: { key: here, id: giverId, name: giverName, job: giverJob }, weight: 2 });
      }
    }
    // (3) an errand only an act can finish, in a place the atlas knows: print a paper and bring it back,
    // drink a glass of water, sit down for a minute. Nothing here is invented: if the atlas has not stood
    // in front of the printer or the cooler, the chain is not offered.
    const asker = { key: here, id: giverId, name: giverName, job: giverJob };
    // (4) take something to eat and eat it. The last stage is the food leaving his hand, which is the only
    // thing that proves eating rather than carrying.
    for (const item of Object.keys(FOOD)) {
      for (const src of sourcesFor(item)) {
        if (src.key === here) continue;
        cands.push({ shape: 'eat', item, src, dest: asker, weight: 2.2 });
      }
    }
    for (const s of spotsFor('wash', here)) cands.push({ shape: 'wash', item: 'قميص نضيف', src: s, dest: asker, weight: 2.6 });
    for (const s of spotsFor('print', here)) cands.push({ shape: 'print', item: 'ورقة', src: s, dest: asker, weight: 3.2 });
    for (const s of spotsFor('station', here)) cands.push({ shape: 'ride', item: '', src: s, dest: asker, weight: 1.6 });
    for (const s of spotsFor('car', here)) cands.push({ shape: 'drive', item: '', src: s, dest: asker, weight: 1.2 });
    for (const s of spotsFor('water', here)) cands.push({ shape: 'drink', item: '', src: s, dest: asker, weight: 1.6 });
    for (const s of spotsFor('sit', here)) cands.push({ shape: 'sit', item: '', src: s, dest: asker, weight: 1.4 });
    if (S.force) for (let i = cands.length - 1; i >= 0; i--) if (cands[i].shape !== S.force) cands.splice(i, 1);
    if (!cands.length) return null;

    // never the same thing twice in a row: the signature is who, what, from where, to whom
    const recent = (S.hist || []).slice(-14).map((h) => h.sig);
    const shapeLast = (S.hist || []).length ? S.hist[S.hist.length - 1].shape : '';
    const giverLast = (S.hist || []).length ? S.hist[S.hist.length - 1].giver : '';
    const scored = cands.map((c) => {
      const sig = [giverId, c.item, c.src.id, c.dest.id].join('|');
      let w = c.weight;
      if (recent.indexOf(sig) >= 0) w -= 12;
      if (c.shape === shapeLast) w -= 2;
      if (c.dest.id === giverLast) w -= 1;
      if (S.skip && S.skip[sig] && now() - S.skip[sig] < 12 * 60000) w -= 20;
      return { c, sig, w: w + Math.random() };
    }).sort((a, b) => b.w - a.w);
    const pick = scored[0];
    if (pick.w < -8) return null;

    const c = pick.c;
    c.reward = rewardFor(c.dest.key);
    c.giver = { key: here, id: giverId, name: giverName };
    const stages = buildStages(c, here);
    const title = c.shape === 'return' ? ('وصّل ' + c.item + ' لـ' + c.dest.name + ' وارجع قول لـ' + giverName)
      : c.shape === 'wash' ? ('قميص نضيف لـ' + giverName)
      : c.shape === 'ride' ? ('مشوار بالقطر لـ' + giverName)
      : c.shape === 'eat' ? ((DRINK[c.item] ? 'شربة ' : 'أكل ') + c.item + ' لـ' + giverName)
      : c.shape === 'print' ? ('ورقة مطبوعة لـ' + giverName)
      : c.shape === 'drink' ? 'شربة مياه لـ' + giverName
        : c.shape === 'sit' ? 'اقعد شوية لـ' + giverName
          : (c.item + ' لـ' + c.dest.name);
    const why = c.shape === 'return'
      ? (giverName + ' بيقولك خد ' + c.item + ' من ' + c.src.label + ' في ' + sceneName(c.src.key) + ' ووصّله لـ' + c.dest.name + '، وبعدين ارجع كلمني وقولّي إنه وصل.')
      : c.shape === 'wash'
      ? (giverName + ' محتاج قميص نضيف. الغسالات على الرصيف، حط الهدوم واستنى الغسيل يخلص وهاته.')
      : c.shape === 'ride'
      ? (giverName + ' بيقولك اركب القطر من ' + (c.src.name || 'المحطة') + ' وانزل في محطة تانية وارجع كلمني. المحطة على الجسر.')
      : c.shape === 'eat'
      ? (giverName + ' بيقولك خد ' + c.item + ' من ' + c.src.label + ' في ' + sceneName(c.src.key) + ' وكله، انت شكلك جعان.')
      : c.shape === 'print'
      ? (giverName + ' محتاج ورقة مطبوعة. الطابعة في ' + sceneName(c.src.key) + '، اطبعها وهاتها.')
      : c.shape === 'drink'
        ? (giverName + ' شايفك تعبان: روح اشرب مياه من ' + sceneName(c.src.key) + ' وارجع كلمني.')
        : c.shape === 'sit'
          ? (giverName + ' بيقولك اقعد شوية على ' + (c.src.label || 'الكرسي') + ' في ' + sceneName(c.src.key) + '.')
          : c.shape === 'deliver'
            ? (c.dest.name + ' ' + (c.dest.job || 'محتاج') + ': عايز ' + c.item + '. ' + c.src.label + ' في ' + sceneName(c.src.key) + ' فيه ' + c.item + '.')
            : (giverName + ' محتاج ' + c.item + '. ' + c.src.label + ' في ' + sceneName(c.src.key) + ' فيه ' + c.item + '.');
    return { sig: pick.sig, shape: c.shape, item: c.item, src: c.src, dest: c.dest, title, why, stages };
  }

  // ---------- the state ----------
  const S = load(STATE_KEY, { q: null, hist: [], skip: {}, doneIds: [] });
  if (!S.hist) S.hist = [];
  if (!S.skip) S.skip = {};
  if (!S.doneIds) S.doneIds = [];
  if (!S.delivered) S.delivered = {};
  const saveState = () => save(STATE_KEY, { q: S.q, hist: S.hist.slice(-20), skip: S.skip, doneIds: S.doneIds.slice(-24), delivered: S.delivered || {} });

  function force(shape) { S.force = shape || null; return S.force; }

  function offer(npcId) {
    if (S.q && S.q.st === 'active') return null;
    if (!W.ready()) return null;
    if (handBusy()) return null;   // فؤاد's chain is already in his hands: it goes first
    const t = W.targets().find((x) => x.kind === 'talk' && x.id === npcId);
    if (!t) return null;
    const name = personName(npcId), job = personJob(npcId);
    const spec = planFrom(npcId, name, job);
    if (!spec) return null;
    const q = {
      id: 'q' + now().toString(36), sig: spec.sig, shape: spec.shape,
      giver: npcId, giverName: name, title: spec.title, why: spec.why,
      stages: spec.stages, i: 0, st: 'active', at: now(), ev: {},
    };
    S.q = q; saveState(); draw();
    if (CITY.say) { try { CITY.say(npcId, spec.why, 6400); } catch (e) {} }
    return q.id;
  }

  function accept(id) {
    const q = S.q;
    if (q && q.st === 'offer' && (!id || id === q.id)) { q.st = 'active'; saveState(); draw(); return true; }
    return !!(q && q.st === 'active' && (!id || id === q.id));
  }

  function advance(q) {
    const st = q.stages[q.i];
    if (st) st.done = true;
    const next = q.stages[q.i + 1];
    q.i++;
    if (!next) { complete(q); return; }
    if (next.k === 'take') { q.ev = {}; }
    q.note = ''; q.flash = { text: 'تم: ' + (st ? KIND[st.k].text(st) : ''), at: now() };
    saveState(); draw();
    if (CITY.bubbleMe && st) { try { CITY.bubbleMe('تم: ' + KIND[st.k].text(st), 3000); } catch (e) {} }
  }

  // the thing is out of his hands or the world moved: go back to the step that can still be done
  function broke(q, st) {
    const back = q.stages.map((s, i) => (s.k === 'take' ? i : -1)).filter((i) => i >= 0 && i <= q.i).pop();
    const src = back != null ? q.stages[back] : null;
    const still = src ? (W.contents(src.container).indexOf(src.item) >= 0) : false;
    if (src && still) {
      q.stages.forEach((s, i) => { if (i >= back) { s.done = false; s._sat = 0; s._asked = 0; s._on = false; s._in = false; } });
      q.i = back; q.ev = {}; q.note = 'الحاجة سابت إيدك. ارجع هات ' + (src.item) + ' تاني من ' + src.label + '.';
      saveState(); draw(); return;
    }
    // the source is empty now: rebuild what is left from the world as it is
    const alt = sourcesFor(st.item || (src && src.item) || '');
    const dest = q.stages.filter((s) => s.k === 'give').pop();
    if (alt.length && dest) {
      const spec = { shape: q.shape, item: st.item || src.item, src: alt[0], dest: { key: dest.scene || dest.key || W.key(), id: dest.person, name: dest.name }, reward: dest.reward };
      q.stages = buildStages(spec, W.key()); q.i = 0; q.ev = {};
      q.note = 'خلص ' + spec.item + ' من ' + (src ? src.label : 'هناك') + '. هاته من ' + alt[0].label + ' في ' + sceneName(alt[0].key) + '.';
      saveState(); draw(); return;
    }
    stale(q, 'الحاجة اللي كانت مطلوبة خلصت من المكان. هتلاقي مهمة تانية.');
  }

  function stale(q, why) {
    q.st = 'stale'; q.note = why || 'المهمة دي مش ماشية.'; saveState(); draw();
  }

  function complete(q) {
    q.st = 'done'; q.doneAt = now();
    // keep the id of what was finished: a character may ask about his errand after the player has walked
    // on to the next one, and "I do not hold that id" is not the same answer as "he did not do it"
    S.doneIds = (S.doneIds || []).filter((x) => x !== q.id).concat(q.id).slice(-24);
    S.hist.push({ sig: q.sig, shape: q.shape, giver: q.giver, at: now() });
    S.hist = S.hist.slice(-20);
    saveState(); draw();
    const last = q.stages[q.stages.length - 1];
    if (CITY.say && last) { try { CITY.say(last.person, 'تسلم إيدك يا باشا، ربنا يخليك.', 5200); } catch (e) {} }
    if (CITY.bubbleMe) { try { CITY.bubbleMe('خلصت المهمة: ' + q.title, 4200); } catch (e) {} }
  }

  function note(q, text) { q.note = text; q.noteAt = now(); draw(); }

  function dismiss() {
    if (!S.q) return;
    if (S.q.st === 'active' || S.q.st === 'offer') S.skip[S.q.sig] = now();
    S.q = null; saveState(); draw();
  }

  // ---------- the card ----------
  // One card, on the left, under the city's own quest chip when that one is showing. It says what he was
  // asked for, which part is done, and what to do now. It is redrawn only when something changed.
  let card = null, lastHTML = '';
  function draw() {
    const q = S.q;
    if (!card) {
      card = document.createElement('div');
      card.className = 'rqs';
      card.hidden = true;
      card.addEventListener('click', (e) => {
        const t = e.target;
        if (t && t.classList && t.classList.contains('rqsx')) { e.stopPropagation(); dismiss(); return; }
        if (S.q && (S.q.st === 'done' || S.q.st === 'stale')) dismiss();
      });
      document.body.append(card);
    }
    if (!q) { card.hidden = true; lastHTML = ''; return; }
    const done = q.st === 'done', stale = q.st === 'stale';
    const rows = q.stages.map((s, i) => {
      const cls = s.done || done ? 'ok' : (i === q.i && !stale ? 'cur' : '');
      const mark = s.done || done ? '✓' : (i === q.i && !stale ? '›' : '·');
      return '<li class="' + cls + '"><b>' + mark + '</b>' + esc(KIND[s.k].text(s)) + '</li>';
    }).join('');
    const cur = q.stages[q.i];
    const flash = q.flash && now() - q.flash.at < 3200 ? '<i class="rqsi ok">' + esc(q.flash.text) + '</i>' : '';
    const body = done
      ? '<b>تم</b><span class="rqst">خلصت مهمة ' + esc(q.giverName) + '</span><i class="rqsi">' + esc(q.title) + (q.stages.length ? ' — ' + esc(q.stages[q.stages.length - 1].item || '') + ' وصلت.' : '') + ' اضغط تشيل الكارت.</i>'
      : stale
        ? '<b>خلصت</b><span class="rqst">' + esc(q.title) + '</span><i class="rqsi">' + esc(q.note || 'المهمة اتغيرت.') + ' اضغط تشيل الكارت.</i>'
        : '<b>مهمة · ' + esc(q.giverName) + '</b><span class="rqst">' + esc(q.title) + '</span><ol class="rqsl">' + rows + '</ol>'
          + (q.note ? '<i class="rqsi warn">' + esc(q.note) + '</i>' : flash || (cur ? '<i class="rqsi">' + esc(KIND[cur.k].hint(cur)) + '</i>' : ''));
    const html = (done || stale ? '' : '<button class="rqsx" type="button" aria-label="شيل المهمة">×</button>') + body;
    card.hidden = false;
    card.classList.toggle('done', done);
    card.classList.toggle('stale', stale);
    // the city's own chip sits at the same corner; never cover it
    const chip = document.querySelector('.rq');
    const top = (chip && !chip.hidden && chip.offsetHeight) ? (chip.offsetTop + chip.offsetHeight + 8) : 0;
    card.style.top = top ? (top + 'px') : '';
    if (html !== lastHTML) { card.innerHTML = html; lastHTML = html; }
  }

  // ---------- what the player pressed ----------
  // The act button is the city's. It is read here, never changed: the label it is showing is the one the
  // player saw when he pressed it, and the person in reach is found the same way the city finds him.
  function actTarget(want) {
    const p = W.pos(); if (!p) return null;
    let best = null, bd = 1e9;
    for (const t of W.targets()) {
      if (t.kind !== 'talk') continue;
      const d = dist(t.x, t.y, p.x, p.y);
      if (d < 132 && d < bd) { bd = d; best = t; }
    }
    return best;
  }
  document.addEventListener('click', (e) => {
    try {
      const btn = e.target && e.target.closest ? e.target.closest('.ract') : null;
      if (!btn || btn.hidden) return;
      const want = String(btn.dataset.want || '');
      if (!want) return;
      const ev = { k: 'act', want, at: now() };
      // a place that is only reachable through the button (the washing machines) is learned from the
      // button: he stood here, it said «اغسل», so this spot can be sent to later
      if (want.indexOf('اغسل') === 0) learnActSpot('wash', want);
      if (want === 'اتكلم') ev.target = actTarget(want);
      if (want === 'اركب' || want === 'انزل') {
        const t = W.targets().find((x) => (want === 'اركب' ? x.kind === 'board' : x.kind === 'alight'));
        ev.station = t ? (t.name || t.sy || '') : '';
      }
      feed(ev);
      // a man who took the thing answers as the man who has it, not as the man he was before: the city
      // says its own line first, this one lands on top of it
      if (want === 'اتكلم' && ev.target) {
        const d = S.delivered && S.delivered[ev.target.id];
        if (d && d.until > now()) {
          const who = ev.target.id, line = d.text;
          setTimeout(() => { try { if (CITY.say) CITY.say(who, line, 5200); } catch (e) {} }, 60);
        }
      }
      // a person with something to ask for says it the moment you talk to him - but never on the same
      // press that just finished a quest, and never while a card is still on the screen
      if (want === 'اتكلم' && ev.target && !S.q) offer(ev.target.id);
    } catch (err) { LOG('act listener: ' + err); }
  }, true);

  // ---------- the loop ----------
  let lastTick = 0, started = false;
  function tick(dt) {
    const t = now();
    if (t - lastTick < TICK_MS) return;
    lastTick = t;
    try { scan(); } catch (e) { LOG('scan: ' + e); }
  }
  function boot() {
    if (started) return;
    started = true;
    setInterval(() => tick(), TICK_MS);
    addEventListener('load', () => { try { draw(); } catch (e) {} });
    document.addEventListener('visibilitychange', () => { lastBag = null; lastBoxes = null; });
    setTimeout(() => { try { draw(); } catch (e) {} }, 1500);
  }

  // ---------- the implementation, registered on the shell the city already calls ----------
  const SURFACE = {
    city: city,
    offer: (id) => { try { return !!offer(id); } catch (e) { LOG('offer: ' + e); return false; } },
    accept: (id) => { try { return accept(id); } catch (e) { return false; } },
    // the city asks this before its own hand-in. Anything that is not this module's errand answers false,
    // so the hand-written chain keeps its own hand-in untouched.
    progress: (id, ev) => {
      try {
        if (!S.q || (id && S.q.id !== id)) return false;
        if (ev) feed(ev);
        return true;
      } catch (e) { return false; }
    },
    // the shell's contract: a status word, not the card
    state: (id) => {
      const q = S.q; if (!q || (id && q.id !== id)) return null;
      return q.st === 'active' ? 'active' : q.st;
    },
    // what the card says, for anyone who wants the whole errand
    detail: (id) => {
      const q = S.q; if (!q || (id && q.id !== id)) return null;
      return { id: q.id, status: q.st, stage: q.i, title: q.title, giver: q.giverName, note: q.note || '', stages: q.stages.map((s, i) => ({ text: KIND[s.k].text(s), state: s.done ? 'done' : (i === q.i ? 'current' : 'todo') })) };
    },
    snapshot: () => ({ q: S.q, hist: S.hist.slice(-20), skip: S.skip, atlas: atlas }),
    restore: (st) => {
      if (!st) return false;
      S.q = st.q || null; S.hist = st.hist || []; S.skip = st.skip || {};
      if (st.atlas) { for (const k of Object.keys(atlas)) delete atlas[k]; Object.assign(atlas, st.atlas); save(ATLAS_KEY, atlas); }
      saveState(); draw(); return true;
    },
    tick: tick,
    board: () => { try { draw(); } catch (e) {} },
    dismiss: dismiss,
    // what the module knows, for the playtester and for me
    debug: () => ({ scene: W.key(), bag: W.bag(), atlas: clone(atlas), quest: S.q, hist: S.hist.slice(-5) }),

    // ---- the two questions the character layer asks ----
    // Read only, no side effects, and a plain false for anything it does not know: a character deciding
    // whether to mention an errand must never break because of an id that is not there.
    questDone: (id) => {
      try {
        if (!id) return false;
        if ((S.doneIds || []).indexOf(id) >= 0) return true;   // finished, even if he has moved on since
        const q = S.q;
        return !!(q && q.id === id && q.st === 'done');
      } catch (e) { return false; }
    },
    hasErrand: (id) => {
      try {
        const q = S.q;
        if (!q || !id) return false;
        if (q.st !== 'active') return false;
        return q.giver === id;              // the man who is asking, not the one it is being carried to
      } catch (e) { return false; }
    },
  };
  window.Quests.use(SURFACE);
  // the shell forwards the six hooks the city calls and nothing else. These are the layer's own: the card
  // redraw, the tick, and the handle the playtester reads.
  SURFACE.force = force;
  for (const k of ['detail', 'tick', 'board', 'dismiss', 'debug', 'force', 'questDone', 'hasErrand']) window.Quests[k] = SURFACE[k];

  boot();
})();
