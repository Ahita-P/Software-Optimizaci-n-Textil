const test = require('node:test');
const assert = require('node:assert/strict');
const { createGeometryMemo, boundedCache } = require('../src/motor/geometryMemo.js');
const layouts = require('../src/motor/cacheLayouts.js');
const math = require('../src/core/ancla/geometriaMatematica.js');
const borderPairs = require('../src/core/alineador/paresBordes.js');
const detector = require('../src/core/alineador/detectorBordes.js');
const geometry = require('../src/core/alineador/geometriaSvg.js');
const vm = require('node:vm');
const fs = require('node:fs');
const config = { spacing:2, curveTolerance:.1, clipperScale:10000000, useHoles:true, exploreConcave:true };
const polygon = () => [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}];
const bin = () => [{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
function complete(batch) { batch.pairs.forEach(p => batch.accept({key:p.key,value:[polygon()]})); }

test('copies keep distinct instance ids while sharing NFPs; more copies reuse the same geometry', () => {
  const memo=createGeometryMemo(); memo.begin();
  const paths=Array.from({length:20},(_,i)=>Object.assign(polygon(),{id:i}));
  const batch=memo.prepare(paths,bin(),paths.map(()=>0),config,{});
  assert.equal(batch.pairs.length,2); complete(batch);
  assert.equal(new Set(paths.map(p=>p.id)).size,20);
  memo.end(); memo.begin();
  const more=Array.from({length:30},(_,i)=>Object.assign(polygon(),{id:i}));
  assert.equal(memo.prepare(more,bin(),more.map(()=>0),config,{}).pairs.length,0);
});
test('NFP reuse invalidates edited contours, holes, bin dimensions, rotations and rules', () => {
  const memo=createGeometryMemo();
  function run(shape=polygon(),canvas=bin(),settings=config,rotation=0) {
    memo.begin(); const batch=memo.prepare([shape],canvas,[rotation],settings,{}); complete(batch); memo.end(); return batch.pairs.length;
  }
  assert.equal(run(),1); assert.equal(run(),0);
  const changed=polygon(); changed[1].x=11; assert.equal(run(changed),1);
  const hole=polygon(); hole.children=[polygon().map(p=>({x:p.x/2,y:p.y/2}))]; assert.equal(run(hole),1);
  const wider=bin(); wider[1].x=110; assert.equal(run(polygon(),wider),1);
  assert.equal(run(polygon(),bin(),config,90),1);
  for (const rule of ['spacing','curveTolerance','clipperScale','useHoles','exploreConcave']) {
    const value=typeof config[rule]==='boolean' ? !config[rule] : config[rule]+1;
    assert.equal(run(polygon(),bin(),{...config,[rule]:value}),1,rule);
  }
});
test('memory eviction changes work only, never candidate quantities or geometry', () => {
  const cache=boundedCache({maxEntries:1,maxBytes:1024}); cache.set('a',[1]);cache.set('b',[2]);
  assert.equal(cache.get('a'),undefined); assert.deepEqual(cache.get('b'),[2]);
  assert.equal(cache.stats().evictions,1);
  const disabled=createGeometryMemo({maxEntries:0}); disabled.begin();const a=disabled.prepare([polygon()],bin(),[0],config,{});complete(a);
  disabled.begin();assert.equal(disabled.prepare([polygon()],bin(),[0],config,{}).pairs.length,1);
});

test('a compact-placement retry reuses NFP geometry while keeping its layout cache separate', () => {
  const memo=createGeometryMemo();memo.begin();
  const batch=memo.prepare([polygon()],bin(),[0],{...config,compactFixed:false},{});complete(batch);memo.end();memo.begin();
  assert.equal(memo.prepare([polygon()],bin(),[0],{...config,compactFixed:true},{}).pairs.length,0);
});
test('layout keys include physical input, identity and all search rules; R15 changes cannot leak', () => {
  const cache=layouts.create(), piece={id:'m',svgPath:'M0 0H10V10H0Z',cantidad_total:1,rotaciones_permitidas:[0]};
  const key=cache.generarClave([piece],'f',{ancho:100,alto:100},{spacing:2,r15_activo:false});
  for (const change of [{svgPath:'M0 0H11V10H0Z'},{cantidad_total:2},{qty_per_unit:2},{rotaciones_permitidas:[180]},{fabric_id:'other'}]) {
    assert.notEqual(cache.generarClave([{...piece,...change}],'f',{ancho:100,alto:100},{spacing:2,r15_activo:false}),key);
  }
  assert.notEqual(cache.generarClave([piece],'f',{ancho:101,alto:100},{spacing:2,r15_activo:false}),key);
  assert.notEqual(cache.generarClave([piece],'f',{ancho:100,alto:100,tipo:'fijo'},{spacing:2,r15_activo:false}),key);
  assert.notEqual(cache.generarClave([piece],'f',{ancho:100,alto:100},{spacing:2,r15_activo:true}),key);
  assert.notEqual(cache.generarClave([piece],'f',{ancho:100,alto:100},{compactFixed:false}),cache.generarClave([piece],'f',{ancho:100,alto:100},{compactFixed:true}));
  const result={placements:[{x:1}],superMoldesMap:{s:{offset:2}}};cache.guardar(key,result);
  result.placements[0].x=99; const copy=cache.obtener(key);copy.superMoldesMap.s.offset=999;
  assert.equal(cache.obtener(key).placements[0].x,1);assert.equal(cache.obtener(key).superMoldesMap.s.offset,2);
});
test('MCM preserves exact integer arithmetic and reports overflow without inventing a quantity', () => {
  assert.equal(math.calcularMCMArray([12,8]),24);assert.equal(math.calcularMCMArray([11,13]),143);
  assert.throws(()=>math.calcularMCM(0,2));assert.throws(()=>math.calcularMCM(1.5,2));
  assert.throws(()=>math.calcularMCM(Number.MAX_SAFE_INTEGER,2),/rango/);
  assert.throws(()=>math.calcularAreaMolde({ancho:350,alto:450}),/geometría/);
});
test('R15 compares each pair of types once without losing or reordering physical candidates', () => {
  const pieces=Array.from({length:20},(_,i)=>({id:i,svgPath:i%2?'M0 0H100V60H0Z':'M0 0H100V50H0Z',rotaciones_permitidas:[0,180]}));
  let extractions=0, comparisons=0;
  const pairs=borderPairs(pieces,{min_edge_length_mm:20,min_edge_ratio:.7,tolerance_angle_deg:1}, {
    extract(path,min) { extractions++;return detector.extraerBordesRectos(path,min); },
    parallel(a,b,t) {comparisons++;return geometry.sonParalelos(a,b,t);},rotate:geometry.rotarPunto
  });
  assert.equal(extractions,2);assert.ok(comparisons<200);
  assert.ok(pairs.length>190);assert.equal(pairs[0].longitud_compartida,100);
  assert.equal(pairs[0].indice_pieza_a,0);assert.equal(pairs[0].indice_pieza_b,1);
  assert.ok(pairs.every(p=>p.indice_pieza_a<p.indice_pieza_b));
});

test('failed searches remain retryable, cached successes honor cancellation and motor configuration', async () => {
  let calls=0, nextFits=false, lastOptions;
  const nt={crearCacheLayouts:layouts.create,createGeometryMemo,
    async nestOnce(pieces,canvas,options) { calls++;lastOptions=options;return {fitsCompletely:nextFits,placements:[]}; }};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/motor/nestearUnaVez.js'),'utf8'),{NestingTextil:nt,performance,NestingOrientation:require('../src/motor/orientacion')});
  const motor=nt.crearMotorNesting({iteracionesMax:2,configSvgNest:{populationSize:12}});
  const piece={id:'a',svgPath:'M0 0H10V10H0Z'}, canvas={ancho:100,alto:100};
  await motor.nestear([piece],canvas);
  nextFits=true;await motor.nestear([piece],canvas);assert.equal(calls,2);
  await motor.nestear([piece],canvas);assert.equal(calls,2);
  const controller=new AbortController();controller.abort();
  await assert.rejects(motor.nestear([piece],canvas,{signal:controller.signal}),{name:'AbortError'});
  assert.equal(calls,2);assert.equal(lastOptions.populationSize,12);
  assert.equal(motor.configuracion.populationSize,12);
  const different=nt.crearMotorNesting({cache:motor.cache,configSvgNest:{populationSize:6}});
  await different.nestear([piece],canvas);assert.equal(calls,3);
});
