const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const D = require('./db');
const providers = require('./providers');
const { Room, defaultStore } = require('./room');
const BUILD = '2026-12-13-107';

const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // hosts need 0.0.0.0; local use: HOST=127.0.0.1
const PUB = fs.existsSync(path.join(__dirname, 'public'))
  ? path.join(__dirname, 'public')
  : path.join(__dirname, '..', 'public');
const GEMINI = providers.get('gemini');
let _room = null;
const roomStore = () => (_room = _room || new Room(defaultStore()));

// ---------- owner password ----------
const OPEN_ACCESS = ['true','1','yes','on'].includes(String(process.env.OPEN_ACCESS || '').toLowerCase());
let OWNER_PASSWORD = process.env.OWNER_PASSWORD;
const ownerFile = path.join(D.DIR, 'owner-password.txt');
if (!OWNER_PASSWORD) {
  if (!fs.existsSync(ownerFile)) fs.writeFileSync(ownerFile, 'owner-' + crypto.randomBytes(6).toString('base64url'), { mode: 0o600 });
  OWNER_PASSWORD = fs.readFileSync(ownerFile, 'utf8').trim();
}

// ---------- default model ----------
// Older runs stored gemini-2.5-*; Google retired 2.5 Flash and 2.5 Pro, so move those forward.
const STALE_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash']);
const storedModel = D.getSetting('default_model');
if (!storedModel || STALE_MODELS.has(storedModel)) D.setSetting('default_model', GEMINI.DEFAULT_MODEL);
if (!D.getSetting('default_provider')) D.setSetting('default_provider', 'gemini');

// ---------- Gemini keys ----------
// One key for the whole office (owner settings) + an optional key per copy.
// Both are stored encrypted at rest and are write-only over the API.
const GKEY = 'gemini_key_enc';
const hintOf = (k) => '••••' + String(k).slice(-4);
function globalKey() {
  const enc = D.getSetting(GKEY);
  if (enc) { try { return D.dec(enc); } catch { /* fall through to env */ } }
  const env = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  return env && env.trim() ? env.trim() : null;
}
// True when the office key comes from the host's environment rather than the settings page.
const keyFromEnv = () => !D.getSetting(GKEY) && !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
// Which key a copy actually chats with: its own first, then the office key.
function keyFor(c) {
  if (c && c.api_key_enc) { try { return { key: D.dec(c.api_key_enc), source: 'copy' }; } catch { /* fall through */ } }
  const g = globalKey();
  if (g) return { key: g, source: 'global' };
  return { key: null, source: 'none' };
}

// ---------- seed ----------
if (D.db.prepare('SELECT COUNT(*) n FROM copies').get().n === 0) {
  const seeds = [
    { name: 'سَنَد', role: 'مساعد بحث', task: 'تلخيص ثلاث مقالات عن الطاقة الشمسية في مصر وإخراج نقاط رئيسية مع المصادر.', instructions: 'أجب بالعربية بإيجاز ودقة. اذكر المصدر عند كل معلومة.' },
    { name: 'وَرّاق', role: 'كاتب محتوى', task: 'كتابة مسودة نشرة أسبوعية قصيرة (٢٠٠ كلمة) عن مشاريع Amr الجديدة.', instructions: 'أسلوب هادئ ومباشر، بلا مبالغة.' },
    { name: 'رَقيب', role: 'مراجع مهام', task: 'مراجعة قائمة المهام الأسبوعية وترتيبها حسب الأولوية مع اقتراح موعد لكل مهمة.', instructions: 'أعد القائمة مرتبة ومرقّمة، وأضف سطرًا واحدًا للسبب.' },
  ];
  const lines = [];
  seeds.forEach((s, i) => {
    const { id, accessKey } = D.createCopy({ ...s, model: null });
    if (i === 1) D.db.prepare("UPDATE copies SET status='paused' WHERE id=?").run(id);
    lines.push(`${s.name}\t${id}\t${accessKey}`);
  });
  fs.writeFileSync(path.join(D.DIR, 'seed-keys.txt'), 'name\tid\taccess-key\n' + lines.join('\n') + '\n', { mode: 0o600 });
}

