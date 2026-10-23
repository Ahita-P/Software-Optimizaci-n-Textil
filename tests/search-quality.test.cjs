const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const search=require('../src/motor/busquedaGenetica'),orientation=require('../src/motor/orientacion');
function geometries(){const root={};root.window=root;vm.runInNewContext(fs.readFileSync('SVGnest-master/util/geometryutil.js','utf8'),root);return root.GeometryUtil;}
function parts(){return [[160,80],[100,140],[70,120],[40,200],[110,60]].map(([w,h],id)=>Object.assign([{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}],{id,allowed_rotations:[0,180]}));}
test('search completes its initial population and counts full generations, not stale callbacks',()=>{
 const tracker=search.tracker({populationSize:10,iteracionesMax:3});
 tracker.accept(true);for(let i=0;i<3;i++)tracker.accept(false);
 assert.equal(tracker.done,false);assert.equal(tracker.stats.generations,0);
 for(let i=4;i<10;i++)tracker.accept(false);
 assert.equal(tracker.done,false);assert.equal(tracker.stats.generations,1);
 for(let i=10;i<28;i++)tracker.accept(i===20);
 assert.equal(tracker.done,true);assert.equal(tracker.stats.generations,3);assert.equal(tracker.stats.evaluations,28);
 const probe=search.tracker({populationSize:10,iteracionesMax:15,searchPhase:'capacity'});
 for(let i=0;i<9;i++){probe.accept(false);assert.equal(probe.done,false);}probe.accept(false);assert.equal(probe.done,true);
 for(const options of [{populationSize:2},{iteracionesMax:0},{iteracionesMax:1.5}])assert.throws(()=>search.budget(options),/inválido/);
});
test('seeds diversify order while preserving every instance, allowed turn and fixed position',()=>{
 const p=parts();p[2].fixed_position={x:10,y:20,rotation:180};
 const config={populationSize:10,rotations:2},before=JSON.stringify(p);
 const population=search.population(p,config,geometries(),{width:400,height:500},part=>search.legal(part,config)[0]);
 assert.equal(population.length,10);assert.ok(new Set(population.map(search.signature)).size>=7);
 for(const individual of population){
  assert.deepEqual(individual.placement.map(p=>p.id).sort(),[0,1,2,3,4]);
  assert.ok(individual.rotation.every((a,i)=>search.legal(individual.placement[i],config).includes(a)));
  assert.equal(individual.rotation[individual.placement.indexOf(p[2])],180);
 }
 assert.equal(JSON.stringify(p),before);
 const local=search.local(population[0],6,config);assert.notEqual(search.signature(local),search.signature(population[0]));
});
test('a saved finalist is seeded only if every instance and rotation still match',()=>{
 const p=parts(),saved={ids:[4,3,2,1,0],angles:[180,0,180,0,180]},config={populationSize:10,rotations:2,initialSearch:[saved]};
 const pop=search.population(p,config,geometries(),{width:400,height:500},()=>0);
 assert.deepEqual(pop[0].placement.map(p=>p.id),saved.ids);assert.deepEqual(pop[0].rotation,saved.angles);
 const invalid={...config,initialSearch:[{ids:[4,3,2,1,0],angles:[90,0,0,0,0]}]};
 assert.notEqual(search.signature(search.population(p,invalid,geometries(),{width:400,height:500},()=>0)[0]),search.signature(pop[0]));
 const single=search.population([p[0]],config,geometries(),{width:400,height:500},()=>0);
 assert.equal(single.length,10);assert.ok(single.every(x=>x.placement.length===1));
});
test('population ranks use completion and the same physical objective even when scalar fitness disagrees',()=>{
 const compact={rank:[0,1,400,0,100000],fitness:9},tall={rank:[0,1,800,0,100000],fitness:1},missing={rank:[1,1,200],fitness:0};
 assert.equal(search.compare(compact,tall,orientation),-1);assert.equal(search.compare(compact,missing,orientation),-1);
});
test('refinement reuses the previous complete seed and policy while cached normal calls stay cheap',async()=>{
 const calls=[],nt={crearCacheLayouts:require('../src/motor/cacheLayouts').create,createGeometryMemo:()=>({}),async nestOnce(p,c,o){
  calls.push(o);return {fitsCompletely:true,search_state:[{ids:[0],angles:[180]}],placements:[{piece_id:'a',x:1,y:1}]};
 }};
 vm.runInNewContext(fs.readFileSync('src/motor/nestearUnaVez.js','utf8'),{NestingTextil:nt,NestingSearch:search,NestingOrientation:orientation,performance});
 const motor=nt.crearMotorNesting(),p=[{id:'a',svgPath:'M0 0H40V80H0Z',rotaciones_permitidas:[0,180]}],canvas={ancho:100,alto:100};
 await motor.nestear(p,canvas,{searchPhase:'capacity',iteracionesMax:3});
 await motor.nestear(p,canvas,{searchPhase:'refine',iteracionesMax:3});
 assert.equal(calls.length,2);assert.equal(calls[1].incumbent.fitsCompletely,true);assert.deepEqual(calls[1].initialSearch,[{ids:[0],angles:[180]}]);
 await motor.nestear(p,canvas,{searchPhase:'refine',iteracionesMax:3});assert.equal(calls.length,2);
 await motor.nestear(p,{...canvas,alto:120},{searchPhase:'refine',iteracionesMax:3});assert.equal(calls.length,3);assert.equal(calls[2].incumbent,undefined);
});
test('a failed primary capacity probe is rechecked with final effort without changing the order or search budget',async()=>{
 for(const max of [3,10]){
  const calls=[],nt={layoutCacheInput:()=>'',calcularAreaPorUnidad:()=>10,calcularArrayRotaciones:()=>[0,180],async evaluarAcomodos(options){
   const n=options.piezas[0].cantidad_total,phase=options.opcionesMotor.searchPhase;calls.push({n,phase});
   return {layout:{fitsCompletely:n<=6&&!(n===6&&phase==='capacity'),units:n},prepared:options.preparado};
  }};
  vm.runInNewContext(fs.readFileSync('src/core/ancla/buscadorCapacidad.js','utf8'),{NestingTextil:nt});
  const result=await nt.buscarCapacidadMaxima({moldesProducto:[{id:'p',svgPath:'M0 0H2V5H0Z'}],canvas:{ancho:10,alto:10},productoId:'product',motor:{configuracion:{}},limitePedido:10,config:{maxSearchIterations:max}});
  assert.equal(result.capacidad,max===3?5:6);assert.equal(result.resultadoLayout.units,result.capacidad);
  assert.equal(calls.some(c=>c.n===6&&c.phase==='refine'),max===10);
 }
});
test('incremental obstacle unions preserve complete, collision-free layouts with either winding and fixed pieces',()=>{
 const clipper=require('../SVGnest-master/util/clipper.js');
 function run(file,negative,fixed,edge){
  const scope={ClipperLib:clipper,NestingOrientation:orientation};scope.window=scope;scope.self=scope;
  vm.runInNewContext(fs.readFileSync('SVGnest-master/util/geometryutil.js','utf8'),scope);
  vm.runInNewContext(fs.readFileSync(file,'utf8'),scope);
  const sizes=[[80,80],[60,100],[100,60]],rect=(w,h)=>[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}];
  const pieces=Array.from({length:18},(_,id)=>Object.assign(rect(...sizes[id%3]),{id,nfp_id:id%3,rotation:0})),cache={};
  if(fixed)pieces[0].fixed_position={x:200,y:200,rotation:0};
  for(let b=0;b<3;b++){
   cache[JSON.stringify({A:-1,B:b,inside:true,Arotation:0,Brotation:0})]=[rect(500-sizes[b][0],500-sizes[b][1])];
   for(let a=0;a<3;a++){
    const p=[{x:-sizes[b][0],y:-sizes[b][1]},{x:sizes[a][0],y:-sizes[b][1]},{x:sizes[a][0],y:sizes[a][1]},{x:-sizes[b][0],y:sizes[a][1]}];
    cache[JSON.stringify({A:a,B:b,inside:false,Arotation:0,Brotation:0})]=[negative?p.reverse():p];
   }
  }
  const result=new scope.PlacementWorker(rect(500,500),pieces,pieces.map(p=>p.id),pieces.map(()=>0),{clipperScale:1e7,placementOrientation:edge,placementObjective:'roll-length'},cache).placePaths(pieces);
  const boxes=result.placements.map(sheet=>sheet.map(p=>({...p,w:sizes[p.id%3][0],h:sizes[p.id%3][1]})));
  assert.equal(boxes.flat().length,18);assert.equal(new Set(boxes.flat().map(p=>p.id)).size,18);
  for(const sheet of boxes)for(let i=0;i<sheet.length;i++){
   const a=sheet[i];assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=500&&a.y+a.h<=500);
   for(const b of sheet.slice(i+1))assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
  }
  return boxes.map(sheet=>Math.max(...sheet.map(p=>p.y+p.h))).reduce((a,b)=>a+b,0);
 }
 for(const negative of [false,true])for(const fixed of [false,true])for(const edge of ['auto','top','right']){
  // Reference extents of this synthetic 18-rectangle fixture before incremental unions.
  const old=fixed&&edge!=='right'?340:320;
  assert.ok(run('SVGnest-master/util/placementworker.js',negative,fixed,edge)<=old+.001);
 }
});
