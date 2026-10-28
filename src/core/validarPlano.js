/* Validate the final, unpacked contours; the solver's fitness alone is insufficient. */
(function(root){
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  nt.validarPlano=function(result,canvas){
    if(!result || !result.fitsCompletely || !result.svg_element) throw new Error('Falta un plano completo para verificar.');
    var svg=result.svg_element.cloneNode(true), contours=[], scale=1000, tolerance=.15;
    svg.style.cssText='position:fixed;left:-100000px;visibility:hidden';document.body.append(svg);
    try {
      var inv=svg.getCTM().inverse();
      svg.querySelectorAll('g path, g polygon, g rect').forEach(function(shape){
        if(shape.style.display==='none')return;
        var matrix=inv.multiply(shape.getCTM());
        var polygon=root.SvgParser.polygonify(shape,.1);
        if(!polygon || polygon.length<3)throw new Error('Hay un contorno de molde inválido.');
        var transformed=polygon.map(function(p){var pt=svg.createSVGPoint();pt.x=p.x;pt.y=p.y;pt=pt.matrixTransform(matrix);
          if(pt.x < -tolerance || pt.y < -tolerance || pt.x > canvas.ancho+tolerance || pt.y > canvas.alto+tolerance)throw new Error('Un molde excede el área útil del lienzo. Revisa los márgenes y R15.');
          return {X:Math.round(pt.x*scale),Y:Math.round(pt.y*scale)};
        });
        var owner=shape.parentElement;
        while(owner.parentElement!==svg)owner=owner.parentElement;
        contours.push({path:transformed,hole:shape.classList.contains('hole'),owner:owner});
      });
      // Remove each mold's internal openings before measuring or checking overlaps.
      var polygons=contours.filter(function(c){return !c.hole;}).map(function(c){
        var holes=contours.filter(function(h){return h.hole && h.owner===c.owner;});
        if(!holes.length)return [c.path];
        var clipper=new root.ClipperLib.Clipper(), solid=[];
        clipper.AddPath(c.path,root.ClipperLib.PolyType.ptSubject,true);
        holes.forEach(function(h){clipper.AddPath(h.path,root.ClipperLib.PolyType.ptClip,true);});
        clipper.Execute(root.ClipperLib.ClipType.ctDifference,solid,root.ClipperLib.PolyFillType.pftNonZero,root.ClipperLib.PolyFillType.pftEvenOdd);
        return solid;
      });
      function areaOf(paths){return Math.abs(paths.reduce(function(sum,p){return sum+root.ClipperLib.Clipper.Area(p);},0))/(scale*scale);}
      var spacing=result.spacing_mm??0,checker=nt.validadorColisiones;
      if(!Number.isFinite(spacing)||spacing<0)throw Error('El plano contiene una separación inválida.');
      var clearance=spacing>0?polygons.map(p=>checker.prepararSeparacion(p,spacing,root.ClipperLib)):null;
      for(var i=0;i<polygons.length;i++)for(var j=i+1;j<polygons.length;j++){
        var clipper=new root.ClipperLib.Clipper(), intersection=[];
        clipper.AddPaths(polygons[i],root.ClipperLib.PolyType.ptSubject,true);
        clipper.AddPaths(polygons[j],root.ClipperLib.PolyType.ptClip,true);
        clipper.Execute(root.ClipperLib.ClipType.ctIntersection,intersection,root.ClipperLib.PolyFillType.pftNonZero,root.ClipperLib.PolyFillType.pftNonZero);
        var area=areaOf(intersection);
        if(area>.1)throw new Error('El plano contiene moldes superpuestos. Desactiva R15 o aumenta la separación y vuelve a calcular.');
        if(clearance&&checker.invadenSeparacion(clearance[i],clearance[j],root.ClipperLib))
          throw Error('El plano no respeta la separación mínima de '+(spacing/10)+' cm entre todos los moldes.');
      }
      if(!polygons.length)throw new Error('El plano no contiene contornos de corte.');
      var totalArea=polygons.reduce(function(sum,p){return sum+areaOf(p);},0);
      var viewBox=svg.getAttribute('viewBox').split(/[\s,]+/).map(Number);
      result.area_piezas_mm2=totalArea;result.porcentaje_uso=totalArea/(viewBox[2]*viewBox[3]);
      result.waste_percent=result.desperdicio_pct=(1-result.porcentaje_uso)*100;
      result.verificacion_geometrica={contornos:polygons.length,tolerancia_mm:tolerance,separacion_mm:spacing};
      return result.verificacion_geometrica;
    } finally {svg.remove();}
  };
})(typeof globalThis!=='undefined'?globalThis:this);
