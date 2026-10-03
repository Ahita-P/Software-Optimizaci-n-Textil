import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
const tabs=await (await fetch('http://127.0.0.1:9222/json')).json();
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let serial=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
const call=(method,params={})=>new Promise(resolve=>{const id=++serial;pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});
const evaluate=async expression=>{const response=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(response.result.exceptionDetails)throw new Error(JSON.stringify(response.result.exceptionDetails));return response.result.result.value;};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try {
  await call('Page.navigate',{url:'http://tauri.localhost/doliop-bento-dashboard.html'});await delay(1200);
  const svg=await evaluate(`(async()=>{
    const original=new DOMParser().parseFromString(await (await fetch(document.getElementById('homeDownloadLayout').href)).text(),'image/svg+xml').documentElement;
    const preview=document.querySelector('#homeLayoutImage>svg');
    const geometry=root=>[...root.querySelectorAll('g,path,polygon,polyline,rect,line,circle,ellipse')].map(n=>[n.localName,...['d','points','transform','x','y','x1','y1','x2','y2','width','height','r','cx','cy'].map(a=>n.getAttribute(a))]);
    return {unchanged:JSON.stringify(geometry(original))===JSON.stringify(geometry(preview)),viewBox:preview.getAttribute('viewBox'),originalViewBox:original.getAttribute('viewBox'),originalWidth:original.getAttribute('width'),originalHeight:original.getAttribute('height')};
  })()`);
  assert.equal(svg.unchanged,true);assert.equal(svg.viewBox,svg.originalViewBox);
  const themes=[];
  for(const theme of ['light','dark','warm','cold']){
    await evaluate('document.documentElement.dataset.theme='+JSON.stringify(theme));await delay(350);
    await evaluate('document.getAnimations().forEach(a=>{try{a.finish();}catch{}});true');
    const value=await evaluate('(() => {const piece=document.querySelector("#homeLayoutImage svg [data-layer=primary]");return {theme:document.documentElement.dataset.theme,stroke:getComputedStyle(piece).stroke,strokeWidth:getComputedStyle(piece).strokeWidth,vectorEffect:getComputedStyle(piece).vectorEffect,paper:getComputedStyle(document.querySelector("#homeLayoutImage svg [data-layer=fabric]")).fill};})()');
    assert.equal(value.strokeWidth,'1px');assert.equal(value.vectorEffect,'non-scaling-stroke');themes.push(value);
    const shot=await call('Page.captureScreenshot',{format:'png'});writeFileSync('.codex-artifacts/final-preview-'+theme+'.png',Buffer.from(shot.result.data,'base64'));
  }
  await call('Page.navigate',{url:'http://tauri.localhost/doliop-reportes.html'});await delay(1200);
  const pdf=await evaluate('(() => {const button=document.getElementById("reportPdf"),original=button.onclick;let called=0;button.onclick=()=>called++;document.getElementById("sidebarBtnPdf").click();button.onclick=original;return {called,url:location.pathname};})()');
  assert.equal(pdf.called,1);assert.equal(pdf.url,'/doliop-reportes.html');
  await call('Page.navigate',{url:'http://tauri.localhost/doliop-bento-dashboard.html'});await delay(1000);
  const hover=await evaluate('(() => {const b=document.getElementById("btnSidebarNestingLauncher");b.dispatchEvent(new PointerEvent("pointerenter"));return {shown:document.querySelector(".sidebar-liquid").classList.contains("is-visible"),y:document.querySelector(".sidebar-liquid").style.getPropertyValue("--liquid-y"),durations:[...document.querySelectorAll(".sidebar-liquid-orbs i")].map(n=>getComputedStyle(n).transitionDuration)};})()');
  assert.equal(hover.shown,true);assert.notEqual(hover.y,'');assert.notEqual(hover.durations[0],hover.durations[1]);
  const result={svg,themes,pdf,liquid:hover};writeFileSync('.codex-artifacts/shell-final-preview-qa.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
} finally { ws.close(); }
