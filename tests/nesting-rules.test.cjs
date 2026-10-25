const test=require('node:test');
const assert=require('node:assert/strict');
const {buscarConfirmada}=require('../src/core/ancla/busquedaConfirmada.js');
const {distribuir,conciliarRescate}=require('../src/core/ancla/cuotaRescate.js');
const {elegirSincronizacion,roundedTarget}=require('../src/core/ancla/sincronizacionCapacidades.js');
const preflight=require('../src/scripts/nesting-preflight.js');
const canvases=require('../src/scripts/nesting-canvases.js');
const {prepararDestinosRescate}=require('../src/core/ancla/destinosRescate.js');
const template=(cap,repeats,kind='estándar')=>({tipo:kind,repeticiones:repeats,resultado_relleno:{unidades_colocadas_por_lienzo:cap}});

test('rescue explores more than fifteen complete sets with a logarithmic number of solver calls',async()=>{
  const calls=[];
  const result=await buscarConfirmada({limite:40,presupuesto:15,probar:async n=>{calls.push(n);return {fitsCompletely:n<=25,units:n};}});
  assert.equal(result.capacidad,25);assert.equal(result.resultadoLayout.units,25);
  assert.ok(calls.length<=15);assert.ok(calls.length<26);
});
test('a heuristic failure is retried and a successful larger candidate is kept',async()=>{
  const calls=[];
  const result=await buscarConfirmada({limite:5,presupuesto:12,probar:async n=>{
    calls.push(n);return {fitsCompletely:n===1||n===3,units:n};
  }});
  assert.equal(result.capacidad,3);assert.ok(calls.filter(n=>n===2).length===2);
  assert.equal(result.resultadoLayout.units,3);
});
test('cancellation propagates through candidate search instead of producing a partial success',async()=>{
  await assert.rejects(buscarConfirmada({limite:20,presupuesto:10,probar:async()=>{throw Object.assign(new Error('Cancelado'),{name:'AbortError'});}}),{name:'AbortError'});
});
test('a fixed request that fits is confirmed in a single solver call',async()=>{
  const calls=[];
  const result=await buscarConfirmada({limite:5,inicio:5,presupuesto:5,probar:async n=>{calls.push(n);return {fitsCompletely:true};}});
  assert.equal(result.capacidad,5);assert.deepEqual(calls,[5]);
});
test('fixed rescue is global; five requested units do not become forty over eight repeats',()=>{
  assert.deepEqual(distribuir(5,[template(5,8),template(7,1,'residual')]),{total:5,unidades:[0,5]});
  assert.deepEqual(distribuir(5,[template(5,8)]),{total:0,unidades:[0]});
  assert.deepEqual(distribuir(15,[template(5,8),template(3,1,'residual')]),{total:11,unidades:[1,3]});
});
test('rescue allocation matches the greatest representable total without exceeding the request',()=>{
  for(let target=0;target<=100;target++)for(let repeats=1;repeats<=15;repeats++) {
    let expected=0;
    for(let a=0;a<=7;a++)for(let b=0;b<=5;b++)if(a*repeats+b<=target)expected=Math.max(expected,a*repeats+b);
    assert.equal(distribuir(target,[template(7,repeats),template(5,1,'residual')]).total,expected);
  }
});
test('MCM can choose confirmed lower capacities that reduce extras and consumption',()=>{
  const p=(cap,area=100)=>({capacidad:cap,area_corte_mm2:area});
  const result=elegirSincronizacion(100,[[p(11),p(10)],[p(13),p(10)]]);
  assert.equal(result.baseline.target,143);assert.equal(result.target,100);
  assert.ok(result.cost<result.baseline.cost);assert.deepEqual(result.choices.map(p=>p.capacidad),[10,10]);
  const expensive=elegirSincronizacion(100,[[p(11),p(10,1000)],[p(13),p(10,1000)]]);
  assert.equal(expensive.target,143);
});
test('synchronization arithmetic cannot overflow or silently replace the user quantity',()=>{
  assert.equal(roundedTarget(100,[12,8]).target,120);
  assert.equal(roundedTarget(Number.MAX_SAFE_INTEGER,[2,3]),null);
  assert.throws(()=>elegirSincronizacion(0,[[{capacidad:1,area_corte_mm2:1}]]));
  assert.throws(()=>roundedTarget(5,[0,2]),/Cantidades/);
});

