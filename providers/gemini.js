// Google Gemini via the AI Studio API (free tier). Called server-side only:
// the key is decrypted here, used here, and never sent to the browser.
//
// Model list and free-tier availability checked against
// https://ai.google.dev/gemini-api/docs/models and /pricing on 2026-12-09.
// Endpoint: POST /v1beta/models/{model}:generateContent with the x-goog-api-key
// header. Google calls generateContent legacy but still fully supported (the
// newer Interactions API is the default for new projects; this uses the older
// documented shape on purpose, see README).

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', free: true, note: 'الأسرع والأثبت، طبقة مجانية (الافتراضي)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', free: true, note: 'الأحدث وأقوى، طبقة مجانية، لكنه مزدحم أحيانًا' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', free: true, note: 'سريع ومتوازن، طبقة مجانية' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', free: false, note: 'مدفوع فقط، لا طبقة مجانية' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', free: false, note: 'مدفوع فقط، لا طبقة مجانية' },
];

const base = () => (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');

// Never let a key reach a log, an error body or the page.
const clean = (s) => String(s == null ? '' : s).replace(/AIza[\w-]{6,}/g, '[المفتاح]').slice(0, 300);

class GeminiError extends Error {
  constructor(message, opts = {}) {
    super(clean(message));
    this.name = 'GeminiError';
    this.status = opts.status || 0;   // HTTP status from Google, 0 = never reached
    this.reason = opts.reason || '';  // e.g. API_KEY_INVALID, RESOURCE_EXHAUSTED
    this.model = opts.model || '';
  }
}

async function failed(res, model) {
  const data = await res.json().catch(() => ({}));
  const e = (data && data.error) || {};
  const details = Array.isArray(e.details) ? e.details : [];
  const reason = (details.find(d => d && d.reason) || {}).reason || '';
  return new GeminiError(e.message || `HTTP ${res.status}`, { status: res.status, reason, model });
}

const textOf = (data) => {
  const cand = data && data.candidates && data.candidates[0];
  const parts = (cand && cand.content && cand.content.parts) || [];
  return parts.filter(p => p && typeof p.text === 'string' && !p.thought).map(p => p.text).join('').trim();
};

async function chatOnce({ apiKey, model, system, messages }) {
  const body = {
    contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  let res;
  try {
    res = await fetch(`${base()}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    });
  } catch (e) {
    throw new GeminiError(e.name === 'TimeoutError' ? 'انتهت مهلة الاتصال' : 'تعذّر الوصول إلى Gemini', { reason: 'NETWORK', model });
  }
  if (!res.ok) throw await failed(res, model);
  const data = await res.json().catch(() => ({}));
  const text = textOf(data);
  if (text) return text;
  const cand = (data.candidates || [])[0] || {};
  const blocked = (data.promptFeedback && data.promptFeedback.blockReason) || '';
  if (blocked) throw new GeminiError(blocked, { status: 200, reason: 'BLOCKED', model });
  if (cand.finishReason && cand.finishReason !== 'STOP') throw new GeminiError(cand.finishReason, { status: 200, reason: 'EMPTY', model });
  throw new GeminiError('empty', { status: 200, reason: 'EMPTY', model });
}

// Best effort: which models this key can actually use. Never the reason a test fails.
async function listModels({ apiKey }) {
  let res;
  try {
    res = await fetch(`${base()}/v1beta/models?pageSize=200`, {
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(20000),
    });
  } catch { return []; }
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  const notChat = /tts|image|embedding|live|transcribe|nano-banana|lyria|deep-research|decision|computer/i;
  return (data.models || [])
    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
    .map(m => String(m.name || '').replace(/^models\//, ''))
    .filter(id => id && !notChat.test(id));
}

// One real call, so the user is not guessing whether the key works.
async function testOnce({ apiKey, model }) {
  const t0 = Date.now();
  let res;
  try {
    res = await fetch(`${base()}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'اكتب كلمة واحدة فقط: تم' }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 512 },
      }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    throw new GeminiError(e.name === 'TimeoutError' ? 'انتهت مهلة الاتصال' : 'تعذّر الوصول إلى Gemini', { reason: 'NETWORK', model });
  }
  if (!res.ok) throw await failed(res, model);
  const data = await res.json().catch(() => ({}));
  const cand = (data.candidates || [])[0];
  if (!cand) {
    const blocked = (data.promptFeedback && data.promptFeedback.blockReason) || '';
    throw new GeminiError(blocked || 'empty', { status: 200, reason: blocked ? 'BLOCKED' : 'EMPTY', model });
  }
  return {
    ms: Date.now() - t0,
    model,
    sample: textOf(data).slice(0, 240),
    finish: cand.finishReason || '',
  };
}

// Google sometimes answers 503 "high demand" for the newest model. One quiet
// retry on the other free model beats showing the user an error.
const FALLBACK_MODEL = 'gemini-4-hydrogen';
const busy = (e) => e && (e.status === 503 || e.reason === 'UNAVAILABLE');
async function chat(args) {
  try { return await chatOnce(args); }
  catch (e) {
    if (!busy(e)) throw e;
    // the newest model spikes often: try the light one, then once more after a beat
    if (args.model !== FALLBACK_MODEL) {
      try { return await chatOnce({ ...args, model: FALLBACK_MODEL }); }
      catch (e2) { if (!busy(e2)) throw e2; }
    }
    await new Promise(r => setTimeout(r, 900));
    return await chatOnce({ ...args, model: FALLBACK_MODEL });
  }
}
async function test(args) {
  try { return await testOnce(args); }
  catch (e) {
    if ((e.status === 503 || e.reason === 'UNAVAILABLE') && args.model !== FALLBACK_MODEL) return await testOnce({ ...args, model: FALLBACK_MODEL });
    throw e;
  }
}

module.exports = {
  id: 'gemini',
  label: 'Google Gemini',
  models: MODELS,
  DEFAULT_MODEL,
  FALLBACK_MODEL,
  chat,
  test,
  listModels,
  GeminiError,
};
