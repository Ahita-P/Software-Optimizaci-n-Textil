/* R15: repeatable rows of legal motifs. No geometry, mirror or quantity is invented. */
(function(root){
  'use strict';
  const version='armonica-2',EPS=1e-7;
  function better(a,b){if(!b)return true;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>EPS)return a[i]<b[i];return false;}
  function patterns(group){
    const result=group.options.map(o=>[o]);
    for(let i=0;i<group.options.length;i++)for(let j=i+1;j<group.options.length;j++){
      const a=group.options[i],b=group.options[j],d=Math.abs(a.rotation-b.rotation)%360;
      if(Math.abs(d-180)<EPS)result.push([a,b],[b,a]);
    }
    return result;
  }
  function ordered(state){
    if(!state?.rows)return false;
    return state.rows.every(row=>{
      const items=row.items.slice().sort((a,b)=>a.x-b.x),runs=new Map();let last;
      for(const p of items){
        if(!Number.isFinite(p.x)||!Number.isFinite(p.y??0))return false;
        if(p.type!==last&&runs.has(p.type))return false;
        if(!runs.has(p.type))runs.set(p.type,[]);
        runs.get(p.type).push(p);last=p.type;
      }
      for(const run of runs.values()){
        if(run.some(p=>Math.abs((p.y||0)-(run[0].y||0))>EPS))return false;
        const key=p=>p.option.key??p.option.rotation;
        const period=run.length>1&&key(run[0])!==key(run[1])?2:1;
        if(run.some((p,i)=>key(p)!==key(run[i%period])))return false;
      }
      return true;
    });
  }
  function append(state,group,pattern,bin,pitch,fresh){
    const rows=state.rows.map(r=>({...r,items:r.items.slice()}));
    for(let i=0;i<group.instances.length;i++){
      const option=pattern[i%pattern.length];let choice=null;
      for(let n=0;n<rows.length;n++){
        const row=rows[n];if(fresh&&i===0)continue;
        const height=Math.max(row.height,option.height);
        if(n<rows.length-1&&height>row.height+EPS)continue;
        if(row.y+height>bin.height+EPS)continue;
        let x=0;
        for(const previous of row.items)x=Math.max(x,previous.x+pitch(previous.option,option));
        if(x+option.width>bin.width+EPS)continue;
        // Repeated motifs stay together. Other compatible types can complete the row.
        const score=[row.items.some(p=>p.type===group.type)?0:1,row.y,x+option.width];
        if(better(score,choice?.score))choice={row,n,x,height,score};
      }
      if(!choice){
        const last=rows.at(-1),y=last?last.y+last.height:0;
        if(option.width>bin.width+EPS||y+option.height>bin.height+EPS)return null;
        const row={y,height:option.height,items:[],width:0};rows.push(row);
        choice={row,n:rows.length-1,x:0,height:option.height};
      }
      choice.row.height=choice.height;
      choice.row.items.push({id:group.instances[i],type:group.type,option,x:choice.x});
      choice.row.width=Math.max(choice.row.width,choice.x+option.width);
    }
    return {rows};
  }
  function extents(state){
    const height=state.rows.length?state.rows.at(-1).y+state.rows.at(-1).height:0;
    const width=Math.max(0,...state.rows.map(r=>r.width));
    const items=state.rows.flatMap(r=>r.items.map(p=>({...p,y:r.y+(p.y||0)})));
    return {width,height,rows:state.rows.length,momentX:items.reduce((n,p)=>n+p.x+p.option.width/2,0),
      momentY:items.reduce((n,p)=>n+p.y+p.option.height/2,0)};
  }
  function measure(state){
    const b=extents(state);return [b.height,b.width*b.height,b.rows];
  }
  function signature(state){return JSON.stringify(state.rows.map(r=>[r.height,r.items.map(p=>[p.type,p.option.key,p.x])]));}
  async function pack(groups,bin,options={}){
    const rank=state=>options.score?options.score(extents(state)):measure(state);
    const width=options.beamWidth??6,orders=[groups.slice()];
    const metrics=[g=>Math.max(...g.options.map(o=>o.height)),g=>Math.max(...g.options.map(o=>o.width)),
      g=>g.instances.length,g=>Math.max(...g.options.map(o=>o.width*o.height))];
    for(const metric of metrics)orders.push(groups.slice().sort((a,b)=>metric(b)-metric(a)));
    orders.push(groups.slice().reverse());
    let best=null,evaluations=0,visited=0;const seenOrders=new Set();
    for(const order of orders){
      const key=JSON.stringify(order.map(g=>g.type));if(seenOrders.has(key))continue;seenOrders.add(key);
      let states=[{rows:[]}];
      for(const group of order){
        options.check?.();const next=[],seen=new Set();
        for(const state of states)for(const pattern of patterns(group))for(const fresh of [false,true]){
          evaluations++;const candidate=append(state,group,pattern,bin,options.pitch,fresh);
          if(!candidate)continue;
          const signatureKey=signature(candidate);if(seen.has(signatureKey))continue;
          seen.add(signatureKey);next.push(candidate);
        }
        next.sort((a,b)=>better(rank(a),rank(b))?-1:better(rank(b),rank(a))?1:0);
        states=next.slice(0,width);visited++;
        options.onProgress?.(visited/(orders.length*groups.length));
        await options.yield?.();if(!states.length)break;
      }
      for(const state of states)if(!best||better(rank(state),rank(best)))best=state;
    }
    options.check?.();
    return {version,state:best,evaluations,orders:seenOrders.size,rank:best?rank(best):null,extents:best?extents(best):null};
  }
  const api={version,pack,patterns,better,ordered};root.NestingHarmony=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
