/* R16: legal repeatable motifs, rigid row compaction and protected vacancy repair. */
(function(root){
 'use strict';
 const version='encaje-4',EPS=1e-7;
 const repair=typeof require==='function'?require('./repararHuecos'):root.NestingHarmonicRepair;
 const better=(a,b)=>root.NestingHarmony.better(a,b);
 const clone=state=>({rows:state.rows.map(r=>({...r,items:r.items.map(p=>({...p}))}))});
 function extents(state){
  const items=state.rows.flatMap(r=>r.items.map(p=>({...p,y:r.y+(p.y||0)})));
  return {width:Math.max(0,...state.rows.map(r=>r.width)),height:Math.max(0,...state.rows.map(r=>r.y+r.height)),rows:state.rows.length,
   momentX:items.reduce((n,p)=>n+p.x+p.option.width/2,0),momentY:items.reduce((n,p)=>n+p.y+p.option.height/2,0)};
 }
 function signature(s){return JSON.stringify(s.rows.map(r=>[r.y,r.height,r.items.map(p=>[p.id,p.option.key,p.x,p.y||0])]));}
 function trim(list,width,rank){
  list.sort((a,b)=>better(rank(a),rank(b))?-1:better(rank(b),rank(a))?1:0);
  const seen=new Set(),result=[];for(const state of list){const key=signature(state);if(!seen.has(key)){seen.add(key);result.push(state);}if(result.length===width)break;}return result;
 }
 function variants(state,group,id,bin,options){
  const sameType=[],otherType=[],fresh=[];
  for(const option of group.options){
   if(option.width>bin.width+EPS||option.height>bin.height+EPS)continue;
   for(let n=0;n<=state.rows.length;n++){
    const original=state.rows[n];
    if(!original){
     const y=Math.max(0,...state.rows.map(r=>r.y+r.height));if(y+option.height>bin.height+EPS)continue;
     const s=clone(state);s.rows.push({y,height:option.height,width:option.width,items:[{id,type:group.type,option,x:0,y:0}]});fresh.push(s);continue;
    }
    // The same type keeps an aligned uniform or alternating motif. Contour
    // contacts may compact whole rows later, never stagger their repetitions.
    const ys=[0];
    for(const dy of new Set(ys.map(v=>Math.round(v*10000)/10000))){
     const shift=Math.max(0,-dy),y=Math.max(0,dy),height=Math.max(original.height+shift,y+option.height);
     if(n<state.rows.length-1&&height>original.height+EPS||original.y+height>bin.height+EPS)continue;
     let x=0;
     for(const previous of original.items)x=Math.max(x,previous.x+options.pitch(previous.option,option,y-(previous.y||0)-shift));
     if(x+option.width>bin.width+EPS)continue;
     const s=clone(state),row=s.rows[n];row.height=height;
     for(const previous of row.items)previous.y=(previous.y||0)+shift;
     row.items.push({id,type:group.type,option,x,y});row.width=Math.max(row.width,x+option.width);
     if(root.NestingHarmony.ordered(s)){
      (original.items.some(p=>p.type===group.type)?sameType:otherType).push(s);
     }
    }
   }
  }
  // Finish an existing motif before opening another row. Otherwise each
  // instance could become its own nominal row and bypass the alignment rule.
  return sameType.length?sameType:otherType.concat(fresh);
 }
 async function compact(state,bin,options,rank){
  let states=[{rows:[]}];
  for(const source of state.rows){
   options.check?.();const next=[];
   for(const current of states){
    const margin=Math.max(0,bin.width-source.width),shifts=[0,margin,margin/2];
    for(const previous of current.rows)for(const a of previous.items)shifts.push(a.x,a.x+a.option.width-source.width);
    const valid=[...new Set(shifts.filter(x=>x>=0&&x<=margin).map(x=>Math.round(x*10000)/10000))];
    const selected=options.select?options.select(valid,options.offsetCount):valid;
    for(const dx of selected){
     const row={...source,items:source.items.map(p=>({...p,x:p.x+dx}))};row.width=source.width+dx;
     let y=current.rows.at(-1)?.y||0;
     for(const previous of current.rows)for(const a of previous.items)for(const b of row.items)
      y=Math.max(y,previous.y+(a.y||0)+options.verticalPitch(a.option,b.option,b.x-a.x)-(b.y||0));
     if(y+row.height>bin.height+EPS)continue;
     row.y=y;next.push({rows:current.rows.concat(row)});
    }
   }
   states=trim(next,options.width,rank);if(!states.length)return null;
   await options.yield?.();
  }
  return states[0]||null;
 }
 async function pack(groups,bin,options={}){
  const width=Math.max(1,options.beamWidth||6),settings={...options,width,preserveHarmony:true,offsetCount:Math.max(3,Math.ceil(Math.sqrt(width))+1)};
  const rank=s=>options.score?options.score(extents(s)):[extents(s).height,extents(s).width*extents(s).height,extents(s).rows];
  const metrics=[g=>Math.max(...g.options.map(o=>o.height)),g=>Math.max(...g.options.map(o=>o.width)),g=>g.instances.length];
  const orders=[groups,...metrics.map(m=>groups.slice().sort((a,b)=>m(b)-m(a))),groups.slice().reverse()];
  const area=groups.reduce((sum,g)=>sum+g.instances.length*Math.min(...g.options.map(o=>Math.abs(
   o.points.reduce((n,p,i)=>{const q=o.points[(i+1)%o.points.length];return n+p.x*q.y-q.x*p.y;},0)/2))),0);
  const stripHeight=groups.reduce((n,g)=>n+g.instances.length*Math.max(...g.options.map(o=>o.height)),0);
  const searchBin=area<=bin.width*bin.height+EPS?{...bin,height:Math.max(bin.height,stripHeight)}:bin;
  const seenOrders=new Set();let best=options.incumbent?.state&&root.NestingHarmony.ordered(options.incumbent.state)?clone(options.incumbent.state):null,evaluations=0;
  for(const order of orders){
   const key=JSON.stringify(order.map(g=>g.type));if(seenOrders.has(key))continue;seenOrders.add(key);
   let states=[{rows:[]}];
   for(const group of order){
    for(const id of group.instances){
     options.check?.();const next=[];
     for(const state of states){const candidates=variants(state,group,id,searchBin,settings);evaluations+=candidates.length;next.push(...candidates);}
     states=trim(next,width,rank);if(!states.length)break;
     await options.yield?.();
    }
    if(!states.length)break;
   }
   // Compact only complete layouts; a lower partial height does not prove completion.
   for(const state of states){
    if(extents(state).height<=bin.height+EPS&&(!best||better(rank(state),rank(best))))best=state;
    const tight=await compact(state,bin,settings,rank);evaluations++;
    if(tight&&(!best||better(rank(tight),rank(best))))best=tight;
   }
   options.onProgress?.(seenOrders.size/orders.length);
  }
  // Ordered rows may have overlapping bounding boxes while their real contours
  // interlock. Keep those complete motifs available until contour compaction;
  // rejecting their uncompressed height would leave only greedy mixed turns.
  if(area<=bin.width*bin.height+EPS){
   const ordered=await root.NestingHarmony.pack(groups,{...bin,height:Math.max(bin.height,stripHeight)},
    {...settings,onProgress:undefined});
   evaluations+=ordered.evaluations;
   if(ordered.state){
    const tight=await compact(ordered.state,bin,settings,rank);evaluations++;
    if(tight&&(!best||better(rank(tight),rank(best))))best=tight;
   }
  }
  if(options.incumbent?.state&&root.NestingHarmony.ordered(options.incumbent.state)){const tight=await compact(options.incumbent.state,bin,settings,rank);if(tight&&(!best||better(rank(tight),rank(best))))best=tight;}
  let repaired=null;
  const finalRank=s=>options.repairScore?options.repairScore(extents(s)):rank(s);
  if(settings.repairPasses!==0&&area<=bin.width*bin.height+EPS&&best){
   repaired=await repair.repair(best,groups,bin,settings);
   if(repaired){
    evaluations+=repaired.evaluations;
    if(!best||!better(finalRank(best),finalRank(repaired.state)))best=repaired.state;
   }
  }
  if(best&&!root.NestingHarmony.ordered(best))throw Error('El encaje no conserva los motivos armónicos.');
  options.check?.();
  return {version:root.NestingHarmony.version,encajeVersion:version,state:best,rank:best?finalRank(best):null,extents:best?extents(best):null,
   evaluations,orders:seenOrders.size,repair:repaired?{moves:repaired.moves,filled:repaired.filled,evaluations:repaired.evaluations}:null};
 }
 const api={version,pack,extents};root.NestingHarmonyFit=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
