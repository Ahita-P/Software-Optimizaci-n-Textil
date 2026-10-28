// Physical R15 checks in the real SVG DOM. No database or production records are written.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/r15-harmony/geometry');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/@vite/client',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.route('**/tests/nesting-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.route('**/tests/nesting-orientation-browser.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.goto((process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1422')+'/tests/nesting-browser.html');
  await page.waitForFunction(()=>window.NestingTextil?.nestOnce&&window.NestingTextil?.validadorColisiones);
  const result=await page.evaluate(async(fitEnabled)=>{
   const nt=NestingTextil,checks=[],piece=(id,d,qty=1,angles=[0,180])=>({molde_id:id,svgPath:d,cantidad_total:qty,rotaciones_permitidas:angles});
   const assert=(condition,message)=>{if(!condition)throw Error(message);checks.push(message);};
   const fitPack=NestingHarmonyFit.pack;
   NestingHarmonyFit.pack=async(...args)=>{
    const result=await fitPack(...args);
    if(result.state)for(const row of result.state.rows){
     const sequence=row.items.slice().sort((a,b)=>a.x-b.x),seen=new Set();let last;
     for(const p of sequence){if(p.type!==last){assert(!seen.has(p.type),'Fitting keeps each type in a contiguous row motif');seen.add(p.type);last=p.type;}}
     for(const type of seen){
      const run=sequence.filter(p=>p.type===type),keys=run.map(p=>p.option.key),period=keys[0]===keys[1]?1:2;
      assert(run.every(p=>Math.abs((p.y||0)-(run[0].y||0))<1e-7),'Fitting keeps one baseline for each repeated motif');
      assert(keys.every((key,i)=>key===keys[i%period]),'Fitting preserves uniform or alternating rotations');
     }
    }
    return result;
   };
   function spacing(layout){
    const svg=layout.svg_element.cloneNode(true);svg.style.cssText='position:fixed;left:-100000px;visibility:hidden';document.body.append(svg);
    try{
     const inverse=svg.getCTM().inverse(),scale=10000,polygons=[];
     for(const path of svg.querySelectorAll('g path')){
      if(path.style.display==='none'||path.classList.contains('hole'))continue;
      const matrix=inverse.multiply(path.getCTM()),polygon=SvgParser.polygonify(path).map(p=>({X:Math.round((matrix.a*p.x+matrix.c*p.y+matrix.e)*scale),Y:Math.round((matrix.b*p.x+matrix.d*p.y+matrix.f)*scale)}));
      if(!ClipperLib.Clipper.Orientation(polygon))polygon.reverse();
      const offset=new ClipperLib.ClipperOffset(2,.01*scale),expanded=[];
      offset.AddPath(polygon,ClipperLib.JoinType.jtRound,ClipperLib.EndType.etClosedPolygon);offset.Execute(expanded,(layout.spacing_mm/2-.01)*scale);polygons.push(expanded);
     }
     for(let i=0;i<polygons.length;i++)for(let j=i+1;j<polygons.length;j++){
      const clip=new ClipperLib.Clipper(),overlap=[];clip.AddPaths(polygons[i],ClipperLib.PolyType.ptSubject,true);clip.AddPaths(polygons[j],ClipperLib.PolyType.ptClip,true);
      clip.Execute(ClipperLib.ClipType.ctIntersection,overlap,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero);
      if(Math.abs(overlap.reduce((n,p)=>n+ClipperLib.Clipper.Area(p),0))/scale**2>.1)throw Error('The harmonic plan violates the configured contour spacing');
     }
    }finally{svg.remove();}
   }
   async function solve(pieces,canvas,extra={}){
    const r=await nt.nestOnce(pieces,canvas,{engine:'svgnest',disposicionArmonica:'armonica-2',r16_encaje_armonico:fitEnabled,spacing:2,populationSize:6,...extra});
    if(r.fitsCompletely)nt.validarPlano(r,canvas);return r;
   }
   const canvas={ancho:120,alto:120,tipo:'rollo'},triangle='M0 0H100L0 100Z';
   if(fitEnabled){
    const c={ancho:84.7,alto:64.7,tipo:'rollo'},p=piece('mixed','M0 0H50V30H0Z',3,[0,90]);
    const mixed=await solve([p],c),base=await solve([p],c,{r16_encaje_armonico:false});
    assert(mixed.fitsCompletely&&!base.fitsCompletely,'R16 can fit a complete mixed orientation that uniform or opposite motifs cannot');
    assert(new Set(mixed.placements.map(p=>p.rotation_deg)).size===2,'R16 chooses different legal quarter turns for individual instances');
    assert(mixed.placements.every(p=>[0,90].includes(p.rotation_deg)&&p.mirrored===false),'Mixed fitting invents neither a rotation nor a mirror');spacing(mixed);
    assert(!(await solve([piece('mixed-locked','M0 0H50V30H0Z',3,[0])],c)).fitsCompletely,'R16 cannot use a forbidden quarter turn');
   }
   const alternating=await solve([piece('triangle',triangle,2)],canvas);
   assert(alternating.fitsCompletely,'Legal alternating triangles fit a compact repeated row');
   assert(alternating.disposicion_armonica.orden_verificado===true,'The physical SVG records its verified harmonic structure');
   const legacy={...alternating,disposicion_armonica:{version:'armonica-2'},orientation_rank:[0,0,0,0,0,0]};
   const recomputed=await solve([piece('triangle',triangle,2)],canvas,{incumbent:legacy});
   assert(recomputed.disposicion_armonica.orden_verificado===true,'A legacy layout cannot skip structural validation via the incumbent');
   spacing(alternating);assert(true,'Alternating contours preserve the configured physical separation');
   assert(new Set(alternating.placements.map(p=>p.rotation_deg)).size===2,'The motif uses the two allowed opposite rotations');
   assert(!(await solve([piece('locked',triangle,2,[0])],canvas)).fitsCompletely,'A forbidden rotation cannot be invented to fit the row');
   const rectangle=piece('offset','M-50 -30H-10V-10H-50Z',6,[90]);
   const oriented=[];
   for(const tipo of ['rollo','fijo'])for(const edge of tipo==='fijo'?['auto','top','left','right','bottom']:['auto','top','left','right']){
    const c={ancho:130,alto:190,tipo},r=await solve([rectangle],c,{orientacion_acomodo:edge});
    assert(r.fitsCompletely&&r.placements.every(p=>p.rotation_deg===90),'Real bounds and locked rotation: '+tipo+' '+edge);
    spacing(r);
    const b=nt.calcularBoundingBoxGlobalPiezas({resultado:r,canvas:c});
    if(edge==='right')assert(Math.abs(b.maxX-(c.ancho-1.15))<.05,'Right preference aligns the physical row envelope');
    if(edge==='bottom')assert(Math.abs(b.maxY-(c.alto-1.15))<.05,'Bottom preference is preserved for fixed sheets');
    oriented.push({tipo,edge,box:b});
   }
   const holed=await solve([piece('hole','M0 0H100V100H0Z M40 40H60V60H40Z')],{ancho:130,alto:130,tipo:'rollo'});
   assert(holed.fitsCompletely&&Math.abs(holed.area_piezas_mm2-9600)<.1,'Internal openings are excluded from physical area');
   assert(holed.svg_element.querySelectorAll('.hole').length===1,'The output preserves the internal contour');
   const narrow=await solve([piece('narrow-c','M0 0H100V49H90V10H10V90H90V51H100V100H0Z')],{ancho:130,alto:130,tipo:'rollo'});
   assert(narrow.fitsCompletely,'A concave contour whose spacing envelope encloses a hole is kept complete');spacing(narrow);
   const pinnedHole=nt.prepararAnclaFija(holed),withHole=await nt.nestOnce(pinnedHole.piezasParaMotor.concat(piece('small','M0 0H10V10H0Z')),{ancho:130,alto:130,tipo:'rollo'},
    {engine:'deepnest',spacing:2,iteracionesMax:1,populationSize:3,useHoles:true});
   nt.validarPlano(withHole,{ancho:130,alto:130});
   assert(withHole.fitsCompletely&&Math.abs(withHole.area_piezas_mm2-9700)<.1,'Rescue preserves the harmonic primary opening and its physical area');
   let separatedError=false;
   try{await solve([piece('separate','M0 0H20V20H0Z M40 0H60V20H40Z')],{ancho:130,alto:130,tipo:'rollo'});}catch(e){separatedError=/contornos separados/.test(e.message);}
   assert(separatedError,'Separate physical solids cannot be silently dropped');
   const longPanels=[piece('left','M0 0H100V620Q50 700 0 620Q80 300 0 0Z',1,[0]),piece('right','M0 0H110Q30 300 110 600H0Z',1,[0])];
   const longCanvas={ancho:500,alto:1000,tipo:'rollo'},longPrepared=nt.crearSuperMoldes(longPanels,longCanvas,{priorizar_borde_largo:true,activar_cascada:false});
   const joined=await nt.evaluarAcomodos({piezas:longPanels,preparado:longPrepared,canvas:longCanvas,
    motor:nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:0}}),config:{spacing:0,r15_activo:true,r16_encaje_armonico:fitEnabled,orientacion_acomodo:'top'}});
   const joint=Object.values(joined.prepared.superMoldesMap)[0];
   assert(joined.layout.fitsCompletely&&Math.abs(joint.lineas_compartidas[0].longitud-600)<.001,'Unequal complementary panels join their long edges in real geometry');
   assert(joint.calidad.union.desfase_extremos<.001&&joint.calidad.union.desfase_superior<.001,'The long joint has aligned ends and upper bounds');
   const joinedView=nt.construirSvgEscenario({canvas:longCanvas,resultado:joined.layout,evaluacion_franja:{}},3,null);
   assert(joinedView.querySelectorAll('[data-cut-role="reference"][stroke-dasharray]').length===1,'The internal joint remains a dashed reference in the exported plan');
   const controller=new AbortController();let cancelled=false;
   try{await solve([rectangle],{ancho:130,alto:190,tipo:'rollo'},{signal:controller.signal,onProgreso(){controller.abort();}});}catch(e){cancelled=e.name==='AbortError';}
   assert(cancelled,'Cancellation stops harmonic row generation');
   assert((await solve([rectangle],{ancho:130,alto:190,tipo:'rollo'})).fitsCompletely,'Another execution works after cancellation');
   const curved=piece('curved','M0 40Q0 0 30 0Q60 0 60 40L60 80Q30 100 0 80Z',4,[0,180]);
   const c={ancho:280,alto:260,tipo:'rollo'},prepared=nt.crearSuperMoldes([curved],c,{min_edge_length_mm:500});
   const ordered=await nt.evaluarAcomodos({piezas:[curved],preparado:prepared,canvas:c,motor:nt.crearMotorNesting({iteracionesMax:1}),config:{r15_activo:true,r16_encaje_armonico:fitEnabled}});
   assert(ordered.layout.estrategia_acomodo==='r15-armonica'&&ordered.layout.disposicion_armonica.filas>0,'R15 orders all pieces even when no shared edge exists');
   const pinned=nt.prepararAnclaFija(ordered.layout);
   assert(pinned?.piezasParaMotor.length===4,'The harmonic primary plan can be pinned before rescue');
   let pinnedCalls=0;const pin=nt.prepararAnclaFija,pinSnapshots=[];
   const signature=p=>JSON.stringify(p.piezasParaMotor.map(m=>[m.molde_id,...['x','y','rotation'].map(k=>Math.round(m.fixedPosition[k]*10000)/10000)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
   nt.prepararAnclaFija=function(layout){pinnedCalls++;const p=pin(layout);if(p)pinSnapshots.push(signature(p));return p;};
   const entry={definicionesProductos:{main:{prioridad:1,moldes:[{id:'main_panel',svgPath:'M0 0H67V90H0Z',qty_per_unit:1,fabric_id:'principal',rotaciones_permitidas:[0,180]}]},
    rescue:{prioridad:2,moldes:[{id:'rescue_panel',svgPath:'M0 0H20V20H0Z',qty_per_unit:2,fabric_id:'principal',rotaciones_permitidas:[0,90,180,270]}]}},
    telas:{principal:{ancho:240,alto:220,tipo:'rollo',material_id:'test'}},materialCatalog:{test:{nombre:'Test material',densidad_kg_m2:.18,precio_por_m2:14}},orden:[{producto:'main',cantidad:17}],productoRelleno:{producto:'rescue'},
    config:{r15_activo:true,r16_encaje_armonico:fitEnabled,r15_min_edge_length_mm:50,r15_activar_cascada:true,r15_relleno_activo:true,orientacion_acomodo:'auto',
     spacing:2,rotations:2,rotacionesRelleno:4,iteracionesMax:1,iteracionesMaxRelleno:1,maxSearchIterations:5,maxSearchIterationsRelleno:5,
     franja_devolucion_min_pct:0,franja_solo_una_capa:false,buscarMaximoRelleno:false,cantidadFijaRelleno:3}};
   const pipeline=await nt.ejecutarPipeline(entry,nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:2,populationSize:3}}),{onLog(){}});
   nt.prepararAnclaFija=pin;
   const model=DoliopNestingResults.build(pipeline,{});
   assert(model.produced===17,'The harmonic pipeline preserves an exact order across layers and a residual');
   assert(model.entries.length===2&&model.entries.some(e=>e.repeats>1),'Repeated templates remain one plan with layers');
   assert(model.entries.some(e=>e.repeats>1&&e.cutHeight<e.height&&e.template.escenario_3_svg.querySelector('[data-layer="cut"]')),'Repeated harmonic plans preserve the optimized horizontal cut line');
   assert(model.entries.every(e=>nt.calcularLargoMaximoUsado({canvas:{ancho:e.width,alto:e.height},resultado:e.template.resultado_relleno?.resultado_combinado||e.template.resultado})<=e.cutHeight+.001),'All primary and rescue contours remain inside the retained cut');
   assert(pinnedCalls>=model.entries.length,'Automatic orientation pins P1 on every template before rescue ('+pinnedCalls+'/'+model.entries.length+')');
   assert(model.entries.every(e=>pinSnapshots.includes(signature(pin(e.template.resultado)))),'Rescue leaves every confirmed primary group at the same coordinates and rotation');
   assert(model.rescueUnits<=3,'A fixed rescue goal remains global over all layers');
   assert(model.entries.every(e=>e.template.resultado.disposicion_armonica?.version==='armonica-2'),'The harmonic strategy survives rescue and report preparation');
   return {checks,oriented,alternating:new XMLSerializer().serializeToString(alternating.svg_element),ordered:new XMLSerializer().serializeToString(ordered.layout.svg_element)};
  },process.env.DOLIOP_R16==='1');
  assert.equal(errors.length,0);fs.mkdirSync(output,{recursive:true});
  for(const name of ['alternating','ordered']){fs.writeFileSync(path.join(output,name+'.svg'),result[name]);delete result[name];}
  fs.writeFileSync(path.join(output,'geometry.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({checks:result.checks.length,errors}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
