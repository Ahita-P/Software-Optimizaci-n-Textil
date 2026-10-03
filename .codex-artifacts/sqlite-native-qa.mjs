import {writeFileSync} from 'node:fs';
const targets=await (await fetch('http://127.0.0.1:9222/json')).json();const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let serial=0;const pending=new Map(),errors=[];ws.onmessage=event=>{const m=JSON.parse(event.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
const call=(method,params={})=>new Promise(r=>{const id=++serial;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.result.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result.result.value;};
await call('Runtime.enable');
try{
 const database=await evaluate(`(async()=>{await window.__DOLIOP_CATALOG_READY__;const db=await DoliOpDBService.getDb();return {theme:document.documentElement.dataset.theme,localKeys:Object.keys(localStorage),counts:await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) AS prendas,(SELECT COUNT(*) FROM Molde WHERE activo=1) AS moldes,(SELECT COUNT(*) FROM Material WHERE activo=1) AS materiales,(SELECT COUNT(*) FROM Rollo WHERE activo=1) AS rollos,(SELECT COUNT(*) FROM v_reportes) AS ejecuciones'),migration:await db.select('SELECT resumen_json FROM MigracionDatos'),integrity:await db.select('PRAGMA integrity_check'),foreignKeys:await db.select('PRAGMA foreign_key_check'),source:await db.select('PRAGMA database_list')};})()`);
 console.log(JSON.stringify(database,null,2));
 const pages=[];
 for(const name of ['productos','rollos','nesting','reportes','bento-dashboard']){
  await call('Page.navigate',{url:'http://tauri.localhost/doliop-'+name+'.html'});
  await new Promise(r=>setTimeout(r,1200));
  await evaluate('window.__DOLIOP_CATALOG_READY__');
  const data=await evaluate(`(async()=>({page:location.pathname,theme:document.documentElement.dataset.theme,products:window.DoliOpDB?(await DoliOpDB.getProducts()).length:null,materials:window.DoliOpRollosDB?(await DoliOpRollosDB.getMaterials()).length:null,rolls:window.DoliOpRollosDB?(await DoliOpRollosDB.getRolls()).length:null,cards:document.querySelectorAll('.product-bento-card,.product-card-bento,.product-card-modern,.home-garment').length,history:document.getElementById('reportCount')?.textContent,homeCount:document.getElementById('homeProductCount')?.textContent,homeRuns:document.getElementById('homeRunCount')?.textContent,alerts:[...document.querySelectorAll('[role=alert]')].map(n=>n.textContent)}))()`);
  pages.push(data);
  if(name==='nesting')await evaluate('irAFase(2);');
  const image=await call('Page.captureScreenshot',{format:'png'});writeFileSync('.codex-artifacts/sqlite-'+name+'.png',Buffer.from(image.result.data,'base64'));
 }
 writeFileSync('.codex-artifacts/sqlite-native-qa.json',JSON.stringify({database,pages,errors},null,2));console.log(JSON.stringify({pages,errors},null,2));
}finally{ws.close();}
