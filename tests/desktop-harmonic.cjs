// Verify the compiled Tauri assets, real catalog and two consecutive modes without stock/report writes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 let browser;
 for(let n=0;n<30;n++)try{browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225',{timeout:1000});break;}
 catch(e){if(n===29)throw e;await new Promise(r=>setTimeout(r,250));}
 try{
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];
  await page.waitForFunction(()=>window.__TAURI__?.core&&document.readyState==='complete');
  page.on('pageerror',e=>errors.push(e.message));
  const job=await page.evaluate(()=>__TAURI__.core.invoke('nesting_job_state'));
  assert.ok(!['running','saving','save_error'].includes(job?.state),'Hay un trabajo activo o pendiente de guardar.');
  if(!page.url().endsWith('/doliop-nesting.html')){
   await page.evaluate(()=>DoliopDesktop.navigate('doliop-nesting.html'));await page.waitForURL('**/doliop-nesting.html');
  }
  await page.waitForFunction(()=>window.DoliopWorkspace&&window.NestingHarmony);
  await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopWorkspace.ready;await DoliopJobs.ready;});
  for(const file of ['src/motor/filasArmonicas.js','src/engines/svgnest/harmonic.js','src/engines/svgnest/adapter.js',
   'src/core/ancla/candidatosAcomodo.js','src/core/ancla/orquestadorRelleno.js'])
   assert.equal(await page.evaluate(file=>fetch('/'+file).then(r=>r.text()),file),fs.readFileSync(file,'utf8'));
  assert.match(await page.locator('.rule-shared-cut').innerText(),/Disposición armónica/);
  const result=await page.evaluate(async()=>{
   const db=await DoliOpDBService.getDb(),nt=NestingTextil;
   const counts=async()=>(await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0];
   const before=await counts(),products=await DoliOpDB.getProducts();let sample;
   for(const original of products.flatMap(p=>Object.values(p.moldesPorTalla||{}).flat()).filter(m=>m.svgPath&&m.ancho_mm>0&&m.alto_mm>0)){
    const piece={...original,cantidad_total:4,rotaciones_permitidas:[0,180]};DoliopPreflight.product({moldes:[piece]});
    const side=Math.ceil(Math.max(piece.ancho_mm,piece.alto_mm)*5+30),canvas={ancho:side,alto:side,tipo:'rollo'};
    const prepared=nt.crearSuperMoldes([piece],canvas,{min_edge_length_mm:50,activar_cascada:true,priorizar_borde_largo:true});
    if(Object.values(prepared.superMoldesMap).some(g=>(g.pareja_inicial||g).calidad?.union?.principal)){sample={piece,canvas,prepared};break;}
   }
   if(!sample)throw Error('Falta un par compatible en el catálogo para esta verificación.');
   const {piece,canvas,prepared}=sample,motor=nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{populationSize:3,spacing:0}});
   const harmonic=await nt.evaluarAcomodos({piezas:[piece],preparado:prepared,canvas,motor,config:{r15_activo:true,orientacion_acomodo:'auto'},
    opcionesMotor:{iteracionesMax:1},compararCompletos:true});nt.validarPlano(harmonic.layout,canvas);
   const optimized=await motor.nestear([piece],canvas,{iteracionesMax:1});nt.validarPlano(optimized,canvas);
   const controller=new AbortController();let cancelled=false;
   try{await nt.nestOnce([piece],canvas,{engine:'svgnest',disposicionArmonica:'armonica-2',signal:controller.signal,onProgreso(){controller.abort();}});}
   catch(e){if(e.name!=='AbortError')throw e;cancelled=true;}
   const next=await motor.nestear([piece],{...canvas,ancho:canvas.ancho+1},{disposicionArmonica:'armonica-2',iteracionesMax:1});nt.validarPlano(next,{...canvas,ancho:canvas.ancho+1});
   return {before,after:await counts(),database:await db.select('PRAGMA database_list'),central:await __TAURI__.core.invoke('verificar_almacenamiento_central'),
    version:await __TAURI__.app.getVersion(),harmonyVersion:NestingHarmony.version,source:{id:piece.id,name:piece.nombre},
    harmonic:{complete:harmonic.layout.fitsCompletely,strategy:harmonic.layout.estrategia_acomodo,shared:harmonic.layout.metricas_r15?.longitud_compartida_mm,
     rows:harmonic.layout.disposicion_armonica.filas,geometry:harmonic.layout.verificacion_geometrica},
    optimized:{complete:optimized.fitsCompletely,search:optimized.search_stats.version},cancelled,nextComplete:next.fitsCompletely,
    job:await __TAURI__.core.invoke('nesting_job_state')};
  });
  assert.deepEqual(result.before,result.after);assert.deepEqual(result.job,job);assert.deepEqual(errors,[]);
  assert.ok(result.harmonic.complete&&result.harmonic.shared>0&&result.harmonic.rows>0&&result.optimized.complete&&result.cancelled&&result.nextComplete,JSON.stringify(result));
  const normalized=p=>p.replace(/^\\\\\?\\/,'').replaceAll('\\','/').toLowerCase();
  assert.equal(normalized(result.database.find(d=>d.name==='main').file),normalized(result.central));
  const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/r15-edge-audit/native');fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'native.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
