const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/spacing');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/@vite/client',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  for(const name of ['nesting-browser.js','nesting-orientation-browser.js'])
   await page.route('**/tests/'+name,r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.goto((process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1421')+'/tests/nesting-browser.html');
  const results=await page.evaluate(async()=>{
   const nt=NestingTextil,checks=[],samples=[];
   function check(ok,message){if(!ok)throw Error(message);checks.push(message);}
   function measure(layout,gap){
    const svg=layout.svg_element.cloneNode(true),boxes=[];document.body.append(svg);
    try{
     const inv=svg.getCTM().inverse();
     for(const p of svg.querySelectorAll('g path')){
      if(p.style.display==='none'||p.classList.contains('hole'))continue;
      const matrix=inv.multiply(p.getCTM()),b=p.getBBox();
      const points=[[b.x,b.y],[b.x+b.width,b.y],[b.x+b.width,b.y+b.height],[b.x,b.y+b.height]].map(([x,y])=>{
       let v=svg.createSVGPoint();v.x=x;v.y=y;return v.matrixTransform(matrix);
      });
      boxes.push({x1:Math.min(...points.map(p=>p.x)),x2:Math.max(...points.map(p=>p.x)),y1:Math.min(...points.map(p=>p.y)),y2:Math.max(...points.map(p=>p.y))});
     }
     let minimum=Infinity;
     for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j],dx=Math.max(0,a.x1-b.x2,b.x1-a.x2),dy=Math.max(0,a.y1-b.y2,b.y1-a.y2);
      minimum=Math.min(minimum,Math.hypot(dx,dy));
     }
     check(minimum>=gap-.01,'Distancia física mínima '+minimum.toFixed(3)+' mm ≥ '+gap+' mm');
     return minimum;
    }finally{svg.remove();}
   }
   function entry(gap,harmonic,rescue=false){
    const mold=(id,w,h)=>({id,svgPath:'M0 0H'+w+'V'+h+'H0Z',ancho_mm:w,alto_mm:h,qty_per_unit:1,fabric_id:'principal',rotaciones_permitidas:[0]});
    return {definicionesProductos:{main:{prioridad:1,moldes:[mold('panel',100,200),...(rescue?[mold('short-panel',40,60)]:[])]},...(rescue?{fill:{prioridad:2,moldes:[mold('hat-a',25,25),mold('hat-b',25,25)]}}:{})},
     orden:[{producto:'main',cantidad:rescue?2:20}],productoRelleno:rescue?{producto:'fill'}:null,telas:{principal:{ancho:500,alto:500,material_id:'fabric',tipo:'rollo'}},
     materialCatalog:{fabric:{nombre:'Tela de prueba',ancho_rollo:500,densidad_kg_m2:.2,precio_por_m2:10,longitud_maxima_rollo:100000}},
     config:{spacing:gap,r15_activo:harmonic,r15_relleno_activo:harmonic,r15_min_edge_length_mm:50,r15_activar_cascada:true,
      orientacion_acomodo:'top',franja_devolucion_min_pct:0,franja_solo_una_capa:false,redondeo_lienzo:false,rotations:1,rotacionesRelleno:1,
      iteracionesMax:1,iteracionesMaxRelleno:1,maxSearchIterations:6,maxSearchIterationsRelleno:4,buscarMaximoRelleno:false,cantidadFijaRelleno:2}};
   }
   for(const harmonic of [false,true])for(const gap of [0,2,20]){
    const input=entry(gap,harmonic);
    const result=await nt.ejecutarPipeline(input,nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:gap,populationSize:3}}),{onLog(){}});
    check(result.completitud_productos[0].completable===20,'Pedido completo, R15='+harmonic+', separación='+gap+' mm');
    const rows=result.gruposPorTela.flatMap(g=>g.plantillas);
    let physicalArea=0,min=Infinity;
    for(const t of rows){
     min=Math.min(min,measure(t.resultado,gap));
     check(Math.abs(t.resultado.area_piezas_mm2-t.unidades_por_plantilla*20000)<.01,'La separación no se contabiliza como área de las piezas');
     physicalArea+=t.resultado.area_piezas_mm2*t.repeticiones;
     if(gap>0)check(!(t.resultado.metricas_r15?.longitud_compartida_mm>0),'Sin ahorro de corte compartido cuando hay separación');
    }
    check(physicalArea===400000,'Área física del pedido conservada en todas sus capas');
    check(rows.some(t=>t.repeticiones>1),'Separación verificada en un plano con varias capas');
    samples.push({harmonic,gap,minimum:min,templates:rows.length,layers:rows.map(t=>t.repeticiones),consumptionMm:result.material_report[0].longitud_total_consumida_mm});
   }
   const reference=samples.find(s=>s.harmonic&&s.gap===0),wide=samples.find(s=>s.harmonic&&s.gap===20);
   check(wide.consumptionMm>reference.consumptionMm,'El consumo refleja el espacio adicional de una separación de 2 cm');
   const input=entry(20,true,true),withRescue=await nt.ejecutarPipeline(input,nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:20,populationSize:3}}),{onLog(){}});
   let rescueSeen=0;
   for(const t of withRescue.gruposPorTela.flatMap(g=>g.plantillas)){
    const combined=t.resultado_relleno?.resultado_combinado;if(!combined)continue;
    measure(combined,20);
    const paths=[...combined.svg_element.querySelectorAll('[data-molde],[data-piece-id]')].filter(p=>p.style.display!=='none');
    rescueSeen+=paths.filter(p=>(p.getAttribute('data-molde')||p.getAttribute('data-piece-id'))==='hat-a').length;
    check(paths.filter(p=>(p.getAttribute('data-molde')||p.getAttribute('data-piece-id'))==='hat-a').length===
      paths.filter(p=>(p.getAttribute('data-molde')||p.getAttribute('data-piece-id'))==='hat-b').length,'Rescate con juegos completos');
   }
   check(rescueSeen>0,'La prueba verifica prendas de rescate realmente colocadas');
   // Regression: disjoint but too-close contours must be rejected after unpacking.
   const svg=new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500"><g><path d="M0 0H100V100H0Z"/></g><g transform="translate(119 0)"><path d="M0 0H100V100H0Z"/></g></svg>','image/svg+xml').documentElement;
   let rejected=false;try{nt.validarPlano({fitsCompletely:true,svg_element:svg,spacing_mm:20},{ancho:500,alto:500});}catch(e){rejected=/separación mínima/.test(e.message);}
   check(rejected,'Verificación final rechaza 1,9 cm cuando se solicitan 2 cm');
   return {checks,samples};
  });
  assert.deepEqual(errors,[]);fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'spacing-browser.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results,null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
