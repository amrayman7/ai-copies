// room.js — shared office state for the multiplayer floor.
// Store-agnostic: memory adapter now, a realtime backend adapter later (Supabase / Firebase).
// Rules here are the server-side truth; the client never decides what is allowed.

const MAX_LEN = 60;
const TTL_MS = 25000;      // player drops off after this much silence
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

// ---------- memory adapter (local dev only; serverless instances do not share it) ----------
function memoryStore() {
  const players = new Map();
  return {
    async list() { return [...players.values()]; },
    async get(id) { return players.get(id) || null; },
    async put(p) { players.set(p.id, p); },
    async del(id) { players.delete(id); },
  };
}

class Room {
  constructor(store) { this.store = store; this.now = () => Date.now(); }

  async prune() {
    const now = this.now();
    for (const p of await this.store.list()) {
      if (now - p.seen > TTL_MS) { await this.store.del(p.id); continue; }
      if (p.text && now - p.textAt > TEXT_TTL_MS) { p.text = ''; await this.store.put(p); }
    }
  }

  async join({ name, job, x, y }) {
    const n = cleanName(name);
    if (!n) return { ok: false, reason: 'name' };
    const id = require('node:crypto').randomBytes(8).toString('hex');
    const p = { id, name: n, job: JOBS.includes(job) ? job : JOBS[0], x: x || 1050, y: y || 620, text: '', textAt: 0, seen: this.now() };
    await this.store.put(p);
    return { ok: true, id: p.id, x: p.x, y: p.y, jobs: JOBS };
  }

  async move({ id, x, y }) {
    const p = await this.store.get(id);
    if (!p) return { ok: false, gone: true };
    p.x = Math.max(0, Math.min(2500, Number(x) || 0));
    p.y = Math.max(0, Math.min(1400, Number(y) || 0));
    p.seen = this.now();
    await this.store.put(p);
    return { ok: true };
  }

  async say({ id, text }) {
    const p = await this.store.get(id);
    if (!p) return { ok: false, gone: true };
    const c = cleanText(text);
    if (!c.ok) return { ok: false, reason: c.reason };
    p.text = c.text; p.textAt = this.now(); p.seen = this.now();
    await this.store.put(p);
    return { ok: true, text: c.text };
  }

  async ping({ id }) {
    const p = await this.store.get(id);
    if (!p) return { ok: false, gone: true };
    p.seen = this.now();
    await this.store.put(p);
    return { ok: true };
  }

  async state(exceptId) {
    await this.prune();
    const list = (await this.store.list()).filter(p => p.id !== exceptId)
      .map(p => ({ id: p.id, name: p.name, job: p.job, x: p.x, y: p.y, text: p.text || '' }));
    return { players: list, now: this.now() };
  }
}

module.exports = { Room, memoryStore, cleanText, cleanName, JOBS, MAX_LEN, TTL_MS, TEXT_TTL_MS };
