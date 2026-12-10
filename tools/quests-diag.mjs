const BASE = process.env.QBASE || 'http://127.0.0.1:3011';
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res) => { ws.onopen = res; });
let id = 0; const waiting = new Map(); const logs = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(JSON.stringify(d.error))) : w.res(d.result); return; }
  if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value || a.description || a.type).join(' ').slice(0, 300));
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text).slice(0, 400));
};
const send = (method, params) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? 'ERR ' + JSON.stringify(r.exceptionDetails.text) : r.result.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: BASE + '/?rname=' + encodeURIComponent('تست') + '&rjob=' + encodeURIComponent('مطوّر') + '#/' });
await sleep(7000);
console.log('room:', await ev('!!window.__room'));
console.log('pos:', await ev('JSON.stringify(window.__room && window.__room.pos && window.__room.pos())'));
console.log('Quests:', await ev('!!window.Quests'));
console.log('scene:', await ev('JSON.stringify(window.__room && window.__room.scene && window.__room.scene())'));
console.log('joinmodal:', await ev('!!document.querySelector(".rjoin")'));
console.log('body:', String(await ev('document.body.innerText.slice(0,300)')).replace(/\n/g, ' | '));
console.log('logs:\n' + logs.slice(-25).join('\n'));
const shot = await send('Page.captureScreenshot', { format: 'png' });
(await import('node:fs')).writeFileSync('/tmp/diag.png', Buffer.from(shot.data, 'base64'));
ws.close();
