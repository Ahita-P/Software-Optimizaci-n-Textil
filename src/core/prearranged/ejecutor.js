/* Imported P1 is immutable. The solver is used only for an exact residual. */
(function(root){
 'use strict';
 const nt=root.NestingTextil=root.NestingTextil||{};
 async function execute(input,motor,callbacks={}){
  const source=input.prearranged,config=input.config||{},log=callbacks.onLog||function(){},free=!!source.analysisOnly;
  const geometry=nt.PrearrangedSvg.read(source.svg,{width:source.width,height:source.height,excluded:[]});
  if(!free&&geometry.overlap>.1)throw Error('El plano vinculado tiene piezas superpuestas. Corrige el SVG antes de preparar un corte.');
  const request=input.orden[0],plan=free?{layers:source.layers,residual:0,produced:0,requested:0,capacity:0}:nt.PrearrangedLayers.plan(request.cantidad,source.capacity,config.redondeo_lienzo);
  if(!Number.isSafeInteger(plan.layers)||plan.layers<0)throw Error('Introduce una cantidad de capas válida.');
  const dimensions=nt.PrearrangedFrame.dimensions(geometry,plan.layers,config),fabric='principal',canvas={ancho:dimensions.width,alto:dimensions.height,tipo:free?'fijo':(source.canvasType||'rollo')},templates=[];
  const svg=nt.PrearrangedFrame.usefulSvg(geometry);
  const layout={fitsCompletely:true,svg_element:svg,area_piezas_mm2:geometry.area,porcentaje_uso:geometry.area/(canvas.ancho*canvas.alto),
   spacing_mm:0,principal_fijo:true,importado:true,piezas_colocadas:geometry.pieces,total_piezas:geometry.pieces};
  log('Evaluando el plano SVG original: '+geometry.width+' × '+geometry.height+' mm. Sus posiciones se conservan.');
  if(plan.layers)templates.push({template_id:'SVG_'+source.id,tipo:'estándar',origen:'svg_importado',repeticiones:plan.layers,unidades_por_plantilla:plan.capacity,total_unidades_producidas:plan.layers*plan.capacity,resultado:layout});
  if(plan.residual){
   const definition=input.definicionesProductos?.[request.producto];
   if(!definition?.moldes?.length)throw Error('Esta talla necesita moldes registrados para generar el residual de '+plan.residual+' prendas. También puedes completar capas mediante redondeo.');
   if(definition.moldes.some(m=>(m.fabric_id||'principal')!=='principal'))throw Error('El residual necesita moldes de una misma tela. Revisa las asignaciones antes de usar un solo plano vinculado.');
   log('Calculando únicamente el residual de '+plan.residual+' prendas completas con los moldes de esta talla.');
   const pieces=definition.moldes.map(m=>({...m,molde_id:m.id,cantidad_total:plan.residual*m.qty_per_unit}));
   const prepared=config.r15_activo?nt.crearSuperMoldes(pieces,canvas,{min_edge_length_mm:config.r15_min_edge_length_mm,activar_cascada:config.r15_activar_cascada}):{piezasParaMotor:pieces,superMoldesMap:{}};
   const candidate=await nt.evaluarAcomodos({piezas:pieces,preparado:prepared,canvas,motor,config,compararCompletos:true,onLog:log,
    opcionesMotor:{iteracionesMax:config.iteracionesMax,orientacion_acomodo:config.orientacion_acomodo}});
   if(!candidate.layout?.fitsCompletely)throw Error('No se confirmó un residual completo dentro de las medidas del plano. Revisa los moldes y su escala, o utiliza otro plano vinculado.');
   nt.validarPlano(candidate.layout,canvas);
   const residual={template_id:'Residual_SVG_'+source.id,tipo:'residual',origen:'motor_residual',repeticiones:1,unidades_por_plantilla:plan.residual,total_unidades_producidas:plan.residual,resultado:candidate.layout};
   nt.verificarConteos([{fabric_id:fabric,plantillas:[residual]}],definition,plan.residual,false);templates.push(residual);
  }
  if(!templates.length)throw Error('El análisis necesita al menos una capa.');
  for(const t of templates){
   t.canvas=canvas;t.evaluacion_franja=nt.evaluarFranjaDevolucion({canvas,repeticiones:t.repeticiones,resultado:t.resultado},config);
   if(t.origen==='svg_importado'&&geometry.frame&&dimensions.cutHeight<canvas.alto)t.evaluacion_franja=nt.calcularDevolucionFranja(canvas.ancho,canvas.alto,dimensions.cutHeight,0,{capas:t.repeticiones,tipo:'rollo',solo_una_capa:config.franja_solo_una_capa===true});
   for(const view of [1,2,3])t['escenario_'+view+'_svg']=nt.construirSvgEscenario(t,view,null);
  }
  const group={fabric_id:fabric,canvas,plantillas:templates,piezas_no_colocadas:[]};
  const result=nt.construirResultadoFinal([group],{},[],input.materialCatalog,input.telas,{allowMissingMaterial:true});
  for(const r of result.material_report)nt.PrearrangedLayers.clearUnknown(r,input.materialCatalog?.[input.telas[r.fabric_id]?.material_id]);
  result.gruposPorTela=[group];result.completitud_productos=[{producto:request.producto,solicitado:plan.requested,completable:plan.produced}];
  result.completitud_rescate=[];result.analysis_only=free;result.source=source;result.capas_importadas=plan;
  log('Análisis completado: '+templates.length+' planos y '+result.total_lienzos_fisicos+' capas. '+(free?'Áreas del lienzo original evaluadas.':plan.produced+' prendas previstas; capacidad del SVG declarada por el usuario.'));
  return result;
 }
 nt.ejecutarPlanoPreacomodado=execute;
})(typeof globalThis==='undefined'?this:globalThis);
