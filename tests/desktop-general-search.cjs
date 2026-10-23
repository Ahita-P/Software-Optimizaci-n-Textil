// Native worker/cancellation QA with catalog geometry; no production jobs or stock writes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 let browser;
 for(let retry=0;retry<20;retry++){
  try{browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225',{timeout:1000});break;}
  catch(error){if(retry===19)throw error;await new Promise(r=>setTimeout(r,250));}
 }
 try{
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const job=await page.evaluate(()=>__TAURI__.core.invoke('nesting_job_state'));
  assert.ok(!['running','saving','save_error'].includes(job?.state),'Hay un trabajo activo o pendiente de guardar.');
  if(!page.url().endsWith('/doliop-nesting.html')){
   await page.evaluate(()=>DoliopDesktop.navigate('doliop-nesting.html'));await page.waitForURL('**/doliop-nesting.html');
  }
  await page.waitForFunction(()=>window.DoliopWorkspace&&window.NestingSearch);
  await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopWorkspace.ready;await DoliopJobs.ready;});
  for(const file of ['src/motor/busquedaGenetica.js','src/motor/orientacion.js','src/engines/svgnest/adapter.js','SVGnest-master/svgnest.js','SVGnest-master/util/placementworker.js'])
   assert.equal(await page.evaluate(file=>fetch('/'+file).then(r=>r.text()),file),fs.readFileSync(file,'utf8'));
  const result=await page.evaluate(async()=>{
   const db=await DoliOpDBService.getDb(),nt=NestingTextil;
   const counts=async()=>(await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0];
   const before=await counts(),products=await DoliOpDB.getProducts();
   const mold=products.flatMap(p=>Object.values(p.moldesPorTalla||{}).flat()).filter(m=>m.svgPath&&m.ancho_mm>0&&m.alto_mm>0).sort((a,b)=>a.ancho_mm*a.alto_mm-b.ancho_mm*b.alto_mm)[0];
   if(!mold)throw Error('Falta geometría en el catálogo.');
   const piece={...mold,cantidad_total:3,rotaciones_permitidas:[0,180]};DoliopPreflight.product({moldes:[piece]});
   const side=Math.ceil(Math.max(piece.ancho_mm,piece.alto_mm)*4+20),canvas={ancho:side,alto:side,tipo:'rollo'};
   const motor=nt.crearMotorNesting({iteracionesMax:2,configSvgNest:{populationSize:6,spacing:2}});
   const probe=await motor.nestear([piece],canvas,{searchPhase:'capacity'});nt.validarPlano(probe,canvas);
   const refined=await motor.nestear([piece],canvas,{searchPhase:'refine'});nt.validarPlano(refined,canvas);
   const stats=motor.estadisticas(),cached=await motor.nestear([piece],canvas,{searchPhase:'refine'});
   const controller=new AbortController(),cancellable=nt.crearMotorNesting({signal:controller.signal,iteracionesMax:2,configSvgNest:{populationSize:6,spacing:2}});
   let aborted=false;
   try{await cancellable.nestear([piece],canvas,{onProgreso(){controller.abort();}});}catch(error){if(error.name!=='AbortError')throw error;aborted=true;}
   const next=await nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{populationSize:6,spacing:2}}).nestear([piece],canvas);
   nt.validarPlano(next,canvas);
   return {before,after:await counts(),version:await __TAURI__.app.getVersion(),searchVersion:NestingSearch.version,
    source:{id:mold.id,width:piece.ancho_mm,height:piece.alto_mm},probe:probe.search_stats,refined:refined.search_stats,
    unchangedCache:motor.estadisticas().invocaciones_reales===stats.invocaciones_reales,cachedComplete:cached.fitsCompletely,
    noRegression:!NestingOrientation.better(probe.orientation_rank,refined.orientation_rank),aborted,
    nextComplete:next.fitsCompletely,nextCount:next.piezas_colocadas,job:await __TAURI__.core.invoke('nesting_job_state')};
  });
  assert.deepEqual(result.before,result.after);assert.equal(result.probe.generations,1);assert.equal(result.refined.generations,2);
  assert.ok(result.unchangedCache&&result.cachedComplete&&result.noRegression&&result.aborted&&result.nextComplete);assert.equal(result.nextCount,3);
  assert.deepEqual(result.job,job);assert.deepEqual(errors,[]);
  const output=path.resolve('output/verification/general-search');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'native.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
