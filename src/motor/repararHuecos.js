/* Revisit vacant contacts after ordered packing, using only legal rigid solver items. */
(function(root){
 'use strict';
 const EPS=1e-7;
 const better=(a,b)=>root.NestingHarmony.better(a,b);
 function flatten(state){return state.rows.flatMap((r,row)=>r.items.map(p=>({...p,y:r.y+(p.y||0),row})));}
 function rebuild(items){
  const rows=new Map();
  for(const p of items){if(!rows.has(p.row))rows.set(p.row,[]);rows.get(p.row).push(p);}
  return {rows:[...rows.values()].map(list=>{
   const y=Math.min(...list.map(p=>p.y));
   return {y,height:Math.max(...list.map(p=>p.y+p.option.height))-y,
    width:Math.max(...list.map(p=>p.x+p.option.width)),items:list.map(p=>({...p,y:p.y-y}))};
  })};
 }
 function bounds(items){return {width:Math.max(0,...items.map(p=>p.x+p.option.width)),
  height:Math.max(0,...items.map(p=>p.y+p.option.height)),rows:new Set(items.map(p=>p.row)).size,
  momentX:items.reduce((n,p)=>n+p.x+p.option.width/2,0),momentY:items.reduce((n,p)=>n+p.y+p.option.height/2,0)};}
 function score(items,options){
  const b=bounds(items),scorer=options.repairScore||options.score,primary=scorer?scorer(b):[b.height,b.width*b.height];
  const axis=options.gravityAxis||'y',other=axis==='x'?'y':'x';
  const moment=key=>items.reduce((sum,p)=>sum+p[key]+p.option[key==='x'?'width':'height']/2,0);
  return primary.concat(moment(axis),moment(other));
 }
 function positions(items,option,bin,options,anchors={}){
  if(option.width>bin.width+EPS||option.height>bin.height+EPS)return [];
  const members=option.members||[{x:0,y:0,option}];
  const ys=[0,...(anchors.y||[])];
  for(const a of items)for(const b of members){
   ys.push(a.y-b.y,a.y+a.option.height-b.y-b.option.height);
   if(options.offsets)ys.push(...options.offsets(a.option,b.option,options.offsetCount).map(dy=>a.y+dy-b.y));
  }
  const result=[];
  const levels=[...new Set(ys.filter(Number.isFinite).map(y=>Math.max(0,Math.round(y*10000)/10000)))];
  for(const y of levels.filter(y=>y+option.height<=bin.height+EPS)){
   const intervals=[];
   for(const a of items)for(const b of members){
    const by=y+b.y;
    if(by+b.option.height<=a.y+EPS||a.y+a.option.height<=by+EPS)continue;
    intervals.push([a.x-b.x-options.pitch(b.option,a.option,a.y-by),a.x-b.x+options.pitch(a.option,b.option,by-a.y)]);
   }
   intervals.sort((a,b)=>a[0]-b[0]);let x=0;
   for(const [lo,hi] of intervals){
    if(hi<=x+EPS)continue;
    if(x<=lo+EPS&&x+option.width<=bin.width+EPS)result.push({x,y});
    x=Math.max(x,hi);
   }
   if(x+option.width<=bin.width+EPS)result.push({x,y});
   for(const x of anchors.x||[])if(x>=-EPS&&x+option.width<=bin.width+EPS&&
    intervals.every(([lo,hi])=>x<=lo+EPS||x>=hi-EPS))result.push({x,y});
  }
  return result;
 }
 function motifs(items){
  const rows=new Map();
  for(const p of items){
   if(!rows.has(p.row))rows.set(p.row,new Map());
   const types=rows.get(p.row);if(!types.has(p.type))types.set(p.type,[]);
   types.get(p.type).push(p);
  }
  return [...rows.values()].flatMap(types=>[...types.values()]);
 }
 function rigid(items){
  const x=Math.min(...items.map(p=>p.x)),y=Math.min(...items.map(p=>p.y));
  return {x,y,key:'motif',members:items.map(p=>({...p,x:p.x-x,y:p.y-y})),
   width:Math.max(...items.map(p=>p.x+p.option.width))-x,
   height:Math.max(...items.map(p=>p.y+p.option.height))-y};
 }
 async function repair(state,groups,bin,options={}){
  if(!state)return null;
  if(options.preserveHarmony&&!root.NestingHarmony.ordered(state))return null;
  const byId=new Map();groups.forEach(g=>g.instances.forEach(id=>byId.set(id,g)));
  let items=flatten(state),evaluations=0,moves=0,filled=0;
  const placed=new Set(items.map(p=>p.id));
  // Partial attempts can finish only when every requested instance is inserted.
  let states=[items];
  for(const [id,group] of byId){
   if(placed.has(id))continue;
   options.check?.();const next=[];
   for(const current of states)for(const option of group.options)
    for(const p of positions(current,option,bin,options)){
     evaluations++;next.push(current.concat({id,type:group.type,option,...p,row:state.rows.length}));
    }
   next.sort((a,b)=>better(score(a,options),score(b,options))?-1:better(score(b,options),score(a,options))?1:0);
   states=next.slice(0,options.width||1);if(!states.length)return null;
   filled++;await options.yield?.();
  }
  items=states[0];
  const passes=Math.max(1,options.repairPasses||1),axis=options.gravityAxis||'y';
  for(let pass=0;pass<passes;pass++){
   let improved=false;
   const order=(options.preserveHarmony?motifs(items):items.map(p=>[p])).sort((a,b)=>
    Math.max(...b.map(p=>p[axis]))-Math.max(...a.map(p=>p[axis])));
   for(const source of order){
    options.check?.();const ids=new Set(source.map(p=>p.id)),members=items.filter(p=>ids.has(p.id)),
     original=members[0],remaining=items.filter(p=>!ids.has(p.id)),motif=rigid(members);
    const cross=axis==='x'?'y':'x',lanes=[motif[cross],...remaining.filter(p=>p.type===original.type&&
     p.option.rotation===original.option.rotation).map(p=>p[cross])];
    let best=items,bestRank=score(items,options);
    for(const option of options.preserveHarmony?[motif]:byId.get(original.id).options)
     for(const p of positions(remaining,option,bin,options,{[cross]:lanes})){
     evaluations++;
     const moved=options.preserveHarmony?motif.members.map(m=>({...m,x:m.x+p.x,y:m.y+p.y})):[{...original,option,...p}];
     const candidate=remaining.concat(moved);
     if(options.preserveHarmony&&!root.NestingHarmony.ordered(rebuild(candidate)))continue;
     const rank=score(candidate,options);
     // A cosmetic move cannot justify changing an established legal motif.
     const sameConsumption=options.consumption&&options.consumption(bounds(candidate))>=options.consumption(bounds(items))-EPS;
     if(!options.preserveHarmony&&sameConsumption&&option.rotation!==original.option.rotation)continue;
     if(better(rank,bestRank)){best=candidate;bestRank=rank;}
    }
    if(best!==items){items=best;improved=true;moves++;}
    await options.yield?.();
   }
   if(!improved)break;
  }
  options.check?.();
  if(items.length!==byId.size||new Set(items.map(p=>p.id)).size!==byId.size)return null;
  if(options.preserveHarmony&&!root.NestingHarmony.ordered(rebuild(items)))return null;
  return {state:rebuild(items),evaluations,moves,filled};
 }
 const api={repair,positions,bounds};root.NestingHarmonicRepair=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
