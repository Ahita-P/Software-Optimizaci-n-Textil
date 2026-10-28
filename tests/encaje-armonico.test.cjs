const test=require('node:test'),assert=require('node:assert/strict');
const harmony=require('../src/motor/filasArmonicas.js'),fit=require('../src/motor/encajeArmonico.js');
const contacts=require('../src/engines/svgnest/harmonicContacts.js'),guard=require('../src/core/ancla/proteccionEncaje.js');
const nt=global.NestingTextil;
function rectangle(key,width,height,rotation=0){return {key,width,height,rotation,points:[{x:0,y:0},{x:width,y:0},{x:width,y:height},{x:0,y:height}]};}
function options(extra={}){const c=contacts.create();return {pitch:c.pitch,verticalPitch:c.verticalPitch,offsets:c.offsets,select:contacts.select,beamWidth:6,...extra};}
test('per-instance mixed legal turns fit a complete layout; locked turns cannot be invented',async()=>{
 const groups=[{type:0,instances:[1,2,3],options:[rectangle('a',50,30),rectangle('b',30,50,90)]}],bin={width:80.01,height:60.01};
 const base=await harmony.pack(groups,bin,options());assert.equal(base.state,null);
 const result=await fit.pack(groups,bin,options({incumbent:base}));assert.ok(result.state);
 const items=result.state.rows.flatMap(r=>r.items);assert.deepEqual(items.map(p=>p.id).sort(),[1,2,3]);
 assert.equal(new Set(items.map(p=>p.option.rotation)).size,2);
 assert.equal((await fit.pack([{...groups[0],options:[groups[0].options[0]]}],bin,options())).state,null);
});
test('contour contact caches physical offsets independently and handles touching boundaries',()=>{
 const c=contacts.create(),a=rectangle('a',50,30),b=rectangle('b',20,10);
 assert.equal(c.pitch(a,b,31),0);assert.equal(c.pitch(a,b,30),0);assert.ok(c.pitch(a,b,0)>49.99);
 const before=c.stats().contacts;c.pitch(a,b,0);assert.equal(c.stats().contacts,before);
 assert.ok(c.verticalPitch(a,b,0)>29.99);assert.equal(c.verticalPitch(a,b,50),0);
});
test('a feasible incumbent is never replaced by an incomplete search or a worse rank',async()=>{
 const groups=[{type:0,instances:[1,2],options:[rectangle('a',30,40)]}],bin={width:80,height:100};
 const base=await harmony.pack(groups,bin,options()),r=await fit.pack(groups,bin,options({incumbent:base}));
 assert.ok(!harmony.better(base.rank,r.rank));assert.equal(r.state.rows.flatMap(r=>r.items).length,2);
});

test('complete ordered motifs survive a greedy per-instance search failure',async()=>{
 const a={key:'tri-0',width:100,height:100,rotation:0,points:[{x:0,y:0},{x:100,y:0},{x:0,y:100}]};
 const b={...a,key:'tri-180',rotation:180,points:a.points.map(p=>({x:100-p.x,y:100-p.y}))};
 const groups=[{type:0,instances:[1,2,3,4,5,6,7],options:[a,b]}],bin={width:220,height:220};
 assert.ok((await harmony.pack(groups,bin,options({beamWidth:3}))).state);
 const r=await fit.pack(groups,bin,options({beamWidth:3}));
 assert.ok(r.state);assert.ok(r.extents.height<201);
 const items=r.state.rows.flatMap(row=>row.items);
 assert.deepEqual(items.map(p=>p.id).sort(),[1,2,3,4,5,6,7]);
 assert.ok(items.every(p=>[0,180].includes(p.option.rotation)));
});

test('fitting keeps each repeated type aligned and its rotation sequence repeatable',async()=>{
 const groups=[{type:0,instances:[1,2,3,4],options:[rectangle('tall',30,60),rectangle('tall-180',30,60,180)]},
  {type:1,instances:[5,6,7,8,9,10],options:[rectangle('short',20,10),rectangle('short-180',20,10,180)]}];
 const result=await fit.pack(groups,{width:110,height:160},options({repairPasses:3}));
 assert.ok(result.state);
 assert.deepEqual(result.state.rows.flatMap(r=>r.items.map(p=>p.id)).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10]);
 for(const row of result.state.rows)for(const type of [0,1]){
  const run=row.items.filter(p=>p.type===type).sort((a,b)=>a.x-b.x);
  if(!run.length)continue;
  assert.ok(run.every(p=>Math.abs((p.y||0)-(run[0].y||0))<1e-7),'Repeated pieces keep one baseline');
  const keys=run.map(p=>p.option.key),period=keys[0]===keys[1]?1:2;
  assert.ok(keys.every((key,i)=>key===keys[i%period]),'The uniform or alternating motif repeats');
 }
});

test('a legacy staggered incumbent cannot bypass the new ordering contract',async()=>{
 const a=rectangle('a',30,40),groups=[{type:0,instances:[1,2],options:[a]}];
 const incumbent={state:{rows:[{y:0,width:60,height:50,items:[{id:1,type:0,option:a,x:0,y:0},{id:2,type:0,option:a,x:30,y:10}]}]}};
 const result=await fit.pack(groups,{width:80,height:100},options({incumbent}));
 assert.ok(result.state);assert.ok(harmony.ordered(result.state));
 assert.ok(result.extents.height<50);
});

