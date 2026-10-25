window.checkNestingOrientation=async function(check,nt) {
 const results=[],piece={molde_id:'direction',cantidad_total:3,svgPath:'M0 0H400V600H0Z',rotaciones_permitidas:[0]},roll={ancho:1500,alto:2500,tipo:'rollo'};
 const motor=nt.crearMotorNesting({iteracionesMax:1,configSvgNest:{spacing:2,populationSize:6}});
 for(const edge of ['auto','top','left','right']) {
  const start=performance.now(),layout=await motor.nestear([piece],roll,{orientacion_acomodo:edge});
  nt.validarPlano(layout,roll);
  const box=nt.calcularBoundingBoxGlobalPiezas({resultado:layout.svg_element?layout:null});
  check(layout.fitsCompletely&&layout.piezas_colocadas===3&&Math.abs(layout.area_piezas_mm2-720000)<.01,'Orientación '+edge+': tres piezas completas y área física conservada');
  check(layout.placements.every(p=>Math.abs(p.rotation_deg)<.001&&!p.mirrored),'Orientación '+edge+': no gira ni refleja moldes sin permiso');
  if(edge==='right')check(Math.abs(roll.ancho-box.maxX)<4,'Derecha concentra el acomodo hacia ese borde después de minimizar largo');
  results.push({edge,ms:performance.now()-start,box,cut:nt.calcularLargoMaximoUsado({canvas:roll,resultado:layout})});
 }
 check(Math.abs(results[1].cut-results[0].cut)<.001,'Automático y Superior minimizan el largo sin apilar innecesariamente la referencia geométrica');
 const before=motor.estadisticas(),cached=await motor.nestear([piece],roll,{orientacion_acomodo:'right'});
 check(motor.estadisticas().invocaciones_reales===before.invocaciones_reales&&cached.orientacion_acomodo==='right','La caché conserva la política elegida, sin repetir el cálculo');
 check(before.geometria.computed===2,'Las cuatro políticas reutilizan NFP: cambiar orientación no cambia contornos');
 const pinCanvas={ancho:1000,alto:1000,tipo:'rollo'},pinP1=await motor.nestear([{...piece,cantidad_total:1}],pinCanvas,{orientacion_acomodo:'top'});
 const pinned=nt.prepararAnclaFija(pinP1),pinPosition={...pinP1.placements[0]};
 const pinFinal=await motor.nestear(pinned.piezasParaMotor.concat([{molde_id:'pinned-rescue',cantidad_total:2,svgPath:'M0 0H80V80H0Z',rotaciones_permitidas:[0]}]),pinCanvas,{orientacion_acomodo:'top'});
 nt.validarPlano(pinFinal,pinCanvas);
 const still=pinFinal.placements.find(p=>p.piece_id==='direction');
 check(pinFinal.fitsCompletely&&Math.abs(still.x-pinPosition.x)<.001&&Math.abs(still.y-pinPosition.y)<.001&&still.rotation_deg===pinPosition.rotation_deg,'P2 ocupa huecos conservando exactamente las posiciones verificadas de P1');
 const compact=await motor.nestear(pinned.piezasParaMotor.concat([{molde_id:'pinned-rescue',cantidad_total:2,svgPath:'M0 0H80V80H0Z',rotaciones_permitidas:[0]}]),pinCanvas,{orientacion_acomodo:'top',compactFixed:true});
 nt.validarPlano(compact,pinCanvas);const compactP1=compact.placements.find(p=>p.piece_id==='direction');
 check(compact.fitsCompletely&&Math.abs(compactP1.x-pinPosition.x)<.001&&Math.abs(compactP1.y-pinPosition.y)<.001&&compactP1.rotation_deg===pinPosition.rotation_deg,'El desempate compacto de P2 conserva P1, sus giros y la geometría válida');
 for(const edge of ['top','bottom','left','right']) {
  const canvas={...roll,tipo:'fijo'},layout=await motor.nestear([{...piece,cantidad_total:1}],canvas,{orientacion_acomodo:edge});
  nt.validarPlano(layout,canvas);
  const box=nt.calcularBoundingBoxGlobalPiezas({resultado:layout});
  const gap={top:box.minY,bottom:canvas.alto-box.maxY,left:box.minX,right:canvas.ancho-box.maxX}[edge];
  check(gap<4,'Lienzo fijo '+edge+': pieza situada cerca del borde correcto');
  check(!nt.evaluarFranjaDevolucion({canvas,resultado:layout}).corte_devolucion,'Lienzo fijo '+edge+': no atribuye devolución al rollo');
 }
 const mold=(id,fabric,width,height)=>({id,nombre:id,fabric_id:fabric,qty_per_unit:1,svgPath:`M0 0H${width}V${height}H0Z`,rotaciones_permitidas:[0]});
 const input={definicionesProductos:{p1:{prioridad:1,moldes:[mold('front','principal',400,600),mold('back','secundaria',400,600)]},
  p2:{prioridad:2,moldes:[{...mold('rescue-a','principal',80,80),fabric_ids:['principal','secundaria']},{...mold('rescue-b','principal',80,80),fabric_ids:['principal','secundaria']}]}},
  orden:[{producto:'p1',cantidad:5}],telas:{principal:{ancho:1000,alto:1000,tipo:'rollo',material_id:'f'},secundaria:{ancho:1400,alto:1000,tipo:'rollo',material_id:'f'}},
  materialCatalog:{f:{nombre:'Fixture',densidad_kg_m2:.2,precio_por_m2:1}},productoRelleno:{producto:'p2'},
  config:{orientacion_acomodo:'top',spacing:2,iteracionesMax:1,maxSearchIterations:10,maxSearchIterationsRelleno:6,buscarMaximoRelleno:false,cantidadFijaRelleno:3,franja_devolucion_min_pct:0}};
 const run=i=>nt.ejecutarPipeline(i,nt.crearMotorNesting({iteracionesMax:1}),{onLog:()=>{}});
 const exact=await run(input);
 check(exact.completitud_productos[0].completable===5,'Orientación con dos destinos y sin redondeo completa cinco prendas exactas');
 check(exact.gruposPorTela.every(g=>g.plantillas.length<=2),'Mantiene únicamente estándar y residual por destino');
 check(exact.completitud_rescate[0].completable===3,'P2 conserva una meta global de tres prendas completas entre todos los destinos');
 for(const group of exact.gruposPorTela)for(const template of group.plantillas) {
  const combined=template.resultado_relleno?.resultado_combinado;
  const b=nt.calcularBoundingBoxGlobalPiezas({resultado:combined||template.resultado});
  const limit=template.evaluacion_franja_preliminar.largo_usado_mm;
  check(b.maxY+2<=limit+.001,'El rescate respeta el largo autorizado en todas las capas de '+group.fabric_id+'/'+template.tipo);
 }
 const rounded=await run({...input,productoRelleno:null,config:{...input.config,redondeo_lienzo:true,r15_activo:true,r15_min_edge_length_mm:50}});
 check(rounded.completitud_productos[0].completable>=5&&rounded.sincronizacion_mcm&&rounded.gruposPorTela.every(g=>g.plantillas.length===1),'Orientación conserva MCM, R15 y capas completas con dos materiales');
 const tall={...input,orden:[{producto:'p1',cantidad:1}],definicionesProductos:{p1:{prioridad:1,moldes:[mold('front','principal',400,600)]},p2:{prioridad:2,moldes:[mold('too-tall','principal',100,710)]}},config:{...input.config,franja_devolucion_min_pct:100,cantidadFijaRelleno:1}};
 const noExtension=await run(tall),template=noExtension.gruposPorTela[0].plantillas[0];
 check(noExtension.completitud_rescate[0].completable===0&&template.evaluacion_franja.largo_usado_mm<610,'Aunque el umbral sea 100%, P2 no puede extender el largo mínimo de P1');
 const repeated=await run({...tall,orden:[{producto:'p1',cantidad:5}],config:{...tall.config,cantidadFijaRelleno:2}}),standard=repeated.gruposPorTela[0].plantillas.find(t=>t.repeticiones>1);
 check(standard?.resultado_relleno?.unidades_colocadas_por_lienzo===0,'En varias capas P2 también conserva el largo autorizado de P1');
 const legacy=await run({...tall,orden:[{producto:'p1',cantidad:5}],config:{...tall.config,cantidadFijaRelleno:2,franja_solo_una_capa:true}}),old=legacy.gruposPorTela[0].plantillas.find(t=>t.repeticiones>1);
 check(old?.resultado_relleno?.unidades_colocadas_por_lienzo===1&&!old.evaluacion_franja.corte_devolucion,'La política histórica explícita conserva el largo completo en varias capas');
 window.orientationTestResults=results;
};
