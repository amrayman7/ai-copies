const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const list=await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page=list.find(t=>t.type==='page');
const ws=new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r=>{ws.onopen=r;});
let id=0;const waiting=new Map();
ws.onmessage=(m)=>{const d=JSON.parse(m.data);if(d.id&&waiting.has(d.id)){const w=waiting.get(d.id);waiting.delete(d.id);d.error?w.rej(new Error(JSON.stringify(d.error))):w.res(d.result);}};
const send=(m,p)=>new Promise((res,rej)=>{const i=++id;waiting.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p||{}}));});
const ev=async(e)=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(((r.exceptionDetails.exception||{}).description||r.exceptionDetails.text).slice(0,300));return r.result.value;};
await send('Runtime.enable');await send('Page.enable');
await send('Page.navigate',{url:'http://127.0.0.1:3011/?rname=test&rjob=x#/'});
for(let i=0;i<50;i++){await sleep(400);if(await ev('!!(window.__room&&window.__room.pos&&window.__room.pos())'))break;}
await sleep(3000);
console.log('ART_STATIONS:', await ev('JSON.stringify(window.ART_STATIONS||null)'));
console.log('spot names:', await ev('JSON.stringify((window.__room.tgt()||[]).filter(t=>t.kind==="station"))'));
ws.close();
