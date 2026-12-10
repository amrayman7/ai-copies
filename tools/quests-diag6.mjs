// Why does the click not take anything?
const BASE = 'http://127.0.0.1:3011';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res) => { ws.onopen = res; });
let id = 0; const waiting = new Map(); const errs = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(JSON.stringify(d.error))) : w.res(d.result); return; }
  if (d.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(d.params.exceptionDetails).slice(0, 300));
  if (d.method === 'Log.entryAdded') errs.push('log: ' + JSON.stringify(d.params.entry).slice(0, 300));
};
const send = (m, p) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text)); return r.result.value; };
const J = async (e) => JSON.parse(await ev('JSON.stringify(' + e + ')'));
await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
await send('Page.navigate', { url: BASE + '/?rname=test&rjob=' + encodeURIComponent('مطور') + '#/' });
for (let i = 0; i < 50; i++) { await sleep(400); if (await ev('!!(window.__room&&window.__room.pos&&window.__room.pos()&&window.Quests)')) break; }
const d = await J('(window.ART_DOORS||[]).find(x=>x.id==="shop-noor")');
await ev('window.__room.tp(' + d.x + ',' + d.y + ')'); await sleep(250); await ev('window.__room.act()'); await sleep(900);
const t = await J('(window.__room.tgt()||[]).find(x=>x.id==="rm-sh2")');
await ev('window.__room.tp(' + t.x + ',' + (t.y + 26) + ')'); await sleep(300);
await ev('window.__room.act()'); await sleep(800);
console.log('boxes:', await ev('document.querySelectorAll(".propbox").length'));
// brute force with real pointer events through the input domain, not synthetic clicks
const b = await J('(function(){const el=document.querySelector(".propbox"); const cv=el.querySelector("canvas"); const r=el.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height,cw:cv.width,ch:cv.height};})()');
console.log('rect', JSON.stringify(b));
for (const f of [[0.63, 0.375], [0.7, 0.3], [0.75, 0.25], [0.85, 0.2], [0.6, 0.45]]) {
  const x = b.x + b.w * f[0], y = b.y + b.h * f[1];
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(200);
  const bag = await ev('JSON.stringify({ls:localStorage.getItem("room-inv"), counter:(document.querySelector(".rbag .rbagc")||{}).textContent, contents:window.Props.contents("rm-sh2"), qbag:window.Quests.debug().bag})');
  console.log('real click at', f.join(','), '->', bag);
}
console.log('errs:', errs.slice(-5).join(' || '));
ws.close();
