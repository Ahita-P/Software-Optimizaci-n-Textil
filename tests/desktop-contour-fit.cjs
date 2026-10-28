// Replay a saved request inside the native engine without saving a run or consuming cloth.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/contour-fit');
if(!process.env.DOLIOP_CONTOUR_RECORDS)throw Error('Indica DOLIOP_CONTOUR_RECORDS con registros exportados para la prueba.');
const records=JSON.parse(fs.readFileSync(process.env.DOLIOP_CONTOUR_RECORDS,'utf8'));
const sample=records.slice().sort((a,b)=>a.id-b.id).at(-1);
const spacing=Number(process.env.DOLIOP_CONTOUR_SPACING||sample.record.config.spacing);
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 try{
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.waitForFunction(()=>window.DoliopDesktop&&window.DoliopJobs);
  if(!page.url().endsWith('/doliop-nesting.html')){
   await page.evaluate(()=>DoliopDesktop.navigate('doliop-nesting.html'));
   await page.waitForURL('**/doliop-nesting.html');
  }
  await page.waitForFunction(()=>window.DoliopJobs&&window.DoliopWorkspace);
  await page.evaluate(async()=>{await DoliopJobs.ready;await DoliopWorkspace.ready;});
  assert.equal(await page.evaluate(()=>DoliopJobs.active),false);
  assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),require('../package.json').version);
  const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select(
   'SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
  const before=await counts();
  const result=await page.evaluate(async({sample:{record:saved},spacing})=>{
   const nt=NestingTextil,main=saved.requests.find(r=>r.priority===1)||saved.requests[0],c=saved.canvases.principal;
   const canvas={ancho:(c.ancho-2*c.lateral)*10,alto:(c.largo-c.superior-c.inferior)*10,tipo:c.tipo,material_id:'qa'};
   const config={...saved.config,r16_encaje_armonico:true,r16_version:NestingHarmonyFit.version,spacing};
   const input={definicionesProductos:{main:{prioridad:1,moldes:main.molds.map(m=>({id:m.key,svgPath:m.path,
    qty_per_unit:m.quantity,fabric_id:'principal',rotaciones_permitidas:[0,180]}))}},orden:[{producto:'main',cantidad:main.quantity}],
    productoRelleno:null,telas:{principal:canvas},materialCatalog:{qa:{nombre:'Tela de verificación',ancho_rollo:canvas.ancho,
     densidad_kg_m2:.18,precio_por_m2:14,longitud_maxima_rollo:1000000}},config};
   const logs=[],start=performance.now(),run=await nt.ejecutarPipeline(input,
    nt.crearMotorNesting({engine:saved.engine,iteracionesMax:config.iteracionesMax,configSvgNest:{spacing}}),{onLog:m=>logs.push(m)});
   const templates=run.gruposPorTela.flatMap(g=>g.plantillas);
   return {version:await __TAURI__.app.getVersion(),completed:run.completitud_productos[0].completable,
    requested:main.quantity,elapsedMs:performance.now()-start,consumptionMm:run.material_report[0].longitud_total_consumida_mm,
    rejections:logs.filter(l=>/descartado por geometría/.test(l)),templates:templates.map(t=>({units:t.unidades_por_plantilla,
     layers:t.repeticiones,cutMm:t.evaluacion_franja.punto_corte_mm,verified:nt.validarPlano(t.resultado,canvas),svg:t.resultado.svg_element.outerHTML}))};
  },{sample,spacing});
  const after=await counts();assert.deepEqual(after,before);assert.deepEqual(errors,[]);
  assert.equal(result.completed,result.requested);assert.deepEqual(result.rejections,[]);
  assert.ok(result.templates.every(t=>t.verified.separacion_mm===spacing));
  const old=sample.record.templates.filter(t=>t.fabric==='principal');
  const oldConsumption=old.reduce((sum,t)=>sum+t.cut_mm*t.repetitions,0);
  if(sample.record.config.spacing===spacing)assert.ok(result.consumptionMm<=oldConsumption+.1);
  const entry=JSON.parse(fs.readFileSync(path.join(output,'native-before.json'),'utf8'));
  assert.deepEqual(before,entry.counts,'Restart preserves all catalog, history and inventory data');
  fs.writeFileSync(path.join(output,'native-after.json'),JSON.stringify({before,after,result,oldConsumption,errors},null,2));
  console.log(JSON.stringify({before,after,result:{...result,templates:result.templates.map(({svg,...t})=>t)},oldConsumption},null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
