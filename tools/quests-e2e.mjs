// Drives the city in headless Chrome and plays one generated quest.
// usage: node tools/quests-e2e.mjs [happy|wrong|drop]
const BASE = process.env.QBASE || 'http://127.0.0.1:3011';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mode = process.argv[2] || 'happy';
const vp = process.env.QVP || 'desktop';

const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res) => { ws.onopen = res; });
let id = 0; const waiting = new Map(); const logs = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(JSON.stringify(d.error))) : w.res(d.result); return; }
  if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value || a.description || a.type).join(' ').slice(0, 200));
};
const send = (m, p) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
const ev = async (e) => {
  const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('page: ' + JSON.stringify((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text));
  return r.result.value;
};
const J = async (e) => JSON.parse(await ev('JSON.stringify(' + e + ')'));

await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: BASE + '/?rname=test&rjob=' + encodeURIComponent('مطور') + '#/' });
for (let i = 0; i < 50; i++) { await sleep(400); if (await ev('!!(window.__room&&window.__room.pos&&window.__room.pos()&&window.Quests)')) break; }
// the city reloads itself once shortly after the join; anything asked before that lands on a page that
// is about to be thrown away. performance.now() resets with the page, so waiting for it to pass five
// seconds is waiting for the reload to be behind us.
for (let i = 0; i < 40; i++) { const t = await ev('performance.now()'); if (t > 5000 && await ev('!!(window.Quests && window.__room && window.__room.pos && window.__room.pos())')) break; await sleep(400); }
console.log('up');

const goTo = async (bid) => {
  const sc0 = await J('window.__room.scene()');
  if (sc0.kind === 'room') await leave();
  const d = await J('(window.ART_DOORS||[]).find(d=>d.id==="' + bid + '")||null');
  if (!d) throw new Error('no door ' + bid);
  await ev('window.__room.tp(' + d.x + ',' + d.y + ')'); await sleep(250); await ev('window.__room.act()');
  for (let i = 0; i < 20; i++) { await sleep(200); const sc = await J('window.__room.scene()'); if (sc.bid === bid) return sc; }
  throw new Error('did not enter ' + bid);
};
const leave = async () => {
  await ev('(function(){const b=document.querySelector(".rexit"); if(b&&!b.hidden) b.click();})()');
  for (let i = 0; i < 20; i++) { await sleep(150); if ((await J('window.__room.scene()')).kind === 'city') return; }
};
const want = async () => await ev('(document.querySelector(".ract")||{}).dataset ? (document.querySelector(".ract").dataset.want||"") : ""');

// stand where the button is the one we need: a till or a shelf beside a person can take the button
const standFor = async (t, label) => {
  const offs = [[0, 20], [0, -20], [-30, 0], [30, 0], [0, -40], [-45, -10], [45, -10], [0, -60], [-60, 0], [60, 0], [-60, -30], [60, -30], [0, 40], [-70, -20], [70, -20], [0, -90], [-40, 40], [40, 40]];
  for (const o of offs) {
    await ev('window.__room.tp(' + (t.x + o[0]) + ',' + (t.y + o[1]) + ')');
    await sleep(220);
    if ((await want()).indexOf(label) === 0) return true;
  }
  console.log('    standFor gave up on', label, 'last want:', await want());
  return false;
};

