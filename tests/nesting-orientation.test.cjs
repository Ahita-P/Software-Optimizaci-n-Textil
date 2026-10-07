const test=require('node:test'),assert=require('node:assert/strict');
const orientation=require('../src/motor/orientacion'),layouts=require('../src/motor/cacheLayouts');
const fs=require('node:fs'),vm=require('node:vm');
const bin={x:0,y:0,width:1500,height:2500};
test('unknown edges fail; absent fields preserve automatic; bottom requires fixed sheets',()=>{
 assert.deepEqual(orientation.policy(undefined,{}),{edge:'auto',objective:'legacy'});
 for(const value of ['',false,'up','TOP'])assert.throws(()=>orientation.normalize(value),/válida/);
 assert.throws(()=>orientation.policy('bottom',{tipo:'rollo'}),/fijo/);
 assert.equal(orientation.policy('bottom',{tipo:'fijo'}).objective,'edge');
});
test('all roll edges prefer shorter physical cut before horizontal concentration',()=>{
 const wide={x:1,y:1,width:1204,height:600},pile={x:1,y:1,width:400,height:1804};
 for(const edge of ['top','left','right'])assert.ok(orientation.better(orientation.score(wide,bin,orientation.policy(edge,{})),orientation.score(pile,bin,orientation.policy(edge,{}))));
 assert.ok(orientation.better(orientation.score(pile,bin,orientation.policy('auto',{})),orientation.score(wide,bin,orientation.policy('auto',{}))));
 const floating={...wide,y:1000};
 assert.ok(orientation.better(orientation.score(wide,bin,orientation.policy('top',{})),orientation.score(floating,bin,orientation.policy('top',{}))));
});
test('preferred edge breaks equal-length ties without rotating or mirroring a contour',()=>{
 const a={x:1,y:1,width:300,height:400},b={...a,x:1199};
 assert.ok(orientation.better(orientation.score(a,bin,orientation.policy('left',{})),orientation.score(b,bin,orientation.policy('left',{}))));
 assert.ok(orientation.better(orientation.score(b,bin,orientation.policy('right',{})),orientation.score(a,bin,orientation.policy('right',{}))));
 const bottom={...a,y:2099};
 assert.ok(orientation.better(orientation.score(bottom,bin,orientation.policy('bottom',{tipo:'fijo'})),orientation.score(a,bin,orientation.policy('bottom',{tipo:'fijo'}))));
});
test('population contributions cannot outweigh a sheet or reward a longer roll cut',()=>{
 const p=orientation.policy('right',{}),a={x:1,y:1,width:300,height:400},b={...a,height:1400};
 assert.ok(orientation.fitness(a,bin,p,10)<orientation.fitness(b,bin,p,10));
 assert.ok(10*orientation.fitness({...a,height:2499},bin,p,10)<1);
});
test('placement worker uses the requested edge and penalizes omissions before sheet usage',()=>{
 const scope={NestingOrientation:orientation};scope.window=scope;scope.self=scope;
 vm.runInNewContext(fs.readFileSync('SVGnest-master/util/geometryutil.js','utf8'),scope);
 vm.runInNewContext(fs.readFileSync('SVGnest-master/util/placementworker.js','utf8'),scope);
 const polygon=[{x:0,y:0},{x:1500,y:0},{x:1500,y:2500},{x:0,y:2500}],shape=Object.assign([{x:0,y:0},{x:400,y:0},{x:400,y:600},{x:0,y:600}],{id:0,rotation:0});
 const allowed=[[{x:0,y:0},{x:1100,y:0},{x:1100,y:1900},{x:0,y:1900}]],cache={};
 cache[JSON.stringify({A:-1,B:0,inside:true,Arotation:0,Brotation:0})]=allowed;
 for(const [edge,fixed] of [['top',false],['right',false],['bottom',true]]) {
  const p=orientation.policy(edge,{tipo:fixed?'fijo':'rollo'});
  const worker=new scope.PlacementWorker(polygon,[shape],[0],[0],{placementOrientation:p.edge,placementObjective:p.objective},cache);
  const placed=worker.placePaths([shape]).placements[0][0];
  assert.equal(placed.rotation,0);assert.equal(placed.y,edge==='bottom'?1900:0);assert.equal(placed.x,edge==='right'?1100:0);
 }
 const absent={...shape,id:1},worker=new scope.PlacementWorker(polygon,[shape,absent],[0,1],[0,0],{placementOrientation:'top',placementObjective:'roll-length'},cache);
 const partial=worker.placePaths([shape,absent]);
 assert.equal(partial.paths.length,1);assert.ok(partial.fitness>2,'Two complete sheets rank before a single incomplete sheet.');
  const fixed=Object.assign(shape.slice(),{...shape, fixed_position:{x:80,y:90,rotation:0}});
  const pinned=new scope.PlacementWorker(polygon,[fixed],[0],[0],{placementOrientation:'top',placementObjective:'roll-length'},cache).placePaths([fixed]);
  assert.equal(pinned.placements[0][0].x,80);assert.equal(pinned.placements[0][0].y,90);assert.equal(pinned.paths.length,0);
});
test('real engine wrapper propagates policy and isolates layout cache, while NFPs can be reused',async()=>{
 const seen=[],nt={crearCacheLayouts:layouts.create,createGeometryMemo:()=>({}),nestOnce:async(p,c,o)=>{seen.push(o);return {fitsCompletely:true};}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../src/motor/nestearUnaVez.js'),'utf8'),{NestingTextil:nt,NestingOrientation:orientation,performance});
 const motor=nt.crearMotorNesting(),canvas={ancho:1500,alto:2500,tipo:'rollo'},pieces=[{id:'m',svgPath:'M0 0H10V10H0Z'}];
 for(const edge of ['top','left','right','auto','right'])await motor.nestear(pieces,canvas,{orientacion_acomodo:edge});
 assert.equal(seen.length,4);assert.deepEqual(seen.map(o=>o.placementOrientation),['top','left','right','auto']);
 assert.equal(seen[0].placementObjective,'roll-length');assert.equal(seen[3].placementObjective,'legacy');
 await assert.rejects(motor.nestear(pieces,canvas,{orientacion_acomodo:'bottom'}),/fijo/);
});
test('fixed sheet has no returned band, including bottom-oriented pieces',()=>{
 const strip=require('../src/core/calculador/evaluadorFranja');
 const result=strip.evaluarFranjaDevolucion({canvas:{ancho:1500,alto:2500,tipo:'fijo'},resultado:{}},{franja_devolucion_min_pct:0});
 assert.equal(result.corte_devolucion,false);assert.equal(result.area_devuelta_m2,0);assert.equal(result.largo_usado_mm,2500);
});
