const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Pick a writable data directory: DATA_DIR if set, else ./data when writable,
// else the platform temp dir (serverless hosts mount /var/task read-only).
function pickDir() {
  const tries = [process.env.DATA_DIR, path.join(__dirname, 'data'), path.join(require('node:os').tmpdir(), 'nusakh-data')].filter(Boolean);
  for (const d of tries) {
    try { fs.mkdirSync(d, { recursive: true }); fs.accessSync(d, fs.constants.W_OK); return d; } catch (e) {}
  }
  throw new Error('no writable data directory');
}
const DIR = pickDir();
process.env.DATA_DIR = DIR;
const db = new DatabaseSync(path.join(DIR, 'copies.db'));
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS copies (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'gemini', model TEXT, status TEXT NOT NULL DEFAULT 'ready',
  task TEXT NOT NULL DEFAULT '', instructions TEXT NOT NULL DEFAULT '',
  api_key_enc TEXT, access_hash TEXT, access_salt TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, copy_id TEXT NOT NULL, role TEXT NOT NULL,
  content TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL
);`);

for (const ddl of ["ALTER TABLE copies ADD COLUMN location TEXT NOT NULL DEFAULT 'desk'", 'ALTER TABLE copies ADD COLUMN slot INTEGER']) { try { db.exec(ddl); } catch {} }
{ // backfill desk slots for rows created before v0.3
  const used = new Set(db.prepare('SELECT slot FROM copies WHERE slot IS NOT NULL').all().map(r => r.slot));
  for (const r of db.prepare('SELECT id FROM copies WHERE slot IS NULL ORDER BY created_at').all()) { let i = 0; while (used.has(i)) i++; used.add(i); db.prepare('UPDATE copies SET slot=? WHERE id=?').run(i, r.id); }
}
const MAX_DESKS = 8;

// Master secret encrypts stored API keys at rest.
const secretFile = path.join(DIR, 'secret.key');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const MASTER = Buffer.from(fs.readFileSync(secretFile, 'utf8').trim(), 'hex');

const enc = (plain) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', MASTER, iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.');
};
const dec = (s) => {
  const [iv, tag, ct] = s.split('.').map(x => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', MASTER, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
};
const hashKey = (key, salt) => crypto.scryptSync(key, salt, 32).toString('hex');
const newAccessKey = () => 'cp-' + crypto.randomBytes(9).toString('base64url');
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const getSetting = (k, d) => { const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); return r ? r.v : d; };
const setSetting = (k, v) => db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, v);

function setAccessKey(id) {
  const key = newAccessKey(), salt = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE copies SET access_hash=?, access_salt=? WHERE id=?').run(hashKey(key, salt), salt, id);
  return key;
}
function verifyAccessKey(key) {
  for (const c of db.prepare('SELECT id, access_hash, access_salt FROM copies').all()) {
    if (c.access_hash && safeEq(hashKey(key, c.access_salt), c.access_hash)) return c.id;
  }
  return null;
}
function createCopy({ name, role = '', provider = 'gemini', model = null, task = '', instructions = '' }) {
  const id = 'c_' + crypto.randomBytes(5).toString('hex');
  const used = new Set(db.prepare('SELECT slot FROM copies WHERE slot IS NOT NULL').all().map(r => r.slot));
  let slot = 0; while (used.has(slot)) slot++;
  if (slot >= MAX_DESKS) { const e = new Error('المكتب ممتلئ: ' + MAX_DESKS + ' مكاتب فقط'); e.code = 'FULL'; throw e; }
  db.prepare('INSERT INTO copies(id,name,role,provider,model,task,instructions,slot,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(id, name, role, provider, model, task, instructions, slot, Date.now());
  return { id, accessKey: setAccessKey(id) };
}

module.exports = { db, enc, dec, getSetting, setSetting, setAccessKey, verifyAccessKey, createCopy, safeEq, DIR, MAX_DESKS };
