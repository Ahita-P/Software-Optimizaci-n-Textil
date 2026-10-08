// Native QA: real SQLite reads and a real background job; only preference writes are isolated.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
const countsSql='SELECT (SELECT COUNT(*) FROM v_reportes) reports,(SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements';
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9237');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
 const origin=new URL(page.url()).origin,errors=[],checks=[];let uid;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>{errors.push(d.message());d.dismiss();});
 const ready=async()=>{
  await page.waitForFunction(()=>window.DoliopJobs&&window.__DOLIOP_CATALOG_READY__);
  await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await window.DoliopWorkspace?.ready;await DoliopJobs.ready;});
 };
 const snapshot=()=>page.evaluate(async sql=>{const db=await DoliOpDBService.getDb();return {
  counts:(await db.select(sql))[0],draft:await DoliOpDBService.SettingsService.get('nesting.workspace'),theme:await DoliOpDBService.SettingsService.get('appearance.theme'),
  physical:(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file};},countsSql);
 await ready();const before=await snapshot();
 assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
 assert.ok(!await page.evaluate(()=>DoliopJobs.active),'No se prueba sobre un cálculo del usuario.');
 const settings={'nesting.workspace':before.draft,'appearance.theme':before.theme},writes=[];
 await page.exposeBinding('__qaSettings',(_,method,key,value)=>{
  if(method==='set'){settings[key]=value;writes.push({key,value});}
  return settings[key];
 });
 await page.addInitScript(()=>{
  let svc;Object.defineProperty(window,'DoliOpDBService',{configurable:true,get:()=>svc,set:value=>{
   svc=value;const get=value.SettingsService.get,set=value.SettingsService.set;
   value.SettingsService.get=key=>['nesting.workspace','appearance.theme'].includes(key)?window.__qaSettings('get',key):get(key);
   value.SettingsService.set=(key,data)=>['nesting.workspace','appearance.theme'].includes(key)?window.__qaSettings('set',key,data):set(key,data);
  }});
 });
 const go=async route=>{
  const start=Date.now();await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL(origin+'/'+route);await ready();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const state=await page.evaluate(async()=>({theme:document.documentElement.dataset.theme,
   products:(await __DOLIOP_CATALOG_READY__).length,paint:getComputedStyle(document.body).backgroundColor,
   phase:window._faseActual,job:DoliopJobs.state?.uid,active:DoliopJobs.active,
   opacity:Number(getComputedStyle(document.querySelector('.desktop-workspace')).opacity),
   externalFonts:performance.getEntriesByType('resource').some(r=>/fonts\.(googleapis|gstatic)/.test(r.name))}));
  assert.equal(state.externalFonts,false);assert.equal(state.products,before.counts.products);
  assert.notEqual(state.paint,'rgba(0, 0, 0, 0)');assert.equal(state.opacity,1);
  checks.push({route,ms:Date.now()-start,...state});return state;
 };
 try{
  await page.goto(origin+'/doliop-nesting.html');await ready();
  await page.evaluate(async()=>{
   await DoliopWorkspace.newDraft();
   const p=DoliOpDB.getProductsSync().find(p=>/athletic/i.test(p.name));if(!p)throw Error('Se requiere una prenda válida en SQLite.');
   seleccionarProductoPrincipal(p.id);seleccionarProductoRelleno('');sincronizarCantidadP1(100);onCambioCantidad(100);
   document.getElementById('inputIteraciones').value='30';document.getElementById('chkR15').checked=false;irAFase(4);
  });
  // Persisted preparation and appearance survive fast module changes.
  for(const theme of ['dark','light']){
   await page.evaluate(theme=>DoliopPreferences.setTheme(theme),theme);
   for(const route of ['doliop-productos.html','doliop-rollos.html','doliop-reportes.html','doliop-bento-dashboard.html','doliop-nesting.html']){
    const state=await go(route);assert.equal(state.theme,theme);
   }
   assert.equal(await page.locator('#inputCantidad').inputValue(),'100');
   assert.equal(await page.evaluate(()=>_faseActual),4);
  }
  await page.locator('#btnStripNext').click();
  await page.waitForFunction(()=>DoliopJobs.active&&DoliopJobs.state?.uid);uid=await page.evaluate(()=>DoliopJobs.state.uid);
  for(const route of ['doliop-productos.html','doliop-rollos.html','doliop-reportes.html','doliop-bento-dashboard.html','doliop-nesting.html']){
   const state=await go(route);assert.equal(state.job,uid);assert.equal(state.active,true);
  }
  await page.evaluate(()=>irAFase(4));await page.locator('#btnDetenerNesting').waitFor({state:'visible'});
  const stop=await page.locator('#btnDetenerNesting').evaluate(b=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2};};
   return {display:getComputedStyle(b).display,button:rect(b),icon:rect(b.querySelector('svg')),label:rect(b.querySelector('span')),launch:rect(document.getElementById('btnLanzarNesting'))};
  });
  assert.equal(stop.display,'flex');assert.ok(Math.abs(stop.icon.cy-stop.label.cy)<1);
  assert.ok(Math.abs(stop.button.w-stop.launch.w)<1);assert.ok(stop.button.h>=42);
  fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,'stop-button-aligned.png')});
  await page.locator('#btnDetenerNesting').click();
  await page.waitForFunction(()=>!DoliopJobs.active,null,{timeout:120000});
  assert.equal(await page.evaluate(()=>DoliopJobs.state.state),'cancelled');
  assert.equal(await page.locator('#btnDetenerNesting').isVisible(),false);
  await go('doliop-productos.html');await go('doliop-nesting.html');
  assert.equal(await page.locator('#inputCantidad').inputValue(),'100');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,'desktop-navigation.json'),JSON.stringify({version,physical:before.physical,checks,stop,uid,preferenceWrites:writes.length,errors},null,2));
  console.log('Tauri '+version+': navegación con catálogo real, preparación y temas conservados; el motor continúa en los cinco módulos y su botón de detener está centrado.');
 }finally{
  if(uid){
   if(await page.evaluate(()=>DoliopJobs.active)){await page.evaluate(()=>DoliopJobs.cancel());await page.waitForFunction(()=>!DoliopJobs.active,null,{timeout:120000});}
   await page.evaluate(async uid=>{
    const db=await DoliOpDBService.getDb();const rows=await db.select('SELECT idEjecucion FROM Ejecucion WHERE plan_uid=$1',[uid]);if(!rows.length)return;const id=rows[0].idEjecucion;
    if((await db.select('SELECT COUNT(*) AS n FROM MovimientoRollo WHERE idEjecucion=$1',[id]))[0].n)throw Error('No se elimina un corte confirmado.');
    await db.execute('DELETE FROM DetalleCorte WHERE idLienzo IN (SELECT idLienzo FROM Lienzo WHERE idEjecucion=$1)',[id]);
    for(const table of ['ArchivoEjecucion','Registro','SolEjec','Lienzo'])await db.execute('DELETE FROM '+table+' WHERE idEjecucion=$1',[id]);
    await db.execute('DELETE FROM Ejecucion WHERE idEjecucion=$1 AND plan_uid=$2',[id,uid]);
   },uid);
  }
  // Query SQLite directly to verify the user's preferences were never changed by QA.
  await page.removeAllListeners('dialog');await page.goto(origin+'/doliop-reportes.html');await ready();
  const final=await page.evaluate(async sql=>{
   const db=await DoliOpDBService.getDb(),setting=async key=>JSON.parse((await db.select('SELECT valor_json FROM Configuracion WHERE clave=$1',[key]))[0]?.valor_json||'null');
   return {counts:(await db.select(sql))[0],draft:await setting('nesting.workspace'),theme:await setting('appearance.theme')};
  },countsSql);
  assert.deepEqual(final.counts,before.counts);assert.deepEqual(final.draft,before.draft);assert.equal(final.theme,before.theme);
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
