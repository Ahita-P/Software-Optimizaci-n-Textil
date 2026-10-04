/* Optimize P1 and P2 together; the finalized plan supplies every cutting view. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function piezas(molds,sets,fallbackRotations) {
    return molds.map(m=>({molde_id:m.id||m.molde_id,nombre:m.nombre||m.id,
      cantidad_total:sets*(m.qty_per_unit||1),qty_per_unit:m.qty_per_unit||1,
      svgPath:m.svgPath||null,poligono:m.poligono||null,color:m.color,
      rotaciones_permitidas:m.rotaciones_permitidas||fallbackRotations,permitir_espejo:!!m.permitir_espejo}));
  }
  async function ejecutarEtapaRelleno(params) {
    var templates=params.plantillas||[],molds=params.moldesRelleno||[],config=params.config||{},log=params.onLog||function(){};
    var id=params.productoRellenoId;
    if(!id || !molds.length || !templates.length)return {producto_relleno_id:null,total_unidades_colocadas:0,detalle_por_plantilla:[]};
    var fixed=config.buscarMaximoRelleno===false;
    if(fixed && (!Number.isSafeInteger(config.cantidadFijaRelleno)||config.cantidadFijaRelleno<1))throw new Error('La meta global de rescate debe ser un entero positivo.');
    var iterations=config.iteracionesMaxRelleno??config.iteracionesMax??3;
    var budget=config.maxSearchIterationsRelleno??15;
    var r15=!!config.r15_activo,r15Fill=r15&&!!config.r15_relleno_activo;
    var r15Config={min_edge_length_mm:config.r15_min_edge_length_mm??50,tolerance_angle_deg:config.r15_tolerance_angle_deg??1,
      activar_cascada:config.r15_activar_cascada!==false};
    var rotations=nt.calcularArrayRotaciones(config.rotacionesRelleno||4,[0,90,180,270]);
    var unitArea=nt.calcularAreaPorUnidad(molds);
    var detail=[],total=0;
    log('2DA ETAPA: mejorando el acomodo de P1 junto al rescate. Las vistas finales conservarán las mismas posiciones.');
    for(var template of templates) {
      var canvas=Object.assign({},params.canvas),strip=template.evaluacion_franja||{};
      if(strip.corte_30)canvas.alto=strip.punto_corte_mm;
      // The solver discards zero-area position regions at an exact strip boundary.
      // Relax its spacing guard only; accepted contours and their cut remain inside the retained strip.
      var searchCanvas=Object.assign({},canvas,{alto:Math.min(params.canvas.alto,canvas.alto+(config.spacing??2))});
      var available=Math.max(0,canvas.ancho*canvas.alto-template.resultado.area_piezas_mm2);
      var limit=Math.ceil(available/unitArea);
      if(fixed)limit=Math.min(limit,Math.floor(config.cantidadFijaRelleno/template.repeticiones));
      var primary=piezas(params.moldesAncla,template.unidades_por_plantilla,[0,180]);
      var prepared=r15?nt.crearSuperMoldes(primary,canvas,Object.assign({},r15Config,{prefijo_id:'SM_'+params.productoAnclaId+'_'})):{piezasParaMotor:primary,superMoldesMap:{}};
      var search=await nt.buscarCapacidadConfirmada({limite:limit,presupuesto:budget,inicio:fixed?limit:1,probar:async function(k,attempt) {
        log('Probando '+k+' sets de "'+id+'" en '+template.template_id+' · prueba '+attempt+'/'+budget);
        var fill=piezas(molds,k,rotations);
        var coupled=r15Fill?nt.crearSuperMoldes(fill,canvas,Object.assign({},r15Config,{prefijo_id:'SM_'+id+'_'})):{piezasParaMotor:fill,superMoldesMap:{}};
        var map=Object.assign({},prepared.superMoldesMap,coupled.superMoldesMap);
        var result=await params.motor.nestear(prepared.piezasParaMotor.concat(coupled.piezasParaMotor),searchCanvas,{
          iteracionesMax:iterations,rotations:config.rotacionesRelleno||4,spacing:config.spacing??2,
          ...(config.useHoles!==undefined?{useHoles:config.useHoles}:{}),...(config.exploreConcave!==undefined?{exploreConcave:config.exploreConcave}:{}),fidelity:'high'});
        if(result.fitsCompletely) {
          result=nt.aplicarDesempaquetadoR15(result,map,r15);result.superMoldesMap=map;
          try {
            if(strip.corte_30) {
              var box=nt.calcularBoundingBoxGlobalPiezas({canvas:searchCanvas,resultado:result});
              if(!box || box.maxY+(result.spacing_mm||0)>canvas.alto+.000001)throw new Error('El rescate invade la franja reservada para devolver al rollo.');
            }
            result.svg_element.setAttribute('height',canvas.alto+'mm');
            result.svg_element.setAttribute('viewBox','0 0 '+canvas.ancho+' '+canvas.alto);
            if(nt.validarPlano)nt.validarPlano(result,canvas);
          }
          catch(error){log('Candidato descartado por geometría: '+error.message);return {fitsCompletely:false};}
        }
        return result;
      }});
      var units=search.capacidad,produced=units*template.repeticiones;
      if(!Number.isSafeInteger(produced)||!Number.isSafeInteger(total+produced))throw new Error('El rescate excede el rango numérico seguro.');
      total+=produced;
      template.resultado_relleno={producto_id:id,unidades_colocadas_por_lienzo:units,total_unidades_producidas:produced,
        area_unitaria_m2:unitArea/1e6,area_por_lienzo_m2:units*unitArea/1e6,area_total_lote_m2:produced*unitArea/1e6,
        resultado_combinado:search.resultadoLayout,exploracion:{pruebas:search.pruebas,limite_estimado:limit,presupuesto_agotado:search.presupuesto_agotado}};
      detail.push({template_id:template.template_id,unidades_por_lienzo:units,total_producidas:produced,area_recuperada_m2:produced*unitArea/1e6});
      log('Rescate confirmado: '+units+' prendas por capa en '+search.pruebas+' pruebas. Un fallo de búsqueda no demuestra que sea imposible colocar más.');
    }
    return {producto_relleno_id:id,total_unidades_colocadas:total,detalle_por_plantilla:detail};
  }
  nt.orquestadorRelleno={ejecutarEtapaRelleno};nt.ejecutarEtapaRelleno=ejecutarEtapaRelleno;
  if(typeof module!=='undefined'&&module.exports)module.exports={ejecutarEtapaRelleno};
})(typeof globalThis!=='undefined'?globalThis:this);
