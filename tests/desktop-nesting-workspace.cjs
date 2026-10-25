// UI/session QA against the installed Tauri runtime. Does not run the packing engine.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve('output/verification/v'+require('../package.json').version,'workspace');
fs.mkdirSync(output,{recursive:true});
const sql='SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements';
(async()=>{
 const endpoint=process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225';let browser;
 for(let retry=0;retry<20;retry++){
  try{browser=await chromium.connectOverCDP(endpoint,{timeout:1000});break;}
  catch(error){if(retry===19)throw error;await new Promise(r=>setTimeout(r,250));}
 }
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[],views=[];let original,before;
 page.on('pageerror',e=>errors.push(e.message));
 const ready=async()=>{await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await window.DoliopWorkspace?.ready;await DoliopJobs.ready;});};
 const go=async route=>{await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL('**/'+route);await ready();};
 const counts=()=>page.evaluate(async sql=>(await (await DoliOpDBService.getDb()).select(sql))[0],sql);
 const settle=()=>page.evaluate(async()=>{
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  await Promise.all(document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
 });
 try{
  await ready();if(!page.url().endsWith('/doliop-nesting.html'))await go('doliop-nesting.html');
  assert.equal(await page.evaluate(()=>DoliopJobs.active),false);before=await counts();
  const session=await page.evaluate(()=>__TAURI__.core.invoke('nesting_session_id'));
  assert.equal(typeof session,'string');assert.ok(session.length>3);
  await page.evaluate(()=>DoliopWorkspace.flush());
  original=await page.evaluate(async()=>({draft:await DoliOpDBService.SettingsService.get('nesting.workspace'),theme:document.documentElement.dataset.theme}));
  const initial=await page.evaluate(()=>({phase:_faseActual,result:DoliopWorkspace.resultId,job:DoliopWorkspace.jobUid,secondary:_lienzosFase3.secondaryEnabled}));
  if(process.env.DOLIOP_EXPECT_COLD_START==='1')assert.deepEqual({phase:initial.phase,result:initial.result,job:initial.job},{phase:1,result:null,job:null});
  await page.evaluate(()=>{_moldesSecundariosIds=[];irAFase(3);actualizarResumenSidebarFase3();});
  assert.equal(await page.locator('.fabrics-available-card').count(),0);
  assert.equal(await page.locator('#selRolloLienzo:visible').count(),1);
  assert.equal(await page.locator('.canvas-editor-switcher').count(),0);
  assert.equal(await page.locator('.fabric-detail-top-card').count(),0);
  assert.equal(await page.locator('#btnEditarLienzo1').evaluate(e=>!!e.closest('.fabric-summary-sidebar')),true);
  assert.equal(await page.locator('#summaryBlockLienzo2').isVisible(),false);
  assert.equal(await page.locator('#btnEditarLienzo2').isVisible(),false);
  await page.locator('#btnAgregarLienzo2').click();
  assert.equal(await page.evaluate(()=>_faseActual),2);assert.equal(await page.locator('#canvasAssignmentGuide').isVisible(),true);
  assert.equal(await page.evaluate(()=>_lienzosFase3.secondaryEnabled),false);
  const moldIds=await page.evaluate(()=>NestingTextil.gestorProductos.obtenerMoldesPorTalla(_productoActivoKey,NestingTextil.gestorProductos.obtenerTallaActiva(_productoActivoKey)).map(m=>String(m.id)));
  assert.ok(moldIds.length>1,'Se requiere un producto real con dos o más moldes para probar ambas telas.');
  const toggle=(id,checked)=>page.evaluate(({id,checked})=>onToggleMoldeSecundario({getAttribute:()=>id,checked}),{id,checked});
  await toggle(moldIds[0],true);await page.evaluate(()=>irAFase(3));
  assert.equal(await page.locator('#summaryBlockLienzo2').isVisible(),true);
  await page.locator('#btnEditarLienzo2').click();
  const secondaryWidth=await page.locator('#editorAncho').inputValue();
  await toggle(moldIds[0],false);
  assert.equal(await page.evaluate(()=>_lienzosFase3.active),'principal');
  assert.equal(await page.locator('#summaryBlockLienzo2').isVisible(),false);
  await toggle(moldIds[0],true);await page.locator('#btnEditarLienzo2').click();
  assert.equal(await page.locator('#editorAncho').inputValue(),secondaryWidth);
  for(const id of moldIds)await toggle(id,true);
  assert.equal(await page.locator('#summaryBlockLienzo1').isVisible(),false);
  assert.equal(await page.evaluate(()=>_lienzosFase3.active),'secundaria');
  for(const id of moldIds)await toggle(id,false);
  await page.evaluate(()=>irAFase(4));
  await page.evaluate(()=>onToggleRescateCatalogo(false));
  assert.equal(await page.locator('#chkRescateReglas').isChecked(),false);
  assert.equal(await page.locator('#rescueRuleFields').isVisible(),false);
  await page.locator('#chkRescateReglas').focus();await page.keyboard.press('Space');
  assert.equal(await page.locator('#chkRescateReglas').isChecked(),true);
  assert.equal(await page.locator('#rescueRuleFields').isVisible(),true);
  assert.ok(await page.evaluate(()=>!!_productoRellenoKey));
  const rescueLayout=await page.evaluate(()=>({figure:document.querySelector('.rule-rescue .rule-example').getBoundingClientRect().top,fields:document.getElementById('rescueRuleFields').getBoundingClientRect().top}));
  assert.ok(Math.abs(rescueLayout.figure-rescueLayout.fields)<2,JSON.stringify(rescueLayout));
  await page.locator('#chkRescateReglas').focus();await page.keyboard.press('Space');
  assert.equal(await page.evaluate(()=>_productoRellenoKey),'');
  assert.equal(await page.locator('#chkRescateCatalogo').isChecked(),false);
  assert.equal(await page.locator('#btnLanzarNesting').count(),0);
  assert.equal(await page.getByRole('button',{name:'Generar plan de corte',exact:true}).count(),1);
  const launch=await page.evaluate(async()=>{
   const original=window.lanzarNestingDesdeUI;let launches=0;
   window.lanzarNestingDesdeUI=()=>{launches++;};
   try{avanzarDesdeBottomStrip();return launches;}finally{window.lanzarNestingDesdeUI=original;}
  });assert.equal(launch,1);
  await page.evaluate(()=>DoliopWorkspace.flush());await go('doliop-productos.html');await go('doliop-nesting.html');
  assert.equal(await page.evaluate(()=>_faseActual),4);assert.equal(await page.evaluate(()=>__TAURI__.core.invoke('nesting_session_id')),session);
  assert.equal(await page.locator('#chkRescateReglas').isChecked(),false);
  const report=await page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select("SELECT idEjecucion FROM Ejecucion WHERE estado='COMPLETADO' ORDER BY idEjecucion DESC LIMIT 1"))[0]?.idEjecucion);
  if(report){
   await go('doliop-nesting.html?resultado='+report);
   assert.equal(await page.evaluate(()=>DoliopWorkspace.resultId),report);assert.equal(await page.locator('#cutResults').isVisible(),true);
   await page.locator('#btnStripNext').click();
   assert.equal(await page.evaluate(()=>_faseActual),1);assert.equal(await page.evaluate(()=>DoliopWorkspace.resultId),null);
   assert.equal(await page.evaluate(()=>new URLSearchParams(location.search).has('resultado')),false);
   assert.equal(await page.evaluate(()=>DoliopJobs.active),false);
  }
  await page.evaluate(async original=>{await DoliopWorkspace.flush();await DoliOpDBService.SettingsService.set('nesting.workspace',original.draft);},original);
  await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();await page.evaluate(()=>irAFase(3));
  for(const width of [1100,1440,1800]){
   await page.setViewportSize({width,height:1000});
   for(const theme of ['dark','light','warm','cold']){
    await page.evaluate(theme=>DoliopPreferences.applyTheme(theme),theme);await settle();
    const view=await page.evaluate(()=>{
     const stage=document.getElementById('rollSimulatorStage'),sheet=stage.querySelector('svg rect'),s=stage.getBoundingClientRect(),r=sheet.getBoundingClientRect();
     const editor=document.querySelector('.fabric-main-config-section').getBoundingClientRect(),layout=document.querySelector('.phase-fabrics-layout').getBoundingClientRect(),select=document.getElementById('selRolloLienzo');
     return {width:innerWidth,theme:document.documentElement.dataset.theme,offsetX:r.x+r.width/2-s.x-s.width/2,offsetY:r.y+r.height/2-s.y-s.height/2,
      contained:r.left>=s.left-1&&r.right<=s.right+1&&r.top>=s.top-1&&r.bottom<=s.bottom+1,
      leftGap:editor.left-layout.left,overflow:document.documentElement.scrollWidth>innerWidth,
      selectColor:getComputedStyle(select).color,selectBg:getComputedStyle(select).backgroundColor,
      materialBarHeight:document.querySelector('.canvas-material-bar').getBoundingClientRect().height,
      previewOffset:stage.getBoundingClientRect().top-layout.top};
    });
    assert.ok(Math.abs(view.offsetX)<1&&Math.abs(view.offsetY)<1,JSON.stringify(view));
    assert.ok(view.contained);assert.ok(view.leftGap<1);assert.equal(view.overflow,false);assert.notEqual(view.selectColor,view.selectBg);views.push(view);
    assert.ok(view.materialBarHeight<190,JSON.stringify(view));assert.ok(view.previewOffset<290,JSON.stringify(view));
    if(width===1440&&['dark','light'].includes(theme))await page.screenshot({path:path.join(output,'fabrics-'+theme+'.png')});
   }
  }
  assert.deepEqual(await counts(),before);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify({session,initial,before,after:await counts(),views,errors},null,2));
  console.log('Tauri: selector único, lienzos por asignaciones, acción única, misma sesión, historial explícito y 12 vistas sin consumo ni reportes nuevos.');
 }finally{
  if(original){await page.evaluate(async original=>{await DoliopWorkspace.flush();await DoliOpDBService.SettingsService.set('nesting.workspace',original.draft);DoliopPreferences.applyTheme(original.theme);},original);await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();await page.evaluate(()=>irAFase(3));}
  const metrics=await page.context().newCDPSession(page);await metrics.send('Emulation.clearDeviceMetricsOverride');await metrics.detach();
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
