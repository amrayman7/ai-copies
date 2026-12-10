// Is the container drawn at all, and does a click reach it?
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
await ev('window.__room.act()'); await sleep(800);
console.log('painted:', await ev('(function(){const el=document.querySelector(".propbox"); if(!el) return "none"; const cv=el.querySelector("canvas"); const g=cv.getContext("2d"); const d=g.getImageData(0,0,cv.width,cv.height).data; let n=0; for(let i=3;i<d.length;i+=4) if(d[i]>0) n++; return n;})()'));
console.log('listener fires:', await ev('(function(){const el=document.querySelector(".propbox"); window.__clk=0; el.addEventListener("click",()=>{window.__clk++;},true); const b=el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent("click",{clientX:b.left+b.width*0.63,clientY:b.top+b.height*0.375,bubbles:true})); return window.__clk;})()'));
console.log('contents now:', await ev('JSON.stringify(window.Props.contents(window.Props.openId()))'));
console.log('bag now:', await ev('JSON.stringify(window.Quests.debug().bag)'));
console.log('localStorage room-inv:', await ev('localStorage.getItem("room-inv")'));
const shot = await send('Page.captureScreenshot', { format: 'png' });
(await import('node:fs')).writeFileSync('/tmp/container.png', Buffer.from(shot.data, 'base64'));
ws.close();
