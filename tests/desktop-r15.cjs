// Read central catalog geometry and solve locally, without starting/persisting a production job.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/r15-calibration');
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 try{
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const job=await page.evaluate(()=>__TAURI__.core.invoke('nesting_job_state'));
  assert.ok(!['running','saving','save_error'].includes(job?.state),'Espera a que termine el trabajo actual.');
  await page.goto(new URL('/doliop-nesting.html',page.url()).href);
  await page.waitForFunction(()=>window.__DOLIOP_CATALOG_READY__&&window.NestingTextil?.politicaSuperMoldes);
  await page.evaluate(()=>__DOLIOP_CATALOG_READY__);
  for(const relative of ['src/core/alineador/politicaSuperMoldes.js','src/core/alineador/envolventeSuperMolde.js',
   'src/core/alineador/acopladorSuperMoldes.js','src/core/ancla/candidatosAcomodo.js']){
   assert.equal(await page.evaluate(f=>fetch('/'+f).then(r=>r.text()),relative),fs.readFileSync(relative,'utf8'));
  }
  const result=await page.evaluate(async()=>{
   const db=await DoliOpDBService.getDb(),nt=NestingTextil;
   const counts=async()=>(await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) executions,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0];
   const before=await counts(),database=await db.select('PRAGMA database_list'),products=await DoliOpDB.getProducts();
   const molds=products.flatMap(p=>Object.values(p.moldesPorTalla||{}).flat()).filter(m=>m.svgPath&&m.ancho_mm>0&&m.alto_mm>0);
   let sample;
   for(const original of molds){
    const piece={...original,cantidad_total:2,rotaciones_permitidas:[0,180]};
    DoliopPreflight.product({moldes:[piece]});
    const side=Math.ceil(Math.max(piece.ancho_mm,piece.alto_mm)*4+20),canvas={ancho:side,alto:side,tipo:'rollo'};
    const prepared=nt.crearSuperMoldes([piece],canvas,{min_edge_length_mm:50,activar_cascada:true});
    if(prepared.metricas.moldes_juntados){sample={piece,canvas,prepared};break;}
   }
   if(!sample)throw Error('El catálogo no contiene un par de bordes rectos compatibles para esta prueba.');
   const {piece,canvas,prepared}=sample,motor=nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:2}});
   const grouped=await nt.evaluarAcomodos({piezas:[piece],preparado:prepared,canvas,motor,
    config:{orientacion_acomodo:'top'},opcionesMotor:{iteracionesMax:1,orientacion_acomodo:'top'}});
   nt.validarPlano(grouped.layout,canvas);
   const selected=await nt.evaluarAcomodos({piezas:[piece],preparado:prepared,canvas,motor,compararCompletos:true,
    config:{orientacion_acomodo:'top'},opcionesMotor:{iteracionesMax:1,orientacion_acomodo:'top'}});
   nt.validarPlano(selected.layout,canvas);
   const shapes=Array.from(selected.layout.svg_element.querySelectorAll('[data-molde], [data-piece-id]'))
    .filter(p=>p.style.display!=='none'&&!p.classList.contains('hole'));
   return {before,after:await counts(),database,expectedDatabase:await __TAURI__.core.invoke('verificar_almacenamiento_central'),version:await __TAURI__.app.getVersion(),
    source:{id:piece.id||piece.molde_id,name:piece.nombre,width:piece.ancho_mm,height:piece.alto_mm},
    complete:selected.layout.fitsCompletely,count:shapes.length,preparedGroups:Object.keys(prepared.superMoldesMap).length,
    grouped:{complete:grouped.layout.fitsCompletely,shared:grouped.layout.metricas_r15?.longitud_compartida_mm||0,
     verification:grouped.layout.verificacion_geometrica},
    strategy:selected.layout.estrategia_acomodo,shared:selected.layout.metricas_r15?.longitud_compartida_mm||0,
    verification:selected.layout.verificacion_geometrica,stats:motor.estadisticas()};
  });
  assert.deepEqual(result.before,result.after);assert.equal(result.count,2);assert.ok(result.complete);
  const normalize=p=>p.replace(/^\\\\\?\\/,'').replaceAll('\\','/').toLowerCase();
  assert.equal(normalize(result.database.find(d=>d.name==='main').file),normalize(result.expectedDatabase));
  assert.ok(result.preparedGroups>0);assert.ok(result.verification);
  assert.ok(result.grouped.complete&&result.grouped.shared>0&&result.grouped.verification);
  fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'desktop-r15.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
