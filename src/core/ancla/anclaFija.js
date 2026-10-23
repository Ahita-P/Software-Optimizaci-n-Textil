/* Preserve verified P1 positions while probing complete P2 sets in their remaining spaces. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function prepararAnclaFija(layout) {
    if(!layout?.fitsCompletely||!layout.svg_element)return null;
    var svg=layout.svg_element.cloneNode(true),pieces=[],map=layout.superMoldesMap||{};
    for(var group of Array.from(svg.children).filter(g=>g.localName==='g')) {
      var shape=group.querySelector('[data-piece-id]');
      if(!shape||shape.localName!=='path')return null;
      var id=shape.getAttribute('data-piece-id'),sm=map[id];
      // A subset of an unpacked super-mold no longer has the original union contour.
      if(shape.style.display==='none'&&(!sm||group.querySelectorAll('[data-molde]').length!==sm.componentes.length))return null;
      var matrix=group.transform.baseVal.consolidate()?.matrix;
      if(!matrix||Math.abs(matrix.a*matrix.d-matrix.b*matrix.c-1)>1e-6)return null;
      var angle=Math.round(((Math.atan2(matrix.b,matrix.a)*180/Math.PI+360)%360)*1e8)/1e8;
      if(angle===360)angle=0;
      pieces.push({molde_id:id,cantidad_total:1,svgPath:group.getAttribute('data-harmonic-source')||shape.getAttribute('d'),rotaciones_permitidas:[angle],
        fixedPosition:{x:matrix.e,y:matrix.f,rotation:angle}});
    }
    return pieces.length?{piezasParaMotor:pieces,superMoldesMap:map}:null;
  }
  nt.prepararAnclaFija=prepararAnclaFija;
})(typeof globalThis!=='undefined'?globalThis:this);
