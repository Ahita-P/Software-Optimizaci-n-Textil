/* Reposition P1 only within its retained cut; every rescue unit must be complete. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function piezas(molds,sets,fallbackRotations) {
    return molds.map(m=>({molde_id:m.id||m.molde_id,nombre:m.nombre||m.id,
      cantidad_total:sets*(m.qty_per_unit||1),qty_per_unit:m.qty_per_unit||1,
      svgPath:m.svgPath||null,poligono:m.poligono||null,color:m.color,
      rotaciones_permitidas:m.rotaciones_permitidas||fallbackRotations,permitir_espejo:!!m.permitir_espejo}));
  }
  function verificarConjuntos(layout,molds,sets){
    var counts=new Map();
    layout.svg_element.querySelectorAll('[data-molde], [data-piece-id]').forEach(p=>{
      if(p.style.display==='none'||p.classList.contains('hole'))return;
      var id=p.getAttribute('data-molde')||p.getAttribute('data-piece-id');counts.set(id,(counts.get(id)||0)+1);
    });
    if(molds.some(m=>(counts.get(String(m.id||m.molde_id))||0)!==sets*(m.qty_per_unit||1)))throw new Error('El candidato no contiene todos los moldes de las prendas de rescate.');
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
    var r15Config={priorizar_borde_largo:true,spacing_mm:config.spacing??params.motor.configuracion?.spacing??2,min_edge_length_mm:config.r15_min_edge_length_mm??50,tolerance_angle_deg:config.r15_tolerance_angle_deg??1,
      activar_cascada:config.r15_activar_cascada!==false};
    var rotations=nt.calcularArrayRotaciones(config.rotacionesRelleno||4,[0,90,180,270]);
    var unitArea=nt.calcularAreaPorUnidad(molds);
    var detail=[],total=0;
    var minimum=config.orientacion_acomodo && config.orientacion_acomodo!=='auto';
    log('2DA ETAPA: buscando prendas de rescate completas dentro de la tela retenida para P1.');
    for(var template of templates) {
      var canvas=Object.assign({},params.canvas),strip=template.evaluacion_franja||{};
      var locked=strip.corte_30 || (minimum&&canvas.tipo!=='fijo'&&(config.franja_solo_una_capa!==true||template.repeticiones===1));
      if(locked)canvas.alto=strip.punto_corte_mm||strip.largo_usado_mm;
      // The solver discards zero-area position regions at an exact strip boundary.
      // Relax its spacing guard only; accepted contours and their cut remain inside the retained strip.
      var searchCanvas=Object.assign({},canvas,{alto:Math.min(params.canvas.alto,canvas.alto+(config.spacing??2))});
      var available=Math.max(0,canvas.ancho*canvas.alto-template.resultado.area_piezas_mm2);
      var limit=Math.ceil(available/unitArea);
      if(fixed)limit=Math.min(limit,Math.floor(config.cantidadFijaRelleno/template.repeticiones));
      var primary=piezas(params.moldesAncla,template.unidades_por_plantilla,[0,180]);
      var pinned=(minimum||r15)&&nt.prepararAnclaFija?nt.prepararAnclaFija(template.resultado):null;
      if(r15&&!pinned)throw Error('No se puede conservar el orden de R15 para este rescate. Revisa el plano principal.');
      var prepared=pinned||(r15?nt.crearSuperMoldes(primary,canvas,Object.assign({},r15Config,{prefijo_id:'SM_'+params.productoAnclaId+'_'})):{piezasParaMotor:primary,superMoldesMap:{}});
      if(pinned)log('Rescate en '+template.template_id+': se conservan las posiciones verificadas de P1.');
      var attempts=new Map(),refiners=new Map();
      var search=await nt.buscarCapacidadConfirmada({limite:limit,presupuesto:budget,inicio:fixed?limit:1,probar:async function(k,attempt) {
        log('Probando '+k+' sets de "'+id+'" en '+template.template_id+' · prueba '+attempt+'/'+budget);
        var fill=piezas(molds,k,rotations);
        var coupled=r15Fill?nt.crearSuperMoldes(fill,canvas,Object.assign({},r15Config,{prefijo_id:'SM_'+id+'_'})):{piezasParaMotor:fill,superMoldesMap:{}};
        var retry=attempts.get(k)||0;
        if(retry&&r15Fill){
          coupled={piezasParaMotor:fill,superMoldesMap:{}};
          log('Rescate: se flexibilizan sus grupos R15 sin dividir prendas ni alterar P1 fija.');
        }
        var options={
          iteracionesMax:iterations,rotations:config.rotacionesRelleno||4,spacing:config.spacing??2,
          orientacion_acomodo:config.orientacion_acomodo,
          ...(config.useHoles!==undefined?{useHoles:config.useHoles}:{}),...(config.exploreConcave!==undefined?{exploreConcave:config.exploreConcave}:{}),fidelity:'high'};
        var map=Object.assign({},prepared.superMoldesMap,coupled.superMoldesMap);
        async function intentar(compact,phase) {
          var result=await params.motor.nestear(prepared.piezasParaMotor.concat(coupled.piezasParaMotor),searchCanvas,Object.assign({},options,{compactFixed:compact,searchPhase:phase}));
          if(!result.fitsCompletely)return result;
          result=nt.aplicarDesempaquetadoR15(result,map,r15);result.superMoldesMap=map;
          try {
            verificarConjuntos(result,molds,k);
            if(locked) {
              var box=nt.calcularBoundingBoxGlobalPiezas({canvas:searchCanvas,resultado:result});
              if(!box || box.maxY+(result.spacing_mm||0)>canvas.alto+.000001)throw new Error('El rescate excede el largo reservado para la prenda principal.');
            }
            result.svg_element.setAttribute('height',canvas.alto+'mm');
            result.svg_element.setAttribute('viewBox','0 0 '+canvas.ancho+' '+canvas.alto);
            if(nt.validarPlano)nt.validarPlano(result,canvas);
          }
          catch(error){if(error.name==='AbortError')throw error;log('Candidato descartado por geometría: '+error.message);return {fitsCompletely:false};}
          return result;
        }
        var compact=!!pinned&&attempts.has(k);
        attempts.set(k,(attempts.get(k)||0)+1);
        if(compact){
          log('Buscando una distribución más compacta del rescate sin desplazar P1.');
        }
        refiners.set(k,()=>intentar(compact,'refine'));
        return intentar(compact,'capacity');
      }});
      if(search.capacidad>0&&refiners.has(search.capacidad)){
        var refined=await refiners.get(search.capacidad)();
        if(refined.fitsCompletely)search.resultadoLayout=refined;
      }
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
  if(typeof module!=='undefined'&&module.exports)module.exports={ejecutarEtapaRelleno,verificarConjuntos};
})(typeof globalThis!=='undefined'?globalThis:this);