// ---------- sessions ----------
const sessions = new Map(); // token -> { role:'owner'|'copy', copyId }
const fails = new Map();
const cookieOf = (req) => (req.headers.cookie || '').split(/;\s*/).map(c => c.split('=')).find(([k]) => k === 'sid')?.[1];
const sessionOf = (req) => sessions.get(cookieOf(req));
const tooMany = (ip) => { const f = fails.get(ip); return f && f.n >= 8 && Date.now() - f.t < 60000; };
const noteFail = (ip) => { const f = fails.get(ip) || { n: 0 }; fails.set(ip, { n: f.n + 1, t: Date.now() }); };

// ---------- helpers ----------
const json = (res, code, obj, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }); res.end(JSON.stringify(obj)); };
const readBody = (req) => new Promise((ok, no) => { let b = ''; req.on('data', d => { b += d; if (b.length > 1e6) { req.destroy(); no(new Error('big')); } }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { ok({}); } }); });
const defaultModel = () => D.getSetting('default_model');
const KEY_SHAPE = /^[\x21-\x7e]{10,300}$/;

// Public shape of a copy. The API key and access hash are never included.
function view(c, { full }) {
  const k = keyFor(c);
  const out = {
    id: c.id, name: c.name, role: c.role, provider: c.provider, model: c.model || defaultModel(),
    usesDefaultModel: !c.model, status: c.status, location: c.location || 'desk', slot: c.slot,
    hasKey: !!k.key, ownKey: !!c.api_key_enc, keySource: k.source,
    keyHint: k.key ? hintOf(k.key) : null,
  };
  out.task = c.task; // copy sessions only ever reach their own row (see allowed())
  if (full) { out.instructions = c.instructions; }
  return out;
}

// Plain Arabic for whatever Google answered, so the user is never guessing.
function geminiError(e, model) {
  const s = e.status || 0, r = e.reason || '';
  if (r === 'API_KEY_INVALID' || r === 'API_KEY_EXPIRED' || s === 401) return 'المفتاح غير صحيح. انسخه كاملًا من Google AI Studio، وتأكد أنك لم تحذفه.';
  if (r === 'SERVICE_DISABLED') return 'مشروع Google المرتبط بهذا المفتاح لا يفعّل Gemini API. افتح AI Studio وأنشئ مفتاحًا جديدًا من مشروع جديد.';
  if (r === 'API_KEY_SERVICE_BLOCKED' || r === 'API_KEY_IP_ADDRESS_BLOCKED' || r === 'API_KEY_HTTP_REFERRER_BLOCKED') return 'المفتاح مقيّد بمواقع أو عناوين معيّنة، وهذا الخادم ليس ضمنها. أزل التقييد أو أنشئ مفتاحًا غير مقيّد.';
  if (s === 403) return 'المفتاح صحيح لكنه لا يملك صلاحية استخدام هذا النموذج. جرّب نموذجًا آخر من الإعدادات.';
  if (s === 404) return `النموذج «${model}» غير متاح لمفتاحك. اختر نموذجًا آخر من الإعدادات.`;
  if (s === 429) return 'تجاوزت الحصة المجانية الآن. انتظر دقيقة، أو اختر نموذجًا أخف مثل Gemini 3.5 Flash-Lite.';
  if (r === 'NETWORK') return 'تعذّر الوصول إلى Gemini. تأكد من اتصال الإنترنت ثم أعد المحاولة.';
  if (r === 'BLOCKED') return 'Google رفض هذا الطلب لأسباب تتعلق بسياسة المحتوى. أعد صياغة الرسالة.';
  if (r === 'EMPTY') return 'وصل رد فارغ من النموذج. أعد المحاولة، أو جرّب نموذجًا آخر.';
  if (s >= 500) return 'خدمة Gemini مشغولة الآن. أعد المحاولة بعد قليل.';
  if (s === 400) return 'Google رفض الطلب: ' + (e.message || 'طلب غير صالح') + '.';
  return 'تعذّر إكمال الطلب: ' + (e.message || 'خطأ غير معروف') + '.';
}

