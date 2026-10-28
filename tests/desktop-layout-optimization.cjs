// Exercise compiled assets with real SQLite geometry; never create a history record or confirm a cut.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/layout-optimization');
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 try{
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const job=await page.evaluate(()=>__TAURI__.core.invoke('nesting_job_state'));
  assert.ok(!['running','saving','save_error'].includes(job?.state),'No ejecutar esta comprobación mientras hay un trabajo activo.');
  await page.goto(new URL('/doliop-nesting.html',page.url()).href);
  await page.waitForFunction(()=>window.__DOLIOP_CATALOG_READY__&&window.NestingTextil?.evaluarAcomodos);
  await page.evaluate(()=>__DOLIOP_CATALOG_READY__);
  const asset=await page.evaluate(()=>fetch('/src/core/ancla/candidatosAcomodo.js').then(r=>r.text()));
  assert.equal(asset,fs.readFileSync('src/core/ancla/candidatosAcomodo.js','utf8'));
  const result=await page.evaluate(async()=>{
   const nt=NestingTextil,db=await DoliOpDBService.getDb();
   const counts=async()=>(await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) executions,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0];
   const before=await counts(),database=await db.select('PRAGMA database_list');
   const products=await DoliOpDB.getProducts();
   const molds=products.flatMap(p=>Object.values(p.moldesPorTalla||{}).flat()).filter(m=>m.svgPath&&m.ancho_mm>0&&m.alto_mm>0).sort((a,b)=>a.ancho_mm*a.alto_mm-b.ancho_mm*b.alto_mm);
   const originals=[molds[0],molds.find(m=>String(m.id)!==String(molds[0]?.id))];
   if(originals.some(m=>!m))throw Error('Se necesitan dos moldes reales para comprobar las posiciones fijas.');
   const pieces=originals.map(m=>({...m,cantidad_total:2,rotaciones_permitidas:[(m.rotaciones_permitidas||[0])[0]]}));
   DoliopPreflight.product({moldes:pieces});
   const side=Math.ceil(Math.max(...pieces.map(m=>Math.max(m.ancho_mm,m.alto_mm)))*5+20);
   const canvas={ancho:side,alto:side,tipo:'rollo'},config={orientacion_acomodo:'top',spacing:2};
   const motor=nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:2}});
   const prepared=nt.crearSuperMoldes([pieces[0]],canvas,{min_edge_length_mm:50,activar_cascada:true,spacing_mm:2});
   const candidate=await nt.evaluarAcomodos({piezas:[pieces[0]],preparado:prepared,canvas,motor,config,compararCompletos:true,opcionesMotor:{iteracionesMax:1,orientacion_acomodo:'top'}});
   const pinned=nt.prepararAnclaFija(candidate.layout);
   if(!pinned)throw Error('No se pudieron conservar las posiciones físicas de P1.');
   const final=await motor.nestear(pinned.piezasParaMotor.concat([pieces[1]]),canvas,{iteracionesMax:1,orientacion_acomodo:'top',compactFixed:true});
   final.superMoldesMap=pinned.superMoldesMap;
   nt.aplicarDesempaquetadoR15(final,pinned.superMoldesMap,true);nt.validarPlano(final,canvas);
   const used=new Set(),fixed=pinned.piezasParaMotor.map(p=>{
    const index=final.placements.findIndex((x,i)=>!used.has(i)&&x.piece_id===String(p.molde_id)&&Math.abs(x.x-p.fixedPosition.x)<.001&&Math.abs(x.y-p.fixedPosition.y)<.001);
    used.add(index);return {id:String(p.molde_id),expected:p.fixedPosition,actual:final.placements[index]};
   });
   const countsById={};final.svg_element.querySelectorAll('[data-molde], [data-piece-id]').forEach(p=>{
    if(p.style.display==='none'||p.classList.contains('hole'))return;
    const id=p.getAttribute('data-molde')||p.getAttribute('data-piece-id');countsById[id]=(countsById[id]||0)+1;
   });
   return {database,before,after:await counts(),sourceIds:pieces.map(p=>String(p.id||p.molde_id)),countsById,fixed,
    strategy:candidate.layout.estrategia_acomodo,complete:final.fitsCompletely,verification:final.verificacion_geometrica};
  });
  fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'desktop-optimization.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
  assert.deepEqual(result.before,result.after);assert.ok(result.complete);
  assert.match(result.database.find(d=>d.name==='main').file,/AppData[\\/]Roaming[\\/]com\.doliop\.studio[\\/]doliop\.db$/i);
  for(const id of result.sourceIds)assert.equal(result.countsById[id],2);
  for(const f of result.fixed){assert.ok(f.actual);assert.ok(Math.abs(f.actual.x-f.expected.x)<.001&&Math.abs(f.actual.y-f.expected.y)<.001);assert.ok(Math.abs(f.actual.rotation_deg-f.expected.rotation)<.001);}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
