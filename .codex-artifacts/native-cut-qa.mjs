import {writeFileSync} from 'node:fs';
const targets=await (await fetch('http://127.0.0.1:9222/json')).json();
const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);let id=0;const pending=new Map();
ws.onmessage=event=>{const m=JSON.parse(event.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
const call=(method,params={})=>new Promise(r=>{const serial=++id;pending.set(serial,r);ws.send(JSON.stringify({id:serial,method,params}));});
const evalPage=async expression=>{const m=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(m.result.exceptionDetails)throw new Error(JSON.stringify(m.result.exceptionDetails));return m.result.result.value;};
try{
 await call('Page.navigate',{url:'http://tauri.localhost/doliop-nesting.html'});
 await new Promise(r=>setTimeout(r,1500));await evalPage('window.__DOLIOP_CATALOG_READY__');
 const before=await evalPage(`(async()=>{const db=await DoliOpDBService.getDb();return db.select('SELECT (SELECT COUNT(*) FROM Producto) p,(SELECT COUNT(*) FROM Molde) m,(SELECT MAX(idEjecucion) FROM Ejecucion) last,(SELECT restante FROM Rollo WHERE idRollo=1) stock');})()`);
 await evalPage(`NestingTextil.gestorProductos.establecerTallaActiva('5','T-M');seleccionarProductoPrincipal('5');seleccionarProductoRelleno('');document.getElementById('inputCantidad').value='7';document.getElementById('inputIteraciones').value='1';document.getElementById('chkRedondeoLienzo').checked=false;irAFase(4);lanzarNestingDesdeUI();`);
 let state;
 for(let i=0;i<45;i++){
  await new Promise(r=>setTimeout(r,1000));
  state=await evalPage(`({working:Boolean(_nestingController||_preparandoNesting),status:document.getElementById('cutRunStatus').textContent,history:document.getElementById('cutHistoryStatus').textContent,result:!!_resultadoNestingActual})`);
  if(!state.working)break;
 }
 console.log(JSON.stringify({before,state},null,2));
 if(!state.result)throw new Error('El cálculo no terminó correctamente: '+state.status);
 await evalPage(`document.getElementById('cutSavePlan').click()`);await new Promise(r=>setTimeout(r,600));
 const options=await evalPage(`[...document.querySelectorAll('#cutRoll-principal option')].map(o=>({value:o.value,text:o.textContent,disabled:o.disabled}))`);
 const option=options.find(o=>o.value!==''&&!o.disabled);if(!option)throw new Error('No hay un rollo válido para guardar el plan.');
 await evalPage(`document.getElementById('cutRoll-principal').value=${JSON.stringify(option.value)};document.getElementById('cutSaveForm').requestSubmit();`);
 await new Promise(r=>setTimeout(r,1000));
 const saved=await evalPage(`(async()=>{const db=await DoliOpDBService.getDb();const rows=await db.select('SELECT * FROM Ejecucion ORDER BY idEjecucion DESC LIMIT 1');let d=JSON.parse(rows[0].registro_json),p=JSON.parse(rows[0].plan_json||'null');return {id:rows[0].idEjecucion,status:rows[0].estado_registro,linked:!!p,requests:d.requests.map(r=>({key:r.key,name:r.name,size:r.size,molds:r.molds.map(m=>m.key)})),materials:d.materials,templates:d.templates.map(({svg,...t})=>({...t,physical:svg.slice(0,180)})),catalog:await db.select('SELECT (SELECT COUNT(*) FROM Producto) p,(SELECT COUNT(*) FROM Molde) m,(SELECT restante FROM Rollo WHERE idRollo=1) stock'),error:document.getElementById('cutSaveError').textContent};})()`);
 console.log(JSON.stringify(saved,null,2));
 if(!saved.linked||saved.status!=='COMPLETADO')throw new Error('No se vinculó el resultado: '+saved.error);
 if(saved.catalog[0].p!==before[0].p||saved.catalog[0].m!==before[0].m||saved.catalog[0].stock!==before[0].stock)throw new Error('El plan modificó indebidamente el catálogo o inventario.');
 writeFileSync('.codex-artifacts/native-cut-qa.json',JSON.stringify({before,state,saved},null,2));
 const image=await call('Page.captureScreenshot',{format:'png'});writeFileSync('.codex-artifacts/native-cut-qa.png',Buffer.from(image.result.data,'base64'));
}finally{ws.close();}
