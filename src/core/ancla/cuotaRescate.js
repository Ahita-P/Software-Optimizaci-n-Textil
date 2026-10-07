/* Keep at most standard + residual, and never multiply a global rescue request silently. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function distribuir(target,templates) {
    if(!Number.isSafeInteger(target)||target<0)throw new Error('Meta de rescate inválida.');
    if(templates.length>2||templates.filter(t=>t.tipo!=='residual').length>1||templates.filter(t=>t.tipo==='residual').length>1){
      var remaining=target,units=new Map();
      templates.slice().sort((a,b)=>b.repeticiones-a.repeticiones).forEach(t=>{
        var n=Math.min(t.resultado_relleno?.unidades_colocadas_por_lienzo||0,Math.floor(remaining/t.repeticiones));
        units.set(t,n);remaining-=n*t.repeticiones;
      });
      return {total:target-remaining,unidades:templates.map(t=>units.get(t)||0)};
    }
    var standard=templates.find(t=>t.tipo!=='residual'),residual=templates.find(t=>t.tipo==='residual');
    var sCap=standard?.resultado_relleno?.unidades_colocadas_por_lienzo||0,rCap=residual?.resultado_relleno?.unidades_colocadas_por_lienzo||0;
    var repeats=standard?.repeticiones||1;
    if(residual && residual.repeticiones!==1)throw new Error('El residual debe representar un corte único.');
    var a=Math.min(sCap,Math.floor(target/repeats)),b=Math.min(rCap,target-a*repeats);
    return {total:a*repeats+b,unidades:templates.map(t=>t===standard?a:b)};
  }
  function conciliarRescate(groups,definition,config,log) {
    if(!definition?.moldes?.length)return;
    var pools=nt.gruposRescate?nt.gruposRescate(definition):[...new Set(definition.moldes.map(m=>m.fabric_id||'principal'))].map(id=>({fabrics:[id]}));
    var active=pools.map(pool=>({fabrics:pool.fabrics,plantillas:groups.filter(g=>pool.fabrics.includes(g.fabric_id)).flatMap(g=>g.plantillas)}));
    var target=Math.min(...active.map(g=>g.plantillas.reduce((n,t)=>n+(t.resultado_relleno?.unidades_colocadas_por_lienzo||0)*t.repeticiones,0)));
    if(config.buscarMaximoRelleno===false)target=Math.min(target,config.cantidadFijaRelleno);
    if(!Number.isSafeInteger(target)||target<0)throw new Error('La cantidad global de rescate no es válida.');
    // Single-template groups have a divisibility constraint. Align once before refinement.
    var step=1;
    active.forEach(g=>{
      if(g.plantillas.length!==1 || !target)return;
      var repeats=g.plantillas[0].repeticiones,factor=step/nt.calcularMCD(step,repeats);
      if(factor>target/repeats){target=0;return;}
      step=factor*repeats;
    });
    target=Math.floor(target/step)*step;
    var previous;
    do {
      previous=target;
      active.forEach(g=>{target=Math.min(target,distribuir(target,g.plantillas).total);});
      target=Math.floor(target/step)*step;
    }while(previous!==target);
    active.forEach(pool=>{
      var molds=definition.moldes.filter(m=>JSON.stringify((m.fabric_ids||[m.fabric_id||'principal']).slice().sort())===JSON.stringify(pool.fabrics));
      var allocation=distribuir(target,pool.plantillas);
      pool.plantillas.forEach((t,i)=>{
        var r=t.resultado_relleno;if(!r)return;
        var units=allocation.unidades[i];
        if(units!==r.unidades_colocadas_por_lienzo)r.resultado_combinado=units ? nt.retenerUnidades(r.resultado_combinado,molds,units) : null;
        r.unidades_colocadas_por_lienzo=units;r.total_unidades_producidas=units*t.repeticiones;
        r.area_por_lienzo_m2=units*r.area_unitaria_m2;r.area_total_lote_m2=r.total_unidades_producidas*r.area_unitaria_m2;
      });
    });
    groups.forEach(g=>{
      if(g.resultado_relleno) {
        g.resultado_relleno.total_unidades_colocadas=g.plantillas.reduce((n,t)=>n+(t.resultado_relleno?.total_unidades_producidas||0),0);
        g.resultado_relleno.detalle_por_plantilla=g.plantillas.map(t=>({template_id:t.template_id,
          unidades_por_lienzo:t.resultado_relleno?.unidades_colocadas_por_lienzo||0,
          total_producidas:t.resultado_relleno?.total_unidades_producidas||0,
          area_recuperada_m2:t.resultado_relleno?.area_total_lote_m2||0}));
      }
    });
    if(config.buscarMaximoRelleno===false && target<config.cantidadFijaRelleno)log('Rescate: '+target+' de '+config.cantidadFijaRelleno+' prendas completas. La capacidad confirmada y las repeticiones no permiten completar la meta con dos plantillas por tela. No se fabrican extras.');
    if(active.some(g=>!g.plantillas.length))log('Rescate desactivado: uno de sus materiales no tiene retazos de un corte principal.');
    log('Rescate coordinado entre todos los lienzos compatibles: '+target+' prendas completas, sin paneles sueltos.');
    return {completas:target,meta:config.buscarMaximoRelleno===false?config.cantidadFijaRelleno:null,
      materiales_sin_retazos:active.filter(g=>!g.plantillas.length).flatMap(g=>g.fabrics)};
  }
  nt.conciliarRescate=conciliarRescate;
  if(typeof module!=='undefined'&&module.exports)module.exports={distribuir,conciliarRescate};
})(typeof globalThis!=='undefined'?globalThis:this);
