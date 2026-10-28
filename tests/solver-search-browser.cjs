// Isolated replay of exported SQLite inputs. Never writes executions or inventory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const origin=process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1421';
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/general-search');
const baseline=process.env.DOLIOP_SOLVER_BASELINE==='1';
async function replay(page,{source,seed,grouping}){
 return page.evaluate(async({source,seed,grouping})=>{
  let random=seed>>>0;Math.random=()=>{random=(1664525*random+1013904223)>>>0;return random/4294967296;};
  const nt=NestingTextil,c={...source.config,r15_activo:grouping},definitions={},telas={},catalog={},saved=source.canvases;
  for(const fabric of new Set(source.templates.map(t=>t.fabric))){
   const t=source.templates.find(t=>t.fabric===fabric),m=source.materials[fabric];
   telas[fabric]={ancho:t.width_mm,alto:t.height_mm,tipo:saved[fabric]?.tipo||'rollo',material_id:String(m.key),ancho_bruto_mm:t.gross_width_cm*10,margen_largo_mm:t.gross_cut_cm*10-t.cut_mm};
   catalog[String(m.key)]={nombre:m.name,densidad_kg_m2:m.density,precio_por_m2:m.cost};
  }
  for(const q of source.requests){
   const base=nt.calcularArrayRotaciones(q.priority===1?c.rotations:c.rotacionesRelleno);
   definitions[q.key]={prioridad:q.priority,moldes:q.molds.map(m=>{
    const fabric=m.fabric||'principal',destinations=m.fabrics||[fabric],rots=Object.fromEntries(destinations.map(f=>[f,DoliopPreflight.rotations(base,saved[f])]));
    return {id:m.key,nombre:m.name,svgPath:m.path,qty_per_unit:m.quantity,fabric_id:fabric,fabric_ids:destinations,ancho_mm:m.width_cm*10,alto_mm:m.height_cm*10,rotaciones_permitidas:rots[fabric],rotaciones_por_lienzo:rots,rotaciones_base:base};
   })};DoliopPreflight.product(definitions[q.key]);
  }
  const main=source.requests.find(q=>q.priority===1),rescue=source.requests.find(q=>q.priority===2);
  const entry={definicionesProductos:definitions,telas,materialCatalog:catalog,config:c,orden:[{producto:main.key,cantidad:main.quantity}],productoRelleno:rescue?{producto:rescue.key}:null};
  const motor=nt.crearMotorNesting({engine:c.engine,iteracionesMax:c.iteracionesMax,configSvgNest:{spacing:c.spacing,rotations:c.rotations,populationSize:10,mutationRate:10,useHoles:c.engine==='deepnest',exploreConcave:false}});
  const logs=[],searches=[],nest=motor.nestear;
  function positions(svg,ids){
   const copy=svg.cloneNode(true);copy.style.cssText='position:fixed;left:-50000px;visibility:hidden';document.body.append(copy);
   try{const inverse=copy.getCTM().inverse(),result=[];
    for(const p of copy.querySelectorAll('[data-molde],[data-piece-id]')){
     const id=p.getAttribute('data-molde')||p.getAttribute('data-piece-id');if(p.style.display==='none'||p.classList.contains('hole')||!ids.has(id))continue;
     const m=inverse.multiply(p.getCTM()),b=p.getBBox(),corners=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]];
     const points=corners.map(([x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f]);
     result.push([id,...[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))].map(n=>Math.round(n*10000)/10000)]);
    }return result.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
   }finally{copy.remove();}
  }
  const primaryIds=new Set(main.molds.map(m=>String(m.key))),pinned=[],pin=nt.prepararAnclaFija;
  nt.prepararAnclaFija=function(layout){pinned.push(positions(layout.svg_element,primaryIds));return pin(layout);};
  motor.nestear=async(p,canvas,options)=>{const r=await nest(p,canvas,options);searches.push({complete:r.fitsCompletely,search:r.search_stats});return r;};
  const start=performance.now(),result=await nt.ejecutarPipeline(entry,motor,{onLog(message){logs.push(message);if(/Capacidad confirmada|Rescate confirmado/.test(message))console.log('REPLAY '+message);}});
  const context={product:source.product||main.name,size:source.size,engine:c.engine,persistence:{uid:crypto.randomUUID(),
    config:{...c,...(grouping?{r15_version:'armonica-2'}:{})},canvases:saved,materials:source.materials,requests:source.requests,
    iterations:c.iteracionesMax,spacing_mm:c.spacing,rounded:c.redondeo_lienzo,r15:grouping}};
  const model=DoliopNestingResults.build(result,context),templates=[];
  for(const group of result.gruposPorTela)for(const template of group.plantillas){
   nt.validarPlano(template.resultado_relleno?.resultado_combinado||template.resultado,{ancho:group.canvas?.ancho||telas[group.fabric_id].ancho,alto:telas[group.fabric_id].alto});
   const svg=new XMLSerializer().serializeToString(template.escenario_3_svg);
   const primaryPosition=positions(template.resultado.svg_element,primaryIds);
   const primaryUnchanged=!grouping||!template.resultado_relleno||pinned.some(p=>JSON.stringify(p)===JSON.stringify(primaryPosition));
   if(!primaryUnchanged)throw Error('El rescate desplazó P1 respecto de su posición confirmada.');
   const joints=Object.values(template.resultado.superMoldesMap||{}).map(g=>({ids:g.componentes.map(c=>c.molde_id),union:g.calidad?.union}));
   const primaryExtent={minX:Math.min(...primaryPosition.map(p=>p[1])),minY:Math.min(...primaryPosition.map(p=>p[2])),maxX:Math.max(...primaryPosition.map(p=>p[3])),maxY:Math.max(...primaryPosition.map(p=>p[4]))};
   templates.push({fabric:group.fabric_id,units:template.unidades_por_plantilla,repeats:template.repeticiones,cut:template.evaluacion_franja.punto_corte_mm,
    primaryUnchanged,primaryExtent,joints,measured:DoliopNumericalAudit.measure(svg),svg});
  }
  const snapshot=DoliopNestingResults.snapshot(model),record=globalThis.DoliopPlanStorage?.resultPayload(model,snapshot);
  return {ms:performance.now()-start,produced:model.produced,rescue:model.rescueUnits,netArea:model.netArea,efficiency:model.efficiency,piecesArea:model.piecesArea,templates,stats:motor.estadisticas(),searches,logs,record};
 },{source,seed,grouping});
}
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 const rows=JSON.parse(fs.readFileSync(process.env.DOLIOP_SOLVER_INPUT||'output/verification/numbers-audit/executions.json','utf8')).rows;
 const ids=(process.env.DOLIOP_SOLVER_IDS||String(rows[0].id)).split(',').map(Number),seeds=(process.env.DOLIOP_SOLVER_SEEDS||'71513').split(',').map(Number);
 const grouping=process.env.DOLIOP_SOLVER_R15==='1',results=[];
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{for(const id of ids)for(const seed of seeds){
  const row=rows.find(r=>r.id===id);assert.ok(row?.registro_json?.requests?.length);
  const page=await browser.newPage();page.on('pageerror',e=>console.error('PAGE ERROR',e.message));page.on('console',m=>{if(m.text().startsWith('REPLAY '))console.log(m.text());});
  await page.route('**/tests/nesting-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.route('**/tests/nesting-orientation-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  if(baseline)await page.route('**/*.js',route=>{const relative=new URL(route.request().url()).pathname.slice(1),snapshot=path.join(process.env.DOLIOP_SOLVER_BASELINE_ROOT||'output/verification/historical/baselines/search-2026-10-23',relative);return fs.existsSync(snapshot)?route.fulfill({body:fs.readFileSync(snapshot,'utf8'),contentType:'text/javascript'}):route.fallback();});
  await page.goto(origin+'/tests/nesting-browser.html');
  await page.addScriptTag({path:path.resolve('src/core/prearranged/areaSvg.js')});await page.addScriptTag({path:path.resolve('tests/helpers/measure-layout.js')});
  await page.addScriptTag({path:path.resolve('src/scripts/nesting-plan-storage.js')});
  const result=await replay(page,{source:row.registro_json,seed,grouping});await page.close();
  if(result.record){fs.writeFileSync(path.join(output,'pdf-fixture-'+id+'.json'),JSON.stringify({records:[{row:{id,estado:'COMPLETADO',producto:row.producto,talla:row.talla,solicitadas:result.produced,producidas:result.produced},data:result.record,files:[],consumption:[]}]}));delete result.record;}
  assert.equal(result.produced,row.registro_json.requested);
  for(const q of row.registro_json.requests)for(const m of q.molds){
   const n=result.templates.reduce((n,t)=>n+(t.measured.counts[String(m.key)]||0)*t.repeats,0);
   assert.equal(n,(q.priority===1?result.produced:result.rescue)*m.quantity,'Conteo físico '+m.key);
  }
  const area=result.templates.reduce((n,t)=>n+(t.measured.primary+t.measured.rescue+t.measured.unknown)*t.repeats,0);
  assert.ok(Math.abs(area-result.piecesArea)/area<.001,'Área SVG independiente <0.1% de diferencia');
  result.templates.forEach((t,i)=>{fs.writeFileSync(path.join(output,id+'-'+seed+'-'+i+'.svg'),t.svg);delete t.svg;});
  results.push({id,seed,grouping,baseline,...result});fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify({id,seed,grouping,baseline,ms:result.ms,area:result.netArea,rescue:result.rescue,templates:result.templates.map(t=>[t.units,t.repeats])}));
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
