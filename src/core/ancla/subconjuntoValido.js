/* Removing complete sets preserves the positions and safety of a confirmed layout. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function visiblePieces(svg) {
    return Array.from(svg.querySelectorAll('[data-molde], [data-piece-id]')).filter(p=>p.style.display!=='none'&&!p.classList.contains('hole'));
  }
  function retenerUnidades(layout,molds,units) {
    if(!layout?.fitsCompletely || !layout.svg_element || !Number.isSafeInteger(units)||units<0)throw new Error('No hay un acomodo confirmado para conservar conjuntos.');
    var svg=layout.svg_element.cloneNode(true),quotas=new Map(),counts=new Map(),removed=new Set();
    molds.forEach(m=>{var n=units*(m.qty_per_unit||1);if(!Number.isSafeInteger(n))throw new Error('Cantidad de piezas fuera del rango seguro.');quotas.set(String(m.id||m.molde_id),n);});
    visiblePieces(svg).forEach(p=>{
      var id=p.getAttribute('data-molde')||p.getAttribute('data-piece-id');
      if(!quotas.has(id))return;
      var count=counts.get(id)||0;
      if(count<quotas.get(id))counts.set(id,count+1);
      else {
        removed.add(p.getAttribute('data-r15-instance'));
        if(p.hasAttribute('data-supermolde'))p.remove();
        else {var owner=p;while(owner.parentElement!==svg)owner=owner.parentElement;owner.remove();}
      }
    });
    quotas.forEach((n,id)=>{if((counts.get(id)||0)!==n)throw new Error('Faltan paneles para conservar una prenda completa.');});
    Array.from(svg.children||[]).filter(g=>g.localName==='g'&&!visiblePieces(g).length).forEach(g=>g.remove());
    svg.querySelectorAll('.linea-corte-compartido').forEach(line=>{
      var members=JSON.parse(line.getAttribute('data-r15-components')||'[]');
      if(!members.length || members.some(id=>removed.has(id)))line.remove();
    });
    var copy=Object.assign({},layout,{svg_element:svg,svg_resultados:[svg],colocaciones:[svg],placements:[],
      piezas_colocadas:visiblePieces(svg).length,total_piezas:visiblePieces(svg).length,no_colocadas:0,unplaced:[]});
    return copy;
  }
  function actualizarCorteCompartido(layout) {
    if(!layout?.svg_element)return;
    var svg=layout.svg_element,lines=[],owners=new Set();
    svg.querySelectorAll('.linea-corte-compartido').forEach(line=>{
      var g=line.parentElement,matrix=g.transform.baseVal.consolidate()?.matrix;
      if(!matrix)return;
      var transform=(x,y)=>({x:matrix.a*x+matrix.c*y+matrix.e,y:matrix.b*x+matrix.d*y+matrix.f});
      var a=transform(Number(line.getAttribute('x1')),Number(line.getAttribute('y1'))),b=transform(Number(line.getAttribute('x2')),Number(line.getAttribute('y2')));
      lines.push({x1:a.x,y1:a.y,x2:b.x,y2:b.y,longitud:Math.hypot(b.x-a.x,b.y-a.y),referencia:line.getAttribute('data-r15-reference')==='true'});owners.add(g);
    });
    if(layout.metricas_r15 || lines.length)layout.metricas_r15=nt.calcularMetricasCorteCompartido({lineas_compartidas_absolutas:lines,
      super_moldes_creados:owners.size,moldes_juntados:Array.from(owners).reduce((n,g)=>n+g.querySelectorAll('[data-molde]').length,0)});
  }
  nt.retenerUnidades=retenerUnidades;nt.actualizarCorteCompartido=actualizarCorteCompartido;
  if(typeof module!=='undefined'&&module.exports)module.exports={retenerUnidades,actualizarCorteCompartido};
})(typeof globalThis!=='undefined'?globalThis:this);
