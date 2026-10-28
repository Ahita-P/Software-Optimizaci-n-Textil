/* Geometry policy for R15: exact contact, legal component rotations and compact groups. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  var geom=typeof require==='function'?require('./geometriaSvg'):nt.geometriaSvg;
  var col=typeof require==='function'?require('./validadorColisiones'):nt.validadorColisiones;
  var det=typeof require==='function'?require('./detectorBordes'):nt.detectorBordes;
  var EPS=1e-6;
  function angle(value){return ((value%360)+360)%360;}
  function equalAngle(a,b){var d=Math.abs(angle(a)-angle(b));return Math.min(d,360-d)<EPS;}
  function rotations(components) {
    if(!components.length)return [];
    var first=components[0];
    return [...new Set((first.rotaciones_permitidas||[0,180]).map(r=>angle(r-(first.rotacion_deg||0))))]
      .filter(r=>components.every(c=>(c.rotaciones_permitidas||[0,180]).some(a=>equalAngle(a,r+(c.rotacion_deg||0)))));
  }
  function create(canvas,config) {
    config=config||{};
    var vertices=new Map(),edges=new Map(),boxes=new Map(),clearances=new Map(),clipper=col.obtenerClipperLib();
    var spacing=config.spacing_mm??0;
    if(!Number.isFinite(spacing)||spacing<0)throw Error('La separación R15 debe ser mayor o igual que cero.');
    function points(path) {
      if(!vertices.has(path)) {
        var polygon;
        if(root.SvgParser&&root.document){
          var svg=root.document.createElementNS('http://www.w3.org/2000/svg','svg');
          var shape=root.document.createElementNS(svg.namespaceURI,'path');shape.setAttribute('d',path);svg.appendChild(shape);
          // Use an isolated parser: an earlier solve must not change the grouping geometry.
          polygon=root.SvgParser.contours?root.SvgParser.contours(svg,.1)[0]?.polygon:root.SvgParser.polygonify(shape);
        }
        vertices.set(path,polygon||geom.parsearVerticesSvg(path));
      }
      return vertices.get(path);
    }
    function borderList(path) {
      if(!edges.has(path))edges.set(path,det.extraerBordesRectos(path,config.min_edge_length_mm??50));
      return edges.get(path);
    }
    function localBox(path,rotation){
      if(!boxes.has(path))boxes.set(path,new Map());var cache=boxes.get(path),key=angle(rotation||0);
      if(!cache.has(key))cache.set(key,col.calcularBBox(points(path),key,0,0));
      return cache.get(key);
    }
    function box(components,rotation) {
      var minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
      components.forEach(c=>{
        var bounds=localBox(c.svgPath,(c.rotacion_deg||0)+(rotation||0));
        var offset=geom.rotarPunto(c.offset_x||0,c.offset_y||0,rotation||0);
        minX=Math.min(minX,bounds.minX+offset.x);minY=Math.min(minY,bounds.minY+offset.y);
        maxX=Math.max(maxX,bounds.maxX+offset.x);maxY=Math.max(maxY,bounds.maxY+offset.y);
      });
      return {minX,minY,maxX,maxY,width:maxX-minX,height:maxY-minY};
    }
    function measure(components) {
      var rots=rotations(components),best=null;
      for(var rotation of rots) {
        var bbox=box(components,rotation);
        if(bbox.width>canvas.ancho+EPS||bbox.height>canvas.alto+EPS)continue;
        var sum=components.reduce((n,c)=>{
          var b=localBox(c.svgPath,rotation+(c.rotacion_deg||0));return n+b.width*b.height;
        },0);
        var ratio=bbox.width*bbox.height/sum;
        var candidate={bbox,ratio,rotation,rotations:rots};
        if(!best||ratio<best.ratio-EPS||(Math.abs(ratio-best.ratio)<EPS&&bbox.height<best.bbox.height))best=candidate;
      }
      return best;
    }
    function exterior(group) {
      var result=[];
      group.componentes.forEach(c=>borderList(c.svgPath).forEach(b=>{
        var edge=geom.transformarBorde(b,c.rotacion_deg||0,c.offset_x||0,c.offset_y||0);
        edge.normal=geom.rotarPunto(b.normal.x,b.normal.y,c.rotacion_deg||0);
        var ux=(edge.fin.x-edge.inicio.x)/edge.longitud,uy=(edge.fin.y-edge.inicio.y)/edge.longitud;
        var intervals=[[0,edge.longitud]];
        // Remove used portions, including partially shared edges, before extending a group.
        (group.lineas_compartidas||[]).flatMap(line=>line.lado_b_inicio?[line,{inicio:line.lado_b_inicio,fin:line.lado_b_fin}]:[line]).forEach(line=>{
          var distance=p=>Math.abs((p.x-edge.inicio.x)*uy-(p.y-edge.inicio.y)*ux);
          if(distance(line.inicio)>EPS||distance(line.fin)>EPS)return;
          var project=p=>(p.x-edge.inicio.x)*ux+(p.y-edge.inicio.y)*uy;
          var lo=Math.min(project(line.inicio),project(line.fin)),hi=Math.max(project(line.inicio),project(line.fin));
          intervals=intervals.flatMap(([a,z])=>hi<=a+EPS||lo>=z-EPS?[[a,z]]:
            [[a,Math.max(a,lo)],[Math.min(z,hi),z]].filter(([s,e])=>e-s>EPS));
        });
        intervals.forEach(([a,z])=>{
          if(z-a<(config.min_edge_length_mm??50))return;
          result.push(Object.assign({},edge,{inicio:{x:edge.inicio.x+ux*a,y:edge.inicio.y+uy*a},
            fin:{x:edge.inicio.x+ux*z,y:edge.inicio.y+uy*z},longitud:z-a,owner:c.id_unico}));
        });
      }));
      return result;
    }
    function covers(component,line) {
      var length=line.longitud,ux=(line.fin.x-line.inicio.x)/length,uy=(line.fin.y-line.inicio.y)/length;
      var polygon=points(component.svgPath).map(p=>{
        var v=geom.rotarPunto(p.x,p.y,component.rotacion_deg||0);
        return {x:v.x+(component.offset_x||0)-line.inicio.x,y:v.y+(component.offset_y||0)-line.inicio.y};
      }),intervals=[];
      polygon.forEach((p,i)=>{
        var q=polygon[(i+1)%polygon.length];
        if(Math.abs(p.x*uy-p.y*ux)>EPS||Math.abs(q.x*uy-q.y*ux)>EPS)return;
        var a=p.x*ux+p.y*uy,b=q.x*ux+q.y*uy;
        var lo=Math.max(0,Math.min(a,b)),hi=Math.min(length,Math.max(a,b));
        if(hi>=lo)intervals.push([lo,hi]);
      });
      intervals.sort((a,b)=>a[0]-b[0]);var end=0;
      for(var [a,b] of intervals){if(a>end+EPS)return false;end=Math.max(end,b);}
      return end>=length-EPS;
    }
    function attach(group,piece,edgeA,edgeB,relativeRotation) {
      if(spacing>0&&!edgeA.normal)return null;
      var normal=edgeA.normal||{x:0,y:0};
      var rotated=geom.transformarBorde(edgeB,relativeRotation,0,0);
      var ux=(edgeA.fin.x-edgeA.inicio.x)/edgeA.longitud,uy=(edgeA.fin.y-edgeA.inicio.y)/edgeA.longitud;
      // A near parallel edge is not a shared cut. Never invent an extra rotation to align it.
      if(Math.abs((rotated.fin.x-rotated.inicio.x)*uy-(rotated.fin.y-rotated.inicio.y)*ux)>EPS)return null;
      var center=p=>({x:(p.inicio.x+p.fin.x)/2,y:(p.inicio.y+p.fin.y)/2});
      var a=center(edgeA),b=center(rotated),shared=Math.min(edgeA.longitud,edgeB.longitud),best=null;
      var shifts=[0,(edgeA.longitud-edgeB.longitud)/2,(edgeB.longitud-edgeA.longitud)/2];
      for(var shift of new Set(shifts)) {
        // Curve approximation is guarded in the same way as the harmonic solver.
        var gap=spacing>0?spacing+.3:0;
        var component=Object.assign({},piece,{rotacion_deg:relativeRotation,
          offset_x:a.x-b.x+ux*shift+normal.x*gap,offset_y:a.y-b.y+uy*shift+normal.y*gap});
        var components=group.componentes.concat(component),metrics=measure(components);
        var owner=group.componentes.find(c=>c.id_unico===(edgeA.owner||group.componentes[0].id_unico));
        var ownerBox=owner&&localBox(owner.svgPath,owner.rotacion_deg||0),pieceBox=localBox(piece.svgPath,relativeRotation);
        var primary=!!ownerBox&&Math.min(edgeA.longitud/Math.max(ownerBox.width,ownerBox.height),edgeB.longitud/Math.max(pieceBox.width,pieceBox.height))>=(config.min_edge_ratio??.7);
        // A useful long-edge joint may have unequal ends. Its bounding-box ratio alone
        // must not reject real contact between differently sized compatible panels.
        if(!metrics||(metrics.ratio>1+EPS&&!(config.priorizar_borde_largo&&primary)))continue;
        var componentBox=box([component],0);
        if(group.componentes.some(c=>col.seSolapanBBox(box([c],0),componentBox)&&
          col.poligonosSeSolapan(points(c.svgPath),c.rotacion_deg||0,c.offset_x||0,c.offset_y||0,
            points(piece.svgPath),relativeRotation,component.offset_x,component.offset_y,clipper)))continue;
        if(spacing>0&&group.componentes.some(c=>col.invadenSeparacion(clearance(c),clearance(component),clipper)))continue;
        var lo=Math.max(-edgeA.longitud/2,shift-edgeB.longitud/2),hi=Math.min(edgeA.longitud/2,shift+edgeB.longitud/2);
        if(hi-lo<shared-EPS)continue;
        var line={componentes:[edgeA.owner||group.componentes[0].id_unico,piece.id_unico],
          inicio:{x:a.x+ux*lo,y:a.y+uy*lo},fin:{x:a.x+ux*hi,y:a.y+uy*hi},longitud:hi-lo};
        var other={inicio:{x:line.inicio.x+normal.x*gap,y:line.inicio.y+normal.y*gap},
          fin:{x:line.fin.x+normal.x*gap,y:line.fin.y+normal.y*gap},longitud:line.longitud};
        if(!owner||!covers(owner,line)||!covers(component,other))continue;
        if(gap>0)Object.assign(line,{spacing_mm:spacing,lado_b_inicio:other.inicio,lado_b_fin:other.fin});
        var endB=[rotated.inicio,rotated.fin].map(p=>({x:p.x+component.offset_x,y:p.y+component.offset_y}));
        metrics.union={principal:primary,longitud:line.longitud,rotacion_relativa:relativeRotation,
          desfase_extremos:Math.min(...[edgeA.inicio,edgeA.fin].flatMap(a=>endB.map(b=>Math.hypot(a.x-b.x,a.y-b.y)))),
          desfase_superior:Math.abs(box([owner],0).minY-box([component],0).minY)};
        if(config.priorizar_borde_largo)line.referencia=true;
        var candidate={componentes:components,lineas_compartidas:(group.lineas_compartidas||[]).concat(line),
          rotaciones_permitidas:metrics.rotations,calidad:metrics};
        if(!best||compare(candidate,best,config.priorizar_borde_largo)<0)best=candidate;
      }
      return best;
    }
    function clearance(component){
      var key=JSON.stringify([component.svgPath,component.rotacion_deg||0,component.offset_x||0,component.offset_y||0]);
      if(!clearances.has(key)){
        var path=points(component.svgPath).map(p=>{
          var v=geom.rotarPunto(p.x,p.y,component.rotacion_deg||0);
          return {X:Math.round((v.x+(component.offset_x||0))*1000),Y:Math.round((v.y+(component.offset_y||0))*1000)};
        });
        if(!clipper.Clipper.Orientation(path))path.reverse();
        clearances.set(key,col.prepararSeparacion([path],spacing,clipper));
      }
      return clearances.get(key);
    }
    return {points,borderList,box,measure,exterior,attach,covers};
  }
  function compare(a,b,longEdge) {
    var A=a.calidad.union,B=b.calidad.union;
    if(longEdge&&A&&B){
      if(A.principal!==B.principal)return A.principal?-1:1;
      if(A.principal){
        // Naturally opposed contours keep the same fabric direction when possible.
        var aligned=Number(!equalAngle(A.rotacion_relativa,0))-Number(!equalAngle(B.rotacion_relativa,0));if(aligned)return aligned;
        for(var delta of [B.longitud-A.longitud,A.desfase_extremos-B.desfase_extremos,A.desfase_superior-B.desfase_superior])if(Math.abs(delta)>EPS)return delta;
      }
    }
    var ratio=a.calidad.ratio-b.calidad.ratio;if(Math.abs(ratio)>EPS)return ratio;
    var saving=g=>g.lineas_compartidas.reduce((n,l)=>n+l.longitud,0);
    var shared=saving(b)-saving(a);if(Math.abs(shared)>EPS)return shared;
    return a.calidad.bbox.height-b.calidad.bbox.height;
  }
  var api={create,rotations,angle,equalAngle,compare};nt.politicaSuperMoldes=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
