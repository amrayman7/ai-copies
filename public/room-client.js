// room-client.js — multiplayer layer over the approved office (loaded after app.js).
// Adds: join by name+job, synced players, bubbles, joystick + tap-to-walk, pinch zoom,
// a people panel, and greetings for the virtual staff.
(function () {
  const SPAWN = { x: 900, y: 640 };
  const SPEED = 190;
  const JOBS = ['مدير', 'مطور', 'مصمم', 'محاسب', 'تسويق', 'دعم فني', 'باحث'];
  const LINES = {
    'sf-guard': ['أهلاً بيك، اتفضل.', 'البادج لو سمحت.', 'كل حاجة تمام النهاردة.'],
    'sf-eat1': ['إيه الأخبار؟', 'لسه طالعة من الاجتماع.', 'القهوة هنا بتظبط اليوم.'],
    'sf-eat2': ['التقرير خلص أخيرًا.', 'لو محتاج حاجة أنا هنا.', 'استنى، هجيب قهوة الأول.'],
    'sf-eat3': ['شفت التقرير الجديد؟', 'الشغل واقف على المراجعة.', 'تعالى نخلص ده بدرى.'],
    'sf-clean': ['خد بالك من الأرض.', 'الدنيا نضيفة النهاردة.', 'بعد شوية هلم المكتب كله.'],
  };
  let me = null, els = new Map(), joined = false, lastPost = 0, pos = null, target = null;
  let joy = { x: 0, y: 0 }, lastGreet = new Map(), pollN = 0;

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
      <span class="wnm amb"><span class="nmx">${esc(p.name)}</span><span class="tag">${esc(p.job || '')}</span></span>
      <span class="rbub" hidden></span>`;
    actorLayer.append(el);
    return el;
  }
  function place(el, x, y) { el.style.transform = `translate3d(${Math.round(x - 48)}px,${Math.round(y - 96)}px,0)`; el.style.zIndex = Math.round(y); }
  function bubble(el, text, ms) {
    const b = el.querySelector('.rbub'); if (!b) return;
    if (!text) { b.hidden = true; return; }
    b.hidden = false; b.textContent = text;
    clearTimeout(b._t); b._t = setTimeout(() => { b.hidden = true; }, ms || 4200);
  }

  // ---------- header: no AI-copies chrome, no duplicate title ----------
  function cleanHeader(n) {
    document.querySelectorAll('.top .btn.sm, .top a.tlink, .top span.role, .top button.link, .top .brand').forEach((el) => el.remove());
    for (const el of document.querySelectorAll('h1, h2, div, span, p')) {
      const t = (el.textContent || '').trim();
      if (/^\d+\s*نسخ في المكتب$/.test(t) && el.children.length === 0) el.textContent = n ? n + ' متصل' : '';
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

  function begin(id, name, job) {
    if (joined) return;
    joined = true;
    me = { id, name, job };
    pos = { x: SPAWN.x, y: SPAWN.y };
    const el = actorEl({ id, name, job }, true);
    els.set('me', el); place(el, pos.x, pos.y);
    try { follow = 'me'; } catch (e) {}
    bindTap(); buildControls();
    setInterval(poll, 800);
    setInterval(() => fetch('/api/room/ping', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {}), 5000);
    requestAnimationFrame(loop);
    setInterval(greetTick, 1300);
  }

  // ---------- input: tap to walk, joystick, pinch ----------
  function bindTap() {
    const map = document.querySelector('.map');
    if (!map || map.dataset.roomTap) return;
    map.dataset.roomTap = '1';
    map.addEventListener('pointerdown', (e) => {
      if (!me || e.target.closest?.('.rpad, .rpanel, .rppl')) return;
      const r = map.getBoundingClientRect();
      target = { x: Math.max(60, Math.min(2480, (e.clientX - r.left - cam.x) / cam.k)), y: Math.max(60, Math.min(1380, (e.clientY - r.top - cam.y) / cam.k)) };
    });
  }

  function buildControls() {
    if (document.querySelector('.rpad')) return;
    const pad = document.createElement('div');
    pad.className = 'rpad';
    pad.innerHTML = '<span class="rknob"></span>';
    document.body.append(pad);
    const knob = pad.querySelector('.rknob');
    let drag = false, cx = 0, cy = 0;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
    pad.addEventListener('pointerdown', (e) => {
      drag = true; pad.setPointerCapture(e.pointerId);
      const r = pad.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      move(e);
    });
    pad.addEventListener('pointermove', (e) => { if (drag) move(e); });
    const end = () => { drag = false; joy = { x: 0, y: 0 }; setKnob(0, 0); };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    function move(e) {
      const R = 42, dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / R);
      joy = { x: (dx / d) * k, y: (dy / d) * k };
      setKnob((dx / d) * Math.min(R, d), (dy / d) * Math.min(R, d));
    }

    // pinch to zoom, and a wider range than the app default
    const map = document.querySelector('.map');
    let pinch = null;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    map.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch = { d: dist(e.touches), k: cam.k }; }, { passive: true });
    map.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinch) {
        const f = dist(e.touches) / pinch.d;
        const lo = Math.max(0.25, fitK() * 0.45), hi = 2.4;
        const k = Math.max(lo, Math.min(hi, pinch.k * f));
        const r = map.getBoundingClientRect();
        const sx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, sy = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
        const ratio = k / cam.k; cam.x = sx - (sx - cam.x) * ratio; cam.y = sy - (sy - cam.y) * ratio; cam.k = k;
        clampCam(); applyCam();
      }
    }, { passive: true });
    map.addEventListener('touchend', () => { pinch = null; }, { passive: true });

    // people panel
    const btn = document.createElement('button');
    btn.className = 'rpplbtn'; btn.type = 'button'; btn.textContent = 'الناس';
    document.body.append(btn);
    const panel = document.createElement('div');
    panel.className = 'rppl'; panel.hidden = true;
    document.body.append(panel);
    btn.onclick = () => { panel.hidden = !panel.hidden; paintPeople(panel); };
    if (new URLSearchParams(location.search).get('panel')) { panel.hidden = false; setTimeout(() => paintPeople(panel), 1500); }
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

  // ---------- loop ----------
  function loop() {
    requestAnimationFrame(loop);
    if (!me || !pos) return;
    const el = els.get('me'); if (!el) return;
    let vx = joy.x, vy = joy.y;
    if (target) {
      const dx = target.x - pos.x, dy = target.y - pos.y, d = Math.hypot(dx, dy);
      if (d < 4) target = null; else { vx = dx / d; vy = dy / d; }
    }
    const mag = Math.hypot(vx, vy);
    if (mag > 0.08) {
      const sp = SPEED * Math.min(1, mag) / 60;
      pos.x = Math.max(60, Math.min(2480, pos.x + vx * sp));
      pos.y = Math.max(60, Math.min(1380, pos.y + vy * sp));
      const dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : (vy < 0 ? 'up' : 'down');
      el.querySelector('.spr').style.backgroundPosition = sprPos(sprIdx(me.name), dir, [0, 1, 0, 2][Math.floor(performance.now() / 130) % 4]);
      const now = performance.now();
      if (now - lastPost > 180) {
        lastPost = now;
        fetch('/api/room/move', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me.id, x: pos.x, y: pos.y }) }).catch(() => {});
      }
      if (follow === 'me') camFollow(pos.x, pos.y);
      place(el, pos.x, pos.y);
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
        bubble(el, p.text);
        el.querySelector('.nmx').textContent = p.name;
        el.querySelector('.tag').textContent = p.job || '';
      }
      for (const [id, el] of [...els]) if (id !== 'me' && !seen.has(id)) { el.remove(); els.delete(id); }
      cleanHeader(seen.size + 1);
      pollN++;
      if (pollN % 4 === 0) { const panel = document.querySelector('.rppl'); if (panel && !panel.hidden) paintPeople(panel); }
    } catch {}
  }

  function greetTick() {
    const meEl = els.get('me'); if (!meEl) return;
    const p = readXY(meEl); if (!p) return;
    for (const el of document.querySelectorAll('.wlk.amb[data-staff]')) {
      const q = readXY(el); if (!q) continue;
      const id = el.dataset.staff;
      if (Math.hypot(p.x - q.x, p.y - q.y) < 150) {
        const now = Date.now();
        if (now - (lastGreet.get(id) || 0) > 20000) {
          lastGreet.set(id, now);
          const lines = LINES[id] || ['أهلاً.'];
          bubble(el, lines[Math.floor(Math.random() * lines.length)]);
        }
      }
    }
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('.wlk.amb[data-staff]');
    if (!el) return;
    const lines = LINES[el.dataset.staff] || ['أهلاً.'];
    bubble(el, lines[Math.floor(Math.random() * lines.length)], 5000);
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
    Object.assign(wrap.style, { padding: '0', margin: '0', height: '100dvh', maxHeight: '100dvh', display: 'flex', flexDirection: 'column', background: '#2b2116' });
    Object.assign(map.style, { margin: '0', borderRadius: '0', flex: '1 1 auto', height: 'auto', minHeight: '0' });
    const th = Math.round(top.getBoundingClientRect().height) || 34;
    map.style.height = Math.max(180, window.innerHeight - th) + 'px';
    if (window.innerWidth > window.innerHeight) requestAnimationFrame(() => { try { goFit(); } catch (e) {} });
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
    if (id) begin(id, sessionStorage.getItem('room-name') || 'زائر', sessionStorage.getItem('room-job') || JOBS[1]);
    else if (!document.querySelector('.rjoin')) joinModal();
  }
  orientationBits();
  addEventListener('resize', fitLayout);
  addEventListener('orientationchange', () => setTimeout(fitLayout, 200));
  new MutationObserver(boot).observe(document.getElementById('app'), { childList: true, subtree: false });
  addEventListener('load', boot);
  setInterval(boot, 1200);
})();
