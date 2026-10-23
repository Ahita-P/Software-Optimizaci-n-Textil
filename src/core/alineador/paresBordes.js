(function(root) {
  'use strict';
  // Compatibility depends on geometry and permitted rotations, not the copy number.
  function generate(pieces, config, geometry) {
    var minEdge=config.min_edge_length_mm, ratio=config.min_edge_ratio, tolerance=config.tolerance_angle_deg;
    var edges=new Map(), matches=new Map(), pairs=[],identities=new Map();
    var types=pieces.map(function(piece) {
      if (!edges.has(piece.svgPath)) edges.set(piece.svgPath,geometry.extract(piece.svgPath,minEdge));
      if(!identities.has(piece.svgPath))identities.set(piece.svgPath,identities.size);
      return {piece:piece,edges:edges.get(piece.svgPath),type:identities.get(piece.svgPath)};
    });
    function compatible(a,b) {
      var allowedA=a.piece.rotaciones_permitidas || [0,180],allowedB=b.piece.rotaciones_permitidas || [0,180];
      var rotations=[...new Set(allowedA.flatMap(ra=>allowedB.map(rb=>((rb-ra)%360+360)%360)))];
      var key=JSON.stringify([a.type,b.type,allowedA,allowedB]);
      if (matches.has(key)) return matches.get(key);
      var result=[];
      a.edges.forEach(function(ea) {
        b.edges.forEach(function(eb) {
          var min=Math.min(ea.longitud,eb.longitud), max=Math.max(ea.longitud,eb.longitud);
          if (max>0 && min/max<ratio) return;
          rotations.forEach(function(rotation) {
            if (!geometry.parallel(ea.angulo_deg,eb.angulo_deg+rotation,tolerance)) return;
            var normal=geometry.rotate(eb.normal.x,eb.normal.y,rotation);
            if (ea.normal.x*normal.x+ea.normal.y*normal.y>-.85) return;
            result.push({borde_a:ea,borde_b:eb,rotacion_b_deg:rotation,longitud_compartida:min,angulo_alineacion_deg:ea.angulo_deg});
          });
        });
      });
      matches.set(key,result); return result;
    }
    for (var a=0; a<types.length; a++) {
      for (var b=a+1; b<types.length; b++) {
        compatible(types[a],types[b]).forEach(function(pair) {
          pairs.push(Object.assign({indice_pieza_a:a,indice_pieza_b:b},pair));
        });
      }
    }
    // Stable insertion order preserves the previous greedy choice when savings tie.
    pairs.sort(function(a,b) { return b.longitud_compartida-a.longitud_compartida; });
    return pairs;
  }
  var nt=root.NestingTextil=root.NestingTextil || {};
  nt.generateBorderPairs=generate;
  if (typeof module!=='undefined' && module.exports) module.exports=generate;
})(typeof globalThis!=='undefined' ? globalThis : this);
