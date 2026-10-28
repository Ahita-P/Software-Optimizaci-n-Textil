/* A single conservative union represents a rigid group; never discard smaller islands. */
(function(root){
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  var geom=typeof require==='function'?require('./geometriaSvg'):nt.geometriaSvg;
  var col=typeof require==='function'?require('./validadorColisiones'):nt.validadorColisiones;
  function simplify(path,tolerance){
    var points=path.concat(path[0]),keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
    while(stack.length){
      var [lo,hi]=stack.pop(),a=points[lo],b=points[hi],dx=b.X-a.X,dy=b.Y-a.Y,length=dx*dx+dy*dy,index=-1,max=tolerance*tolerance;
      for(var i=lo+1;i<hi;i++){
        var p=points[i],t=length?Math.max(0,Math.min(1,((p.X-a.X)*dx+(p.Y-a.Y)*dy)/length)):0;
        var distance=(p.X-a.X-t*dx)**2+(p.Y-a.Y-t*dy)**2;
        if(distance>max){max=distance;index=i;}
      }
      if(index!==-1){keep.add(index);stack.push([lo,index],[index,hi]);}
    }
    return path.filter((_,i)=>keep.has(i));
  }
  function build(group,points){
    var clipper=col.obtenerClipperLib();if(!clipper)return null;
    var scale=1000,paths=group.componentes.map(c=>(points||geom.parsearVerticesSvg)(c.svgPath).map(p=>{
      var v=geom.rotarPunto(p.x,p.y,c.rotacion_deg||0);
      return {X:Math.round((v.x+(c.offset_x||0))*scale),Y:Math.round((v.y+(c.offset_y||0))*scale)};
    }));
    if(paths.some(p=>p.length<3))return null;
    // Bridges reserve the gap for rigid placement only. Unpacking restores the
    // original physical paths; this reserved space is never counted as cloth pieces.
    for(var line of group.lineas_compartidas||[]){
      if(!(line.spacing_mm>0)||!line.lado_b_inicio)continue;
      var a=line.inicio,b=line.fin,c=line.lado_b_fin,d=line.lado_b_inicio;
      var dx=d.x-a.x,dy=d.y-a.y,len=Math.hypot(dx,dy),nx=dx/len*.01,ny=dy/len*.01;
      paths.push([{x:a.x-nx,y:a.y-ny},{x:b.x-nx,y:b.y-ny},{x:c.x+nx,y:c.y+ny},{x:d.x+nx,y:d.y+ny}]
        .map(p=>({X:Math.round(p.x*scale),Y:Math.round(p.y*scale)})));
    }
    paths.forEach(p=>{if(!clipper.Clipper.Orientation(p))p.reverse();});
    var operation=new clipper.Clipper(),union=[];
    operation.AddPaths(paths,clipper.PolyType.ptSubject,true);
    if(!operation.Execute(clipper.ClipType.ctUnion,union,clipper.PolyFillType.pftNonZero,clipper.PolyFillType.pftNonZero))return null;
    var outer=union.filter(p=>clipper.Clipper.Orientation(p));
    if(outer.length!==1)return null;
    var contour=outer[0],tolerance=.5*scale;
    var clean=simplify(contour,tolerance);
    function covers(candidate){
      var diff=new clipper.Clipper(),missing=[];
      diff.AddPath(contour,clipper.PolyType.ptSubject,true);diff.AddPath(candidate,clipper.PolyType.ptClip,true);
      diff.Execute(clipper.ClipType.ctDifference,missing,clipper.PolyFillType.pftNonZero,clipper.PolyFillType.pftNonZero);
      return missing.reduce((n,p)=>n+Math.abs(clipper.Clipper.Area(p)),0)<=1;
    }
    if(clean.length>=3&&clean.length<contour.length){
      if(covers(clean))contour=clean;
      else {
        // Simplify only the solver envelope, conservatively. Physical mold paths stay untouched.
        var offset=new clipper.ClipperOffset(),expanded=[];
        offset.AddPath(clean,clipper.JoinType.jtMiter,clipper.EndType.etClosedPolygon);offset.Execute(expanded,tolerance*2);
        if(expanded.length===1&&covers(expanded[0]))contour=expanded[0];
      }
    }
    // Internal openings remain blocked for the solver; original contours are restored after nesting.
    return contour.map((p,i)=>(i?'L':'M')+(p.X/scale)+' '+(p.Y/scale)).join(' ')+' Z';
  }
  nt.construirEnvolventeSuperMolde=build;
  if(typeof module!=='undefined'&&module.exports)module.exports=build;
})(typeof globalThis!=='undefined'?globalThis:this);
