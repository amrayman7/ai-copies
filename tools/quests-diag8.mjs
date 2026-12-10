// One take, with every error caught: does the item leave the shelf and reach the bag?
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
await ev('window.__errs=[]; addEventListener("error", e => window.__errs.push(String(e.message)));');
console.log('sfx alone:', await ev('(function(){try{window.Props.sfx("pickup"); return "ok";}catch(e){return "THROWS: "+e.message;}})()'));
const d = await J('(window.ART_DOORS||[]).find(x=>x.id==="shop-noor")');
await ev('window.__room.tp(' + d.x + ',' + d.y + ')'); await sleep(250); await ev('window.__room.act()'); await sleep(900);
const t = await J('(window.__room.tgt()||[]).find(x=>x.id==="rm-sh2")');
await ev('window.__room.tp(' + t.x + ',' + (t.y + 26) + ')'); await sleep(300);
await ev('window.__room.act()'); await sleep(900);
console.log('before:', await ev('JSON.stringify({open:window.Props.openId(), contents:window.Props.contents("rm-sh2"), inv:localStorage.getItem("room-inv"), cnt:(document.querySelector(".rbag .rbagc")||{}).textContent})'));
console.log('sweep:', await ev('(function(){const el=document.querySelector(".propbox"); const b=el.getBoundingClientRect(); let took=null;'
  + 'for(let y=0;y<=1.001&&!took;y+=0.03){ for(let x=0;x<=1.001&&!took;x+=0.01){'
  + ' el.dispatchEvent(new MouseEvent("click",{clientX:b.left+b.width*x,clientY:b.top+b.height*y,bubbles:true}));'
  + ' const c=window.Props.contents("rm-sh2").length; if(c<3) took=[+x.toFixed(2),+y.toFixed(2)]; } }'
  + 'return JSON.stringify({took, contents:window.Props.contents("rm-sh2"), inv:localStorage.getItem("room-inv"), cnt:(document.querySelector(".rbag .rbagc")||{}).textContent, errs:window.__errs});})()'));
ws.close();