const getCopy = (id) => D.db.prepare('SELECT * FROM copies WHERE id=?').get(id);
const allowed = (s, id) => s && (s.role === 'owner' || s.copyId === id);

// One real call to Gemini: verifies the key, reports plainly what came back.
async function runTest(apiKey, model) {
  const m = model || defaultModel();
  const r = await GEMINI.test({ apiKey, model: m });
  const available = await GEMINI.listModels({ apiKey }).catch(() => []);
  return { ok: true, model: m, ms: r.ms, sample: r.sample, finish: r.finish, available };
}

async function api(req, res, url) {
  const ip = req.socket.remoteAddress;
  // OPEN_ACCESS=true drops the login gate: every request is treated as the owner.
  // The password path below is untouched and comes back the moment the switch is off.
  const s = sessionOf(req) || (OPEN_ACCESS ? { role: 'owner', open: true } : null);
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // after 'api'
  const m = req.method;
  const body = m === 'GET' ? {} : await readBody(req);

  if (parts[0] === 'login' && m === 'POST') {
    if (tooMany(ip)) return json(res, 429, { error: 'محاولات كثيرة، انتظر دقيقة' });
    let sess = null;
    if (body.kind === 'owner' && typeof body.secret === 'string' && D.safeEq(body.secret, OWNER_PASSWORD)) sess = { role: 'owner' };
    else if (body.kind === 'copy' && typeof body.secret === 'string') { const id = D.verifyAccessKey(body.secret.trim()); if (id) sess = { role: 'copy', copyId: id }; }
    if (!sess) { noteFail(ip); return json(res, 401, { error: 'بيانات الدخول غير صحيحة' }); }
    const tok = crypto.randomBytes(24).toString('hex'); sessions.set(tok, sess);
    return json(res, 200, { role: sess.role, copyId: sess.copyId }, { 'set-cookie': `sid=${tok}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000` });
  }
  if (parts[0] === 'logout' && m === 'POST') { sessions.delete(cookieOf(req)); return json(res, 200, { ok: true }, { 'set-cookie': 'sid=; Path=/; Max-Age=0' }); }

// ---------- a few characters get their line from the model, most stay on script ----------
// Free tier only, and it must never be able to bill: a hard global gap, a daily ceiling, a per-visitor
// ceiling, a 1.2s ceiling on the call, and a breaker that leaves the room on scripted lines the moment
// the model misbehaves. Every refusal is a plain "no line", so the caller falls back instantly.
const AI_GAP = 2500, AI_DAY_MAX = 400, AI_VISITOR_MAX = 24, AI_TIMEOUT = 2500, AI_REST = 600000;
const AI_LINES = { last: 0, day: '', calls: 0, fails: 0, downUntil: 0, cache: new Map(), seen: new Map() };
function aiLine(body) {
  const off = String(process.env.AI_LINES || '').toLowerCase();
  if (off === 'off' || off === '0' || off === 'false') return { line: null, why: 'off' };
  const key = globalKey();
  if (!key) return { line: null, why: 'nokey' };
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  if (AI_LINES.day !== today) { AI_LINES.day = today; AI_LINES.calls = 0; AI_LINES.seen.clear(); AI_LINES.cache.clear(); }
  if (now < AI_LINES.downUntil) return { line: null, why: 'resting' };
  if (AI_LINES.calls >= AI_DAY_MAX) return { line: null, why: 'ceiling' };
  if (now - AI_LINES.last < AI_GAP) return { line: null, why: 'gap' };
  const staff = String(body.staff || '').slice(0, 40);
  const place = String(body.place || '').slice(0, 40);
  const who = String(body.name || '').slice(0, 40) || 'موظف';
  // who he is talking to. Without this the model picked a name out of the room's people and greeted the
  // player as كريم while كريم was standing beside him.
  const to = String(body.to || '').slice(0, 40);
  const job = String(body.job || '').slice(0, 60) || 'موظف في المكتب';
  const sid = String(body.sid || '').slice(0, 60);
  const n = AI_LINES.seen.get(sid) || 0;
  if (n >= AI_VISITOR_MAX) return { line: null, why: 'visitor' };
  const ck = staff + '|' + place;
  const hit = AI_LINES.cache.get(ck);
  if (hit && now - hit.at < 3600000) return { line: hit.line, cached: 1 };
  AI_LINES.last = now; AI_LINES.calls++; AI_LINES.seen.set(sid, n + 1);
  const F = (body && body.facts) || {};
  const list = (a) => (Array.isArray(a) ? a.slice(0, 40).map((x) => String(x).slice(0, 140)).join(' | ') : '');
  const factsTxt = 'المباني: ' + list(F.buildings) + ' || أنت واقف في: ' + String(F.where || 'الشارع').slice(0, 100) +
    ' || اللي في المكان ده: ' + list(F.here) +
    ' || الأسطح اللي جنبك، كل واحد بقائمته لوحده: ' + (list(F.beside) || 'مفيش حاجة جنبك') +
    ' || الحاجات اللي في المكان كله: ' + (list(F.items) || 'مفيش حاجة') +
    ' || الناس اللي في المكان ده: ' + (list(F.people) || 'مفيش حد') +
    ' || المهام الشغالة دلوقتي: ' + list(F.quests) + ' || شنطة اللاعب: ' + list(F.bag);
  // every name the model is allowed to use, and nothing else
  const names = [who].concat(to ? [to] : []).concat(Array.isArray(F.people) ? F.people.map((x) => String(x).split(/[:—]/)[0].trim()) : []);
  const namesTxt = [...new Set(names.filter(Boolean))].slice(0, 24).join('، ');
  const system = 'أنت ' + who + '، ' + job + ' في مدينة صغيرة في مصر. الجملة اللي هتقولها قصيرة جدا (٦ إلى ١٢ كلمة)، بالعامية المصرية، طبيعية، عن ' + place +
    '. بالعربي فقط، من غير أي كود أو كلمة إنجليزية، وبدون علامات اقتباس وبدون إيموجي، ومن غير ما تشرح إنك ذكاء اصطناعي.' +
    ' المدينة دي مفيهاش ساعة ومفيش مواعيد فتح ولا قفل: المكان مفتوح دايمًا، وممنوع تقول إن المكان قافل أو تقوله تعالى بكرة أو الصبح.' +
    ' القائمة الجاية دي هي كل اللي تعرفه عن المدينة، ومفيش عندك أي معلومة تانية غيرها: ' + factsTxt +
    ' ومتقولش أي حاجة اللاعب يقدر يشوف عكسها بنفسه على الشاشة في نفس اللحظة: لو في ناس واقفة على الشارع أو في المكان، متقولش إن المكان فاضي أو إن مفيش حد، ولو الحاجة اللي قدامه موجودة، متقولش إنها مش موجودة. اللي هو شايفه أهم من أي إحساس أو مزاج.'
    '. أي سؤال عن حاجة مش موجودة في القائمة، رد بـ «معرفش» أو «مش عارف» ومتقولش أي تفصيلة من دماغك. ممنوع تخترع أسعار أو مواعيد أو أدوار أو طوابق أو أماكن أو أشخاص أو خصومات.' +
    (to ? (' اللي بتكلمه دلوقتي اسمه ' + to + '، ونادِه بالاسم ده بس لو ناديته.') : ' متستعملش أي اسم من أسماء الناس اللي في المكان في نداء اللاعب.') +
    // the model invented a player called أمير and a pedestrian addressed him as «يا أميرة». A name it
    // was not given is not a detail it may add: it is a different person.
    ' الأسماء اللي تعرفها هي بس دي: ' + (namesTxt || 'مفيش') + '. ممنوع تخترع اسم لأي حد، وممنوع تنادي اللاعب أو أي حد باسم مش من الأسماء دي، وممنوع تغيّر اسم حد أو تدلع حد باسم من عندك. لو مش عارف اسم حد، نادِه من غير اسم.' +
    ' قاعدة صارمة قبل أي كلمة: كل حاجة تنتمي للسطح اللي هي مكتوبة تحته بالظبط، ومفيش حاجة تتنقل من سطح لسطح. لو السطح مكتوب عليه «فاضي»، يبقى مفيش عليه أي حاجة، ومتقولش إن عليه حاجة، ومتنسبش له حاجة من سطح تاني ولا من «الحاجات اللي في المكان كله». والسطح اللي مش جنبك متتكلمش عنه خالص.' +
    ' وده ساري على جملة المزاج والكلام العادي كمان، مش على البضاعة بس: جملة إحساس أو هزار متسمّيش حاجة مش موجودة على السطح اللي جنبك، زي ما تقول إن في شاي على الترابيزة وهي فاضية. لو عايز تتكلم في المزاج، اتكلم في المكان والناس والشغل من غير ما تخترع حاجة.' +
    ' البضاعة اللي تقدر تسميها هي بس اللي في «الأسطح اللي جنبك» ومفيش غيرها. لو الرف اللي جنبك فيه تلات حاجات، اذكر التلاتة دول بس ومتقولش إن الرف فيه حاجة تانية. لو مفيش حاجة جنبك، متسمّيش أي بضاعة خالص واتكلم في اللي انت شايفه بس. ومتقولش إن حاجة من «الحاجات اللي في المكان كله» على الرف اللي جنبك لو مش مكتوبة في اللستة اللي جنبك. ممنوع تسمي أي منتج أو حاجة مش في اللستة دي ولو كانت منطقية للمحل. والناس اللي تقدر تسميهم هم بس اللي في «الناس اللي في المكان ده»، ومتقولش إن في حد تاني واقف جنبك. اللي هو شايفه في إيده وفي الرف أهم من أي تفصيلة من دماغك.';
  const q = String((body && body.q) || '').slice(0, 200);
  const avoid = String((body && body.avoid) || '').slice(0, 120);
  const nth = Math.max(0, Math.min(99, parseInt(body && body.n, 10) || 0));
  const ask = q ? ('اللاعب بيسأل: ' + q + '. رد من القائمة بس، ولو مش في القائمة قول معرفش.')
    : ('قول جملة واحدة جديدة. المطلوب حاجة جديدة مش نفس المعنى بصيغة تانية: كل مرة اختار حاجة مختلفة من دي وحيدة بس: شغلك دلوقتي، يومك النهاردة، اللي جنبك أو اللي واقف قدامك، أو حاجة انت شايفها في المكان. متقولش نفس الفكرة اللي قلتها قبل كده ولو بكلام مختلف.' +
       (avoid ? (' الجملة اللي قلتها قبل كده ومتقولهاش تاني ولا ترجع لنفس معناها: ' + avoid) : '') +
       (nth > 1 ? (' دي المرة رقم ' + nth + ' اللي بيتكلم معاك فيها.') : ''));
  const call = GEMINI.chat({ apiKey: key, model: defaultModel(), system, messages: [{ role: 'user', content: ask }] });
  const ceiling = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), AI_TIMEOUT));
  const t0 = Date.now();
  return Promise.race([call, ceiling]).then((txt) => {
    const line = String(txt || '').replace(/^[\s"'«»]+|[\s"'«»]+$/g, '').slice(0, 90);
    if (!line) throw new Error('empty');
    // a provider error is not a line of dialogue: "You exceeded your current quota" was spoken by a nurse
    // because it came back where a sentence should have been. Anything that is not Arabic is a failure,
    // and a failure falls back to the person's own script.
    if (/[A-Za-z]{3,}/.test(line) || /quota|error|exceeded|invalid|api/i.test(line)) throw new Error('notarabic');
    AI_LINES.fails = 0;
    AI_LINES.cache.set(ck, { line, at: now });
    return { line, ms: Date.now() - t0 };
  }).catch((e) => {
    AI_LINES.fails++;
    if (AI_LINES.fails >= 3) { AI_LINES.downUntil = Date.now() + AI_REST; AI_LINES.fails = 0; }
    return { line: null, why: String((e && e.message) || 'error').slice(0, 60), ms: Date.now() - t0 };
  });
}

  // ---- shared office room: public, join by link, no login ----
  if (parts[0] === 'room') {
    const R = roomStore();
    const sub = parts[1] || '';
    try {
      if (sub === 'state' && m === 'GET') return json(res, 200, { ...(await R.state(url.searchParams.get('id'))), v: BUILD });
      if (sub === 'join' && m === 'POST') return json(res, 200, await R.join(body));
      if (sub === 'move' && m === 'POST') return json(res, 200, await R.move(body));
      if (sub === 'say' && m === 'POST') return json(res, 200, await R.say(body));
      if (sub === 'ping' && m === 'POST') return json(res, 200, await R.ping(body));
      if (sub === 'ai-line' && m === 'POST') return json(res, 200, await aiLine(body));
      return json(res, 404, { error: 'غير موجود' });
    } catch (e) { return json(res, 500, { error: 'تعذّر تحديث المكتب' }); }
  }
  if (!s) return json(res, 401, { error: 'غير مسجّل الدخول' });
  if (parts[0] === 'me') return json(res, 200, { role: s.role, copyId: s.copyId });

  if (parts[0] === 'providers') return json(res, 200, { providers: providers.list(), defaultModel: defaultModel() });

  if (parts[0] === 'settings') {
    if (s.role !== 'owner') return json(res, 403, { error: 'للمالك فقط' });

    if (m === 'GET') {
      const g = globalKey();
      return json(res, 200, {
        defaultModel: defaultModel(),
        defaultProvider: D.getSetting('default_provider'),
        hasKey: !!g, keyHint: g ? hintOf(g) : null, fromEnv: keyFromEnv(),
        models: GEMINI.models,
        suggestedModel: GEMINI.DEFAULT_MODEL,
        keyUrl: 'https://aistudio.google.com/apikey',
      });
    }

    if (m === 'PUT') {
      // The key is write-only: accepted here, stored encrypted, never returned.
      if ('geminiApiKey' in body) {
        const k = String(body.geminiApiKey == null ? '' : body.geminiApiKey).trim();
        if (k && !KEY_SHAPE.test(k)) return json(res, 400, { error: 'صيغة المفتاح غير صالحة. مفتاح Gemini يبدأ عادة بـ AIza وطوله أكثر من ١٠ أحرف.' });
        D.setSetting(GKEY, k ? D.enc(k) : '');
        return json(res, 200, { hasKey: !!k, keyHint: k ? hintOf(k) : null });
      }
      const model = String(body.defaultModel || '').trim();
      if (!/^[\w.\-]{2,60}$/.test(model)) return json(res, 400, { error: 'اسم نموذج غير صالح' });
      D.setSetting('default_model', model);
      return json(res, 200, { defaultModel: model });
    }

    if (parts[1] === 'test' && m === 'POST') {
      // apiKey lets the page test a key before saving it; otherwise the stored one.
      const supplied = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      if (supplied && !KEY_SHAPE.test(supplied)) return json(res, 400, { error: 'صيغة المفتاح غير صالحة.' });
      const key = supplied || globalKey();
      if (!key) return json(res, 400, { error: 'لا يوجد مفتاح محفوظ لتجربته. الصق المفتاح أولًا.' });
      try { return json(res, 200, await runTest(key, String(body.model || '').trim() || defaultModel())); }
      catch (e) { return json(res, 502, { error: geminiError(e, e.model || body.model || defaultModel()), detail: String(e.message || '').slice(0, 200) }); }
    }
  }

  if (parts[0] === 'copies') {
    if (parts.length === 1) {
      if (m === 'GET') {
        const rows = s.role === 'owner' ? D.db.prepare('SELECT * FROM copies ORDER BY created_at').all() : [getCopy(s.copyId)].filter(Boolean);
        return json(res, 200, { copies: rows.map(c => view(c, { full: false })) });
      }
      if (m === 'POST') {
        if (s.role !== 'owner') return json(res, 403, { error: 'للمالك فقط' });
        const name = String(body.name || '').trim().slice(0, 40);
        if (!name) return json(res, 400, { error: 'الاسم مطلوب' });
        let r; try { r = D.createCopy({ name, role: String(body.role || '').slice(0, 60), task: String(body.task || '').slice(0, 4000) }); } catch (e) { if (e.code === 'FULL') return json(res, 400, { error: e.message }); throw e; }
        return json(res, 201, { id: r.id, accessKey: r.accessKey });
      }
    }
    const id = parts[1];
    if (!allowed(s, id)) return json(res, 404, { error: 'غير موجودة' }); // same answer as missing: no probing
    const c = getCopy(id);
    if (!c) return json(res, 404, { error: 'غير موجودة' });
    const sub = parts[2];

    if (!sub && m === 'GET') return json(res, 200, { copy: view(c, { full: true }) });
    if (!sub && m === 'DELETE') {
      if (s.role !== 'owner') return json(res, 403, { error: 'للمالك فقط' });
      D.db.prepare('DELETE FROM messages WHERE copy_id=?').run(id); D.db.prepare('DELETE FROM copies WHERE id=?').run(id);
      for (const [t, v] of sessions) if (v.copyId === id) sessions.delete(t);
      return json(res, 200, { ok: true });
    }
    if (!sub && m === 'PATCH') {
      const f = {};
      if ('task' in body) f.task = String(body.task).slice(0, 4000);
      if (['desk', 'meeting', 'screen', 'pantry', 'cafeteria', 'cooler', 'manager', 'dept', 'reception', 'security', 'lounge', 'bathroom', 'printer', 'counter'].includes(body.location)) f.location = body.location;
      if (s.role === 'owner') {
        if ('name' in body && String(body.name).trim()) f.name = String(body.name).trim().slice(0, 40);
        if ('role' in body) f.role = String(body.role).slice(0, 60);
        if ('instructions' in body) f.instructions = String(body.instructions).slice(0, 4000);
        if ('model' in body) f.model = body.model ? String(body.model).trim().slice(0, 60) : null;
        if (['ready', 'paused'].includes(body.status)) f.status = body.status;
      }
      const keys = Object.keys(f);
      if (keys.length) D.db.prepare(`UPDATE copies SET ${keys.map(k => k + '=?').join(',')} WHERE id=?`).run(...keys.map(k => f[k]), id);
      return json(res, 200, { copy: view(getCopy(id), { full: true }) });
    }
    if (sub === 'key' && m === 'PUT') { // write-only: the key is never returned
      const k = String(body.apiKey == null ? '' : body.apiKey).trim();
      if (k && !KEY_SHAPE.test(k)) return json(res, 400, { error: 'صيغة المفتاح غير صالحة.' });
      D.db.prepare('UPDATE copies SET api_key_enc=? WHERE id=?').run(k ? D.enc(k) : null, id);
      const v = view(getCopy(id), { full: false });
      return json(res, 200, { hasKey: v.hasKey, ownKey: v.ownKey, keySource: v.keySource, keyHint: v.keyHint });
    }
    if (sub === 'test' && m === 'POST') { // one real call with this copy's key (or the office key)
      const supplied = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      if (supplied && !KEY_SHAPE.test(supplied)) return json(res, 400, { error: 'صيغة المفتاح غير صالحة.' });
      const k = supplied || keyFor(c).key;
      if (!k) return json(res, 400, { error: 'لا يوجد مفتاح لهذه النسخة ولا مفتاح مكتب. أضف مفتاحًا أولًا.' });
      const model = String(body.model || '').trim() || c.model || defaultModel();
      try { return json(res, 200, { ...(await runTest(k, model)), source: supplied ? 'input' : keyFor(c).source }); }
      catch (e) { return json(res, 502, { error: geminiError(e, e.model || model), detail: String(e.message || '').slice(0, 200) }); }
    }
    if (sub === 'access-key' && m === 'POST') {
      if (s.role !== 'owner') return json(res, 403, { error: 'للمالك فقط' });
      return json(res, 200, { accessKey: D.setAccessKey(id) }); // shown once; old key stops working
    }
    if (sub === 'messages' && m === 'GET') {
      const rows = D.db.prepare('SELECT id, role, content, demo, ts FROM messages WHERE copy_id=? ORDER BY id').all(id);
      return json(res, 200, { messages: rows });
    }
    if (sub === 'messages' && m === 'DELETE') { D.db.prepare('DELETE FROM messages WHERE copy_id=?').run(id); return json(res, 200, { ok: true }); }
    if (sub === 'chat' && m === 'POST') {
      const text = String(body.message || '').trim().slice(0, 8000);
      if (!text) return json(res, 400, { error: 'الرسالة فارغة' });
      if (c.status === 'paused') return json(res, 409, { error: 'هذه النسخة متوقفة' });
      D.db.prepare('INSERT INTO messages(copy_id,role,content,ts) VALUES(?,?,?,?)').run(id, 'user', text, Date.now());
      const history = D.db.prepare('SELECT role, content FROM messages WHERE copy_id=? ORDER BY id DESC LIMIT 20').all(id).reverse();
      const system = `أنت «${c.name}»، ${c.role}. تحدّث بالعربية ما لم يطلب المستخدم غير ذلك.\n` +
        (c.instructions ? `التعليمات: ${c.instructions}\n` : '') + (c.task ? `مهمتك الحالية: ${c.task}` : '');
      const model = c.model || defaultModel();
      const k = keyFor(c);
      const provider = providers.get(c.provider);
      let reply, demo = 0, err = null;
      if (!k.key || !provider) { reply = providers.demo.reply({ copy: c, task: c.task, lastUser: text }); demo = 1; }
      else {
        D.db.prepare("UPDATE copies SET status='working' WHERE id=?").run(id);
        try { reply = await provider.chat({ apiKey: k.key, model, system, messages: history }); }
        catch (e) { err = e; }
        D.db.prepare("UPDATE copies SET status='ready' WHERE id=? AND status='working'").run(id);
      }
      if (err) {
        const why = geminiError(err, model);
        return json(res, 502, { error: why, detail: String(err.message || '').slice(0, 200), keySource: k.source });
      }
      const r = D.db.prepare('INSERT INTO messages(copy_id,role,content,demo,ts) VALUES(?,?,?,?,?)').run(id, 'assistant', reply, demo, Date.now());
      return json(res, 200, { message: { id: Number(r.lastInsertRowid), role: 'assistant', content: reply, demo, ts: Date.now() } });
    }
  }
  return json(res, 404, { error: 'غير موجود' });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    // Vercel rewrites everything to /api/index and carries the real path in __p.
    if (url.searchParams.has('__p')) {
      url.pathname = '/' + (url.searchParams.get('__p') || '');
      url.searchParams.delete('__p');
    }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    let f = path.join(PUB, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname).replace(/^(\.\.[\/\\])+/, ''));
    // a folder with an index.html in it is a page, not a 404: /chat/ is the chat
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'x-content-type-options': 'nosniff' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { error: 'خطأ في الخادم' }); }
}

module.exports = handler;

if (require.main === module) http.createServer(handler).listen(PORT, HOST, () => {
  console.log(`\nنسخي يعمل على http://${HOST}:${PORT}`);
  console.log(`كلمة مرور المالك: ${process.env.OWNER_PASSWORD ? '(من OWNER_PASSWORD)' : OWNER_PASSWORD + '  (محفوظة في data/owner-password.txt)'}`);
  console.log(`مفتاح Gemini: ${globalKey() ? 'محفوظ (اضغط «اختبر المفتاح» في الإعدادات للتأكد)' : 'غير مضاف بعد — الصقه في الإعدادات'}`);
  if (fs.existsSync(path.join(D.DIR, 'seed-keys.txt'))) console.log('مفاتيح دخول النسخ التجريبية: data/seed-keys.txt\n');
});
