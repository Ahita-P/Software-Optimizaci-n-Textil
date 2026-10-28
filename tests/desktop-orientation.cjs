const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9226');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
 const errors=[],layouts=[];page.on('pageerror',e=>errors.push(e.message));
 const counts=()=>page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM Ejecucion) executions'))[0]);
 try {
  await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);
  assert.ok(!await page.evaluate(()=>DoliopJobs.active));assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
  if(!page.url().includes('doliop-nesting.html')){await page.evaluate(()=>DoliopDesktop.navigate('doliop-nesting.html'));await page.waitForURL('**/doliop-nesting.html');}
  await page.waitForFunction(()=>window.DoliopWorkspace&&window.DoliopNestingRules);
  await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopWorkspace.ready;await DoliopNestingRules.ready;
   window.__orientationOriginalSet=DoliOpDBService.SettingsService.set;DoliOpDBService.SettingsService.set=async(key,value)=>{if(key==='nesting.workspace')window.__orientationDraft=structuredClone(value);};
   window.__orientationOriginalStart=DoliopJobs.start;DoliopJobs.start=async request=>{window.__orientationRequest=request;};
  });
  const before=await counts();
  const sqlRoundtrip=await page.evaluate(async()=>{
   const db=await DoliOpDBService.getDb(),key='qa.orientation.'+crypto.randomUUID();
   try{await __orientationOriginalSet(key,{orientacion_acomodo:'right'});return await DoliOpDBService.SettingsService.get(key);}
   finally{await db.execute('DELETE FROM Configuracion WHERE clave=$1',[key]);}
  });assert.equal(sqlRoundtrip.orientacion_acomodo,'right');
  await page.evaluate(async()=>{
   const products=NestingTextil.gestorProductos.obtenerTodosLosProductos();
   const primary=Object.keys(products).find(k=>/athletic/i.test(products[k].nombre)),rescue=Object.keys(products).find(k=>/gorros/i.test(products[k].nombre));
   if(!primary||!rescue)throw Error('Se requieren prendas reales del catálogo SQLite.');
   const size=NestingTextil.gestorProductos.obtenerTallasDeProducto(primary).find(s=>s==='T-4');
   if(size)NestingTextil.gestorProductos.establecerTallaActiva(primary,size);
   seleccionarProductoPrincipal(primary);seleccionarProductoRelleno(rescue);_moldesSecundariosIds=[];
   sincronizarCantidadP1(2);onCambioCantidad(2);_modoMaxRelleno=true;_rotacionesRelleno=4;
   await cargarTelasDesdeInventario();const material=_telasDisponibles.find(t=>t.rolls?.some(r=>r.longDisponible>0));
   const roll=material.rolls.find(r=>r.longDisponible>0);
   Object.assign(_lienzosFase3.principal,{measurement:'useful',telaId:material.id,rollId:String(roll.id),tipo:'rollo',
    ancho:Number(roll.anchoRollo)-2,largo:250,lateral:2,superior:1,inferior:1,hilo:'largo',respetarHilo:true,usarOrillos:true});
   _lienzosFase3.active='principal';_lienzosFase3.secondaryEnabled=false;cargarEditorLienzo();
   document.getElementById('inputIteraciones').value='2';document.getElementById('inputSpacing').value='0.2';
   document.getElementById('inputReturnStripThreshold').value='0';document.getElementById('selOrientation').value='top';
   document.getElementById('chkR15').checked=true;document.getElementById('chkRedondeoLienzo').checked=false;
   DoliopNestingRules.updateOrientation();irAFase(4);
  });
  assert.ok(await page.locator('#selOrientation option[value="bottom"]').isDisabled());
  await page.evaluate(()=>{_lienzosFase3.principal.tipo='fijo';DoliopNestingRules.updateOrientation();});
  assert.ok(!await page.locator('#selOrientation option[value="bottom"]').isDisabled());
  await page.evaluate(()=>{_lienzosFase3.principal.tipo='rollo';DoliopNestingRules.updateOrientation();});
  await page.evaluate(()=>DoliopWorkspace.flush());
  assert.equal(await page.evaluate(()=>__orientationDraft.fields.selOrientation.value),'top');
  for(const theme of ['dark','light','warm','cold']){
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   const layout=await page.evaluate(()=>{const el=document.querySelector('.rule-orientation'),b=el.getBoundingClientRect(),s=document.getElementById('selOrientation');return {width:b.width,selectWidth:s.getBoundingClientRect().width,overflow:s.scrollWidth>s.clientWidth+2};});
   assert.ok(layout.width>200&&layout.selectWidth>180&&!layout.overflow);layouts.push({theme,...layout});
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  await page.locator('.rule-orientation').scrollIntoViewIfNeeded();await page.locator('.rule-orientation').screenshot({path:path.join(output,'orientation-control.png')});
  await page.evaluate(()=>lanzarNestingDesdeUI());
  const request=await page.evaluate(()=>window.__orientationRequest);assert.ok(request);assert.equal(request.input.config.orientacion_acomodo,'top');
  assert.equal(request.record.config.orientacion_acomodo,'top');assert.equal(request.context.persistence.config.orientacion_acomodo,'top');
  const outcome=await page.evaluate(async()=>{
   const {input,context}=__orientationRequest,nt=NestingTextil,motor=nt.crearMotorNesting({engine:input.config.engine,iteracionesMax:input.config.iteracionesMax,configSvgNest:{spacing:input.config.spacing}});
   const started=performance.now(),result=await nt.ejecutarPipeline(input,motor,{onLog:()=>{}});result.tiempo_total_ms=performance.now()-started;
   const model=DoliopNestingResults.build(result,context),snapshot=DoliopNestingResults.snapshot(model),data={...__orientationRequest.record,...DoliopPlanStorage.resultPayload(model,snapshot)};
   DoliopNestingView.render(result,context);DoliopNestingFeedback.end('done');irAFase(5);
   return {data,stats:motor.estadisticas(),templates:model.entries.map(e=>({units:e.units,repeats:e.repeats,rescue:e.rescue,cut:e.cutHeight,
    p1Cut:e.template.evaluacion_franja_preliminar.largo_usado_mm,verified:!!(e.template.resultado_relleno?.resultado_combinado||e.template.resultado).verificacion_geometrica}))};
  });
  assert.equal(outcome.data.produced,2);assert.equal(outcome.data.config.orientacion_acomodo,'top');
  assert.ok(outcome.templates.every(t=>t.verified&&t.cut<=t.p1Cut+.001));
  const serialized=outcome.data.snapshot.templates.map(t=>t.svg);
  await page.evaluate(data=>DoliopPlanStorage.restore(data,999,{linked:false}),outcome.data);
  assert.deepEqual(await page.evaluate(()=>DoliopNestingResults.snapshot(DoliopNestingResults.build(_resultadoNestingActual,_contextoResultadoActual)).templates.map(t=>t.svg)),serialized);
  assert.ok(await page.locator('#cutTemplateSubtitle').textContent().then(t=>t.includes('Superior')));
  await page.screenshot({path:path.join(output,'orientation-result.png')});
  const {normalize}=await import(pathToFileURL(path.resolve('src/scripts/report-data.mjs')));
  const record={row:{id:0,producto:outcome.data.product,talla:outcome.data.size,estado:'COMPLETADO',solicitadas:2,producidas:2,duracion_ms:outcome.data.elapsed_ms,aprovechamiento:outcome.data.efficiency},data:outcome.data,files:[],plan:null};
  const asset=fs.readdirSync('dist/assets').find(n=>/^report-pdf-.*\.js$/.test(n));
  const bytes=await page.evaluate(async({report,asset})=>Array.from(await (await import('/assets/'+asset)).createReportPdf(report)),{report:normalize(record),asset});
  const pdfFile=path.resolve('output/pdf/DoliOp-orientacion-v'+version+'.pdf');fs.mkdirSync(path.dirname(pdfFile),{recursive:true});fs.writeFileSync(pdfFile,Buffer.from(bytes));
  const after=await counts();assert.deepEqual(after,before);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,'desktop-orientation.json'),JSON.stringify({version,before,after,layouts,sqlRoundtrip,templates:outcome.templates,stats:outcome.stats,errors,pdfFile},null,2));
  fs.writeFileSync(path.join(output,'desktop-orientation-result.json'),JSON.stringify(outcome.data,null,2));
  console.log(JSON.stringify({version,before,after,templates:outcome.templates,errors,pdfFile}));
 }finally{
  await page.evaluate(async()=>{await DoliopWorkspace?.flush();DoliOpDBService.SettingsService.set=__orientationOriginalSet;DoliopJobs.start=__orientationOriginalStart;}).catch(()=>{});
  await page.reload();await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