test('MCM compara el largo completo en varias capas y permite acortar solo una capa',()=>{
  const p=(capacidad,area_corte_mm2,area_lienzo_mm2)=>({capacidad,area_corte_mm2,area_lienzo_mm2});
  const result=elegirSincronizacion(10,[[p(5,10,100),p(10,90,100)]]);
  assert.equal(result.baseline.cost,200);assert.equal(result.cost,90);assert.equal(result.choices[0].capacidad,10);
  const two=elegirSincronizacion(10,[[p(5,10,100)]]);
  assert.equal(two.cost,200);
});
test('MCM uses the optimized physical length in every layer under the restored policy',()=>{
  const repeated={capacidad:5,area_corte_mm2:10,area_lienzo_mm2:100,area_repetida_mm2:10};
  const whole={capacidad:10,area_corte_mm2:90,area_lienzo_mm2:100,area_repetida_mm2:90};
  const selected=elegirSincronizacion(10,[[repeated,whole]]);
  assert.equal(selected.target,10);assert.equal(selected.cost,20);assert.equal(selected.choices[0],repeated);
});
test('a synchronization step greater than the possible rescue yields zero without overflowing',()=>{
  globalThis.NestingTextil.calcularMCD=(a,b)=>{while(b){const t=b;b=a%b;a=t;}return a;};
  const groups=['principal','secundaria'].map((id,i)=>({fabric_id:id,plantillas:[{...template(1,100000000+i),resultado_relleno:{unidades_colocadas_por_lienzo:1,area_unitaria_m2:1}}]}));
  const result=conciliarRescate(groups,{moldes:[{fabric_id:'principal'},{fabric_id:'secundaria'}]},{buscarMaximoRelleno:true},()=>{});
  assert.equal(result.completas,0);groups.forEach(g=>assert.equal(g.plantillas[0].resultado_relleno.total_unidades_producidas,0));
});
test('a lone secondary canvas uses its own material without requiring the unused principal canvas',()=>{
  const state=canvases.createState();state.principal.ancho=NaN;
  state.secundaria.telaId='registered';
  const input=canvases.buildInput(state,[{id:'registered',material_id:12,nombre:'SQL',gramaje_g:200,costo_m2:2}],{},['secundaria']);
  assert.deepEqual(Object.keys(input.telas),['secundaria']);assert.equal(input.telas.secundaria.material_id,12);
});
test('run rotations respect both stored mold permissions and destination grain',()=>{
  assert.deepEqual(preflight.rotations([0,90,180,270],{respetarHilo:false},[0,180]),[0,180]);
  assert.deepEqual(preflight.rotations([0,90,180,270],{respetarHilo:true,hilo:'ancho'},[90,270]),[90,270]);
  assert.throws(()=>preflight.rotations([0,180],{respetarHilo:true,hilo:'ancho'},[0,180]),/hilo/);
});
test('rescue evaluates the grain separately for every compatible destination',()=>{
  const def={moldes:[{id:'a',fabric_id:'principal',rotaciones_permitidas:[0,180]}]};
  prepararDestinosRescate(def,{principal:{material_id:1},secundaria:{material_id:1}}, {},
    {principal:{respetarHilo:true,hilo:'ancho'},secundaria:{respetarHilo:true,hilo:'largo'}},preflight.rotations);
  assert.deepEqual(def.moldes[0].fabric_ids,['principal','secundaria']);
  assert.deepEqual(def.moldes[0].rotaciones_por_lienzo,{principal:[],secundaria:[0,180]});
});
test('a sole secondary canvas can rescue complete garments without configuring an unused primary canvas',()=>{
  const def={moldes:[{id:'a',fabric_id:'principal',rotaciones_permitidas:[0,180]}]};
  prepararDestinosRescate(def,{secundaria:{material_id:12}}, {}, {},preflight.rotations);
  assert.deepEqual(def.moldes[0].fabric_ids,['secundaria']);
  assert.deepEqual(def.moldes[0].rotaciones_por_lienzo,{secundaria:[0,180]});
});
