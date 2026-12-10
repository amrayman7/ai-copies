// Sweep the whole open container with clicks and report where (if anywhere) something is taken.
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
await ev('window.__room.tp(' + t.x + ',' + (t.y + 26) + ')'); await sleep(300);
await ev('window.__room.act()'); await sleep(900);
console.log(await ev('(function(){'
  + 'const el=document.querySelector(".propbox"); if(!el) return "no panel";'
  + 'const b=el.getBoundingClientRect(); let hits=[];'
  + 'for(let y=0;y<=1.001;y+=0.04){ for(let x=0;x<=1.001;x+=0.02){'
  + '  const cx=b.left+b.width*x, cy=b.top+b.height*y;'
  + '  el.dispatchEvent(new MouseEvent("click",{clientX:cx,clientY:cy,bubbles:true}));'
  + '  const n=(document.querySelector(".rbag .rbagc")||{}).textContent;'
  + '  if(n && n!=="0"){ hits.push([+x.toFixed(2),+y.toFixed(2),n]); } } }'
  + 'return JSON.stringify({rect:[Math.round(b.width),Math.round(b.height)], hits:hits.slice(0,8), bag:window.Quests.debug().bag, contents:window.Props.contents("rm-sh2")});})()'));
ws.close();
