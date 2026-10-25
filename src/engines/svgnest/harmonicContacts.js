/* Contact of expanded contours. Offsets are physical translations, never new rotations. */
(function(root){
 'use strict';
 const EPS=1e-7;
 function span(points,y){
  let left=Infinity,right=-Infinity;
  for(let i=0;i<points.length;i++){
   const p=points[i],q=points[(i+1)%points.length];
   if(y<Math.min(p.y,q.y)-EPS||y>Math.max(p.y,q.y)+EPS)continue;
   if(Math.abs(p.y-q.y)<EPS){left=Math.min(left,p.x,q.x);right=Math.max(right,p.x,q.x);}
   else{const x=p.x+(y-p.y)*(q.x-p.x)/(q.y-p.y);left=Math.min(left,x);right=Math.max(right,x);}
  }
  return {left,right};
 }
 function select(values,count){
  const sorted=[...new Set(values.filter(Number.isFinite).map(n=>Math.round(n*10000)/10000))].sort((a,b)=>a-b);
  if(sorted.length<=count)return sorted;
  return [...new Set(Array.from({length:count},(_,i)=>sorted[Math.round(i*(sorted.length-1)/(count-1))]))];
 }
 function create(){
  const contacts=new Map(),transposed=new Map(),features=new Map();let evaluations=0;
  function pitch(a,b,dy=0){
   const key=JSON.stringify([a.key,b.key,Math.round(dy*1e7)]);if(contacts.has(key))return contacts.get(key);
   evaluations++;const lo=Math.max(0,dy),hi=Math.min(a.height,dy+b.height);
   if(hi<=lo+EPS){contacts.set(key,0);return 0;}
   let distance=0;
   const ys=new Set([lo,hi,...a.points.map(p=>p.y),...b.points.map(p=>p.y+dy)]);
   for(const y of ys){
    if(y<lo-EPS||y>hi+EPS)continue;
    const A=span(a.points,y),B=span(b.points,y-dy);distance=Math.max(distance,A.right-B.left);
   }
   const result=Number.isFinite(distance)?Math.max(0,distance+.0002):a.width;
   contacts.set(key,result);return result;
  }
  function transpose(o){
   if(!transposed.has(o.key))transposed.set(o.key,{key:'vertical:'+o.key,width:o.height,height:o.width,points:o.points.map(p=>({x:p.y,y:p.x}))});
   return transposed.get(o.key);
  }
  function anchors(o,count){
   const key=o.key+':'+count;if(features.has(key))return features.get(key);
   const values=[0,o.height];
   for(let i=0;i<o.points.length;i++){
    const p=o.points[i],a=o.points[(i+o.points.length-1)%o.points.length],b=o.points[(i+1)%o.points.length];
    if((p.x-a.x)*(b.x-p.x)<-EPS)values.push(p.y);
   }
   const result=select(values,count);features.set(key,result);return result;
  }
  return {pitch,verticalPitch:(a,b,dx)=>pitch(transpose(a),transpose(b),dx),
   offsets:(a,b,count)=>select([0,a.height-b.height,...anchors(a,count).flatMap(y=>anchors(b,count).map(z=>y-z))],count),
   stats:()=>({contacts:evaluations,cached:contacts.size})};
 }
 function validate(state,bin){
  const clip=root.ClipperLib,scale=10000,items=state.rows.flatMap(row=>row.items.map(p=>({...p,y:row.y+(p.y||0)})));
  const box=p=>({x:p.x,y:p.y,width:p.option.width,height:p.option.height});
  const polygon=p=>p.option.points.map(v=>({X:Math.round((v.x+p.x)*scale),Y:Math.round((v.y+p.y)*scale)}));
  for(const p of items)if(p.x< -EPS||p.y< -EPS||p.x+p.option.width>bin.width+EPS||p.y+p.option.height>bin.height+EPS)throw Error('El encaje excede el área útil.');
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
   const a=box(items[i]),b=box(items[j]);if(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y)continue;
   const engine=new clip.Clipper(),intersection=[];engine.AddPath(polygon(items[i]),clip.PolyType.ptSubject,true);engine.AddPath(polygon(items[j]),clip.PolyType.ptClip,true);
   engine.Execute(clip.ClipType.ctIntersection,intersection,clip.PolyFillType.pftNonZero,clip.PolyFillType.pftNonZero);
   const area=Math.abs(intersection.reduce((sum,p)=>sum+clip.Clipper.Area(p),0))/scale**2;
   if(area>.0001)throw Error('El encaje no conserva la separación entre contornos.');
  }
  return items.length;
 }
 const api={create,validate,select};root.NestingHarmonicContacts=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