// click the drawn item on the shelf, at the place the object layer actually drew it.
// The point is computed from the container's own layout; if the first try does not land, a small
// jitter around it does, and every try is checked against the bag so a wrong take is never silent.
const takeItem = async (item, fridge) => {
  const out = await ev('(function(){'
    + 'const el=document.querySelector(".propbox"); if(!el) return "no-panel";'
    + 'const P=window.Props, id=P.openId(), items=P.contents(id);'
    + 'const i=items.indexOf(' + JSON.stringify(item) + '); if(i<0) return "missing:"+items.join(",");'
    + 'const S=P.size(' + JSON.stringify(item) + ');'
    + 'const cv=el.querySelector("canvas"); const totalW=parseFloat(cv.style.width), totalH=parseFloat(cv.style.height);'
    + 'const W=Math.round(totalW/1.62), Wart=Math.round(W/6), Hart=Math.round(totalH/6);'
    + 'const OX=Math.round(Wart*0.62), cols=Math.max(1,Math.floor((Wart-3)/6));'
    + 'const rows=' + (fridge ? '[0.40,0.62,0.86]' : '[0.48,0.86]') + ';'
    + 'const row=rows[Math.min(rows.length-1,Math.floor(i/cols))], col=i%cols;'
    + 'const xa=OX+2+col*(S.w+2), ya=Math.round(Hart*row)-S.h;'
    + 'const cvw=Math.round((W+Math.round(W*0.62))/6), cvh=Hart;'
    + 'const fx=xa/cvw, fy=(ya+S.h*0.5)/cvh;'
    + 'const b=el.getBoundingClientRect();'
    + 'const bag0=JSON.stringify(P.contents(id));'
    + 'const tries=[[0,0],[0.03,0],[0,0.04],[-0.03,0],[0,-0.04],[0.06,0.05],[-0.06,0.05],[0.06,-0.05],[-0.06,-0.05],[0.1,0],[0,0.09]];'
    + 'for(const t of tries){'
    + '  const px=b.left+b.width*(fx+t[0]), py=b.top+b.height*(fy+t[1]);'
    + '  el.dispatchEvent(new MouseEvent("click",{clientX:px,clientY:py,bubbles:true}));'
    + '  if(JSON.stringify(P.contents(id))!==bag0) return JSON.stringify(window.Quests.debug().bag);'
    + '}'
    + 'return "miss";})()');
  if (typeof out === 'string' && (out.indexOf('no-panel') === 0 || out.indexOf('missing') === 0 || out === 'miss')) throw new Error('take: ' + out);
  return JSON.parse(out);
};

// ---- build the atlas: every door on the street, so a plan can be built from the whole city ----
const doors = (mode === 'ride' || mode === 'wash') ? [] : await J('(window.ART_DOORS||[]).map(d=>d.id)');
for (const bid of doors.slice(0, 12)) { try { await goTo(bid); await sleep(300); } catch (e) { console.log('  skipped', bid, e.message.slice(0, 60)); } }
await leave(); await sleep(300);
const room = (mode === 'ride' || mode === 'wash') ? 'kiosk-sayed' : 'shop-noor';
await goTo(room); await sleep(600);
if (mode === 'wrong') console.log('force:', await ev('window.Quests.force("deliver")'));
if (mode === 'print' || mode === 'drink' || mode === 'sit' || mode === 'eat' || mode === 'ride' || mode === 'wash') console.log('force:', await ev('window.Quests.force(' + JSON.stringify(mode) + ')'));
console.log('atlas:', JSON.stringify(Object.keys(await J('window.Quests.debug().atlas'))));

// the washing machines are the city's own computed targets, so the only way to know where they are is to
// stand at one and press it: that is what a player does the first time, and it is what teaches the atlas
if (mode === 'wash') {
  const sc0 = await J('window.__room.scene()');
  if (sc0.kind === 'room') { await leave(); await sleep(300); }
  await ev('window.__room.tp(-900,820)'); await sleep(500);
  let w0 = '';
  for (let i = 0; i < 20; i++) { w0 = await want(); if (w0.indexOf('اغسل') === 0) break; await ev('window.__room.tp(-900,' + (820 + (i % 3) * 100) + ')'); await sleep(400); }
  console.log('machine want:', w0);
  if (w0.indexOf('اغسل') !== 0) throw new Error('no washing machine button at -900,820');
  await ev('window.__room.act()'); await sleep(900);
  console.log('learned:', JSON.stringify(await J('Object.keys((window.Quests.debug().atlas.city||{}).spots||{})')));
  await goTo(room); await sleep(600);
}

