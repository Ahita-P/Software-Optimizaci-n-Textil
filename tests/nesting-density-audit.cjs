// Replays stored inputs without SQLite writes, inventory confirmation or production exports.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const input=process.env.DOLIOP_AUDIT_INPUT||'output/verification/numbers-audit/executions.json',output=path.dirname(path.resolve(input));
(async()=>{
 const rows=JSON.parse(fs.readFileSync(input,'utf8')).rows;
 const row=rows.find(r=>r.id===Number(process.env.DOLIOP_AUDIT_EXECUTION||rows[0].id));
 assert.ok(row?.registro_json?.requests?.length);const source=row.registro_json;
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const results=[];
  const cases=process.env.DOLIOP_AUDIT_CASES?JSON.parse(process.env.DOLIOP_AUDIT_CASES):[{name:'mismas-reglas',changes:{}},{name:'sin-corte-compartido',changes:{r15_activo:false}}];
  for(const scenario of cases){
   const page=await browser.newPage();page.on('console',m=>{if(m.text().startsWith('AUDIT '))console.log(m.text());});
   await page.route('**/tests/nesting-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
   await page.route('**/tests/nesting-orientation-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
   await page.goto('http://127.0.0.1:1421/tests/nesting-browser.html');
   await page.addScriptTag({path:path.resolve('src/core/prearranged/areaSvg.js')});
   await page.addScriptTag({path:path.resolve('tests/helpers/measure-layout.js')});
   const result=await page.evaluate(async({source,scenario})=>{
    const nt=window.NestingTextil,c={...source.config,...scenario.changes},definitions={},telas={},catalog={},saved=source.canvases;
    const fabrics=[...new Set(source.templates.map(t=>t.fabric))];
    for(const fabric of fabrics){
     const t=source.templates.find(t=>t.fabric===fabric),m=source.materials[fabric],material=String(m.key);
     telas[fabric]={ancho:t.width_mm,alto:t.height_mm,tipo:saved[fabric]?.tipo||'rollo',material_id:material,
      ancho_rollo_mm:t.gross_width_cm*10,margen_largo_mm:t.gross_cut_cm*10-t.cut_mm};
     catalog[material]={nombre:m.name,densidad_kg_m2:m.density,precio_por_m2:m.cost};
    }
    for(const q of source.requests){
     const base=nt.calcularArrayRotaciones(q.priority===1?c.rotations:c.rotacionesRelleno);
     definitions[q.key]={prioridad:q.priority,moldes:q.molds.map(m=>{
      const fabric=m.fabric||'principal',destinations=m.fabrics||[fabric];
      const rots=Object.fromEntries(destinations.map(f=>[f,DoliopPreflight.rotations(base,saved[f])]));
      return {id:m.key,nombre:m.name,svgPath:m.path,qty_per_unit:m.quantity,fabric_id:fabric,fabric_ids:destinations,
       ancho_mm:m.width_cm*10,alto_mm:m.height_cm*10,rotaciones_permitidas:rots[fabric],rotaciones_por_lienzo:rots,rotaciones_base:base};
     })};
     DoliopPreflight.product(definitions[q.key]);
    }
    const main=source.requests.find(q=>q.priority===1),rescue=source.requests.find(q=>q.priority===2);
    const entry={definicionesProductos:definitions,telas,materialCatalog:catalog,config:c,
     orden:[{producto:main.key,cantidad:main.quantity}],productoRelleno:rescue?{producto:rescue.key}:null};
    const motor=nt.crearMotorNesting({engine:c.engine,iteracionesMax:c.iteracionesMax,
     configSvgNest:{spacing:c.spacing,rotations:c.rotations,populationSize:10,mutationRate:10,useHoles:c.engine==='deepnest',exploreConcave:false}});
    if(scenario.baseline){
     nt.evaluarAcomodos=null;
     const nest=motor.nestear.bind(motor);
     motor.nestear=(pieces,canvas,options)=>nest(pieces,canvas,{...options,compactFixed:false});
    }
    const start=performance.now(),logs=[];
    const result=await nt.ejecutarPipeline(entry,motor,{onLog(message){logs.push(message);if(/Probando|Capacidad confirmada|Rescate confirmado/.test(message))console.log('AUDIT '+scenario.name+' '+message);}});
    const model=DoliopNestingResults.build(result,{});
    const templates=model.entries.map(e=>({fabric:e.fabric,units:e.units,repeats:e.repeats,rescue:e.rescue,netArea:e.netArea,primaryArea:e.primaryArea,rescueArea:e.rescueArea,efficiency:e.efficiency,
     svg:new XMLSerializer().serializeToString(e.template.escenario_3_svg),measured:DoliopNumericalAudit.measure(new XMLSerializer().serializeToString(e.template.escenario_3_svg))}));
    return {name:scenario.name,execution:source.uid,config:c,ms:performance.now()-start,requested:model.requested,produced:model.produced,rescue:model.rescueUnits,efficiency:model.efficiency,netArea:model.netArea,piecesArea:model.piecesArea,templates,reports:result.material_report,logs};
   },{source,scenario});
   assert.equal(result.requested,source.requested);assert.equal(result.produced,source.produced);
   for(const t of result.templates){
    assert.ok(Math.abs((t.measured.primary+t.measured.rescue+t.measured.unknown)-(t.primaryArea+t.rescueArea))<.001);
    fs.writeFileSync(path.join(output,`${scenario.name}-${result.templates.indexOf(t)}.svg`),t.svg);
   }
   for(const q of source.requests)for(const m of q.molds){
    const actual=result.templates.reduce((n,t)=>n+(t.measured.counts[String(m.key)]||0)*t.repeats,0);
    assert.equal(actual,(q.priority===1?result.produced:result.rescue)*m.quantity,`Cantidad física del molde ${m.key}`);
   }
   results.push(result);fs.writeFileSync(path.join(output,'density-results.json'),JSON.stringify({source:row.id,results},null,2));
   console.log(JSON.stringify({name:result.name,ms:result.ms,produced:result.produced,rescue:result.rescue,efficiency:result.efficiency,netArea:result.netArea,templates:result.templates.map(({units,repeats,rescue,efficiency})=>({units,repeats,rescue,efficiency}))}));
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
