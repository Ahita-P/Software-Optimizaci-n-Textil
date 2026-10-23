/* One policy for candidate positions, population fitness and physical layout selection. */
(function(root) {
  'use strict';
  var labels={auto:'Automático',top:'Superior',bottom:'Inferior',left:'Izquierda',right:'Derecha'};
  function normalize(value) {
    if(value===undefined||value===null)return 'auto';
    if(!Object.prototype.hasOwnProperty.call(labels,value))throw new Error('La orientación del acomodo no es válida.');
    return value;
  }
  function policy(value,canvas) {
    var edge=normalize(value),fixed=canvas.tipo==='fijo';
    if(edge==='bottom'&&!fixed)throw new Error('La orientación Inferior requiere un lienzo fijo. En rollos se devuelve la franja del final.');
    return {edge:edge,objective:fixed?(edge==='auto'?'compact':'edge'):'roll-length'};
  }
  function bounds(box,x,y) {
    return {x:box.x+x,y:box.y+y,width:box.width,height:box.height};
  }
  function merge(a,b) {
    if(!a)return b;
    var x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
    return {x:x,y:y,width:Math.max(a.x+a.width,b.x+b.width)-x,height:Math.max(a.y+a.height,b.y+b.height)-y};
  }
  function score(box,bin,p) {
    var edge=p.edge,area=box.width*box.height,maxY=box.y+box.height;
    if(p.objective==='legacy')return [box.width*2+box.height,box.x];
    if(p.objective==='compact')return [area,box.height,box.width,box.y-bin.y,box.x-bin.x];
    var gap=edge==='right'?bin.x+bin.width-box.x-box.width:edge==='bottom'?bin.y+bin.height-maxY:edge==='left'?box.x-bin.x:box.y-bin.y;
    if(p.objective==='roll-length')return [maxY-bin.y,gap,area,box.x-bin.x];
    return [gap,(edge==='left'||edge==='right')?box.width:box.height,area,box.y-bin.y,box.x-bin.x];
  }
  function better(a,b) {
    if(!b)return true;
    for(var i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>1e-7)return a[i]<b[i];
    return false;
  }
  function fitness(box,bin,p,total) {
    var measure=p.objective==='roll-length'?(box.y+box.height-bin.y)/bin.height:
      (p.edge==='left'||p.edge==='right')?box.width/bin.width:box.height/bin.height;
    // All sheet contributions together stay below one additional sheet.
    return Math.min(1,Math.max(0,measure))/(total+1);
  }
  var api={normalize:normalize,policy:policy,bounds:bounds,merge:merge,score:score,better:better,fitness:fitness,labels:labels};
  root.NestingOrientation=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
