// room-client.js — multiplayer layer over the approved office. Loaded after app.js.
// Classic script: it reads app.js top-level bindings (actorLayer, cam, NODES, h) from the shared script scope.
(function () {
  const SPAWN = { x: 900, y: 640 };
  let me = null, els = new Map(), joined = false, lastPost = 0, target = null, pos = null, pollT = null;

  const sprIdx = (s) => { let x = 7; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x % 6; };

  function fig(name) {
    const ch = sprIdx(name);
    return `<span class="spr" style="background-position:${sprPos(ch, 'down', 0)}"></span><span class="hand"></span>`;
  }

  function actorEl(p, isMe) {
    const el = document.createElement('div');
    el.className = 'wlk amb room' + (isMe ? ' me' : '');
    el.innerHTML = `<span class="wfig">${fig(p.name)}</span>
      <span class="wnm amb"><span class="nmx">${escapeHtml(p.name)}</span><span class="tag">${escapeHtml(p.job || '')}</span></span>
      <span class="rbub" hidden></span>`;
    actorLayer.append(el);
    return el;
  }

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function place(el, x, y) {
    el.style.transform = `translate3d(${Math.round(x - 48)}px,${Math.round(y - 96)}px,0)`;
    el.style.zIndex = Math.round(y);
  }

  function setText(el, text) {
    const b = el.querySelector('.rbub');
    if (!b) return;
    if (!text) { b.hidden = true; b.textContent = ''; return; }
    b.hidden = false; b.textContent = text;
  }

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
    let job = 'مطور';
    const jobs = ['مدير', 'مطور', 'مصمم', 'محاسب', 'تسويق', 'دعم فني', 'باحث'];
    const box = m.querySelector('#rjobs');
    jobs.forEach((j) => {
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
      sessionStorage.setItem('room-id', d.id);
      sessionStorage.setItem('room-name', name);
      sessionStorage.setItem('room-job', job);
      m.remove();
      begin(d.id, name, job);
    };
    m.querySelector('#rgo').onclick = go;
    m.querySelector('#rname').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }

  function begin(id, name, job) {
    if (joined) return;
    joined = true;
    me = { id, name, job, x: SPAWN.x, y: SPAWN.y };
    pos = { x: SPAWN.x, y: SPAWN.y };
    const el = actorEl(me, true);
    els.set('me', el);
    place(el, pos.x, pos.y);
    bindTap();
    try { follow = 'me'; } catch (e) {}
    pollT = setInterval(poll, 800);
    setInterval(() => fetch('/api/room/ping', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id }) }).catch(() => {}), 5000);
    loop();
  }

  function bindTap() {
    const map = document.querySelector('.map');
    if (!map || map.dataset.roomTap) return;
    map.dataset.roomTap = '1';
    map.addEventListener('pointerdown', (e) => {
      if (!me) return;
      const r = map.getBoundingClientRect();
      target = { x: Math.max(60, Math.min(2500, (e.clientX - r.left - cam.x) / cam.k)), y: Math.max(60, Math.min(1400, (e.clientY - r.top - cam.y) / cam.k)) };
    });
  }

  function loop() {
    requestAnimationFrame(loop);
    if (!me || !pos) return;
    const el = els.get('me');
    if (!el) return;
    if (target) {
      const dx = target.x - pos.x, dy = target.y - pos.y, d = Math.hypot(dx, dy);
      if (d < 3) target = null;
      else {
        const step = Math.min(200 / 60, d);
        pos.x += (dx / d) * step; pos.y += (dy / d) * step;
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
        const ch = sprIdx(me.name);
        el.querySelector('.spr').style.backgroundPosition = sprPos(ch, dir, [0, 1, 0, 2][Math.floor(performance.now() / 120) % 4]);
        const now = performance.now();
        if (now - lastPost > 180) {
          lastPost = now;
          fetch('/api/room/move', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, x: pos.x, y: pos.y }) }).catch(() => {});
        }
      }
      place(el, pos.x, pos.y);
      if (follow === 'me') camFollow(pos.x, pos.y);
    }
  }

  async function poll() {
    if (!me) return;
    try {
      const r = await fetch('/api/room/state?id=' + encodeURIComponent(me.id));
      const d = await r.json();
      const seen = new Set();
      for (const p of d.players || []) {
        seen.add(p.id);
        let el = els.get(p.id);
        if (!el) { el = actorEl(p, false); els.set(p.id, el); }
        place(el, p.x, p.y);
        setText(el, p.text);
        el.querySelector('.nmx').textContent = p.name;
        el.querySelector('.tag').textContent = p.job || '';
      }
      for (const [id, el] of [...els]) if (id !== 'me' && !seen.has(id)) { el.remove(); els.delete(id); }
      stripAiChrome();
    } catch {}
  }

  // hide the AI-copies controls only; nothing is rewritten in the page body
  function stripAiChrome() {
    document.querySelectorAll('.top .btn.sm, .top a.tlink, .top span.role, .top button.link').forEach((el) => el.remove());
    const brand = document.querySelector('.top .brand');
    if (brand) { const t = [...brand.childNodes].filter((x) => x.nodeType === 3).pop(); if (t && t.textContent.trim() === 'نسخي') t.textContent = 'المكتب'; }
  }

  // start whenever the office page exists
  function boot() {
    if (!document.querySelector('.office-page')) return;
    stripAiChrome();
    if (joined) return;
    const q = new URLSearchParams(location.search);
    if (q.get('rname') && !sessionStorage.getItem('room-id')) {
      fetch('/api/room/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: q.get('rname'), job: q.get('rjob') || 'مطور', x: SPAWN.x, y: SPAWN.y }) })
        .then((r) => r.json()).then((d) => { if (d.ok) { sessionStorage.setItem('room-id', d.id); sessionStorage.setItem('room-name', q.get('rname')); sessionStorage.setItem('room-job', q.get('rjob') || 'مطور'); boot(); } });
      return;
    }
    const id = sessionStorage.getItem('room-id');
    if (id) begin(id, sessionStorage.getItem('room-name') || 'زائر', sessionStorage.getItem('room-job') || 'مطور');
    else if (!document.querySelector('.rjoin')) joinModal();
  }
  new MutationObserver(boot).observe(document.getElementById('app'), { childList: true, subtree: false });
  addEventListener('load', boot);
  setInterval(boot, 1200);
})();

