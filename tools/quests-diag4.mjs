// What does the open container actually look like to a click?
const BASE = 'http://127.0.0.1:3011';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res) => { ws.onopen = res; });
let id = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(JSON.stringify(d.error))) : w.res(d.result); } };
const send = (m, p) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text)); return r.result.value; };
const J = async (e) => JSON.parse(await ev('JSON.stringify(' + e + ')'));
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: BASE + '/?rname=test&rjob=' + encodeURIComponent('مطور') + '#/' });
for (let i = 0; i < 50; i++) { await sleep(400); if (await ev('!!(window.__room&&window.__room.pos&&window.__room.pos()&&window.Quests)')) break; }
const d = await J('(window.ART_DOORS||[]).find(x=>x.id==="shop-noor")');
await ev('window.__room.tp(' + d.x + ',' + d.y + ')'); await sleep(250); await ev('window.__room.act()'); await sleep(900);
const t = await J('(window.__room.tgt()||[]).find(x=>x.id==="rm-sh2")');
console.log('target', JSON.stringify(t));
await ev('window.__room.tp(' + t.x + ',' + (t.y + 26) + ')'); await sleep(300);
console.log('act', await ev('(document.querySelector(".ract")||{}).dataset ? document.querySelector(".ract").dataset.want : "none"'));
await ev('window.__room.act()'); await sleep(600);
console.log('geom', await ev('(function(){const el=document.querySelector(".propbox"); if(!el) return "none"; const cv=el.querySelector("canvas"); const b=el.getBoundingClientRect(); return JSON.stringify({cls:el.className, styleW:cv.style.width, styleH:cv.style.height, cw:cv.width, ch:cv.height, rect:{x:Math.round(b.left),y:Math.round(b.top),w:Math.round(b.width),h:Math.round(b.height)}, openId:window.Props.openId(), contents:window.Props.contents(window.Props.openId()), sizes:window.Props.contents(window.Props.openId()).map(i=>[i,window.Props.size(i)])});})()'));
// click a grid, report what each hit takes
for (let gy = 1; gy <= 9; gy++) {
  let row = 'y' + (gy * 10) + '%: ';
  for (let gx = 1; gx <= 9; gx++) {
    const got = await ev('(function(){const el=document.querySelector(".propbox"); if(!el) return "-"; const b=el.getBoundingClientRect(); const before=JSON.stringify(window.Quests.debug().bag); el.dispatchEvent(new MouseEvent("click",{clientX:b.left+b.width*' + (gx / 10) + ',clientY:b.top+b.height*' + (gy / 10) + ',bubbles:true})); const after=JSON.stringify(window.Quests.debug().bag); return after===before ? "." : after;})()');
    row += (got === '.' ? '.' : '[' + got + ']');
  }
  console.log(row);
}
ws.close();
