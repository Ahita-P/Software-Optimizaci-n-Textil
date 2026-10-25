// Read-only native verification: intercept job dispatch and run without recording cuts or history.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/margins-layers');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];let original;
 const origin=new URL(page.url()).origin;
 const ready=async()=>{await page.waitForFunction(()=>window.DoliopWorkspace);await page.evaluate(async()=>{await DoliopWorkspace.ready;await DoliopJobs.ready;});};
 const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto) products,(SELECT COUNT(*) FROM Molde) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM ArchivoEjecucion) files'))[0]);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);
  assert.ok(!await page.evaluate(()=>DoliopJobs.active),'No se interrumpe un cálculo activo.');original=page.url();
  await page.goto(origin+'/doliop-nesting.html');await ready();const before=await counts();
  const physical=await page.evaluate(async()=>({actual:(await(await DoliOpDBService.getDb()).select('PRAGMA database_list')).find(r=>r.name==='main').file,expected:await __TAURI__.core.invoke('verificar_almacenamiento_central')}));
  assert.equal(physical.actual,physical.expected);
  const input=await page.evaluate(async()=>{
   // Suppress only QA preference writes; the real catalog and inventory stay connected.
   window.__qaSet=DoliOpDBService.SettingsService.set;DoliOpDBService.SettingsService.set=async()=>{};
   const products=Object.entries(NestingTextil.gestorProductos.obtenerTodosLosProductos());
   const candidates=products.map(([id,p])=>({id,area:p.moldes.reduce((n,m)=>n+m.ancho_mm*m.alto_mm*(m.qty_per_unit||1),0),molds:p.moldes}))
     .filter(p=>p.area>1460*1460/15&&p.area<1460*1460*.7&&p.molds.every(m=>m.ancho_mm<1460&&m.alto_mm<1460)).sort((a,b)=>b.area-a.area);
   if(!candidates.length)throw Error('No hay una prenda guardada que permita comprobar el lienzo de 150 × 150.');
   seleccionarProductoPrincipal(candidates[0].id);seleccionarProductoRelleno('');_moldesSecundariosIds=[];
   Object.assign(_lienzosFase3.principal,{measurement:'gross',tipo:'rollo',ancho:150,largo:150,lateral:2,superior:2,inferior:2,usarOrillos:true});
   _lienzosFase3.active='principal';_lienzosFase3.secondaryEnabled=false;cargarEditorLienzo();
   document.getElementById('selMotor').value='svgnest';document.getElementById('inputIteraciones').value=1;
   document.getElementById('chkR15').checked=false;document.getElementById('chkRedondeoLienzo').checked=false;
   document.getElementById('inputReturnStripThreshold').value=0;document.getElementById('selOrientation').value='top';
   onCambioParametrosRollo();sincronizarCantidadP1(1);
   window.__qaStart=DoliopJobs.start;DoliopJobs.start=async request=>{window.__qaRequest=request;};
   await lanzarNestingDesdeUI();
   const request=window.__qaRequest;if(!request)throw Error(document.getElementById('cutRunStatus').textContent);
   return {canvas:request.input.telas.principal,policy:request.record.config.franja_solo_una_capa,inputPolicy:request.input.config.franja_solo_una_capa,contextPolicy:request.context.persistence.config.franja_solo_una_capa,
     useful:document.getElementById('previewUsableDimensions').textContent,total:document.getElementById('previewCanvasType').textContent,
     margins:request.context.persistence.canvases.principal,product:request.record.product};
  });
  assert.equal(input.canvas.ancho,1460);assert.equal(input.canvas.alto,1460);assert.equal(input.canvas.ancho_bruto_mm,1500);
  assert.equal(input.canvas.margen_largo_mm,40);for(const flag of [input.policy,input.inputPolicy,input.contextPolicy])assert.equal(flag,false);assert.equal(input.useful,'146 × 146 cm');assert.equal(input.total,'Total: 150 × 150 cm');
  await page.evaluate(()=>irAFase(3));await page.locator('#rollSimulatorStage').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(output,'native-margins.png')});
  const result=await page.evaluate(async()=>{
   const {input,context,record}=window.__qaRequest,nt=NestingTextil;
   const engine=()=>nt.crearMotorNesting({engine:'svgnest',iteracionesMax:1,configSvgNest:{spacing:input.config.spacing,populationSize:6}});
   const single=await nt.ejecutarPipeline(input,engine(),{onLog:()=>{}}),one=DoliopNestingResults.build(single,context);
   const area=nt.calcularAreaPorUnidad(input.definicionesProductos[input.orden[0].producto].moldes),upper=Math.floor(1460*1460/area);
   let quantity=2*upper+1;while(Array.from({length:Math.floor(Math.sqrt(quantity))-1},(_,i)=>i+2).some(n=>quantity%n===0))quantity++;
   const layeredInput=structuredClone(input);layeredInput.orden[0].cantidad=quantity;
   const layered=await nt.ejecutarPipeline(layeredInput,engine(),{onLog:()=>{}});
   context.persistence.requests[0].quantity=quantity;
   const model=DoliopNestingResults.build(layered,context),snapshot=DoliopNestingResults.snapshot(model);
   const payload=DoliopPlanStorage.resultPayload(model,snapshot);
   DoliopNestingView.render(layered,context);irAFase(5);
   return {single:one.entries.map(e=>({layers:e.repeats,height:e.height,cut:e.cutHeight,frame:DoliopNestingResults.physicalFrame(e)})),
     layered:model.entries.map(e=>({layers:e.repeats,height:e.height,cut:e.cutHeight,frame:DoliopNestingResults.physicalFrame(e),line:!!DoliopNestingResults.physicalSvg(e,3).querySelector('[data-layer="cut"]')})),
     requirement:DoliopPlanStorage.requirements(model)[0],material:layered.material_report[0],detail:{row:{id:0,estado:'COMPLETADO',producto:record.producto||record.product,talla:record.size,solicitadas:quantity,producidas:quantity,fecha:new Date().toISOString()},
       data:{...record,...payload,requested:quantity,produced:quantity},files:[]},quantity};
  });
  assert.equal(result.single[0].layers,1);assert.ok(result.single[0].cut<1460);
  assert.ok(result.layered.some(t=>t.layers>1));
  for(const t of result.layered){assert.equal(t.frame.width,1500);assert.equal(t.frame.height,1500);assert.ok(t.cut<=1460);assert.equal(t.frame.cut,t.cut+40);assert.equal(t.line,t.cut<1460);}
  assert.ok(result.layered.some(t=>t.layers>1&&t.line&&t.cut<1460),'El plano repetido vuelve a tener una línea de corte optimizada.');
  const expectedMeters=result.layered.reduce((n,t)=>n+t.frame.cut*t.layers/1000,0);assert.ok(Math.abs(result.requirement.meters-expectedMeters)<1e-9);
  assert.ok(Math.abs(result.material.longitud_fisica_mm-expectedMeters*1000)<1e-6);
  await page.screenshot({path:path.join(output,'native-result.png')});
  const {normalize}=await import(pathToFileURL(path.resolve('src/scripts/report-data.mjs'))),report=normalize(result.detail);
  const asset=fs.readdirSync('dist/assets').find(n=>/^report-pdf-.*\.js$/.test(n));
  const pdf=await page.evaluate(async({report,asset})=>Array.from(await(await import('/assets/'+asset)).createReportPdf(report)),{report,asset});
  const pdfPath=path.resolve('tmp/pdfs/margins-layers/native-result.pdf');fs.mkdirSync(path.dirname(pdfPath),{recursive:true});fs.writeFileSync(pdfPath,Buffer.from(pdf));
  const after=await counts();assert.deepEqual(after,before);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,'native-checks.json'),JSON.stringify({physical,before,after,input,single:result.single,layered:result.layered,material:result.material,quantity:result.quantity,meters:expectedMeters,pdf:pdfPath,errors},null,2));
  console.log(JSON.stringify({product:input.product,useful:input.useful,single:result.single,layered:result.layered,meters:expectedMeters,pdf:pdfPath,before,after,errors},null,2));
 }finally{
  if(original){await page.evaluate(async()=>{if(window.__qaStart)DoliopJobs.start=window.__qaStart;await DoliopWorkspace.flush();if(window.__qaSet)DoliOpDBService.SettingsService.set=window.__qaSet;}).catch(()=>{});await page.goto(original);}
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