// ---- ask for work ----
let talks = await J('(window.__room.tgt()||[]).filter(t=>t.kind==="talk")');
for (let i = 0; i < 12 && !talks.length; i++) { await sleep(500); talks = await J('(window.__room.tgt()||[]).filter(t=>t.kind==="talk")'); }
const giver = talks[0];
if (!(await standFor(giver, 'اتكلم'))) throw new Error('could not get the talk button on ' + giver.id);
console.log('act:', await want());
await ev('window.__room.act()'); await sleep(500);
let st = await J('window.Quests.detail()');
console.log('quest:', JSON.stringify(st));
if (!st) throw new Error('no quest offered');

// ---- play it ----
for (let guard = 0; guard < 14; guard++) {
  st = await J('window.Quests.detail()');
  if (!st || st.status !== 'active') break;
  const q = await J('window.Quests.debug().quest');
  const stage = q.stages[q.i];
  console.log('  stage', q.i, stage.k, JSON.stringify(stage).slice(0, 130));
  if (stage.k === 'enter') {
    if (stage.bid) { await goTo(stage.bid); await sleep(400); }
    else { const sc = await J('window.__room.scene()'); if (sc.kind === 'room') await leave(); await sleep(400); }
  }
  else if (stage.k === 'take') {
    const sc = await J('window.__room.scene()');
    const key = sc.kind === 'city' ? 'city' : sc.bid + '/' + sc.rid;
    if (key !== stage.scene) { await goTo(stage.bid); await sleep(400); }
    const t = await J('(window.__room.tgt()||[]).find(x=>x.id===' + JSON.stringify(stage.container) + ')||null');
    if (!t) throw new Error('container not here: ' + stage.container);
    await ev('window.__room.tp(' + t.x + ',' + (t.y + 26) + ')'); await sleep(250);
    console.log('    act:', await want());
    await ev('window.__room.act()'); await sleep(450);
    const atlas = await J('window.Quests.debug().atlas');
    const c = (atlas[stage.scene] || {}).containers || {};
    const fridge = /تلاجة/.test((c[stage.container] || {}).label || '');
    if (mode === 'wrong') {
      // take the other thing on the shelf: the stage must not tick
      const atlas = await J('window.Quests.debug().atlas');
      const c = (atlas[stage.scene] || {}).containers || {};
      const fridge2 = /تلاجة/.test((c[stage.container] || {}).label || '');
      const pick = await ev('(function(){const P=window.Props, id=P.openId(), it=P.contents(id)||[];'
        + 'const qi=it.indexOf(' + JSON.stringify(stage.item) + '); if(it.length<2) return null;'
        + 'return it[qi===0?1:0];})()');
      console.log('    taking the wrong one:', pick);
      if (pick) console.log('    wrong-take bag:', JSON.stringify(await takeItem(pick, fridge2)));
    } else {
      console.log('    bag:', JSON.stringify(await takeItem(stage.item, fridge)));
    }
    await sleep(450);
    console.log('    after take:', JSON.stringify(await J('window.Quests.detail()')).slice(0, 180));
    console.log('    page logs:', logs.slice(-4).join(' || '));
    { const s0 = await send('Page.captureScreenshot', { format: 'png' }); (await import('node:fs')).writeFileSync('/tmp/quests-' + mode + '-mid-' + vp + '.png', Buffer.from(s0.data, 'base64')); }
  } else if (stage.k === 'carry' || stage.k === 'give') {
    const t = await J('(window.__room.tgt()||[]).find(x=>x.kind==="talk"&&x.id===' + JSON.stringify(stage.person) + ')||null');
    if (!t) throw new Error('person not here: ' + stage.person);
    if (!(await standFor(t, 'اتكلم'))) throw new Error('no talk button on ' + stage.person);
    if (mode === 'drop' && stage.k === 'carry') {
      // out of his hand, the way a player would: open the bag and use the thing up
      await ev('(function(){const b=document.querySelector(".rbag"); if(b) b.click();})()'); await sleep(350);
      console.log('    bag panel:', await ev('(function(){const rows=[...document.querySelectorAll(".rcnt .rirow")]; return rows.map(r=>r.textContent.trim()).join(" / ");})()'));
      console.log('    used:', await ev('(function(){const rows=[...document.querySelectorAll(".rcnt .rirow")]; const r=rows.find(x=>x.textContent.indexOf(' + JSON.stringify(stage.item) + ')>=0); if(!r) return "no-row"; const b=r.querySelector(".ritem"); if(!b) return "no-item"; b.click(); return "used";})()'));
      await sleep(500);
      await ev('(function(){const x=document.querySelector(".rcnt .rcntx"); if(x) x.click();})()'); await sleep(250);
      console.log('    bag after:', JSON.stringify(await J('window.Quests.debug().bag')));
      console.log('    state after:', JSON.stringify(await J('window.Quests.detail()')).slice(0, 200));
      break;
    }
    await ev('window.__room.act()'); await sleep(500);
  } else if (stage.k === 'wash') {
    const sc3 = await J('window.__room.scene()');
    if (sc3.kind === 'room') { await leave(); await sleep(300); }
    const xy = stage.spot.split('@')[1].split(',');
    await ev('window.__room.tp(' + xy[0] + ',' + xy[1] + ')'); await sleep(500);
    let w2 = '';
    for (let i = 0; i < 24; i++) { w2 = await want(); if (w2.indexOf('اغسل') === 0) break; await sleep(400); }
    console.log('    wash want:', w2);
    if (w2.indexOf('اغسل') !== 0) throw new Error('no wash button at the spot');
    await ev('window.__room.act()'); await sleep(8500);
    console.log('    after wash:', JSON.stringify(await J('window.Quests.detail()')).slice(0, 170), 'bag:', JSON.stringify(await J('window.Quests.debug().bag')));
  } else if (stage.k === 'print' || stage.k === 'drink' || stage.k === 'sit') {
    const sc2 = await J('window.__room.scene()');
    const key2 = sc2.kind === 'city' ? 'city' : sc2.bid + '/' + sc2.rid;
    if (key2 !== stage.scene) { await goTo(stage.bid); await sleep(400); }
    const t = await J('(window.__room.tgt()||[]).find(x=>x.id===' + JSON.stringify(stage.spot) + ')||null');
    if (!t) throw new Error('spot not here: ' + stage.spot);
    const label = stage.k === 'print' ? 'اطبع ورقة' : stage.k === 'drink' ? 'اشرب مياه' : 'اقعد';
    if (!(await standFor(t, label))) throw new Error('no act button for ' + label);
    console.log('    spot:', stage.spot, 'want:', await want());
    await ev('window.__room.act()'); await sleep(700);
    if (stage.k === 'sit') { await sleep(2400); console.log('    stand want:', await want()); await ev('window.__room.act()'); await sleep(600); }
    if (stage.k === 'print') await sleep(1200);
    console.log('    after act:', JSON.stringify(await J('window.Quests.detail()')).slice(0, 170));
  } else if (stage.k === 'eat') {
    // eat it the way a player does: open the bag and press the thing
    await ev('(function(){const b=document.querySelector(".rbag"); if(b) b.click();})()'); await sleep(400);
    const ate = await ev('(function(){const rows=[...document.querySelectorAll(".rcnt .rirow")]; const r=rows.find(x=>x.textContent.indexOf(' + JSON.stringify(stage.item) + ')>=0); if(!r) return "no-row"; const b=r.querySelector(".ritem"); if(!b) return "no-item"; b.click(); return "eaten";})()');
    await sleep(600);
    await ev('(function(){const x=document.querySelector(".rcnt .rcntx"); if(x) x.click();})()'); await sleep(300);
    console.log('    ate:', ate, 'bag:', JSON.stringify(await J('window.Quests.debug().bag')));
    console.log('    after act:', JSON.stringify(await J('window.Quests.detail()')).slice(0, 170));
  } else if (stage.k === 'ride') {
    // walk up to the station on the bridge and press what the line offers there: «اركب» while it dwells,
    // «انزل» once aboard. Nothing is pressed blind: the button has to say the word first.
    const stt = await J('(window.__room.tgt()||[]).find(x=>x.id===' + JSON.stringify(stage.spot) + ')||null');
    if (!stt) throw new Error('station not in the scene: ' + stage.spot);
    await ev('window.__room.tp(' + stt.x + ',' + stt.y + ')'); await sleep(600);
    const wanted = stage.leg === 'alight' ? 'انزل' : 'اركب';
    const board = await J('(window.Quests.debug().quest||{}).ev && window.Quests.debug().quest.ev.board || null');
    let got = '';
    for (let i = 0; i < 90; i++) {
      got = await want();
      const p = await J('window.__room.pos()');
      const far = !board ? false : Math.abs(p.y - board.y) > 400;
      if (got.indexOf(wanted) === 0 && (stage.leg !== 'alight' || far)) break;
      await sleep(500);
    }
    console.log('    ride want:', got, 'wanted:', wanted, 'board:', JSON.stringify(board));
    if (got.indexOf(wanted) !== 0) throw new Error('the line never offered ' + wanted);
    await ev('window.__room.act()'); await sleep(1000);
    console.log('    after ride:', JSON.stringify(await J('window.Quests.detail()')).slice(0, 160));
  } else if (stage.k === 'talk') {
    const t = await J('(window.__room.tgt()||[]).find(x=>x.kind==="talk"&&x.id===' + JSON.stringify(stage.person) + ')||null');
    if (!t) throw new Error('person not here: ' + stage.person);
    if (!(await standFor(t, 'اتكلم'))) throw new Error('no talk button on ' + stage.person);
    await ev('window.__room.act()'); await sleep(600);
  } else { console.log('    no driver for ' + stage.k); break; }
}
st = await J('window.Quests.detail()');
console.log('FINAL', mode, st ? st.status : 'none', 'stage', st && st.stage, 'bag', JSON.stringify(await J('window.Quests.debug().bag')));
console.log('NOTE', st && st.note ? st.note : '(none)');
console.log('STEPS', JSON.stringify(st && st.stages ? st.stages.map((s) => s.text + ' [' + s.state + ']') : []));
// ---- after one finished chain: does the next ask repeat it, and what did the loop cost ----
if (mode === 'happy' || mode === 'phonel') {
  const first = st && st.title;
  const net0 = await J('window.__room.net()');
  await ev('(function(){const c=document.querySelector(".rqs"); if(c) c.click();})()'); await sleep(400);
  await ev('window.__room.act()'); await sleep(700);
  const st2 = await J('window.Quests.detail()');
  console.log('NEXT', JSON.stringify({ first, second: st2 && st2.title, same: !!(st2 && st2.title === first), stages: st2 && st2.stages.map((s) => s.text) }));
  const net1 = await J('window.__room.net()');
  console.log('FRAMES', JSON.stringify({ before: { avg: net0.avgMs, p95: net0.p95Ms, worst: net0.worstMs }, after: { avg: net1.avgMs, p95: net1.p95Ms, worst: net1.worstMs } }));
}
console.log('HOOKS', await ev('JSON.stringify([window.Quests.questDone("nope"), window.Quests.hasErrand("nope"), window.Quests.questDone(), window.Quests.hasErrand(), window.Quests.questDone(' + JSON.stringify(st && st.id) + '), window.Quests.hasErrand("rmp-shop-noorhall500")])'));
console.log('CARD', await ev('(function(){const c=document.querySelector(".rqs"); if(!c) return "none"; const r=c.getBoundingClientRect(); const cs=getComputedStyle(c); return JSON.stringify({hidden:c.hidden,rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],bg:cs.backgroundColor,pos:cs.position,top:cs.top,html:c.innerHTML.slice(0,90)});})()'));
console.log('CSS', await ev('[...document.styleSheets].map(s=>String(s.href).split("/").pop()).join(",")'));
const shot = await send('Page.captureScreenshot', { format: 'png' });
(await import('node:fs')).writeFileSync('/tmp/quests-' + mode + '-' + vp + '.png', Buffer.from(shot.data, 'base64'));
console.log('logs:', logs.slice(-6).join(' || '));
ws.close();
