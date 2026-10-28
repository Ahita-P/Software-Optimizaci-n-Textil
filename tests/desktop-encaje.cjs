// Native R16 QA. Uses current SQLite catalog; no report or inventory write is made.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/r16/native');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');let saved;
const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const ready=async()=>{await page.waitForFunction(()=>window.DoliopJobs&&window.__DOLIOP_CATALOG_READY__);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;await window.DoliopWorkspace?.ready;});};
const go=async file=>{await page.evaluate(file=>DoliopDesktop.navigate(file),file);await page.waitForURL('**/'+file);await ready();};
const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
try{
 await ready();assert.equal(await page.evaluate(()=>DoliopJobs.active),false);
 if(!page.url().endsWith('/doliop-nesting.html'))await go('doliop-nesting.html');
 await page.evaluate(()=>DoliopWorkspace.flush());saved=await page.evaluate(async()=>({draft:await DoliOpDBService.SettingsService.get('nesting.workspace'),theme:document.documentElement.dataset.theme}));const before=await counts();
 for(const file of ['src/motor/encajeArmonico.js','src/engines/svgnest/harmonicContacts.js','src/core/ancla/proteccionEncaje.js','src/core/ancla/sincronizacionCapacidades.js','src/engines/svgnest/harmonic.js'])assert.equal(await page.evaluate(file=>fetch('/'+file).then(r=>r.text()),file),fs.readFileSync(file,'utf8'));
 await page.evaluate(()=>{irAFase(4);document.getElementById('chkR15').checked=false;DoliopNestingRules.updateHarmony();});assert.equal(await page.locator('#chkR16').isDisabled(),true);
 await page.evaluate(()=>{document.getElementById('chkR15').checked=true;DoliopNestingRules.updateHarmony();document.getElementById('chkR16').checked=true;document.getElementById('chkR16').dispatchEvent(new Event('change',{bubbles:true}));});
 assert.equal(await page.locator('#chkR16').isDisabled(),false);await page.evaluate(()=>DoliopWorkspace.flush());
 await go('doliop-productos.html');await go('doliop-nesting.html');assert.equal(await page.locator('#chkR16').isChecked(),true);
 const persisted=await page.evaluate(()=>DoliOpDBService.SettingsService.get('nesting.workspace'));assert.equal(persisted.fields.chkR16.checked,true);
 const captured=await page.evaluate(async()=>{
  const actual=DoliopJobs.start,alerts=[],alertOriginal=window.alert;let captured=null;window.alert=m=>alerts.push(m);
  try{
   DoliopJobs.start=async request=>{captured=request;};
   _moldesSecundariosIds=[];seleccionarProductoRelleno('');sincronizarCantidadP1(3);onCambioCantidad(3);
   _lienzosFase3.active='principal';const c=_lienzosFase3.principal;c.ancho=100;c.largo=150;c.measurement='gross';c.lateral=2;c.superior=2;c.inferior=2;c.tipo='rollo';cargarEditorLienzo();
   document.getElementById('inputIteraciones').value='1';await lanzarNestingDesdeUI();
   if(!captured)throw Error('The UI did not freeze a job request: '+alerts.join(' | '));
   return {input:captured.input.config,record:captured.record.config,context:captured.context.persistence.config};
  }finally{DoliopJobs.start=actual;window.alert=alertOriginal;}
 });assert.ok(captured.input.r16_encaje_armonico&&captured.record.r16_encaje_armonico&&captured.context.r16_encaje_armonico);assert.equal(captured.input.r16_version,'encaje-4');
 const geometry=await page.evaluate(async()=>{
  const nt=NestingTextil,products=await DoliOpDB.getProducts(),p=products.find(p=>/enterizo/i.test(p.name))||products[0],size=p.sizes.includes('T-M')?'T-M':p.sizes[0];
  const source={moldes:structuredClone(p.moldesPorTalla[size])};DoliopPreflight.product(source);const pieces=source.moldes.map(m=>({...m,molde_id:String(m.id),cantidad_total:3*m.qty_per_unit}));
  const canvas={ancho:1460,alto:2500,tipo:'rollo'},motor=nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:2,populationSize:6}}),prepared=nt.crearSuperMoldes(pieces,canvas,{priorizar_borde_largo:true,activar_cascada:true,spacing_mm:2});
  const r=await nt.evaluarAcomodos({piezas:pieces,preparado:prepared,canvas,motor,config:{r15_activo:true,r16_encaje_armonico:true,orientacion_acomodo:'top'}});nt.validarPlano(r.layout,canvas);
  const controller=new AbortController();let cancelled=false;try{await motor.nestear(pieces,canvas,{disposicionArmonica:'armonica-2',r16_encaje_armonico:true,signal:controller.signal,onProgreso(){controller.abort();}});}catch(e){if(e.name!=='AbortError')throw e;cancelled=true;}
  const next=await motor.nestear([{molde_id:'isolated-test',svgPath:'M0 0H50V30H0Z',cantidad_total:3,rotaciones_permitidas:[0,90]}],{ancho:84.7,alto:64.7,tipo:'rollo'},{disposicionArmonica:'armonica-2',r16_encaje_armonico:true});nt.validarPlano(next,{ancho:84.7,alto:64.7});
  const db=await DoliOpDBService.getDb();return {version:await __TAURI__.app.getVersion(),database:await db.select('PRAGMA database_list'),product:p.name,size,geometry:r.layout.verificacion_geometrica,encaje:r.layout.disposicion_armonica.encaje,cancelled,nextComplete:next.fitsCompletely};
 });assert.ok(geometry.encaje.activo&&geometry.cancelled&&geometry.nextComplete);
 await page.evaluate(()=>irAFase(4));
 for(const theme of ['dark','light','warm','cold']){
  await page.evaluate(theme=>DoliopPreferences.applyTheme(theme),theme);await page.locator('.rule-rotation-fit').scrollIntoViewIfNeeded();
  const bounds=await page.locator('.rule-rotation-fit').evaluate(e=>{const b=e.getBoundingClientRect(),t=e.querySelector('.toggle-switch-ui').getBoundingClientRect();return {inside:t.right<=b.right&&t.left>=b.left,overflow:e.scrollWidth>e.clientWidth};});assert.ok(bounds.inside&&!bounds.overflow);
  if(theme==='dark')await page.screenshot({path:path.join(out,'rules-dark.png')});
 }
 const after=await counts();assert.deepEqual(after,before);assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'native.json'),JSON.stringify({before,after,captured,geometry,errors},null,2));console.log(JSON.stringify({before,after,geometry,errors}));
}finally{
 if(saved){await page.evaluate(async saved=>{await DoliopWorkspace.flush();await DoliOpDBService.SettingsService.set('nesting.workspace',saved.draft);DoliopPreferences.applyTheme(saved.theme);},saved);await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();await page.evaluate(()=>irAFase(4));}
 await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
