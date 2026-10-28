// Native read/preview verification. Creates and removes only its own unconfirmed QA execution.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
const countsSql='SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM v_reportes) reports,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock';
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9232');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
 let before,uid,createdId;const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const origin=new URL(page.url()).origin;
 const ready=async()=>{await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpDBService);await page.evaluate(async()=>{
  await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;await window.DoliopWorkspace?.ready;
  DoliOpDBService.SettingsService.set=async()=>{};
 });};
 const go=async route=>{await page.goto(origin+'/'+route);await ready();};
 try{
  await go('doliop-reportes.html');
  assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
  const baseline=await page.evaluate(async query=>{
   const db=await DoliOpDBService.getDb();
   return {counts:(await db.select(query))[0],physical:(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file,
    unlinked:(await db.select("SELECT idEjecucion AS id FROM Ejecucion WHERE activo=1 AND estado_registro='COMPLETADO' AND plan_json IS NULL AND json_extract(registro_json,'$.materials.principal.sql_id') IS NOT NULL ORDER BY idEjecucion DESC LIMIT 1"))[0]?.id};
  },countsSql);before=baseline.counts;
  if(baseline.unlinked){
   await go('doliop-reportes.html?id='+baseline.unlinked);
   await page.waitForFunction(()=>!document.getElementById('reportContent').hidden);
   assert.ok(await page.locator('#reportConfirmCut').isVisible());
   await page.locator('#reportConfirmCut').click();
   await page.waitForFunction(()=>!document.getElementById('cutLinkSave').disabled);
   assert.ok(await page.locator('#cutRollLinkForm').isVisible());
   assert.equal(await page.locator('#cutCommitCut').isEnabled(),false);
   const selected=await page.locator('#cutLinkOptions select').evaluateAll(list=>list.map(s=>({label:s.previousElementSibling.textContent,value:s.value,options:[...s.options].map(o=>o.textContent)})));
   assert.ok(selected.length);
   for(const theme of ['dark','light','warm','cold']){
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
    await page.locator('#cutConsumptionDialog').screenshot({path:path.join(output,'cut-link-'+theme+'.png')});
   }
   await page.locator('#cutConsumptionClose').click();
   fs.writeFileSync(path.join(output,'cut-unlinked-preview.json'),JSON.stringify({id:baseline.unlinked,selected},null,2));
  }
  await go('doliop-nesting.html');
  const chosen=await page.evaluate(async()=>{
   const products=DoliOpDB.getProductsSync(),product=products.find(p=>/gorros/i.test(p.name));
   if(!product)throw Error('Se requiere la prenda de gorros registrada para esta comprobación.');
   const rolls=await DoliOpDBService.NestingResultService.getRollosParaPlan();
   const roll=rolls.find(r=>r.anchoRollo>=52&&r.restante>2);if(!roll)throw Error('No hay rollo disponible para esta comprobación.');
   await DoliopWorkspace.newDraft();seleccionarProductoPrincipal(product.id);seleccionarProductoRelleno('');
   _moldesSecundariosIds=[];_lienzosFase3.secondaryEnabled=false;
   Object.assign(_lienzosFase3.principal,{measurement:'useful',ancho:50,largo:80,lateral:2,superior:1,inferior:1,usarOrillos:true,telaId:String(roll.idMaterial),rollId:String(roll.idRollo)});
   sincronizarCantidadP1(2);onCambioCantidad(2);cargarEditorLienzo();irAFase(4);
   document.getElementById('inputIteraciones').value='1';document.getElementById('inputSpacing').value='0.2';
   document.getElementById('chkR15').checked=false;document.getElementById('chkRedondeoLienzo').checked=false;
   document.getElementById('selMotor').value='svgnest';document.getElementById('selOrientation').value='top';
   document.getElementById('inputReturnStripThreshold').value='0';
   return {product:product.id,roll:roll.idRollo};
  });
  await page.evaluate(()=>lanzarNestingDesdeUI());
  const started=await page.evaluate(()=>DoliopJobs.state);uid=started.uid;assert.ok(uid);
  await go('doliop-bento-dashboard.html');
  await page.waitForFunction(()=>DoliopJobs.state&&!['running','saving'].includes(DoliopJobs.state.state),null,{timeout:180000});
  const completed=await page.evaluate(()=>DoliopJobs.state);createdId=completed.history_id;
  assert.equal(completed.state,'done',completed.error);
  const history=await page.evaluate(id=>DoliOpHistory.detail(id),createdId);
  assert.ok(history.plan,'La selección de Telas debe vincularse automáticamente.');
  assert.equal(history.plan.bindings[0].roll.sql_id,chosen.roll);
  assert.deepEqual(history.plan.templates,history.data.templates);
  // Exercise the previous unlinked-history state using only this test's own record.
  await page.evaluate(async({id,uid})=>{
    const db=await DoliOpDBService.getDb();
    const own=(await db.select('SELECT plan_uid FROM Ejecucion WHERE idEjecucion=$1',[id]))[0];
    if(own?.plan_uid!==uid)throw Error('El registro no pertenece a esta comprobación.');
    if((await db.select('SELECT COUNT(*) AS n FROM MovimientoRollo WHERE idEjecucion=$1',[id]))[0].n)throw Error('No se desvincula un corte confirmado.');
    await db.execute('DELETE FROM DetalleCorte WHERE idLienzo IN (SELECT idLienzo FROM Lienzo WHERE idEjecucion=$1)',[id]);
    for(const table of ['Registro','SolEjec','Lienzo'])await db.execute('DELETE FROM '+table+' WHERE idEjecucion=$1',[id]);
    await db.execute('UPDATE Ejecucion SET plan_json=NULL WHERE idEjecucion=$1 AND plan_uid=$2',[id,uid]);
  },{id:createdId,uid});
  await go('doliop-reportes.html?id='+createdId);await page.waitForFunction(()=>!document.getElementById('reportContent').hidden);
  await page.locator('#reportConfirmCut').click();await page.waitForFunction(()=>!document.getElementById('cutLinkSave').disabled);
  assert.ok(await page.locator('#cutRollLinkForm').isVisible());
  await page.locator('#cutLinkSave').click();await page.waitForFunction(()=>!document.getElementById('cutCommitCut').disabled);
  assert.equal(await page.locator('#cutRollLinkForm').isVisible(),false);
  const rebound=await page.evaluate(id=>DoliOpHistory.detail(id),createdId);
  assert.deepEqual(rebound.data.templates,history.data.templates);assert.deepEqual(rebound.plan.templates,history.plan.templates);
  await page.locator('#cutConsumptionClose').click();
  const proposed=await page.evaluate(id=>__TAURI__.core.invoke('consultar_consumo_corte',{id}),createdId);
  assert.ok(proposed.can_confirm);assert.equal(proposed.confirmed,false);
  const expected=history.data.templates.reduce((sum,t)=>sum+t.gross_cut_cm*t.repetitions/100,0);
  assert.ok(Math.abs(proposed.rolls.reduce((sum,r)=>sum+r.meters,0)-expected)<1e-9);
  await go('doliop-reportes.html?id='+createdId);await page.waitForFunction(()=>!document.getElementById('reportContent').hidden);
  await page.locator('#reportConfirmCut').click();await page.waitForFunction(()=>!document.getElementById('cutCommitCut').disabled);
  assert.equal(await page.locator('#cutRollLinkForm').isVisible(),false);
  assert.equal(await page.locator('#cutConsumptionTable tr').count(),proposed.rolls.length);
  await page.locator('#cutConsumptionDialog').screenshot({path:path.join(output,'cut-confirm-preview.png')});
  await page.locator('#cutConsumptionClose').click();
  await go('doliop-nesting.html?resultado='+createdId);
  await page.waitForFunction(()=>!document.getElementById('cutConfirmCut').hidden&&!document.getElementById('cutConfirmCut').disabled);
  await page.locator('#cutConfirmCut').click();await page.waitForFunction(()=>!document.getElementById('cutCommitCut').disabled);
  await page.locator('#cutConsumptionClose').click();
  const after=await page.evaluate(async query=>(await (await DoliOpDBService.getDb()).select(query))[0],countsSql);
  for(const key of ['products','molds','movements','stock'])assert.equal(after[key],before[key]);
  assert.equal(after.reports,before.reports+1);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,'desktop-cut-confirmation.json'),JSON.stringify({version,physical:baseline.physical,before,after,chosen,uid,createdId,manualLinkVerified:true,expected,proposed,errors},null,2));
  console.log('Tauri '+version+': reportes anteriores muestran vinculación; nuevo corte vincula el rollo seleccionado, confirma desde Reportes/Nesting y conserva inventario durante la vista previa.');
 }finally{
  if(uid){
   await page.evaluate(async uid=>{
    const db=await DoliOpDBService.getDb();
    const rows=await db.select('SELECT idEjecucion FROM Ejecucion WHERE plan_uid=$1',[uid]);if(!rows.length)return;
    const id=rows[0].idEjecucion;
    if((await db.select('SELECT COUNT(*) AS n FROM MovimientoRollo WHERE idEjecucion=$1',[id]))[0].n)throw Error('No se elimina una ejecución con consumo confirmado.');
    await db.execute('DELETE FROM DetalleCorte WHERE idLienzo IN (SELECT idLienzo FROM Lienzo WHERE idEjecucion=$1)',[id]);
    for(const table of ['ArchivoEjecucion','Registro','SolEjec','Lienzo'])await db.execute('DELETE FROM '+table+' WHERE idEjecucion=$1',[id]);
    await db.execute('DELETE FROM Ejecucion WHERE idEjecucion=$1 AND plan_uid=$2',[id,uid]);
   },uid);
  }
  await go('doliop-bento-dashboard.html');
  if(before){const final=await page.evaluate(async query=>(await (await DoliOpDBService.getDb()).select(query))[0],countsSql);assert.deepEqual(final,before);}
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
