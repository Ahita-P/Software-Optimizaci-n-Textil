const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const script of ['nesting-browser','nesting-orientation-browser'])await page.route('**/tests/'+script+'.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.goto((process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1421')+'/tests/nesting-browser.html');
  await page.addScriptTag({url:'/src/scripts/svg-reader-loader.js'});await page.evaluate(()=>DoliopSvgReader.ready());
  const results=await page.evaluate(async fixture=>{
   const nt=NestingTextil,checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);},near=(a,b)=>Math.abs(a-b)<.01;
   const svg=body=>'<svg xmlns="http://www.w3.org/2000/svg" width="1000mm" height="1000mm" viewBox="0 0 1000 1000">'+body+'</svg>';
   const read=(body,options)=>nt.PrearrangedSvg.read(svg(body),options);
   check(near(read('<rect width="100" height="200"/>').area,20000),'Rectangle uses its real area');
   check(near(read('<g transform="translate(50 60) scale(2)"><rect width="100" height="200"/></g>').area,80000),'Nested transforms preserve real dimensions');
   check(near(read('<circle cx="100" cy="100" r="50"/>').area,Math.PI*2500),'Circular contour uses exact curved area');
   check(near(read('<path d="M0 0 C0 100 100 100 100 0Z"/>').area,6000),'Bezier contour uses exact curved area');
   check(near(read('<path fill-rule="evenodd" d="M0 0H200V100H0Z M10 10H30V40H10Z"/>').area,19400),'Even-odd openings are deducted');
   check(near(read('<path d="M0 0H200V100H0Z M10 10H30V40H10Z"/>').area,20000),'Nonzero fill does not invent an opening');
   check(near(read('<path d="M0 0H100V100H0Z M50 0H150V100H50Z"/>').area,15000),'Intersecting subpaths use their filled union area');
   check(near(read('<path fill-rule="evenodd" d="M0 0H100V100H0Z M50 0H150V100H50Z"/>').area,10000),'Intersecting even-odd subpaths exclude shared fill');
   check(nt.PrearrangedSvg.inspect(svg('<rect width="100" height="100"/>')).physical,'Physical units are recognized without requiring a space after the number');
   check(near(read('<rect width="1000" height="1000"/><rect width="100" height="200"/>').area,20000),'Page frame is excluded from pieces');
   const overlap=read('<rect width="100" height="100"/><rect x="50" width="100" height="100"/>');
   check(near(overlap.area,15000)&&near(overlap.overlap,5000),'Overlaps are counted once and reported');
   check(near(read('<rect width="100" height="100"/><rect x="200" width="100" height="100"/>',{excluded:['1']}).area,10000),'Explicit contour exclusion is preserved');
   check(near(read('<defs><path id="p" d="M0 0H100V100H0Z"/></defs><use href="#p" x="30"/><use href="#p" x="200"/>').area,20000),'Local reusable contours retain their placements');
   check(near(read('<rect width="100" height="100"/><g display="none"><rect x="200" width="100" height="100"/></g>').area,10000),'Hidden geometry is ignored');
   check(near(nt.PrearrangedSvg.read('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm"><rect width="100" height="100"/></svg>').area,(100*25.4/96)**2),'SVG without viewBox respects physical unit conversion');
   for(const body of ['<image href="picture.png" width="100" height="100"/>','<rect x="990" width="100" height="100"/>','<use href="https://example.invalid/file.svg#p"/>']){
    let rejected=false;try{read(body);}catch{rejected=true;}check(rejected,'Unsupported raster, out-of-bounds or external reference is rejected');
   }
   const safe=read('<script>window.svgInjected=true</script><rect width="100" height="100" onclick="window.svgInjected=true"/>');
   check(!safe.svg.includes('script')&&!safe.svg.includes('onclick')&&!window.svgInjected,'Active SVG content cannot enter the preview');
   const geometry=read(Array.from({length:10},(_,i)=>'<rect x="'+(i%5)*150+'" y="'+Math.floor(i/5)*150+'" width="100" height="100"/>').join(''));
   const input=(quantity,rounded,free=false)=>({prearranged:{id:1,svg:geometry.svg,width:1000,height:1000,capacity:10,analysisOnly:free,layers:1},
    config:{spacing:2,rotations:1,iteracionesMax:1,orientacion_acomodo:'top',redondeo_lienzo:rounded,r15_activo:false,franja_devolucion_min_pct:0},
    orden:[{producto:'product',cantidad:quantity}],definicionesProductos:{product:{moldes:[{id:'m',nombre:'Panel',qty_per_unit:1,fabric_id:'principal',svgPath:'M0 0H100V100H0Z',rotaciones_permitidas:[0]}]}},
    telas:{principal:{ancho:1000,alto:1000,tipo:'rollo'}},materialCatalog:{}});
   for(const [quantity,round,free,produced,layers,count] of [[95,false,false,95,10,2],[95,true,false,100,10,1],[90,false,false,90,9,1],[5,false,false,5,1,1],[0,false,true,0,1,1]]){
    const motor=nt.crearMotorNesting({iteracionesMax:1}),r=await nt.ejecutarPlanoPreacomodado(input(quantity,round,free),motor),group=r.gruposPorTela[0];
    check(r.completitud_productos[0].completable===produced&&r.total_lienzos_fisicos===layers&&group.plantillas.length===count,'Quantity '+quantity+' / rounded '+round+' / free '+free);
    const imported=group.plantillas.find(t=>t.origen==='svg_importado');
    if(imported)check(imported.resultado.svg_element.outerHTML===new DOMParser().parseFromString(geometry.svg,'image/svg+xml').documentElement.outerHTML,'Imported layout is never moved or rotated');
    if(round||quantity===90||free)check(motor.estadisticas().invocaciones_reales===0,'Whole layers and free analysis never invoke the solver');
    const report=r.material_report[0];check(report.densidad_kg_m2===null&&report.precio_por_m2===null&&report.total_cortado.peso_kg===null,'Missing material does not fabricate kg or cost');
    check(group.plantillas.every(t=>!t.resultado_relleno),'Imported mode never adds rescue products');
    const model=DoliopNestingResults.build(r,{persistence:{source:{analysis_only:free}}});check(Number.isFinite(model.efficiency)&&model.efficiency>=0&&model.efficiency<=100,'Results use a valid geometric denominator');
   }
   const missing=input(95,false);missing.definicionesProductos.product.moldes=[];let rejected=false;
   try{await nt.ejecutarPlanoPreacomodado(missing,nt.crearMotorNesting({iteracionesMax:1}));}catch(e){rejected=e.message.includes('moldes');}check(rejected,'Missing catalog molds block only the residual, not rounded layers');
   const actual=nt.PrearrangedSvg.read(fixture),f=actual.frame;
   check(actual.pieces===32&&actual.items.filter(i=>i.included).length===32,'Real DoliOp export detects 32 pieces and excludes every auxiliary layer');
   check(actual.priorities[0].count===16&&actual.priorities[1].count===16,'Export preserves sixteen P1 pieces and sixteen P2 pieces');
   check(near(actual.area,2506894.54869809)&&actual.overlap<.01,'Original curved pieces measure 2.50689454869809 square meters without false overlaps');
   check(f&&near(f.x,20)&&near(f.y,20)&&near(f.width,1460)&&near(f.height,2500)&&near(f.cutHeight,2359.353),'Export restores useful dimensions, exterior margins and the original cut line');
   const reread=nt.PrearrangedSvg.read(actual.svg,{excluded:[]});check(near(reread.area,actual.area)&&near(reread.frame.cutHeight,f.cutHeight)&&reread.pieces===32,'Normalized export can be re-read without losing scale, margins or pieces');
   for(const layers of [1,2]){
    const request=input(0,false,true);request.prearranged={id:2,svg:actual.svg,width:actual.width,height:actual.height,analysisOnly:true,layers};request.telas.principal={ancho:f.width,alto:f.height,tipo:'fijo',margen_largo_mm:40};
    const motor=nt.crearMotorNesting({iteracionesMax:1}),r=await nt.ejecutarPlanoPreacomodado(request,motor),t=r.gruposPorTela[0].plantillas[0];
    const context={persistence:{canvases:{principal:{measurement:'gross',ancho:150,largo:254,lateral:2,superior:2,inferior:2,usarOrillos:true}}}};
    const model=DoliopNestingResults.build(r,context),expectedCut=layers===1?f.cutHeight:f.height;
    check(near(model.efficiency,actual.area/(f.width*expectedCut)*100),'Real export uses the correct net denominator for '+layers+' layers');
    check(t.escenario_3_svg.querySelectorAll('[data-priority="2"]').length===16&&t.escenario_1_svg.querySelectorAll('[data-priority="2"]').length===0,'Original priorities remain distinguishable in all result views');
    check(near(DoliopNestingResults.physicalFrame(model.entries[0]).width,1500)&&near(DoliopNestingResults.physicalFrame(model.entries[0]).height,2540),'Reimport preserves the original physical frame without adding margins twice');
    check(motor.estadisticas().invocaciones_reales===0,'Real exported layout is evaluated without invoking or moving it through the solver');
    const space=new XMLSerializer().serializeToString(DoliopNestingResults.physicalSvg(model.entries[0],2));
    check(nt.PrearrangedSvg.read(space).pieces===32,'DoliOp free-space view ignores its own presentation mask and remains importable');
   }
   const invalid=nt.PrearrangedSvg.read(fixture.replace('data-gross-cut-mm="2399.353"','data-gross-cut-mm="500"'));
   check(near(invalid.frame.cutHeight,invalid.frame.height)&&invalid.warnings.some(w=>w.includes('cruza piezas')),'A cut line that crosses pieces cannot fabricate returned fabric');
   return checks;
  },fs.readFileSync('tests/fixtures/doliop-export-margin-frame.svg','utf8'));
  assert.deepEqual(errors,[]);fs.mkdirSync('output/verification/prearranged',{recursive:true});fs.writeFileSync('output/verification/prearranged/browser.json',JSON.stringify({checks:results,errors},null,2));
  console.log(results.length+' comprobaciones de SVG preacomodado aprobadas.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