test('fitting fills a repeatable row before fragmenting its instances into new rows',async()=>{
 const groups=[{type:0,instances:[1,2,3,4],options:[rectangle('row',30,50)]}];
 const r=await fit.pack(groups,{width:100,height:200},options({repairPasses:2}));
 assert.ok(r.state);
 assert.deepEqual(r.state.rows.map(row=>row.items.length).sort(),[1,3]);
 assert.ok(r.state.rows.every(row=>row.items.every(p=>(p.y||0)===0)));
});
test('cancellation propagates and a subsequent independent execution succeeds',async()=>{
 const groups=[{type:0,instances:[1,2,3],options:[rectangle('a',20,30)]}],bin={width:100,height:100};let count=0;
 await assert.rejects(fit.pack(groups,bin,options({check(){if(++count===2)throw Object.assign(Error('Cancelled'),{name:'AbortError'});}})),{name:'AbortError'});
 assert.ok((await fit.pack(groups,bin,options())).state);
});
const canvas={ancho:100,alto:1000,tipo:'rollo'},config={r15_activo:true,r16_encaje_armonico:true};
const plan=(capacity,layers,used,residual)=>({plantillas:[{unidades_por_plantilla:capacity,repeticiones:layers,resultado:{used}},...(residual?[{unidades_por_plantilla:residual.units,repeticiones:1,resultado:{used:residual.used}}]:[])]});
test('whole-order protection includes layers, margins, residual and overproduction',()=>{
 const original=nt.evaluarFranjaDevolucion;
 nt.evaluarFranjaDevolucion=({canvas,resultado,repeticiones})=>({corte_devolucion:repeticiones===1&&canvas.tipo!=='fijo',punto_corte_mm:resultado.used});
 try{
  const base=plan(10,10,700),localGain=plan(12,8,600,{units:4,used:900});
  assert.equal(guard.choose(base,localGain,canvas,{},config),localGain);
  assert.equal(guard.measure(base,canvas,{margen_largo_mm:40,ancho_bruto_mm:110},config).area,1144000);
  const a=plan(60,1,1000,{units:40,used:400}),b=plan(80,1,1000,{units:20,used:800});
  assert.equal(guard.choose(a,b,canvas,{},config),a,'larger capacity with a more expensive residual is rejected');
  assert.equal(guard.choose(plan(10,10,900),plan(12,9,400),canvas,{},config).plantillas[0].unidades_por_plantilla,10,'cheaper overproduction is rejected');
  assert.equal(guard.measure(plan(1,1,400),{...canvas,tipo:'fijo'},{},config).area,100000);
 }finally{nt.evaluarFranjaDevolucion=original;}
});
test('the optional rule requires R15 and internal fallback never swallows cancellation',async()=>{
 assert.equal(guard.enabled({r16_encaje_armonico:true}),false);assert.equal(guard.enabled(config),true);
 const abort=Object.assign(Error('Cancelado'),{name:'AbortError'});
 await assert.rejects(guard.protect({config,onProgreso(){}},async()=>{throw abort;}),{name:'AbortError'});
 assert.equal(guard.without(config).r16_encaje_armonico,false);assert.equal(config.r16_encaje_armonico,true);
});
test('PDF rules describe the saved switch without rewriting historical records',async()=>{
 const {rulesTable}=await import('../src/scripts/report-data.mjs');const row=c=>rulesTable({config:c}).rows.find(r=>r[0]==='Optimizar giros y encaje');
 assert.equal(row({r15_activo:true}),undefined);assert.equal(row({r15_activo:false,r16_encaje_armonico:true}),undefined);
 const current=row(config);assert.ok(current);assert.match(current[2],/giro|rotaci/i);
 assert.notEqual(current[1],row({...config,r16_encaje_armonico:false})[1]);
});
test('cached layouts cannot cross the optional flag, geometry or legal-rotation boundaries',()=>{
 const cache=require('../src/motor/cacheLayouts.js'),pieces=[{molde_id:'m',svgPath:'M0 0H20V30H0Z',cantidad_total:2,rotaciones_permitidas:[0,180]}];
 const base=cache.input(pieces,canvas,'principal',guard.without(config)),active=cache.input(pieces,canvas,'principal',config);
 assert.notEqual(base,active);
 assert.notEqual(active,cache.input([{...pieces[0],rotaciones_permitidas:[0]}],canvas,'principal',config));
 assert.notEqual(active,cache.input([{...pieces[0],svgPath:'M0 0H25V30H0Z'}],canvas,'principal',config));
});
test('MCM can use a newly fitting rotation and keeps the reference if the new search fails',async()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 for(const failing of [false,true]){
  const nt={EncajePlan:guard,calcularMCD:()=>1,aplicarDesempaquetadoR15:r=>r,retenerUnidades:r=>r,evaluarFranjaDevolucion:()=>({corte_30:false}),
   async buscarCapacidadMaxima({config,fabricId}){if(config.r16_encaje_armonico===failing)throw Error('No candidate');return {capacidad:fabricId==='a'?2:3,resultadoLayout:{fitsCompletely:true},superMoldesMap:{}};}};
  vm.runInNewContext(fs.readFileSync('src/core/ancla/sincronizacionCapacidades.js','utf8'),{NestingTextil:nt});
  const grupos=['a','b'].map(fabric_id=>({fabric_id,canvas:{ancho:100,alto:200,tipo:'rollo'}})),entrada={config:{...config,maxSearchIterations:1},telas:{a:{},b:{}},definicionesProductos:{p:{moldes:[{fabric_id:'a'},{fabric_id:'b'}]}}};
  const result=await nt.sincronizarCapacidades({grupos,entrada,pedido:{producto:'p',cantidad:6},log(){}});
  assert.equal(result.meta.unidades_sincronizadas,6);assert.ok(result.infoByFabric.a.resultadoLayout.fitsCompletely);
 }
});
