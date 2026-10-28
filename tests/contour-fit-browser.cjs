// Real SVG curves, isolated verifier precision and whole-order consumption.
// Optional saved records are read as fixtures; SQLite and inventory are never written.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/contour-fit');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const script of ['nesting-browser.js','nesting-orientation-browser.js'])
   await page.route('**/tests/'+script,r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.route('**/@vite/client',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.goto((process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1421')+'/tests/nesting-browser.html');
  await page.waitForFunction(()=>window.NestingTextil?.ejecutarPipeline);
  const records=process.env.DOLIOP_CONTOUR_RECORDS?JSON.parse(fs.readFileSync(process.env.DOLIOP_CONTOUR_RECORDS,'utf8')):[];
  const results=await page.evaluate(async ({records,spacings})=>{
   const nt=NestingTextil,checks=[],samples=[];
   function check(value,message){if(!value)throw Error(message);checks.push(message);}
   function denseCheck(layout,canvas){
    nt.validarPlano(layout,canvas);
    const svg=layout.svg_element.cloneNode(true);document.body.append(svg);
    try{
     const inverse=svg.getCTM().inverse(),polygons=[];
     for(const p of svg.querySelectorAll('g path')){
      if(p.style.display==='none'||p.classList.contains('hole'))continue;
      const matrix=inverse.multiply(p.getCTM()),fine=SvgParser.polygonify(p,.025).map(v=>({
       X:Math.round((matrix.a*v.x+matrix.c*v.y+matrix.e)*1000),
       Y:Math.round((matrix.b*v.x+matrix.d*v.y+matrix.f)*1000)}));
      if(!ClipperLib.Clipper.Orientation(fine))fine.reverse();
      // Independent, four-times finer sampling; the solver's declared result is insufficient.
      polygons.push(nt.validadorColisiones.prepararSeparacion([fine],layout.spacing_mm,ClipperLib));
     }
     for(let i=0;i<polygons.length;i++)for(let j=i+1;j<polygons.length;j++)
      check(!nt.validadorColisiones.invadenSeparacion(polygons[i],polygons[j],ClipperLib),'Dense physical clearance '+i+'/'+j);
    }finally{svg.remove();}
   }
   const curves=[
    'M0 0H100V60Q50 20 0 60Z',
    'M0 0H80V40C70 90 10 90 0 40Z',
    'M0 20Q40 -20 80 20V100Q40 60 0 100Z'];
   const canvas={ancho:400,alto:600,tipo:'rollo'};
   for(const gap of [1,10,20]){
    SvgParser.config({tolerance:2});
    const pieces=curves.map((d,i)=>({molde_id:String(i),svgPath:d,cantidad_total:3,rotaciones_permitidas:[0,180]}));
    const r=await nt.nestOnce(pieces,canvas,{engine:'svgnest',disposicionArmonica:'armonica-2',
     r16_encaje_armonico:true,spacing:gap,populationSize:6,iteracionesMax:1,orientacion_acomodo:'top'});
    check(r.fitsCompletely,'Complete curved layout with '+gap+' mm spacing');
    const probe=document.createElementNS('http://www.w3.org/2000/svg','path');probe.setAttribute('d',curves[2]);
    const coarse=SvgParser.polygonify(probe).length;
    denseCheck(r,canvas);
    check(SvgParser.polygonify(probe).length===coarse,'Validation leaves global parser settings unchanged');
    check(SvgParser.polygonify(probe,.1).length>coarse,'Explicit curve precision is independent of previous runs');
    check(r.placements.every(p=>[0,180].includes(p.rotation_deg)&&!p.mirrored),'Legal physical turns only');
   }
   const sample=records.slice().sort((a,b)=>a.id-b.id).at(-1);
   if(sample){
    const saved=sample.record,main=saved.requests.find(r=>r.priority===1)||saved.requests[0];
    // Reproduce the requested geometry at several spacings without a product-specific strategy.
    for(const spacing of spacings){
     const c=saved.canvases.principal,canvas={ancho:(c.ancho-2*c.lateral)*10,
      alto:(c.largo-c.superior-c.inferior)*10,tipo:c.tipo,material_id:'qa'};
     const config={...saved.config,spacing,r16_encaje_armonico:true};
     const input={definicionesProductos:{main:{prioridad:1,moldes:main.molds.map(m=>({id:m.key,svgPath:m.path,
      qty_per_unit:m.quantity,fabric_id:'principal',rotaciones_permitidas:[0,180]}))}},
      orden:[{producto:'main',cantidad:main.quantity}],productoRelleno:null,telas:{principal:canvas},
      materialCatalog:{qa:{nombre:'Tela de verificación',ancho_rollo:canvas.ancho,densidad_kg_m2:.18,
       precio_por_m2:14,longitud_maxima_rollo:1000000}},config};
     const logs=[],start=performance.now(),r=await nt.ejecutarPipeline(input,
      nt.crearMotorNesting({engine:saved.engine,iteracionesMax:config.iteracionesMax,configSvgNest:{spacing}}),
      {onLog:m=>logs.push(m)});
     check(r.completitud_productos[0].completable===main.quantity,'Stored request completed at '+spacing+' mm');
     const templates=r.gruposPorTela.flatMap(g=>g.plantillas);
     for(const t of templates)denseCheck(t.resultado,canvas);
     check(!logs.some(m=>/descartado por geometría.*separación/.test(m)),'Valid curved candidates survive final verification');
     samples.push({sourceId:sample.id,spacing,elapsedMs:performance.now()-start,
      consumptionMm:r.material_report[0].longitud_total_consumida_mm,
      templates:templates.map(t=>({units:t.unidades_por_plantilla,layers:t.repeticiones,
       cutMm:t.evaluacion_franja.punto_corte_mm,area:t.resultado.area_piezas_mm2,svg:t.resultado.svg_element.outerHTML}))});
    }
   }
   return {checks,samples};
  },{records,spacings:process.env.DOLIOP_CONTOUR_SPACING?.split(',').map(Number)||[1,10,20]});
  assert.deepEqual(errors,[]);fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'contour-fit.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify({checks:results.checks.length,samples:results.samples.map(s=>({...s,templates:s.templates.map(({svg,...t})=>t)}))},null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
