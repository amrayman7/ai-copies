import { readFileSync } from 'node:fs';
const url = process.argv[2], exprPath = process.argv[3];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map(); const errs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errs.push('EX: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('CE: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise((r) => (ws.onopen = r));
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url });
await sleep(5000);
const expr = readFileSync(exprPath, 'utf8');
const res = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
const val = res.result?.result?.value;
try {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot.result?.data) { (await import('node:fs')).writeFileSync('/tmp/local-shot.png', Buffer.from(shot.result.data, 'base64')); }
} catch (e) {}
console.log(JSON.stringify({ result: val, exceptions: errs }, null, 1));
ws.close();
