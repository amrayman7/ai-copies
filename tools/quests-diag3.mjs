const BASE = 'http://127.0.0.1:3011';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res) => { ws.onopen = res; });
let id = 0; const waiting = new Map(); const logs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(JSON.stringify(d.error))) : w.res(d.result); return; }
  if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value || a.description || a.type).join(' ').slice(0, 220));
};
const send = (m, p) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? 'ERR ' + JSON.stringify(r.exceptionDetails) : r.result.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: BASE + '/?rname=test&rjob=' + encodeURIComponent('مطور') + '#/' });
for (let i = 0; i < 40; i++) { await sleep(400); if (await ev('!!(window.__room&&window.__room.pos&&window.__room.pos())')) break; }
const goTo = async (bid) => {
  const d = JSON.parse(await ev('JSON.stringify((window.ART_DOORS||[]).find(d=>d.id==="' + bid + '"))'));
  await ev('window.__room.tp(' + d.x + ',' + d.y + ')'); await sleep(250); await ev('window.__room.act()');
  for (let i = 0; i < 20; i++) { await sleep(200); const sc = JSON.parse(await ev('JSON.stringify(window.__room.scene())')); if (sc.bid === bid) return; }
};
const leave = async () => { await ev('(function(){const b=document.querySelector(".rexit"); if(b&&!b.hidden) b.click();})()'); await sleep(700); };
await goTo('kiosk-sayed'); await sleep(600); await leave();
await goTo('shop-noor'); await sleep(800);
console.log('atlas:', await ev('JSON.stringify(window.Quests.debug().atlas)'));
const talks = JSON.parse(await ev('JSON.stringify((window.__room.tgt()||[]).filter(t=>t.kind==="talk"))'));
console.log('talks:', JSON.stringify(talks));
const who = talks[0];
await ev('window.__room.tp(' + who.x + ',' + (who.y + 30) + ')'); await sleep(400);
console.log('act want:', await ev('(document.querySelector(".ract")||{}).dataset ? document.querySelector(".ract").dataset.want : "none"'), 'hidden:', await ev('!!(document.querySelector(".ract")||{}).hidden'));
console.log('offer direct:', await ev('window.Quests.offer(' + JSON.stringify(who.id) + ')'));
console.log('quest:', await ev('JSON.stringify(window.Quests.debug().quest)'));
console.log('state:', await ev('JSON.stringify(window.Quests.state())'));
console.log('logs:', logs.slice(-8).join(' || '));
ws.close();
