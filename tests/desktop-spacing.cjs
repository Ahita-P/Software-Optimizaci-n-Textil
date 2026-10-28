// Native UI, SQLite draft units and real catalog geometry. Never saves a production run.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/spacing/native');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];let saved;
 page.on('pageerror',e=>errors.push(e.message));
 const ready=async()=>{await page.waitForFunction(()=>window.DoliopWorkspace&&window.DoliopJobs);await page.evaluate(async()=>{await DoliopWorkspace.ready;await DoliopJobs.ready;});};
 const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
 try{
  const origin=new URL(page.url()).origin;await page.goto(origin+'/doliop-nesting.html');await ready();
  assert.equal(await page.evaluate(()=>DoliopJobs.active),false);
  assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),require('../package.json').version);
  saved=await page.evaluate(()=>DoliOpDBService.SettingsService.get('nesting.workspace'));const before=await counts();
  const captured=await page.evaluate(async()=>{
   const product=DoliOpDB.getProductsSync().find(p=>p.sizes.some(s=>p.moldesPorTalla[s]?.length));
   if(!product)throw Error('Se requiere una prenda con moldes en el catálogo del usuario.');
   seleccionarProductoPrincipal(product.id);seleccionarProductoRelleno('');_moldesSecundariosIds=[];
   sincronizarCantidadP1(1);onCambioCantidad(1);
   Object.assign(_lienzosFase3.principal,{ancho:150,largo:250,measurement:'gross',lateral:2,superior:2,inferior:2,tipo:'rollo'});
   _lienzosFase3.active='principal';cargarEditorLienzo();
   document.getElementById('inputSpacing').value='2';document.getElementById('inputSpacing').dispatchEvent(new Event('change',{bubbles:true}));
   document.getElementById('inputIteraciones').value='1';actualizarSimuladorRollo();actualizarResumenSidebarFase3();irAFase(4);
   const actual=DoliopJobs.start,originalAlert=window.alert,alerts=[];let request;
   try{
    DoliopJobs.start=async value=>{request=value;};window.alert=message=>alerts.push(message);
    await lanzarNestingDesdeUI();
    if(!request)throw Error('No se preparó la ejecución: '+alerts.join(' | '));
    return {spacing:request.input.config.spacing,policy:request.input.config.spacing_policy,record:request.record.spacing_mm,
     context:request.context.persistence.spacing_mm,label:document.querySelector('label[for="inputSpacing"]').textContent};
   }finally{DoliopJobs.start=actual;window.alert=originalAlert;}
  });
  assert.equal(captured.spacing,20);assert.equal(captured.record,20);assert.equal(captured.context,20);
  assert.equal(captured.policy,'all-pieces-1');assert.match(captured.label,/cm/);
  await page.evaluate(()=>DoliopWorkspace.flush());
  const draft=await page.evaluate(()=>DoliOpDBService.SettingsService.get('nesting.workspace'));
  assert.equal(draft.fieldUnits.inputSpacing,'cm');assert.equal(draft.fields.inputSpacing.value,'2');
  await page.evaluate(()=>DoliopDesktop.navigate('doliop-productos.html'));await page.waitForURL('**/doliop-productos.html');
  await page.evaluate(()=>DoliopDesktop.navigate('doliop-nesting.html'));await page.waitForURL('**/doliop-nesting.html');await ready();
  assert.equal(await page.locator('#inputSpacing').inputValue(),'2');
  assert.match(await page.locator('#inputSpacing').locator('xpath=ancestor::div[contains(@class,"rule-bento-card")]').locator('figcaption').textContent(),/^2 cm entre piezas/);
  const real=await page.evaluate(async()=>{
   const nt=NestingTextil,p=DoliOpDB.getProductsSync().find(p=>p.sizes.some(s=>p.moldesPorTalla[s]?.length)),size=p.sizes.find(s=>p.moldesPorTalla[s]?.length);
   const def={prioridad:1,moldes:structuredClone(p.moldesPorTalla[size])};DoliopPreflight.product(def);
   const results=[];
   for(const spacing of [0,20]){
    const input={definicionesProductos:{main:structuredClone(def)},orden:[{producto:'main',cantidad:1}],productoRelleno:null,
     telas:{principal:{ancho:1460,alto:2460,material_id:'qa',tipo:'rollo'}},
     materialCatalog:{qa:{nombre:'Revisión geométrica',ancho_rollo:1500,densidad_kg_m2:.2,precio_por_m2:1,longitud_maxima_rollo:100000}},
     config:{spacing,r15_activo:true,r15_min_edge_length_mm:50,r15_activar_cascada:true,orientacion_acomodo:'top',franja_devolucion_min_pct:0,
      franja_solo_una_capa:false,redondeo_lienzo:false,iteracionesMax:1,maxSearchIterations:5}};
    const result=await nt.ejecutarPipeline(input,nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing,populationSize:3}}),{onLog(){}});
    results.push({spacing,complete:result.completitud_productos[0].completable,
     templates:result.gruposPorTela.flatMap(g=>g.plantillas).map(t=>({area:t.resultado.area_piezas_mm2,verification:t.resultado.verificacion_geometrica,cut:t.evaluacion_franja.punto_corte_mm}))});
   }
   return {product:p.name,size,results};
  });
  assert.ok(real.results.every(r=>r.complete===1&&r.templates.every(t=>t.verification.separacion_mm===r.spacing)));
  assert.ok(Math.abs(real.results[0].templates.reduce((n,t)=>n+t.area,0)-real.results[1].templates.reduce((n,t)=>n+t.area,0))<.1);
  const after=await counts();assert.deepEqual(after,before);assert.deepEqual(errors,[]);
  await page.evaluate(()=>irAFase(4));await page.locator('#inputSpacing').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(output,'spacing-cm.png')});
  fs.writeFileSync(path.join(output,'native-spacing.json'),JSON.stringify({version:require('../package.json').version,captured,draftUnits:draft.fieldUnits,before,after,real,errors},null,2));
  console.log(JSON.stringify({captured,before,after,real},null,2));
 }finally{
  if(saved){await page.evaluate(async saved=>{await DoliopWorkspace.flush();await DoliOpDBService.SettingsService.set('nesting.workspace',saved);},saved);await page.reload();await ready();}
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