// ---------- virtual characters: greet people who come close, talk when tapped ----------
(function () {
  const LINES = {
    'sf-guard': ['أهلاً بيك، اتفضل.', 'البادج لو سمحت.', 'كل حاجة تمام النهاردة.'],
    'sf-eat1': ['إيه الأخبار؟', 'لسه طالعة من الاجتماع.', 'القهوة هنا بتظبط اليوم.'],
    'sf-eat2': ['التقرير خلص أخيرًا.', 'لو محتاج حاجة أنا هنا.', 'استنى، هجيب قهوة الأول.'],
    'sf-eat3': ['شفت التقرير الجديد؟', 'الشغل واقف على المراجعة.', 'تعالى نخلص ده بدرى.'],
    'sf-clean': ['خد بالك من الأرض.', 'الدنيا نضيفة النهاردة.', 'بعد شوية هلم المكتب كله.'],
  };
  const last = new Map();
  const xy = (el) => { const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(el.style.transform || ''); return m ? { x: +m[1] + 48, y: +m[2] + 96 } : null; };
  const say = (el, text, ms = 4200) => {
    let b = el.querySelector('.rbub');
    if (!b) { b = document.createElement('span'); b.className = 'rbub'; el.append(b); }
    b.hidden = false; b.textContent = text;
    clearTimeout(b._t); b._t = setTimeout(() => { b.hidden = true; }, ms);
  };
  const face = (el, dx) => {
    const spr = el.querySelector('.spr');
    if (!spr) return;
    const ch = Number((/-\d+px\s+(-?\d+)px/.exec(spr.style.backgroundPosition || '') || [])[2]) || 0;
  };
  function tick() {
    const meEl = document.querySelector('.wlk.amb.room.me');
    if (!meEl) return;
    const p = xy(meEl);
    if (!p) return;
    for (const el of document.querySelectorAll('.wlk.amb[data-staff]')) {
      const q = xy(el);
      if (!q) continue;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      const id = el.dataset.staff;
      if (d < 150) {
        const now = Date.now();
        if (now - (last.get(id) || 0) > 20000) {
          last.set(id, now);
          const lines = LINES[id] || ['أهلاً.'];
          say(el, lines[Math.floor(Math.random() * lines.length)]);
        }
      }
    }
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('.wlk.amb[data-staff]');
    if (!el) return;
    const lines = LINES[el.dataset.staff] || ['أهلاً.'];
    say(el, lines[Math.floor(Math.random() * lines.length)], 5000);
  });
  setInterval(tick, 1300);
})();
