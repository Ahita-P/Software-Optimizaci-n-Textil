(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function actualizarSalidaGrupo(group,config) {
    group.plantillas.forEach(template=>{
      template.canvas=group.canvas;
      var combined=template.resultado_relleno?.resultado_combinado;
      if(combined) {
        var harmony=template.resultado.disposicion_armonica;
        var primaryIds=new Set(Array.from(template.resultado.svg_element.querySelectorAll('[data-molde], [data-piece-id]')).map(p=>p.getAttribute('data-molde')||p.getAttribute('data-piece-id')));
        var rescueIds=new Set(Array.from(combined.svg_element.querySelectorAll('[data-molde], [data-piece-id]')).filter(p=>p.style.display!=='none'&&!p.classList.contains('hole')).map(p=>p.getAttribute('data-molde')||p.getAttribute('data-piece-id')).filter(id=>!primaryIds.has(id)));
        // P1 inherits the optimized final positions, rather than showing an obsolete preliminary layout.
        template.resultado=nt.retenerUnidades(combined,Array.from(rescueIds,id=>({id:id})),0);
        if(harmony){
          template.resultado.disposicion_armonica=combined.disposicion_armonica=harmony;
          template.resultado.estrategia_acomodo=combined.estrategia_acomodo='r15-armonica';
        }
        combined.principal_fijo=true;
      }
      nt.actualizarCorteCompartido(template.resultado);if(combined)nt.actualizarCorteCompartido(combined);
      template.evaluacion_franja=nt.evaluarFranjaDevolucion({canvas:group.canvas,repeticiones:template.repeticiones,resultado:combined||template.resultado},config);
      template.evaluacion_franja_preliminar=template.evaluacion_franja_principal;
      template.evaluacion_franja_principal=template.evaluacion_franja;
      if(nt.validarPlano){nt.validarPlano(template.resultado,group.canvas);if(combined)nt.validarPlano(combined,group.canvas);}
      template.escenario_1_svg=nt.construirSvgEscenario(template,1,null);
      template.escenario_2_svg=nt.construirSvgEscenario(template,2,null);
      template.escenario_3_svg=nt.construirSvgEscenario(template,3,template.resultado_relleno);
    });
  }
  function verificarConteos(groups,definition,target,rescueOnly) {
    definition.moldes.forEach(m=>{
      var count=0;
      groups.filter(g=>(m.fabric_ids||[m.fabric_id||'principal']).includes(g.fabric_id)).forEach(g=>g.plantillas.forEach(t=>{
        var combined=t.resultado_relleno?.resultado_combinado;
        var svg=(rescueOnly?combined:combined||t.resultado)?.svg_element;
        if(!svg)return;
        svg.querySelectorAll('[data-molde], [data-piece-id]').forEach(p=>{
          if(p.style.display==='none'||p.classList.contains('hole'))return;
          if((p.getAttribute('data-molde')||p.getAttribute('data-piece-id'))===String(m.id||m.molde_id))count+=t.repeticiones;
        });
      }));
      var expected=target*(m.qty_per_unit||1);
      if(!Number.isSafeInteger(expected)||count!==expected)throw new Error('Las cantidades del molde '+(m.nombre||m.id)+' no forman el pedido completo.');
    });
  }
  nt.actualizarSalidaGrupo=actualizarSalidaGrupo;nt.verificarConteos=verificarConteos;
})(typeof globalThis!=='undefined'?globalThis:this);
