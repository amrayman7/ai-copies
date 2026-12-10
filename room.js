// room.js — shared office state for the multiplayer floor.
// Store-agnostic: memory adapter now, a realtime backend adapter later (Supabase / Firebase).
// Rules here are the server-side truth; the client never decides what is allowed.

const MAX_LEN = 60;
const TTL_MS = 45000;      // player drops off after this much silence
const TEXT_TTL_MS = 20000; // written line clears itself
const BAD = ['كس', 'شرموط', 'خرا', 'زبالة', 'كلب', 'غبي', 'fuck', 'shit', 'bitch', 'asshole', 'nigga', 'porn'];

const JOBS = ['مدير', 'مطور', 'مصمم', 'محاسب', 'تسويق', 'دعم فني', 'باحث'];

function cleanText(raw) {
  let t = String(raw || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return { ok: false, reason: 'empty' };
  if (t.length > MAX_LEN) t = t.slice(0, MAX_LEN);
  if (/(https?:\/\/|www\.|\.com|\.net|\.org|\.io\b|\.me\b|\.ly\b|t\.me|wa\.me)/i.test(t)) return { ok: false, reason: 'links' };
  if (/@[a-z0-9_.]/i.test(t)) return { ok: false, reason: 'links' };
  if (/\d{6,}/.test(t)) return { ok: false, reason: 'numbers' };
  const low = t.toLowerCase();
  if (BAD.some(w => low.includes(w))) return { ok: false, reason: 'abuse' };
  return { ok: true, text: t };
}

function cleanName(raw) {
  const t = String(raw || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!t) return null;
  return cleanText(t).ok ? t : null;
}

// ---------- stores ----------
// memory adapter: local dev only, serverless instances do not share it
function memoryStore() {
  const players = new Map();
  return {
    async list() { return [...players.values()]; },
    async get(id) { return players.get(id) || null; },
    async insert(p) { players.set(p.id, p); },
    async patch(id, f) { const p = players.get(id); if (!p) return null; Object.assign(p, f); return p; },
    async del(id) { players.delete(id); },
    async sweep(seenBefore, textBefore) {
      for (const [id, p] of players) {
        if (p.seen < seenBefore) players.delete(id);
        else if (p.text && p.textAt < textBefore) p.text = '';
      }
    },
  };
}

// Supabase REST adapter: one shared table, so every instance sees the same room.
const SB_URL = (process.env.SUPABASE_URL || 'https://quxxuywhlmsrxjyurfuv.supabase.co').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_kKF9r9_hQNo-59U-bMeoZw_4bBVv8AW';
function supabaseStore() {
  const H = { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY };
  const T = SB_URL + '/rest/v1/room_players';
  const toRow = (p) => ({ id: p.id, name: p.name, job: p.job || '', x: p.x, y: p.y, text: p.text || '', text_at: p.textAt || 0, seen: p.seen || 0 });
  const toP = (r) => ({ id: r.id, name: r.name, job: r.job || '', x: r.x, y: r.y, text: r.text || '', textAt: r.text_at || 0, seen: r.seen });
  const call = async (u, opt) => {
    const r = await fetch(u, { ...opt, headers: { ...H, ...(opt && opt.headers) } });
    if (!r.ok) throw new Error('store ' + r.status);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  };
  return {
    async list() { return ((await call(T + '?select=*', {})) || []).map(toP); },
    async get(id) { const a = (await call(T + '?id=eq.' + encodeURIComponent(id) + '&select=*', {})) || []; return a[0] ? toP(a[0]) : null; },
    async insert(p) {
      await call(T, { method: 'POST', headers: { 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([toRow(p)]) });
    },
    async patch(id, f) {
      const body = {};
      for (const [k, v] of Object.entries(f)) body[k === 'textAt' ? 'text_at' : k] = v;
      const a = (await call(T + '?id=eq.' + encodeURIComponent(id) + '&select=*', { method: 'PATCH', headers: { 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify(body) })) || [];
      return a[0] ? toP(a[0]) : null;
    },
    async del(id) { await call(T + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE' }); },
    async sweep(seenBefore, textBefore) {
      await call(T + '?seen=lt.' + seenBefore, { method: 'DELETE' });
      await call(T + '?text=neq.&text_at=lt.' + textBefore, { method: 'PATCH', headers: { 'content-type': 'application/json', prefer: 'return=minimal' }, body: '{"text":""}' });
    },
  };
}

function defaultStore() {
  return process.env.ROOM_STORE === 'memory' ? memoryStore() : supabaseStore();
}

class Room {
  constructor(store) { this.store = store; this.now = () => Date.now(); this.sweptAt = 0; }

  async prune() {
    const now = this.now();
    if (now - this.sweptAt < 8000) return;
    this.sweptAt = now;
    await this.store.sweep(now - TTL_MS, now - TEXT_TTL_MS);
  }

  async join({ name, job, x, y }) {
    const n = cleanName(name);
    if (!n) return { ok: false, reason: 'name' };
    // one row per person: a reload or a reopened tab must not leave a twin behind in the roster
    try {
      const low = n.toLowerCase();
      for (const old of await this.store.list()) {
        if (String(old.name || '').toLowerCase() === low) await this.store.del(old.id);
      }
    } catch (e) {}
    const id = require('node:crypto').randomBytes(8).toString('hex');
    const p = { id, name: n, job: JOBS.includes(job) ? job : JOBS[0], x: Number(x) || 1050, y: Number(y) || 620, text: '', textAt: 0, seen: this.now() };
    await this.store.insert(p);
    return { ok: true, id: p.id, x: p.x, y: p.y, jobs: JOBS };
  }

  async move({ id, x, y }) {
    const p = await this.store.patch(id, {
      x: Math.max(0, Math.min(2500, Number(x) || 0)),
      y: Math.max(0, Math.min(1400, Number(y) || 0)),
      seen: this.now(),
    });
    return p ? { ok: true } : { ok: false, gone: true };
  }

  async say({ id, text }) {
    const c = cleanText(text);
    if (!c.ok) return { ok: false, reason: c.reason };
    const p = await this.store.patch(id, { text: c.text, textAt: this.now(), seen: this.now() });
    return p ? { ok: true, text: c.text } : { ok: false, gone: true };
  }

  async ping({ id }) {
    const p = await this.store.patch(id, { seen: this.now() });
    return p ? { ok: true } : { ok: false, gone: true };
  }

  async state(exceptId) {
    await this.prune();
    const list = (await this.store.list()).filter((p) => p.id !== exceptId)
      .map((p) => ({ id: p.id, name: p.name, job: p.job, x: p.x, y: p.y, text: p.text || '' }));
    return { players: list, now: this.now() };
  }
}

module.exports = { Room, memoryStore, supabaseStore, defaultStore, cleanText, cleanName, JOBS, MAX_LEN, TTL_MS, TEXT_TTL_MS };
