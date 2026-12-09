// Starts the server on a temp DB and checks: copy isolation, the key path
// (office key + per-copy key, write-only, encrypted), the Gemini request shape,
// the test endpoint, and the Arabic errors for a bad key / quota / missing model.
// A local mock stands in for Google, so no real key is needed to run this.
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const assert = require('node:assert');

let mode = 'ok';
let seen = [];
const BAD = 'AIzaSyBADKEY0000000000000000';
const mock = http.createServer((q, r) => {
  const send = (code, obj) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(obj)); };
  const err = (code, reason, message) => send(code, { error: { code, message, status: 'X', details: [{ reason }] } });
  if (q.method === 'GET' && q.url.startsWith('/v1beta/models')) {
    if (q.headers['x-goog-api-key'] === BAD) return err(400, 'API_KEY_INVALID', 'API key not valid. Please pass a valid API key.');
    return send(200, { models: [
      { name: 'models/gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/text-embedding-004', displayName: 'Embedding', supportedGenerationMethods: ['embedContent'] },
    ] });
  }
  if (q.method === 'POST' && /:generateContent$/.test(q.url)) {
    let b = ''; q.on('data', d => b += d);
    q.on('end', () => {
      let body = {}; try { body = JSON.parse(b); } catch {}
      const key = q.headers['x-goog-api-key'];
      seen.push({ url: q.url, key, body });
      if (mode === 'badkey' || key === BAD) return err(400, 'API_KEY_INVALID', 'API key not valid. Please pass a valid API key.');
      if (mode === 'quota') return err(429, 'RESOURCE_EXHAUSTED', 'Quota exceeded for quota metric');
      if (mode === 'nomodel') return err(404, 'NOT_FOUND', 'models/nope is not found for API version v1beta');
      if (mode === 'block') return send(200, { promptFeedback: { blockReason: 'SAFETY' } });
      send(200, { candidates: [{ content: { parts: [{ text: 'mock-reply' }] }, finishReason: 'STOP' }] });
    });
    return;
  }
  send(404, { error: { message: 'unexpected ' + q.url } });
}).listen(3199);

