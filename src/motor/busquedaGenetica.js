/* Search mechanics only: legal seeds, local insertion moves and generation budgets. */
(function(root){
  'use strict';
  const version='general-1';
  function budget(options={}){
    const population=options.populationSize??6,effort=options.iteracionesMax??3;
    if(!Number.isSafeInteger(population)||population<3||!Number.isSafeInteger(effort)||effort<1)throw Error('Esfuerzo de búsqueda inválido.');
    const generations=options.searchPhase==='capacity'?1:effort;
    return {population,generations,evaluations:population+(generations-1)*(population-1)};
  }
  function tracker(options){
    const limits=budget(options);let evaluations=0,improvements=0,lastImprovement=0,unique=0;
    return {
      accept(improved,reused=false){evaluations++;if(!reused)unique++;if(improved){improvements++;lastImprovement=evaluations;}},
      get stats(){return {version,evaluations,uniqueEvaluations:unique,generations:evaluations<limits.population?0:1+Math.floor((evaluations-limits.population)/(limits.population-1)),population:limits.population,improvements,budget:limits.evaluations};},
      get done(){return evaluations>=limits.evaluations || (evaluations>=limits.population&&
        (evaluations-limits.population)%(limits.population-1)===0&&evaluations-lastImprovement>=2*(limits.population-1));}
    };
  }
  function legal(part,config){
    if(part.fixed_position)return [part.fixed_position.rotation];
    return part.allowed_rotations?.length?part.allowed_rotations.slice():Array.from({length:Math.max(1,config.rotations)},(_,i)=>i*360/config.rotations);
  }
  function signature(individual){return JSON.stringify(individual.placement.map((p,i)=>[p.id,individual.rotation[i]]));}
  function compare(a,b,orientation){
    if(a.rank&&b.rank){if(orientation.better(a.rank,b.rank))return -1;if(orientation.better(b.rank,a.rank))return 1;return 0;}
    return a.fitness-b.fitness;
  }
  function population(parts,config,geometry,bin,randomAngle){
    const measures=new Map(parts.map(p=>{const b=geometry.getPolygonBounds(p),a=Math.abs(geometry.polygonArea(p));return [p,{...b,area:a,empty:b.width*b.height-a}];}));
    const variants=[parts.slice(),...[
      p=>Math.max(measures.get(p).width,measures.get(p).height),p=>measures.get(p).height,
      p=>measures.get(p).width,p=>measures.get(p).empty,p=>-measures.get(p).area
    ].map(metric=>parts.slice().sort((a,b)=>metric(b)-metric(a)))];
    const result=[],seen=new Set(),byId=new Map(parts.map(p=>[p.id,p]));
    function add(candidate){
      const key=signature(candidate);if(seen.has(key))return false;
      seen.add(key);result.push(candidate);return true;
    }
    for(const saved of config.initialSearch||[]){
      if(!Array.isArray(saved.ids)||!Array.isArray(saved.angles)||saved.ids.length!==parts.length||saved.angles.length!==parts.length||new Set(saved.ids).size!==parts.length)continue;
      const order=saved.ids.map(id=>byId.get(id));
      if(order.some((p,i)=>!p||!legal(p,config).some(a=>Math.abs(a-saved.angles[i])<1e-7)))continue;
      add({placement:order,rotation:saved.angles.slice()});
    }
    // Retain the former area-first/random-angle seed as one candidate.
    const initialAngles=parts.map(randomAngle);
    add({placement:parts.slice(),rotation:initialAngles});
    function angle(part,index){
      const list=legal(part,config),fits=list.map(a=>({a,box:geometry.rotatePolygon(part,a)}))
        .filter(v=>v.box.width<=bin.width+1e-7&&v.box.height<=bin.height+1e-7);
      if(!fits.length)return list[0];
      if(index===0)fits.sort((a,b)=>a.box.height-b.box.height||a.box.width-b.box.width);
      else if(index===1)fits.sort((a,b)=>a.box.width-b.box.width||a.box.height-b.box.height);
      return fits[index<2?0:index%fits.length].a;
    }
    for(let i=0;i<variants.length&&result.length<config.populationSize;i++){
      const order=variants[i];add({placement:order,rotation:order.map(p=>angle(p,i%3))});
    }
    for(let attempt=0;result.length<config.populationSize&&attempt<config.populationSize*8;attempt++){
      const base=result[attempt%result.length],candidate=local(base,attempt,config);
      add(candidate);
    }
    // A small geometry can have fewer legal distinct genotypes than the population.
    while(result.length<config.populationSize){const base=result[0];result.push({placement:base.placement.slice(),rotation:base.rotation.slice()});}
    return result.slice(0,config.populationSize);
  }
  function local(individual,index,config){
    const pairs=individual.placement.map((p,i)=>({p,a:individual.rotation[i]}));
    const movable=pairs.map((v,i)=>!v.p.fixed_position?i:-1).filter(i=>i>=0);
    if(!movable.length)return {placement:individual.placement.slice(),rotation:individual.rotation.slice()};
    const from=movable[index%movable.length],to=movable[Math.floor(index/movable.length)%movable.length];
    const [item]=pairs.splice(from,1);pairs.splice(to,0,item);
    if(index%2===1){const list=legal(item.p,config),position=list.findIndex(a=>Math.abs(a-item.a)<1e-7);item.a=list[(position+1)%list.length];}
    return {placement:pairs.map(v=>v.p),rotation:pairs.map(v=>v.a)};
  }
  const api={version,budget,tracker,legal,signature,compare,population,local};
  root.NestingSearch=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
