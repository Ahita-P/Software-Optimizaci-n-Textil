const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const piece={molde_id:'a',cantidad_total:2,svgPath:'M0 0H10V10H0Z',rotaciones_permitidas:[0,180]};
const grouped={piezasParaMotor:[{id:'SM',cantidad_total:1}],superMoldesMap:{SM:{}},metricas:{pares:1}};
function layout(height=40,count=2){return {fitsCompletely:true,height,svg_element:{querySelectorAll:()=>Array.from({length:count},()=>({style:{},classList:{contains:()=>false},getAttribute:key=>key==='data-molde'?'a':null}))}};}
function setup(run){
 const calls=[],nt={aplicarDesempaquetadoR15:r=>r,validarPlano(r){if(r.invalid)throw Error('colisión');},
  calcularBoundingBoxGlobalPiezas:({resultado:r})=>({minX:0,minY:0,maxY:r.height,width:20,height:r.height})};
 vm.runInNewContext(fs.readFileSync('src/core/ancla/candidatosAcomodo.js','utf8'),{NestingTextil:nt});
 return {nt,calls,options:{piezas:[piece],preparado:grouped,canvas:{ancho:100,alto:100,tipo:'rollo'},
  opcionesMotor:{spacing:2,rotations:2},motor:{async nestear(p,c,o){calls.push({p,c,o});return run(p,c,o);}}}};
}
test('R15 failure retries physical pieces without disabling grouping in subsequent capacity probes',async()=>{
 const s=setup(p=>p===grouped.piezasParaMotor?{fitsCompletely:false}:layout()),state={};
 const r=await s.nt.evaluarAcomodos({...s.options,estado:state});
 assert.equal(r.layout.fitsCompletely,true);assert.equal(r.prepared.superMoldesMap.SM,undefined);
 assert.equal(s.calls.length,2);assert.equal(s.calls[1].p[0],piece);assert.equal(s.calls[1].o,s.options.opcionesMotor);
 assert.equal(state.libre,undefined);await s.nt.evaluarAcomodos({...s.options,estado:state});assert.equal(s.calls.length,4);
 assert.equal(s.calls[2].p,grouped.piezasParaMotor);
});
test('a valid grouped capacity does not spend another solve',async()=>{
 const s=setup(()=>layout());const r=await s.nt.evaluarAcomodos(s.options);
 assert.equal(s.calls.length,1);assert.equal(r.prepared,grouped);
});
test('a selective fallback retains useful R15 pairs instead of freeing every mold',async()=>{
 const partial={piezasParaMotor:[{id:'compact-pair'}],superMoldesMap:{pair:{}},metricas:{}};
 const s=setup(p=>p===grouped.piezasParaMotor?{fitsCompletely:false}:layout(p===partial.piezasParaMotor?20:30));
 s.nt.flexibilizarSuperMoldes=()=>partial;
 const r=await s.nt.evaluarAcomodos({...s.options,compararCompletos:true});
 assert.equal(r.prepared,partial);assert.equal(r.layout.estrategia_acomodo,'r15-selectivo');assert.equal(s.calls.length,2);
});
test('equal consumption favors real shared cutting; a shorter loose plan still wins',async()=>{
 for(const freeHeight of [40,39]){
  const s=setup(p=>layout(p===grouped.piezasParaMotor?40:freeHeight));
  s.nt.aplicarDesempaquetadoR15=(r,map)=>({...r,metricas_r15:{longitud_compartida_mm:map.SM?350:0}});
  const r=await s.nt.evaluarAcomodos({...s.options,compararCompletos:true});
  assert.equal(r.layout.estrategia_acomodo,freeHeight===40?'r15':'piezas-libres');
 }
});
test('final comparison reuses a failed probe only for that exact physical input',async()=>{
 const s=setup(p=>p===grouped.piezasParaMotor?{fitsCompletely:false}:layout()),state={};
 await s.nt.evaluarAcomodos({...s.options,estado:state});assert.equal(s.calls.length,2);
 await s.nt.evaluarAcomodos({...s.options,estado:state,compararCompletos:true});assert.equal(s.calls.length,3);
 await s.nt.evaluarAcomodos({...s.options,canvas:{ancho:100,alto:120,tipo:'rollo'},estado:state,compararCompletos:true});
 assert.equal(s.calls.length,5);
});
test('a one-layer comparison selects shorter roll consumption, never an incomplete or colliding alternative',async()=>{
 for(const alternative of [layout(20),layout(20,1),{...layout(20),invalid:true}]){
  const s=setup(p=>p===grouped.piezasParaMotor?layout(40):alternative);
  const r=await s.nt.evaluarAcomodos({...s.options,compararCompletos:true});
  assert.equal(s.calls.length,2);assert.equal(r.layout.height,alternative.invalid||alternative.svg_element.querySelectorAll().length<2?40:20);
 }
});
test('cancellation propagates immediately without launching an alternative',async()=>{
 const s=setup(()=>{const e=Error('cancelado');e.name='AbortError';throw e;});
 await assert.rejects(s.nt.evaluarAcomodos(s.options),{name:'AbortError'});assert.equal(s.calls.length,1);
});
test('new R15 retains legal pairs and requests harmonic rows even when free packing would be shorter',async()=>{
 const s=setup(p=>layout(p===grouped.piezasParaMotor?40:20));
 const result=await s.nt.evaluarAcomodos({...s.options,config:{r15_activo:true},compararCompletos:true});
 assert.equal(result.prepared,grouped);assert.equal(result.layout.estrategia_acomodo,'r15-armonica');
 assert.equal(s.calls.length,1);assert.equal(s.calls[0].o.disposicionArmonica,'armonica-2');
});
test('a failed multi-garment harmonic capacity reduces quantity instead of discarding its pairs',async()=>{
 const s=setup(()=>({fitsCompletely:false}));
 const result=await s.nt.evaluarAcomodos({...s.options,config:{r15_activo:true}});
 assert.equal(result.layout.fitsCompletely,false);assert.equal(s.calls.length,1);
});
test('R16 restores a verified harmonic candidate if unpacked physical contours fail validation',async()=>{
 const s=setup((p,c,o)=>({...layout(o.r16_encaje_armonico?20:40),invalid:o.r16_encaje_armonico}));
 const result=await s.nt.evaluarAcomodos({...s.options,config:{r15_activo:true,r16_encaje_armonico:true}});
 assert.equal(result.layout.height,40);assert.equal(s.calls.length,2);
 assert.equal(s.calls[0].o.r16_encaje_armonico,true);assert.equal(s.calls[1].o.r16_encaje_armonico,false);
 assert.equal(s.calls[0].p,s.calls[1].p);assert.equal(result.prepared,grouped);
});
test('extra grouping cannot override a shorter P1 layout that retains the useful pair',async()=>{
 const partial={piezasParaMotor:[{id:'long-pair'}],superMoldesMap:{pair:{}},metricas:{}};
 const s=setup(p=>layout(p===partial.piezasParaMotor?20:40));s.nt.flexibilizarSuperMoldes=()=>partial;
 s.nt.aplicarDesempaquetadoR15=(r,map)=>({...r,metricas_r15:{moldes_juntados:map.SM?4:2,longitud_compartida_mm:map.SM?800:600}});
 const result=await s.nt.evaluarAcomodos({...s.options,config:{r15_activo:true},compararCompletos:true});
 assert.equal(result.prepared,partial);assert.equal(result.layout.height,20);
});
test('a single complete garment may release an impossible grouping while keeping harmonic placement',async()=>{
 const s=setup(p=>p===grouped.piezasParaMotor?{fitsCompletely:false}:layout());
 const result=await s.nt.evaluarAcomodos({...s.options,piezas:[{...piece,qty_per_unit:2}],config:{r15_activo:true}});
 assert.ok(result.layout.fitsCompletely);assert.equal(s.calls.length,2);
 assert.ok(s.calls.every(c=>c.o.disposicionArmonica==='armonica-2'));
});
test('unpacking an accepted R15 layout twice preserves its shared-edge metrics',()=>{
 let calls=0;const nt={desempaquetarSuperMoldes(){calls++;return {length:12};},calcularMetricasCorteCompartido:i=>({longitud_compartida_m:i.length})};
 vm.runInNewContext(fs.readFileSync('src/core/ancla/geometriaMatematica.js','utf8'),{NestingTextil:nt});
 const r=layout();nt.aplicarDesempaquetadoR15(r,{SM:{}},true);nt.aplicarDesempaquetadoR15(r,{SM:{}},true);
 assert.equal(calls,1);assert.equal(r.metricas_r15.longitud_compartida_m,12);
});
test('fixed-primary rescue retries a compact placement and still rejects incomplete rescue garments',async()=>{
 const nt={calcularArrayRotaciones:()=>[0,180],calcularAreaPorUnidad:()=>10,
  prepararAnclaFija:()=>({piezasParaMotor:[{id:'p',fixedPosition:{x:0,y:0}}],superMoldesMap:{}}),
  aplicarDesempaquetadoR15:r=>r,calcularBoundingBoxGlobalPiezas:()=>({maxY:10}),validarPlano(){},
  async buscarCapacidadConfirmada({probar}){let r=await probar(1,1);if(!r.fitsCompletely)r=await probar(1,2);return {capacidad:r.fitsCompletely?1:0,resultadoLayout:r,pruebas:2};}};
 vm.runInNewContext(fs.readFileSync('src/core/ancla/orquestadorRelleno.js','utf8'),{NestingTextil:nt});
 for(const count of [1,2]){
  const seen=[],template={repeticiones:1,unidades_por_plantilla:1,evaluacion_franja:{punto_corte_mm:20},resultado:{area_piezas_mm2:20}};
  const r=await nt.ejecutarEtapaRelleno({plantillas:[template],moldesRelleno:[{id:'a',qty_per_unit:2}],moldesAncla:[{id:'p'}],
   productoRellenoId:'hat',canvas:{ancho:30,alto:30,tipo:'rollo'},config:{orientacion_acomodo:'top'},motor:{async nestear(p,c,o){
    seen.push(o.compactFixed);return o.compactFixed?{...layout(10,count),svg_element:{...layout(10,count).svg_element,setAttribute(){}}}:{fitsCompletely:false};}}});
  assert.deepEqual(seen,count===2?[false,true,true]:[false,true]);assert.equal(r.total_unidades_colocadas,count===2?1:0);
 }
});
test('a rescue retry releases only P2 groups and keeps the verified primary pieces fixed',async()=>{
 const pinned=[{molde_id:'p',fixedPosition:{x:0,y:0}}],group={molde_id:'SM_FILL',cantidad_total:1},seen=[];
 const nt={calcularArrayRotaciones:()=>[0,180],calcularAreaPorUnidad:()=>10,
  prepararAnclaFija:()=>({piezasParaMotor:pinned,superMoldesMap:{}}),
  crearSuperMoldes:()=>({piezasParaMotor:[group],superMoldesMap:{SM_FILL:{}}}),
  aplicarDesempaquetadoR15:r=>r,calcularBoundingBoxGlobalPiezas:()=>({maxY:10}),validarPlano(){},
  async buscarCapacidadConfirmada({probar}){await probar(1,1);return {capacidad:1,resultadoLayout:await probar(1,2),pruebas:2};}};
 vm.runInNewContext(fs.readFileSync('src/core/ancla/orquestadorRelleno.js','utf8'),{NestingTextil:nt});
 const result=await nt.ejecutarEtapaRelleno({plantillas:[{repeticiones:1,unidades_por_plantilla:1,resultado:{area_piezas_mm2:20},evaluacion_franja:{punto_corte_mm:20}}],
  moldesRelleno:[{id:'a',qty_per_unit:2}],moldesAncla:[{id:'p'}],productoRellenoId:'hat',canvas:{ancho:30,alto:30,tipo:'rollo'},
  config:{orientacion_acomodo:'top',r15_activo:true,r15_relleno_activo:true},motor:{async nestear(p){
   seen.push(p);return p.includes(group)?{fitsCompletely:false}:{...layout(10,2),svg_element:{...layout(10,2).svg_element,setAttribute(){}}};}}});
 assert.equal(seen.length,3);assert.ok(seen.every(p=>p[0]===pinned[0]));
 assert.equal(seen[1][1].molde_id,'a');assert.equal(seen[1][1].cantidad_total,2);assert.equal(result.total_unidades_colocadas,1);
});