(async () => {
  const dir = fs.mkdtempSync('/tmp/ac-');
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: 3198, DATA_DIR: dir, OWNER_PASSWORD: 'o-pass', GEMINI_BASE_URL: 'http://127.0.0.1:3199' }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1600));
  const call = async (p, m = 'GET', body, ck) => {
    const r = await fetch('http://127.0.0.1:3198/api' + p, { method: m, headers: { 'content-type': 'application/json', cookie: ck || '' }, body: body ? JSON.stringify(body) : undefined });
    return { s: r.status, j: await r.json(), ck: (r.headers.get('set-cookie') || '').split(';')[0] };
  };
  const last = () => seen[seen.length - 1];
  try {
    const keys = fs.readFileSync(dir + '/seed-keys.txt', 'utf8').trim().split('\n').slice(1).map(l => l.split('\t'));
    const [A, B] = keys;
    const owner = await call('/login', 'POST', { kind: 'owner', secret: 'o-pass' });
    const a = await call('/login', 'POST', { kind: 'copy', secret: A[2] });
    assert.equal(a.s, 200);
    assert.equal((await call('/login', 'POST', { kind: 'copy', secret: 'cp-wrong' })).s, 401);

    // ---- copy isolation ----
    const list = await call('/copies', 'GET', null, a.ck);
    assert.equal(list.j.copies.length, 1); assert.equal(list.j.copies[0].id, A[1]);
    for (const [p, m, b] of [[`/copies/${B[1]}`], [`/copies/${B[1]}/messages`], [`/copies/${B[1]}/key`, 'PUT', { apiKey: 'AIzaSyEVILEVILEVIL0000' }], [`/copies/${B[1]}/chat`, 'POST', { message: 'x' }], [`/copies/${B[1]}`, 'PATCH', { task: 'hijack' }], ['/settings'], [`/settings/test`, 'POST', {}], [`/copies/${B[1]}/test`, 'POST', {}], [`/copies/${B[1]}/access-key`, 'POST']]) {
      const r = await call(p, m, b, a.ck); assert.ok([403, 404].includes(r.s), p + ' ' + r.s);
    }

    // ---- default model is a current one, not the retired 2.5 flash ----
    const st = await call('/settings', 'GET', null, owner.ck);
    assert.equal(st.j.defaultModel, 'gemini-3.5-flash-lite', 'unexpected default model');
    assert.equal(st.j.hasKey, false);
    assert.ok(st.j.models.some(m => m.id === 'gemini-3.5-flash-lite' && m.free));

    // ---- office key: write-only, encrypted at rest, never echoed ----
    const sv = await call('/settings', 'PUT', { geminiApiKey: 'AIzaSyOFFICEKEY1234567890' }, owner.ck);
    assert.equal(sv.j.hasKey, true); assert.equal(sv.j.keyHint, '••••7890');
    const st2 = await call('/settings', 'GET', null, owner.ck);
    assert.equal(st2.j.hasKey, true);
    assert.ok(!JSON.stringify(st2.j).includes('OFFICEKEY'), 'key leaked in settings');
    const dbBytes = fs.readFileSync(dir + '/copies.db', 'latin1') + (fs.existsSync(dir + '/copies.db-wal') ? fs.readFileSync(dir + '/copies.db-wal', 'latin1') : '');
    assert.ok(!dbBytes.includes('OFFICEKEY'), 'key stored in clear text');
    assert.equal((await call('/settings', 'PUT', { geminiApiKey: 'x' }, owner.ck)).s, 400, 'short key accepted');

    // ---- test button: one real call, plain answer ----
    const t1 = await call('/settings/test', 'POST', {}, owner.ck);
    assert.equal(t1.s, 200); assert.equal(t1.j.ok, true); assert.equal(t1.j.sample, 'mock-reply');
    assert.equal(t1.j.model, 'gemini-3.5-flash-lite');
    assert.deepEqual(t1.j.available.sort(), ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'], 'embedding model not filtered');
    assert.equal(last().key, 'AIzaSyOFFICEKEY1234567890', 'test did not use the stored key');
    const t2 = await call('/settings/test', 'POST', { apiKey: BAD }, owner.ck);
    assert.equal(t2.s, 502); assert.ok(t2.j.error.includes('المفتاح غير صحيح'), t2.j.error);
    assert.ok(!JSON.stringify(t2.j).includes('AIzaSyBAD'), 'key echoed in the error');

    // ---- a copy with no key of its own uses the office key, and its reply is not labelled demo ----
    const c1 = await call(`/copies/${A[1]}/chat`, 'POST', { message: 'مرحبا' }, a.ck);
    assert.equal(c1.j.message.content, 'mock-reply'); assert.equal(c1.j.message.demo, 0);
    assert.equal(last().key, 'AIzaSyOFFICEKEY1234567890');
    assert.ok(last().url.endsWith('/v1beta/models/gemini-3.5-flash-lite:generateContent'), last().url);
    assert.ok(last().body.systemInstruction.parts[0].text.includes('الطاقة الشمسية'), 'copy task missing from the prompt');
    assert.equal(last().body.contents[last().body.contents.length - 1].role, 'user');

    // ---- a copy's own key wins over the office key, and stays write-only ----
    await call(`/copies/${A[1]}/key`, 'PUT', { apiKey: 'AIzaSyTESTKEY1234567890' }, a.ck);
    const full = await call(`/copies/${A[1]}`, 'GET', null, a.ck);
    assert.ok(!JSON.stringify(full.j).includes('TESTKEY'), 'key leaked in copy view');
    assert.equal(full.j.copy.keyHint, '••••7890'); assert.equal(full.j.copy.keySource, 'copy'); assert.equal(full.j.copy.ownKey, true);
    await call(`/copies/${A[1]}/chat`, 'POST', { message: 'مرحبا' }, a.ck);
    assert.equal(last().key, 'AIzaSyTESTKEY1234567890', 'copy key not preferred');
    const ct = await call(`/copies/${A[1]}/test`, 'POST', {}, a.ck);
    assert.equal(ct.j.ok, true); assert.equal(ct.j.source, 'copy');

    // ---- readable Arabic errors for the three cases he will actually hit ----
    mode = 'quota';
    const q1 = await call(`/copies/${A[1]}/chat`, 'POST', { message: 'hi' }, a.ck);
    assert.equal(q1.s, 502); assert.ok(q1.j.error.includes('الحصة'), q1.j.error);
    mode = 'nomodel';
    const q2 = await call(`/copies/${A[1]}/chat`, 'POST', { message: 'hi' }, a.ck);
    assert.ok(q2.j.error.includes('غير متاح'), q2.j.error);
    mode = 'block';
    const q3 = await call(`/copies/${A[1]}/chat`, 'POST', { message: 'hi' }, a.ck);
    assert.ok(q3.j.error.includes('سياسة المحتوى'), q3.j.error);
    mode = 'ok';
    // the copy went back to ready after a failed call
    const after = await call(`/copies/${A[1]}`, 'GET', null, a.ck);
    assert.equal(after.j.copy.status, 'ready');

    // ---- dropping the office key falls back to the labelled demo reply ----
    await call(`/copies/${A[1]}/key`, 'PUT', { apiKey: '' }, a.ck);
    await call(`/settings`, 'PUT', { geminiApiKey: '' }, owner.ck);
    const dm = await call(`/copies/${A[1]}/chat`, 'POST', { message: 'hi' }, a.ck);
    assert.equal(dm.j.message.demo, 1); assert.ok(dm.j.message.content.includes('رد تجريبي'));
    assert.equal((await call('/settings', 'GET', null, owner.ck)).j.hasKey, false);

    // ---- owner still sees every copy, and no key anywhere in the list ----
    const all = await call('/copies', 'GET', null, owner.ck);
    assert.equal(all.j.copies.length, 3);
    assert.ok(!JSON.stringify(all.j).includes('AIza'));
    console.log('ALL CHECKS PASSED');
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; }
  srv.kill(); mock.close();
})();
