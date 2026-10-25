/* Compare physically confirmed capacities; keep full layers and never invent a fit. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function roundedTarget(quantity,capacities) {
    if(!Number.isSafeInteger(quantity)||quantity<1 || !capacities.length || capacities.some(c=>!Number.isSafeInteger(c)||c<1))throw new Error('Cantidades inválidas para calcular el MCM.');
    var gcd=(a,b)=>{while(b){var t=b;b=a%b;a=t;}return a;},lcm=1n;
    for(var c of capacities){var n=BigInt(c);lcm=lcm/gcd(lcm,n)*n;}
    var target=(BigInt(quantity)+lcm-1n)/lcm*lcm;
    return target>BigInt(Number.MAX_SAFE_INTEGER)?null:{target:Number(target),mcm:Number(lcm)};
  }
  function elegirSincronizacion(quantity,pools) {
    if(!Number.isSafeInteger(quantity)||quantity<1 || !pools.length)throw new Error('Pedido inválido para sincronizar las telas.');
    function evaluate(choices) {
      var rounded=roundedTarget(quantity,choices.map(c=>c.capacidad));if(!rounded)return null;
      var cost=choices.reduce((n,c)=>{
        var layers=rounded.target/c.capacidad;
        return n+(layers===1?c.area_corte_mm2:(c.area_repetida_mm2??c.area_lienzo_mm2??c.area_corte_mm2))*layers;
      },0);
      return Object.assign(rounded,{cost,choices});
    }
    var baseline=evaluate(pools.map(p=>p[0])),best=baseline;
    function compare(index,choices) {
      if(index<pools.length){for(var option of pools[index])compare(index+1,choices.concat(option));return;}
      var candidate=evaluate(choices);if(!candidate)return;
      if(baseline && (candidate.target>baseline.target || candidate.cost>baseline.cost+.001))return;
      if(!best || candidate.cost<best.cost-.001 || (Math.abs(candidate.cost-best.cost)<.001 && candidate.target<best.target))best=candidate;
    }
    compare(0,[]);
    if(!best)throw new Error('La sincronización excede el rango numérico seguro.');
    return Object.assign(best,{baseline});
  }
  async function sincronizarCapacidades(params) {
    var groups=params.grupos,entry=params.entrada,request=params.pedido,config=entry.config||{},log=params.log;
    var reference=null;
    if(nt.EncajePlan?.enabled(config))try{
      reference=await sincronizarCapacidades({...params,entrada:{...entry,config:nt.EncajePlan.without(config)},log:()=>{}});
    }catch(error){if(error.name==='AbortError')throw error;}
    var pools=[],maxima=[],infoByFabric={};
    var budget=config.maxSearchIterations??10;
    if(!Number.isSafeInteger(budget)||budget<1)throw new Error('Presupuesto de búsqueda inválido.');
    for(var group of groups) {
      var molds=entry.definicionesProductos[request.producto].moldes.filter(m=>(m.fabric_id||'principal')===group.fabric_id);
      var info;
      try{info=await nt.buscarCapacidadMaxima({moldesProducto:molds,canvas:group.canvas,productoId:request.producto,fabricId:group.fabric_id,
        motor:params.motor,cache:params.cache,limitePedido:request.cantidad,config,onProgreso:log});
      }catch(error){if(error.name==='AbortError'||!reference)throw error;}
      if(!info?.resultadoLayout?.fitsCompletely || info.capacidad<1){
        info=reference?.infoByFabric[group.fabric_id];
        if(!info)throw new Error('No cabe un conjunto completo en la tela '+group.fabric_id+'.');
      }
      var layout=nt.aplicarDesempaquetadoR15(info.resultadoLayout,info.superMoldesMap,config.r15_activo);
      var candidates=new Set([info.capacidad,nt.calcularMCD(info.capacidad,request.cantidad)]);
      for(var n=1;n<budget && info.capacidad-n>0;n++)candidates.add(info.capacidad-n);
      var pool=reference?[reference.infoByFabric[group.fabric_id]]:[];
      for(var capacity of candidates) {
        var subset=nt.retenerUnidades(layout,molds,capacity);
        var strip=nt.evaluarFranjaDevolucion({canvas:group.canvas,resultado:subset},config);
        var cut=strip.corte_30?strip.punto_corte_mm:group.canvas.alto;
        // Include outer margins and full roll width in the comparison when provided by the UI.
        var fabric=entry.telas[group.fabric_id],grossHeight=cut+(fabric.margen_largo_mm||0),grossWidth=fabric.ancho_bruto_mm||group.canvas.ancho;
        pool.push({capacidad:capacity,resultadoLayout:subset,superMoldesMap:{},metricasR15:null,
          area_corte_mm2:grossHeight*grossWidth,area_lienzo_mm2:(group.canvas.alto+(fabric.margen_largo_mm||0))*grossWidth,
          area_repetida_mm2:((config.franja_solo_una_capa===true?group.canvas.alto:cut)+(fabric.margen_largo_mm||0))*grossWidth});
      }
      pools.push(pool);maxima.push(info.capacidad);
    }
    var selected=elegirSincronizacion(request.cantidad,pools),capacities=selected.choices.map(c=>c.capacidad),layers={};
    groups.forEach((g,i)=>{infoByFabric[g.fabric_id]=selected.choices[i];layers[g.fabric_id]=selected.target/capacities[i];});
    var meta={activo:true,mcm:selected.mcm,unidades_solicitadas:request.cantidad,unidades_sincronizadas:selected.target,
      demasia_unidades:selected.target-request.cantidad,capacidades:capacities,capacidades_maximas_confirmadas:maxima,
      capas_por_tela:layers,c1:capacities[0],c2:capacities[1]||null,capas_tela_1:layers[groups[0].fabric_id],capas_tela_2:layers[groups[1]?.fabric_id]||0,
      alternativas_comparadas:pools.reduce((n,p)=>n*p.length,1),produccion_con_capacidades_maximas:selected.baseline?.target??null,
      consumo_comparado_m2:selected.cost/1e6,consumo_base_m2:selected.baseline?selected.baseline.cost/1e6:null};
    log('Sincronización MCM: '+request.cantidad+' solicitadas → '+selected.target+' prendas completas; '+meta.demasia_unidades+' adicionales.');
    log('Capacidades elegidas: '+capacities.join(' / ')+'; máximas confirmadas: '+maxima.join(' / ')+'. Se comparó consumo antes del rescate.');
    return {infoByFabric,meta};
  }
  nt.sincronizarCapacidades=sincronizarCapacidades;
  if(typeof module!=='undefined'&&module.exports)module.exports={roundedTarget,elegirSincronizacion};
})(typeof globalThis!=='undefined'?globalThis:this);
