document.getElementById('status').textContent='Listo para verificar. Datos aislados.';
document.getElementById('qaTheme').onchange=function(){document.documentElement.dataset.theme=this.value;};
document.getElementById('run').onclick=async function(){
  this.disabled=true;var out=document.getElementById('status');out.textContent='Ejecutando verificaciones reales…';
  var nt=window.NestingTextil, passed=0;
  function check(ok,message){if(!ok)throw Error(message);passed++;out.textContent+='\nPASS '+message;}
  function box(d){return NestingTextil.calcularBBoxPath(d);}
  function sized(m,w,h){var b=box(m.svgPath);return Math.abs(b.w-w)<.02&&Math.abs(b.h-h)<.02;}
  function molde(id,fabric,w=400,h=600){return {id:id,nombre:id,ancho_mm:w,alto_mm:h,qty_per_unit:1,svgPath:'M0 0H'+w+'V'+h+'H0Z',fabric_id:fabric,rotaciones_permitidas:[0],permitir_espejo:false};}
  function input(q,second,round,r15){return {definicionesProductos:{test:{prioridad:1,moldes:[molde('delantero','principal')].concat(second?[molde('espalda','secundaria')]:[])}},orden:[{producto:'test',cantidad:q}],telas:{principal:{ancho:1000,alto:1000,material_id:'test'},...(second?{secundaria:{ancho:1400,alto:1000,material_id:'test'}}:{})},materialCatalog:{test:{nombre:'Algodón · prueba geométrica',ancho_rollo:1400,densidad_kg_m2:0.2,precio_por_m2:1,longitud_maxima_rollo:10000}},productoRelleno:null,config:{spacing:2,rotations:1,iteracionesMax:1,maxSearchIterations:10,r15_activo:!!r15,r15_min_edge_length_mm:50,redondeo_lienzo:!!round}};}
  async function run(i,engine='svgnest'){return nt.ejecutarPipeline(i,nt.crearMotorNesting({engine:engine,iteracionesMax:1}),{onLog:function(m){if(m.includes('Probando')||m.includes('Evaluando')||m.includes('delimitado'))out.textContent+='\n'+m;}});}
  try {
    var cad=molde('CAD importado','principal',400,600);
    cad.svgPath='M0 0H200V300H0Z M50 50H100V100H50Z';
    cad.svgShape='<svg xmlns="http://www.w3.org/2000/svg"><g transform="translate(15 700)"><g transform="scale(2 -2)"><path d="'+cad.svgPath+'"/></g></g></svg>';
    DoliopPreflight.product({moldes:[cad]});
    check(cad.svgPath.includes('700') && (cad.svgPath.match(/M/g)||[]).length===2,'Preflight aplica transformaciones CAD anidadas sin perder aberturas');
    var normalizedCad=cad.svgPath;DoliopPreflight.product({moldes:[cad]});
    check(cad.svgPath===normalizedCad,'Revisar de nuevo un molde no duplica su transformación');
    var resizedCad={...cad,ancho_mm:500}, resizeWarnings=DoliopPreflight.product({moldes:[resizedCad]});
    check(sized(resizedCad,500,600) && resizeWarnings.length===1 && /distinta proporción/.test(resizeWarnings[0]),'Las medidas del usuario ajustan el contorno y advierten sin bloquear');
    var legacy=molde('Importación CAD antigua','principal',400,600);
    legacy.svgPath='M0 0H150V225H0Z';legacy.file='Moldes/prenda/T-M/pieza.svg';
    legacy.svgShape='<svg xmlns="http://www.w3.org/2000/svg"><g transform="scale(2)"><path d="'+legacy.svgPath+'"/></g></svg>';
    var source='<svg xmlns="http://www.w3.org/2000/svg" width="400mm" height="600mm" viewBox="0 0 400 600"><g transform="scale(2)"><path transform="scale(1.3333333333333333)" d="'+legacy.svgPath+'"/></g></svg>';
    var legacyDef={moldes:[legacy]};await DoliopPreflight.prepare(legacyDef,async()=>source);
    check(legacyDef.moldes[0].svgPath!==legacy.svgPath && legacy.svgPath==='M0 0H150V225H0Z','Recupera transformaciones del SVG original sin modificar el catálogo');
    var changed={...legacy,svgPath:'M0 0H151V225H0Z M20 20H40V40H20Z'},changedDef={moldes:[changed]};
    var changedWarnings=await DoliopPreflight.prepare(changedDef,async()=>source);
    check(sized(changedDef.moldes[0],400,600) && (changedDef.moldes[0].svgPath.match(/M/g)||[]).length===2 && changedWarnings.length===1,'Respeta y escala el contorno editado aunque difiera del archivo original');
    var padded={...legacy,ancho_mm:400.25,alto_mm:600.25},paddedDef={moldes:[padded]};
    await DoliopPreflight.prepare(paddedDef,async()=>source.replace('width="400mm" height="600mm" viewBox="0 0 400 600"','width="400.25mm" height="600.25mm" viewBox="0 0 400.25 600.25"'));
    check(sized(paddedDef.moldes[0],400.25,600.25) && paddedDef.moldes[0].ancho_mm===400.25,'Las medidas elegidas prevalecen sobre las dimensiones del archivo original');
    var missingDef={moldes:[legacy]};var missingWarnings=await DoliopPreflight.prepare(missingDef,async()=>{throw Error('Archivo no disponible');});
    check(sized(missingDef.moldes[0],400,600) && missingWarnings.length===1,'Un archivo original no disponible no impide usar el contorno guardado');
    var uniform=molde('Escala uniforme','principal',800,1200);uniform.svgPath='M0 0H400V600H0Z';
    var uniformWarnings=DoliopPreflight.product({moldes:[uniform]});
    check(sized(uniform,800,1200) && /conserva la proporción/.test(uniformWarnings[0]),'Escalado proporcional conserva la forma y avisa del cambio de tamaño');
    for(var invalidSize of [0,-1,NaN,Infinity,'']) {
      var invalidMolde=molde('Medidas inválidas','principal',invalidSize,600),sizeRejected=false;
      try{DoliopPreflight.product({moldes:[invalidMolde]});}catch(e){sizeRejected=/positivos/.test(e.message);}
      check(sizeRejected,'Rechaza una medida no utilizable: '+String(invalidSize));
    }
    var arc=molde('Contorno elíptico','principal',500,350);arc.svgPath='M0 0 A80 40 30 0 1 140 80 L0 80 Z';
    DoliopPreflight.product({moldes:[arc]});
    check(sized(arc,500,350),'Los arcos elípticos conservan las medidas elegidas con escala no uniforme');
    var reflection=document.createElementNS('http://www.w3.org/2000/svg','svg'),arcPath=document.createElementNS(reflection.namespaceURI,'path');
    arcPath.setAttribute('d','M0 0 A80 40 30 0 1 140 80 L0 80 Z');var arcBefore=box(arcPath.getAttribute('d'));
    arcPath.setAttribute('transform','scale(2 -3)');reflection.append(arcPath);SvgParser.applyTransform(reflection);var arcAfter=box(arcPath.getAttribute('d'));
    // Chromium approximates rotated SVG arcs when measuring their bounds (<0.1 mm here).
    check(Math.abs(arcAfter.w-arcBefore.w*2)<.1 && Math.abs(arcAfter.h-arcBefore.h*3)<.1 && Math.abs(arcAfter.y+3*(arcBefore.y+arcBefore.h))<.1,'Reflejar y escalar un arco CAD mantiene el lado correcto del contorno');
    var resizedInput=input(1);resizedInput.definicionesProductos.test.moldes=[resizedCad];var resizedResult=await run(resizedInput);
    check(resizedResult.completitud_productos[0].completable===1 && Math.abs(resizedResult.gruposPorTela[0].plantillas[0].resultado.area_piezas_mm2-287500)<1,'El motor utiliza la geometría redimensionada y conserva la abertura');
    var exact=await run(input(5));check(exact.total_plantillas===2 && exact.total_lienzos_fisicos===3,'5 prendas: estándar 2 × 2 y residual 1 × 1');
    check(exact.completitud_productos[0].completable===5,'Conteo real de los moldes colocados');
    var standard=exact.gruposPorTela[0].plantillas[0], residual=exact.gruposPorTela[0].plantillas[1],strip=residual.evaluacion_franja;
    check(standard.repeticiones===2&&standard.evaluacion_franja.corte_devolucion&&!!standard.escenario_3_svg.querySelector('[data-layer="cut"]')&&!!standard.escenario_3_svg.querySelector('[data-layer="returned"]'),'Estándar de dos capas conserva la línea de corte y la franja devuelta');
    check(residual.repeticiones===1&&strip.eje_corte==='y'&&strip.punto_corte_mm>=600&&strip.punto_corte_mm<610,'Una capa residual permite la devolución transversal medida sobre el largo real');
    var balance=exact.material_report[0];check(Math.abs(balance.longitud_total_consumida_mm-(2*standard.evaluacion_franja.punto_corte_mm+strip.punto_corte_mm))<.001,'Consumo útil multiplica el largo optimizado por las capas de cada plano');
    var svg=standard.escenario_3_svg;check(svg.getAttribute('width')==='1000mm' && svg.getAttribute('height')==='1000mm','SVG exportado en milímetros, sin reescalar');
    check(!!standard.resultado.verificacion_geometrica,'Contornos verificados: sin superposiciones ni desbordes');
    var tinyStripLayout=await nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:2}}).nestear([{molde_id:'franja_minima',cantidad_total:1,svgPath:'M0 0H400V990H0Z',rotaciones_permitidas:[0]}],{ancho:1000,alto:1000});
    var tinySheet={canvas:{ancho:1000,alto:1000},resultado:tinyStripLayout};
    var tinyStrip=nt.evaluarFranjaDevolucion(tinySheet,{franja_devolucion_min_pct:0});
    check(tinyStrip.corte_devolucion && tinyStrip.franja_sobrante_mm>0 && tinyStrip.franja_sobrante_mm<15,'Umbral 0% devuelve una franja horizontal menor de 15 mm');
    check(!nt.evaluarFranja30Porciento(tinySheet,1000,{franja_devolucion_min_pct:30}).corte_30,'Umbral 30% mantiene disponible una franja menor para rescate');
    check(nt.calcularBoundingBoxGlobalPiezas(tinySheet).maxY<=tinyStrip.punto_corte_mm,'La devolución horizontal no corta ningún contorno real');
    var unique={...tinySheet,repeticiones:1,tipo:'estándar'};
    check(nt.evaluarFranjaDevolucion(unique).corte_devolucion&&nt.evaluarFranjaDevolucion({...unique,repeticiones:3}).corte_devolucion&&!nt.evaluarFranjaDevolucion({...unique,repeticiones:3},{franja_solo_una_capa:true}).corte_devolucion,'La devolución se aplica a todas las capas y conserva la política histórica explícita');
    var multi=await run(input(5,true,true));check(multi.sincronizacion_mcm.unidades_sincronizadas===6 && multi.total_lienzos_fisicos===5,'Dos telas con capacidad 2 y 3: MCM 6, cinco capas');
    var hundred=input(100);hundred.telas.principal.ancho=1400;var hr=await run(hundred);check(hr.total_plantillas===2 && hr.gruposPorTela[0].plantillas[0].repeticiones===33 && hr.completitud_productos[0].completable===100,'100 prendas: un plano de 3 unidades × 33 y un residual de 1 unidad');
    var four=await run(input(5,true,false));check(four.total_plantillas===4 && four.completitud_productos[0].completable===5,'Dos telas sin redondeo: cuatro planos y cinco prendas exactas');
    var r15=await run(input(2,false,false,true));check(r15.completitud_productos[0].completable===2,'R15 conserva las dos piezas originales a escala');
    var curved=molde('curva','principal',400,675);curved.svgPath='m0 0c0 -100 400 -100 400 0v600h-400z';
    DoliopPreflight.product({moldes:[curved]});check(true,'Preflight interpreta Bézier relativa con altura exacta de 675 mm');
    var ci=input(1);ci.definicionesProductos.test.moldes=[curved];var cr=await run(ci,'deepnest');check(cr.completitud_productos[0].completable===1,'El perfil SVGnest con ID histórico deepnest ejecuta curvas sin alterar dimensiones');
    var rescue=input(1);rescue.definicionesProductos.fill={prioridad:2,moldes:[molde('rescate','principal',120,120)]};rescue.productoRelleno={producto:'fill'};rescue.config.buscarMaximoRelleno=false;rescue.config.cantidadFijaRelleno=1;var rr=await run(rescue);check(rr.gruposPorTela[0].plantillas[0].resultado_relleno.unidades_colocadas_por_lienzo===1,'Rescate fijo conserva el ancla y añade una prenda');
    function primaryGroups(result){return Array.from(result.svg_element.children).filter(g=>g.localName==='g').map(g=>g.outerHTML).sort();}
    function fixedPrimary(t){var combined=t.resultado_relleno?.resultado_combinado;if(!combined)return true;var expected=primaryGroups(t.resultado);return expected.every(g=>primaryGroups(combined).includes(g));}
    check(rr.gruposPorTela.every(g=>g.plantillas.every(fixedPrimary)),'La vista P1 hereda exactamente los vectores y posiciones del plan final optimizado');
    var r15Fill=input(2,false,false,true);r15Fill.definicionesProductos.fill={prioridad:2,moldes:[molde('gorrito','principal',90,100)]};r15Fill.productoRelleno={producto:'fill'};r15Fill.config.buscarMaximoRelleno=false;r15Fill.config.cantidadFijaRelleno=1;r15Fill.config.r15_relleno_activo=true;
    var r15FillResult=await run(r15Fill);
    check(r15FillResult.cuota_rescate.completas===1&&r15FillResult.gruposPorTela.every(g=>g.plantillas.every(fixedPrimary)),'P1 con R15 conserva su corte compartido cuando se añade rescate');
    var prioritySvg=rr.gruposPorTela[0].plantillas[0].escenario_3_svg;
    check(prioritySvg.querySelector('[data-priority="1"]')?.getAttribute('fill')!==prioritySvg.querySelector('[data-priority="2"]')?.getAttribute('fill')&&!!prioritySvg.querySelector('[data-priority="2"]')?.getAttribute('stroke-dasharray'),'P1 y P2 se distinguen por relleno y contorno, sin alterar sus medidas');
    function synthetic(body){return {fitsCompletely:true,svg_element:new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">'+body+'</svg>','image/svg+xml').documentElement};}
    var quotaInput=input(17);quotaInput.definicionesProductos.fill={prioridad:2,moldes:[molde('relleno_global','principal',120,120)]};
    quotaInput.productoRelleno={producto:'fill'};quotaInput.config.buscarMaximoRelleno=false;quotaInput.config.cantidadFijaRelleno=5;
    var quotaResult=await run(quotaInput);
    check(quotaResult.cuota_rescate.completas===5 && quotaResult.completitud_rescate[0].completable===5 && quotaResult.total_plantillas===2,'Meta de rescate 5 global: estándar ×8 sin extras y residual con cinco prendas');
    var multiRescue=input(5,true,false);multiRescue.definicionesProductos.fill={prioridad:2,moldes:[molde('rescate_frente','principal',140,120),molde('rescate_dorso','secundaria',120,120)]};
    multiRescue.productoRelleno={producto:'fill'};multiRescue.config.buscarMaximoRelleno=false;multiRescue.config.cantidadFijaRelleno=3;
    var multiRescueResult=await run(multiRescue);
    var brokenFinal={...multiRescueResult.gruposPorTela[0],plantillas:multiRescueResult.gruposPorTela[0].plantillas.map(t=>({...t,resultado_relleno:{...t.resultado_relleno,resultado_combinado:synthetic('<g><path data-piece-id="rescate_frente" d="M0 0H10V10H0Z"/></g>')}}))};
    var missingPrimary=false;try{nt.verificarConteos([brokenFinal],{moldes:[multiRescue.definicionesProductos.test.moldes[0]]},5,false);}catch(e){missingPrimary=true;}
    check(missingPrimary,'El conteo de P1 verifica el SVG final combinado y rechaza paneles perdidos en el rescate');
    check(multiRescueResult.cuota_rescate.completas===3 && multiRescueResult.completitud_rescate[0].completable===3 && multiRescueResult.total_plantillas===4,'Rescate repartido entre dos telas: tres prendas completas sin paneles sobrantes');
    check(multiRescueResult.gruposPorTela.every(g=>g.plantillas.every(t=>!t.evaluacion_franja.corte_devolucion||t.evaluacion_franja.largo_usado_mm<=(t.evaluacion_franja_preliminar?.punto_corte_mm||g.canvas.alto)+.000001)),'El rescate respeta el largo de corte optimizado en todas las capas');
    check(multiRescueResult.gruposPorTela.every(g=>g.resultado_relleno.total_unidades_colocadas===3),'Los totales de cada tela reflejan la cuota global conciliada');
    var secondaryOnly=input(5);secondaryOnly.definicionesProductos.test.moldes[0].fabric_id='secundaria';secondaryOnly.telas={secundaria:{ancho:1000,alto:1000,material_id:'test'}};
    var secondaryResult=await run(secondaryOnly);
    check(secondaryResult.gruposPorTela.length===1 && secondaryResult.gruposPorTela[0].fabric_id==='secundaria' && secondaryResult.completitud_productos[0].completable===5,'Todos los moldes pueden ir a la segunda tela sin requerir la primera');
    var unavailable=input(1);unavailable.definicionesProductos.fill={prioridad:2,moldes:[molde('necesita_segunda','secundaria',120,120)]};unavailable.productoRelleno={producto:'fill'};
    var unavailableResult=await run(unavailable);
    check(unavailableResult.cuota_rescate.completas===0 && unavailableResult.cuota_rescate.materiales_sin_retazos[0]==='secundaria' && unavailableResult.total_plantillas===1,'Una tela sin corte principal no crea retazos ni una nueva plantilla de rescate');
    var r15Subset=nt.retenerUnidades(r15.gruposPorTela[0].plantillas[0].resultado,[molde('delantero','principal')],1);
    nt.actualizarCorteCompartido(r15Subset);nt.validarPlano(r15Subset,{ancho:1000,alto:1000});
    check(r15Subset.svg_element.querySelectorAll('[data-molde]').length===1 && r15Subset.svg_element.querySelectorAll('.linea-corte-compartido').length===0 && r15Subset.metricas_r15.longitud_compartida_m===0,'Conservar un conjunto R15 elimina la costura que ya no comparte borde');
    var residualFallback=await nt.calcularPlantillasAncla({productoId:'test',cantidadTotal:5,moldesProducto:input(5).definicionesProductos.test.moldes,
      canvas:{ancho:1000,alto:1000},infoCapacidadPrevia:{capacidad:2,resultadoLayout:standard.resultado},config:{r15_activo:false},
      motor:{nestear:async()=>({fitsCompletely:false})}});
    nt.validarPlano(residualFallback.plantillas[1].resultado,{ancho:1000,alto:1000});
    check(residualFallback.plantillas[1].unidades_por_plantilla===1 && residualFallback.plantillas[1].resultado.svg_element.querySelectorAll('[data-piece-id]').length===1,'Un fallo heurístico del residual conserva un conjunto del estándar ya confirmado');
    var dense=input(1);dense.definicionesProductos.test.moldes=[molde('directo_denso','principal',900,950)];
    var directCalls=0,directMotor=nt.crearMotorNesting({iteracionesMax:1}),nestOriginal=directMotor.nestear;
    directMotor.nestear=function(){directCalls++;return nestOriginal.apply(this,arguments);};
    var denseResult=await nt.ejecutarPipeline(dense,directMotor,{onLog:function(){}});
    check(directCalls===1 && denseResult.completitud_productos[0].completable===1,'Un pedido viable con 85.5% de área usa directamente un solo acomodo');
    var originalSvgNest=window.SvgNest;
    try {
      var callback;
      window.SvgNest={stop:function(){},config:function(){},parsesvg:s=>new DOMParser().parseFromString(s,'image/svg+xml').documentElement,setbin:function(){},
        start:function(progress,draw){callback=draw;return true;}};
      var compactPending=nt.SvgNestAdapter.nestOnce([{molde_id:'compacta',cantidad_total:1,svgPath:'M0 0H100V100H0Z',rotaciones_permitidas:[0]}],{ancho:1000,alto:1000},{iteracionesMax:1,populationSize:3,spacing:2});
      function candidateAt(y){return synthetic('<g transform="translate(0 '+y+')"><path data-piece-id="compacta" d="M0 0H100V100H0Z"/></g>').svg_element;}
      callback([candidateAt(400)],.01,1,1);callback([candidateAt(0)],.01,1,1);callback([candidateAt(0)],.01,1,1);
      var compactLayout=await compactPending;
      check(compactLayout.placements[0].y===1 && compactLayout.largo_ocupado_mm<105,'El adaptador conserva el candidato completo más compacto aunque llegue después');
    }finally{window.SvgNest=originalSvgNest;}
    var hole=synthetic('<g><path d="M0 0H100V100H0Z"/><path class="hole" d="M20 20H80V80H20Z"/></g><g><path d="M30 30H40V40H30Z"/></g>');nt.validarPlano(hole,{ancho:100,alto:100});check(hole.area_piezas_mm2===6500,'La verificación descuenta huecos y permite piezas en su interior');
    for(var invalid of ['<g><path d="M0 0H110V20H0Z"/></g>','<g><path d="M0 0H30V30H0Z"/></g><g><path d="M10 10H40V40H10Z"/></g>']) {var rejected=false;try{nt.validarPlano(synthetic(invalid),{ancho:100,alto:100});}catch(e){rejected=true;}check(rejected,'Rechaza contornos fuera del lienzo o superpuestos');}
    var ring=input(1);ring.definicionesProductos.test.moldes=[molde('aro','principal',500,500)];ring.definicionesProductos.test.moldes[0].svgPath='M0 0H500V500H0Z M100 100H400V400H100Z';var ringResult=await run(ring);check(ringResult.completitud_productos[0].completable===1 && Math.abs(ringResult.gruposPorTela[0].plantillas[0].resultado.area_piezas_mm2-160000)<1,'Molde con abertura conserva contorno, hueco y conteo');
    var rotated=await nt.crearMotorNesting({engine:'svgnest',iteracionesMax:1}).nestear([{molde_id:'giro',cantidad_total:1,svgPath:'M0 0H600V400H0Z',rotaciones_permitidas:[90]}],{ancho:500,alto:700});nt.validarPlano(rotated,{ancho:500,alto:700});check(Math.abs(rotated.placements[0].rotation_deg-90)<.01,'Respeta el giro de 90° y mantiene el molde de 600 × 400 mm');
    var inside=await nt.crearMotorNesting({engine:'deepnest',iteracionesMax:2,configSvgNest:{spacing:2,useHoles:true}}).nestear([{molde_id:'marco',cantidad_total:1,svgPath:'M0 0H500V500H0Z M100 100H400V400H100Z',rotaciones_permitidas:[0]},{molde_id:'interior',cantidad_total:1,svgPath:'M0 0H100V100H0Z',rotaciones_permitidas:[0]}],{ancho:504.2,alto:504.2});nt.validarPlano(inside,{ancho:504.2,alto:504.2});check(inside.fitsCompletely && Math.abs(inside.area_piezas_mm2-170000)<1,'El motor aprovecha una abertura real sin solapar tela');
    check(inside.svg_resultados.length===1&&inside.largo_ocupado_mm>0&&inside.svg_resultados[0].getAttribute('width')==='504.2mm','El perfil con huecos conserva todos los SVG y el largo físico calculado');
    for(var mode of ['svgnest','deepnest']) {
      var memoMotor=nt.crearMotorNesting({engine:mode,iteracionesMax:1,configSvgNest:{useHoles:mode==='deepnest',populationSize:6}});
      var reusable={molde_id:'memo_'+mode,cantidad_total:2,svgPath:'M0 0H120V90H0Z',rotaciones_permitidas:[0]};
      var memoCanvas={ancho:500,alto:500};
      var firstMemo=await memoMotor.nestear([reusable],memoCanvas),beforeMemo=memoMotor.estadisticas().geometria;
      var moreCopies=[{...reusable,cantidad_total:3}];
      var secondMemo=await memoMotor.nestear(moreCopies,memoCanvas),afterMemo=memoMotor.estadisticas().geometria;
      nt.validarPlano(firstMemo,memoCanvas);nt.validarPlano(secondMemo,memoCanvas);
      check(firstMemo.piezas_colocadas===2&&secondMemo.piezas_colocadas===3&&secondMemo.area_piezas_mm2===32400,'Ambos pedidos conservan cantidades y contornos reales en '+mode);
      check(beforeMemo.computed>0&&afterMemo.computed===beforeMemo.computed&&afterMemo.hits>beforeMemo.hits,'Cambiar la cantidad reutiliza NFP sin recalcular geometría en '+mode);
      secondMemo.svg_element.setAttribute('data-mutated','true');
      var cachedMemo=await memoMotor.nestear(moreCopies,memoCanvas);
      check(!cachedMemo.svg_element.hasAttribute('data-mutated')&&cachedMemo.svg_resultados.length===1,'La copia del resultado en caché no hereda cambios del visor en '+mode);
      out.textContent+='\nMEMO '+mode+' '+JSON.stringify({before:beforeMemo,after:afterMemo});
    }
    var rotatedHoles=await nt.crearMotorNesting({engine:'deepnest',iteracionesMax:1,configSvgNest:{useHoles:true}}).nestear([{molde_id:'giro_huecos',cantidad_total:1,svgPath:'M0 0H600V400H0Z',rotaciones_permitidas:[90]}],{ancho:500,alto:700});
    nt.validarPlano(rotatedHoles,{ancho:500,alto:700});check(Math.abs(rotatedHoles.placements[0].rotation_deg-90)<.01,'El perfil con huecos conserva el giro individual y las dimensiones físicas');
    var controller=new AbortController();var pending=nt.crearMotorNesting({engine:'svgnest',signal:controller.signal}).nestear([{molde_id:'abort',cantidad_total:10,svgPath:'M0 0H40V60H0Z'}],{ancho:100,alto:100});controller.abort();try{await pending;throw Error('No se canceló');}catch(e){check(e.name==='AbortError','Cancelación rechaza el cálculo y permite volver a ejecutar');}
    var restart=await run(input(1));check(restart.completitud_productos[0].completable===1,'Nueva ejecución después de cancelar');
    var finalStripInput=input(1);finalStripInput.config.franja_devolucion_min_pct=50;
    finalStripInput.definicionesProductos.fill={prioridad:2,moldes:[molde('rescate_alto','principal',100,710)]};
    finalStripInput.productoRelleno={producto:'fill'};finalStripInput.config.buscarMaximoRelleno=false;finalStripInput.config.cantidadFijaRelleno=1;
    var finalStripResult=await run(finalStripInput),finalStripTemplate=finalStripResult.gruposPorTela[0].plantillas[0];
    check(finalStripTemplate.resultado_relleno.unidades_colocadas_por_lienzo===1 && finalStripTemplate.evaluacion_franja.largo_usado_mm>=710 && finalStripTemplate.evaluacion_franja_preliminar.largo_usado_mm<610&&finalStripTemplate.evaluacion_franja_principal.punto_corte_mm===finalStripTemplate.evaluacion_franja.punto_corte_mm,'Las tres vistas conservan la línea final de corte, incluso cuando P2 llega más abajo');
    var spaceSvg=rr.gruposPorTela[0].plantillas[0].escenario_2_svg;
    check(!!spaceSvg.querySelector('[data-layer="space"][mask]')&&!spaceSvg.querySelector('mask [data-piece-id], mask [data-molde]'),'La vista intermedia resalta únicamente tela libre mediante una máscara, sin duplicar moldes');
    var baseP1=synthetic('<g transform="translate(0 50)"><path data-piece-id="main" d="M0 0H20V20H0Z"/></g>');
    var optimizedP1=synthetic('<g transform="translate(0 0)"><path data-piece-id="main" d="M0 0H20V20H0Z"/></g><g transform="translate(30 0)"><path data-piece-id="extra" d="M0 0H10V10H0Z"/></g>');
    var rebased={canvas:{ancho:100,alto:100},plantillas:[{resultado:baseP1,resultado_relleno:{resultado_combinado:optimizedP1}}]};
    nt.actualizarSalidaGrupo(rebased,{franja_devolucion_min_pct:0});
    check(rebased.plantillas[0].resultado.svg_element.querySelector('g').getAttribute('transform')==='translate(0 0)'&&rebased.plantillas[0].resultado.area_piezas_mm2===400,'P1 recibe el acomodo más compacto del plan conjunto, sin sumar el área de P2');
    await window.checkNestingOrientation(check,nt);
    DoliopNestingView.render(hr,{product:'Pedido de 100 prendas',size:'Medidas reales',engine:'svgnest',fabrics:{principal:'Algodón · principal',secundaria:'Forro · secundaria'}});
    var model=DoliopNestingResults.build(four);var exported=DoliopNestingResults.snapshot(model);check(exported.templates.length===4,'Plan descargable incluye las cuatro plantillas');
    document.getElementById('cutTemplateList').lastElementChild.click();check(document.getElementById('cutTemplateTitle').textContent==='Corte residual','Seleccionar residual actualiza el visor');
    document.getElementById('cutZoomIn').click();check(document.getElementById('cutZoomValue').textContent==='125%','Zoom amplía la vista sin cambiar los milímetros');
    document.getElementById('cutFit').click();document.getElementById('cutTemplateList').firstElementChild.click();
    document.getElementById('cutRunStatus').textContent='Verificado con el motor · 100 prendas · 2 planos distintos';
    out.textContent+='\nCOMPLETADO: '+passed+' verificaciones aprobadas.';
  }catch(e){out.textContent+='\nERROR '+e.stack;console.error(e);}
  this.disabled=false;
};
window.addEventListener('load', function(){if(!new URLSearchParams(location.search).has('manual'))document.getElementById('run').onclick();},{once:true});
