import { readFileSync, writeFileSync } from 'node:fs';
const url = process.argv[2], exprPath = process.argv[3], prePath = process.argv[4];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map(); const errs = []; const shots = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errs.push('EX: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('CE: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
  if (m.method === 'Runtime.bindingCalled' && m.params.name === '__shotb') {
    const name = String(m.params.payload || 'shot').replace(/[^a-z0-9_-]/gi, '');
    shots.push(name);
    send('Page.captureScreenshot', { format: 'png' }).then((shot) => {
      if (shot.result?.data) writeFileSync('/tmp/shot-' + name + '.png', Buffer.from(shot.result.data, 'base64'));
      send('Runtime.evaluate', { expression: 'window.__shotDone && window.__shotDone()' });
    });
  }
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise((r) => (ws.onopen = r));
await send('Page.enable'); await send('Runtime.enable');
await send('Runtime.addBinding', { name: '__shotb' });
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
if (prePath) {
  const pre = readFileSync(prePath, 'utf8');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: pre });
}
await send('Page.navigate', { url });
await sleep(5000);
// the page waits for the capture to land, so two screenshots cannot come out identical
await send('Runtime.evaluate', { expression: 'window.__shot = (n) => new Promise((res) => { window.__shotDone = () => { window.__shotDone = null; res(); }; try { __shotb(String(n)); } catch (e) { window.__shotDone = null; res(); } });' });
const expr = readFileSync(exprPath, 'utf8');
const res = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
const val = res.result?.result?.value;
const exc = res.result?.exceptionDetails ? (res.result.exceptionDetails.exception?.description || res.result.exceptionDetails.text) : null;
await sleep(400);
try {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot.result?.data) writeFileSync('/tmp/local-shot.png', Buffer.from(shot.result.data, 'base64'));
} catch (e) {}
console.log(JSON.stringify({ result: val, evalError: exc, shots, exceptions: errs }, null, 1));
ws.close();
