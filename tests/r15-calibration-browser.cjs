// Isolated solver replay. Optional saved inputs are read from a QA export, never from live SQLite.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const origin=process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1421';
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/r15-calibration');
const baselineRoot=path.resolve(process.env.DOLIOP_R15_BASELINE_ROOT||'output/verification/historical/baselines/r15-2026-10-23');
async function load(browser,before){
 const page=await browser.newPage();
 await page.route('**/@vite/client',route=>route.abort());
 await page.route('**/tests/nesting-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('**/tests/nesting-orientation-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 if(before)await page.route('**/src/core/**',route=>{
  const relative=new URL(route.request().url()).pathname.slice(1),saved=path.join(baselineRoot,relative);
  return fs.existsSync(saved)?route.fulfill({body:fs.readFileSync(saved,'utf8'),contentType:'text/javascript'}):route.continue();
 });
 await page.addInitScript(()=>{let seed=71513;Math.random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};});
 page.on('pageerror',e=>console.error('PAGE ERROR',e.message));
 page.on('console',m=>{if(m.text().startsWith('R15-QA '))console.log(m.text());});
 await page.goto(origin+'/tests/nesting-browser.html');
 await page.addScriptTag({path:path.resolve('src/core/prearranged/areaSvg.js')});
 await page.addScriptTag({path:path.resolve('tests/helpers/measure-layout.js')});
 return page;
}
async function synthetic(page){
 return page.evaluate(async()=>{
  const nt=NestingTextil,piece={molde_id:'sleeve',svgPath:'M0 0H100L200 400H0Z',cantidad_total:2,rotaciones_permitidas:[0,180]};
  const canvas={ancho:500,alto:800,tipo:'rollo'},config={r15_activo:true,orientacion_acomodo:'top'};
  const prepared=nt.crearSuperMoldes([piece],canvas,{min_edge_length_mm:50});
  const motor=nt.crearMotorNesting({iteracionesMax:2,configSvgNest:{spacing:0}});
  const selected=await nt.evaluarAcomodos({piezas:[piece],preparado:prepared,canvas,motor,config,compararCompletos:true,
   opcionesMotor:{iteracionesMax:2,orientacion_acomodo:'top'}});
  const layout=selected.layout;nt.validarPlano(layout,canvas);
  const svg=new XMLSerializer().serializeToString(layout.svg_element);
  const measured=DoliopNumericalAudit.measure(svg);
  return {strategy:layout.estrategia_acomodo,shared:layout.metricas_r15?.longitud_compartida_mm||0,measured,svg};
 });
}
async function replay(page,source){
 return page.evaluate(async source=>{
  const nt=NestingTextil,c={...source.config},definitions={},telas={},catalog={},saved=source.canvases;
  for(const fabric of new Set(source.templates.map(t=>t.fabric))){
   const t=source.templates.find(t=>t.fabric===fabric),m=source.materials[fabric],material=String(m.key);
   telas[fabric]={ancho:t.width_mm,alto:t.height_mm,tipo:saved[fabric]?.tipo||'rollo',material_id:material,
    ancho_bruto_mm:t.gross_width_cm*10,margen_largo_mm:t.gross_cut_cm*10-t.cut_mm};
   catalog[material]={nombre:m.name,densidad_kg_m2:m.density,precio_por_m2:m.cost};
  }
  for(const q of source.requests){
   const base=nt.calcularArrayRotaciones(q.priority===1?c.rotations:c.rotacionesRelleno);
   definitions[q.key]={prioridad:q.priority,moldes:q.molds.map(m=>{
    const fabric=m.fabric||'principal',destinations=m.fabrics||[fabric];
    const rots=Object.fromEntries(destinations.map(f=>[f,DoliopPreflight.rotations(base,saved[f])]));
    return {id:m.key,nombre:m.name,svgPath:m.path,qty_per_unit:m.quantity,fabric_id:fabric,fabric_ids:destinations,
     ancho_mm:m.width_cm*10,alto_mm:m.height_cm*10,rotaciones_permitidas:rots[fabric],rotaciones_por_lienzo:rots,rotaciones_base:base};
   })};DoliopPreflight.product(definitions[q.key]);
  }
  const main=source.requests.find(q=>q.priority===1),rescue=source.requests.find(q=>q.priority===2);
  const entry={definicionesProductos:definitions,telas,materialCatalog:catalog,config:c,
   orden:[{producto:main.key,cantidad:main.quantity}],productoRelleno:rescue?{producto:rescue.key}:null};
  const motor=nt.crearMotorNesting({engine:c.engine,iteracionesMax:c.iteracionesMax,
   configSvgNest:{spacing:c.spacing,rotations:c.rotations,populationSize:10,mutationRate:10,useHoles:c.engine==='deepnest',exploreConcave:false}});
  const prepare=nt.crearSuperMoldes;
  nt.crearSuperMoldes=function(p,canvas,settings){
   const start=performance.now();console.log('R15-QA preparando '+p.reduce((n,x)=>n+x.cantidad_total,0)+' moldes');
   const result=prepare(p,canvas,settings);
   console.log('R15-QA preparado '+Math.round(performance.now()-start)+' ms; grupos '+Object.keys(result.superMoldesMap).length);
   return result;
  };
  const nest=motor.nestear;
  motor.nestear=async function(p,canvas,options){
   const start=performance.now();console.log('R15-QA motor '+p.reduce((n,x)=>n+x.cantidad_total,0)+' contornos, '+p.reduce((n,x)=>n+(x.svgPath?.length||0),0)+' caracteres');
   const result=await nest(p,canvas,options);console.log('R15-QA motor fin '+Math.round(performance.now()-start)+' ms; completo '+result.fitsCompletely);
   return result;
  };
  const start=performance.now(),logs=[];
  const result=await nt.ejecutarPipeline(entry,motor,{onLog(message){logs.push(message);}});
  const model=DoliopNestingResults.build(result,{}),templates=[];
  for(const g of result.gruposPorTela)for(const t of g.plantillas){
   const svg=new XMLSerializer().serializeToString(t.escenario_3_svg);
   templates.push({fabric:g.fabric_id,units:t.unidades_por_plantilla,repeats:t.repeticiones,
    strategy:t.resultado.estrategia_acomodo,shared:t.resultado.metricas_r15?.longitud_compartida_mm||0,
    sharedFinal:t.resultado_relleno?.resultado_combinado?.metricas_r15?.longitud_compartida_mm||0,
    counts:DoliopNumericalAudit.measure(svg),svg});
  }
  return {ms:performance.now()-start,produced:model.produced,rescue:model.rescueUnits,netArea:model.netArea,
   efficiency:model.efficiency,piecesArea:model.piecesArea,templates,stats:motor.estadisticas(),logs};
 },source);
}
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await load(browser,false),s=await synthetic(page);await page.close();
  assert.ok(s.shared>400);assert.equal(s.measured.counts.sleeve,2);
  fs.writeFileSync(path.join(output,'sleeve.svg'),s.svg);
  console.log('Sleeve: '+JSON.stringify({strategy:s.strategy,shared:s.shared,area:s.measured}));
  if(!process.env.DOLIOP_R15_INPUT)return;
  const rows=JSON.parse(fs.readFileSync(process.env.DOLIOP_R15_INPUT,'utf8')).rows;
  const ids=(process.env.DOLIOP_R15_EXECUTIONS||'62,35').split(',').map(Number),results=[];
  for(const id of ids){
   const row=rows.find(r=>r.id===id);assert.ok(row?.registro_json?.requests?.length,'Falta la entrada '+id);
   const modes=process.env.DOLIOP_R15_BASELINE==='false'?[false]:[true,false];
   for(const before of modes){
    const page=await load(browser,before),result=await replay(page,row.registro_json);await page.close();
    assert.equal(result.produced,row.registro_json.requested);
    for(const q of row.registro_json.requests)for(const m of q.molds){
     const physical=result.templates.reduce((n,t)=>n+(t.counts.counts[String(m.key)]||0)*t.repeats,0);
     assert.equal(physical,(q.priority===1?result.produced:result.rescue)*m.quantity,'Cantidad física '+m.key);
    }
    const measuredArea=result.templates.reduce((n,t)=>n+(t.counts.primary+t.counts.rescue+t.counts.unknown)*t.repeats,0);
    const perimeter=result.templates.reduce((n,t)=>n+t.counts.perimeter_mm*t.repeats,0);
    result.areaAudit={exactSvg_m2:measuredArea,polygon_m2:result.piecesArea,difference_m2:Math.abs(measuredArea-result.piecesArea),
     tolerance_m2:perimeter*.15/1e6};
    assert.ok(result.templates.every(t=>t.counts.compound===0),'Todos los contornos se integraron');
    assert.ok(result.areaAudit.difference_m2<=result.areaAudit.tolerance_m2&&result.areaAudit.difference_m2/measuredArea<.001,
     'Área independiente dentro del error de aproximación geométrica de 0.15 mm y menor del 0.1%');
    result.templates.forEach((t,index)=>{
     fs.writeFileSync(path.join(output,`${id}-${before?'before':'after'}-${index}.svg`),t.svg);delete t.svg;
    });
    results.push({id,before,...result});fs.writeFileSync(path.join(output,'replay.json'),JSON.stringify(results,null,2));
    console.log(JSON.stringify({id,before,ms:result.ms,produced:result.produced,rescue:result.rescue,netArea:result.netArea,
     templates:result.templates.map(({units,repeats,shared,sharedFinal})=>({units,repeats,shared,sharedFinal}))}));
   }
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
