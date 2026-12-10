// The hand-written chain beside the generated one: press «اتكلم» on فؤاد and check the city's own
// errand still offers, and that the quest layer did not take the press.
const BASE = process.env.QBASE || 'http://127.0.0.1:3011';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res) => { ws.onopen = res; });
let id = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(JSON.stringify(d.error))) : w.res(d.result); } };
const send = (m, p) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('page: ' + JSON.stringify((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text)); return r.result.value; };
const J = async (e) => JSON.parse(await ev('JSON.stringify(' + e + ')'));
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: BASE + '/?rname=test&rjob=' + encodeURIComponent('مطور') + '#/' });
for (let i = 0; i < 50; i++) { await sleep(400); if (await ev('!!(window.__room&&window.__room.pos&&window.__room.pos()&&window.Quests)')) break; }
const want = async () => await ev('(document.querySelector(".ract")||{}).dataset ? (document.querySelector(".ract").dataset.want||"") : ""');
const t = await J('(window.__room.tgt()||[]).find(x=>x.kind==="talk"&&String(x.id).indexOf("فؤاد")>=0)||null');
console.log('giver:', t && t.id);
if (!t) { console.log('OLD not-found'); ws.close(); process.exit(0); }
const offs = [[0, 20], [0, -20], [-30, 0], [30, 0], [0, -40], [-45, -10], [45, -10]];
let stood = false;
for (const o of offs) { await ev('window.__room.tp(' + (t.x + o[0]) + ',' + (t.y + o[1]) + ')'); await sleep(220); if ((await want()).indexOf('اتكلم') === 0) { stood = true; break; } }
console.log('stood:', stood, 'want:', await want());
await ev('window.__room.act()'); await sleep(900);
const mine = await J('window.Quests.detail()');
const city = await J('window.Quests.state()');
const chip = await ev('(function(){const c=document.querySelector(".rq"); return c && !c.hidden ? c.textContent.trim().slice(0,80) : "(no chip)";})()');
console.log('OLD', JSON.stringify({ mine: mine && mine.title, city, chip }));
await ev('window.__room.act()'); await sleep(900);
const mine2 = await J('window.Quests.detail()');
console.log('OLD2', JSON.stringify({ mine: mine2 && mine2.title, city: await J('window.Quests.state()') }));
ws.close();
