// Native regression: footer start, restored rescue size, and two executions in one session.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
const countsSql='SELECT (SELECT COUNT(*) FROM v_reportes) reports,(SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements';
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9236');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
 const created=[],errors=[];let baseline;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',dialog=>{errors.push(dialog.message());dialog.dismiss();});
 await page.addInitScript(()=>{let db;Object.defineProperty(window,'DoliOpDBService',{configurable:true,get:()=>db,set:value=>{db=value;value.SettingsService.set=async()=>{};}});});
 const origin=new URL(page.url()).origin;
 const go=async route=>{await page.goto(origin+'/'+route);await page.waitForFunction(()=>window.DoliopWorkspace&&window.DoliopJobs);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopWorkspace.ready;await DoliopJobs.ready;});};
 async function calculate(){
  await page.evaluate(()=>irAFase(4));
  assert.match(await page.locator('#btnStripNextText').textContent(),/Lanzar/);
  const prior=await page.evaluate(()=>DoliopJobs.state?.uid);
  await page.locator('#btnStripNext').click();
  await page.waitForFunction(prior=>DoliopJobs.state?.uid&&DoliopJobs.state.uid!==prior,prior);
  const started=await page.evaluate(()=>DoliopJobs.state);created.push(started.uid);
  await page.evaluate(()=>lanzarNestingDesdeUI());
  assert.equal(await page.evaluate(()=>DoliopJobs.state.uid),started.uid);
  await page.waitForFunction(()=>DoliopJobs.state&&!['running','saving'].includes(DoliopJobs.state.state),null,{timeout:180000});
  const done=await page.evaluate(()=>DoliopJobs.state);assert.equal(done.state,'done',done.error);
  const data=await page.evaluate(id=>DoliOpHistory.detail(id),done.history_id);
  assert.ok(data.plan,'El rollo seleccionado debe vincularse al resultado.');
  const sizes=await page.evaluate(async requests=>{
   const db=await DoliOpDBService.getDb(),rows=[];
   for(const request of requests)for(const mold of request.molds){
    const owner=(await db.select('SELECT pt.idProducto,t.numTalla FROM Molde m JOIN ProductoTalla pt ON pt.idProdTalla=m.idProductoTalla JOIN Talla t ON t.idTalla=pt.idTalla WHERE m.idMolde=$1',[Number(mold.key)]))[0];
    rows.push({product:String(owner.idProducto),size:owner.numTalla,expectedProduct:request.key,expectedSize:request.size});
   }return rows;
  },data.data.requests);
  for(const row of sizes){assert.equal(row.product,row.expectedProduct);assert.equal(row.size,row.expectedSize);}
  await page.waitForFunction(()=>!document.getElementById('cutResults').hidden&&!document.getElementById('cutConfirmCut').hidden);
  assert.equal(await page.locator('#btnStripNext').isEnabled(),true);
  return {uid:started.uid,id:done.history_id,requested:data.data.requested,produced:data.data.produced,sizes,stage:done.stage};
 }
 try{
  await go('doliop-nesting.html');assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
  baseline=await page.evaluate(async sql=>{
   const db=await DoliOpDBService.getDb();return {counts:(await db.select(sql))[0],draft:await DoliOpDBService.SettingsService.get('nesting.workspace'),physical:(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file};
  },countsSql);
  const restored=await page.evaluate(()=>({product:_productoActivoKey,rescue:_productoRellenoKey,activeSize:NestingTextil.gestorProductos.obtenerTallaActiva(_productoRellenoKey),selector:document.getElementById('selTallaRelleno').value}));
  if(restored.rescue)assert.equal(restored.activeSize,restored.selector);
  const first=await calculate();
  await page.evaluate(async()=>{
   await DoliopWorkspace.newDraft();
   const product=DoliOpDB.getProductsSync().find(p=>/athletic/i.test(p.name));if(!product)throw Error('Se requiere una segunda prenda registrada.');
   seleccionarProductoPrincipal(product.id);seleccionarProductoRelleno('');_moldesSecundariosIds=[];_lienzosFase3.secondaryEnabled=false;
   Object.assign(_lienzosFase3.principal,{ancho:100,largo:150});cargarEditorLienzo();
   sincronizarCantidadP1(1);onCambioCantidad(1);document.getElementById('inputIteraciones').value='1';document.getElementById('chkR15').checked=false;
  });
  const second=await calculate();assert.notEqual(first.uid,second.uid);
  const after=await page.evaluate(async sql=>(await (await DoliOpDBService.getDb()).select(sql))[0],countsSql);
  for(const key of ['products','molds','stock','movements'])assert.equal(after[key],baseline.counts[key]);
  assert.equal(after.reports,baseline.counts.reports+2);assert.deepEqual(errors,[]);
  await page.screenshot({path:path.join(output,'nesting-footer-result.png')});
  fs.writeFileSync(path.join(output,'desktop-nesting-launch.json'),JSON.stringify({version,physical:baseline.physical,restored,first,second,before:baseline.counts,after,errors},null,2));
  console.log('Tauri '+version+': el botón inferior inicia el motor; P2 conserva su talla y moldes, vincula el rollo y permite otra ejecución en la misma sesión.');
 }finally{
  for(const uid of created)await page.evaluate(async uid=>{
   const db=await DoliOpDBService.getDb();const rows=await db.select('SELECT idEjecucion FROM Ejecucion WHERE plan_uid=$1',[uid]);if(!rows.length)return;const id=rows[0].idEjecucion;
   if((await db.select('SELECT COUNT(*) AS n FROM MovimientoRollo WHERE idEjecucion=$1',[id]))[0].n)throw Error('No se elimina un corte confirmado.');
   await db.execute('DELETE FROM DetalleCorte WHERE idLienzo IN (SELECT idLienzo FROM Lienzo WHERE idEjecucion=$1)',[id]);
   for(const table of ['ArchivoEjecucion','Registro','SolEjec','Lienzo'])await db.execute('DELETE FROM '+table+' WHERE idEjecucion=$1',[id]);
   await db.execute('DELETE FROM Ejecucion WHERE idEjecucion=$1 AND plan_uid=$2',[id,uid]);
  },uid);
  if(baseline){
   const final=await page.evaluate(async sql=>{const db=await DoliOpDBService.getDb();return {counts:(await db.select(sql))[0],draft:await DoliOpDBService.SettingsService.get('nesting.workspace')};},countsSql);
   assert.deepEqual(final.counts,baseline.counts);assert.deepEqual(final.draft,baseline.draft);
  }
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
