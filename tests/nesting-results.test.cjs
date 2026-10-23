const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const results=require('../src/scripts/nesting-results.js');
const canvases=require('../src/scripts/nesting-canvases.js');
const preflight=require('../src/scripts/nesting-preflight.js');
const adapter=require('../src/engines/svgnest/adapter.js');

function runtime() {
  const sandbox={console:{log(){}},setTimeout,clearTimeout};sandbox.window=sandbox;sandbox.globalThis=sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('src/motor/cacheLayouts.js','utf8'),sandbox);
  ['expandirProducto','particionarPorTela','calculador/evaluadorFranja','calculadorMateriales','constructorReporte','ancla/geometriaMatematica','ancla/candidatosAcomodo','ancla/buscadorCapacidad','ancla/busquedaConfirmada','ancla/subconjuntoValido','ancla/destinosRescate','ancla/cuotaRescate','ancla/salidaGrupo','ancla/sincronizacionCapacidades','ancla/orquestadorRelleno','orquestadorAncla','orquestador'].forEach(file=>vm.runInContext(fs.readFileSync('src/core/'+file+'.js','utf8'),sandbox));
  const nt=sandbox.NestingTextil;
  // Geometry is verified separately by the real browser engine suite; these fixtures exercise counts.
  nt.construirSvgEscenario=t=>t.resultado.svg_element.cloneNode(true);
  nt.calcularAreaPorUnidad=()=>2400;
  return nt;
}
function svgCounts(ids) {
  const svg={setAttribute(){},cloneNode:()=>svgCounts(svg.nodes.map(p=>p.getAttribute())),querySelectorAll:s=>s.includes('data-')?svg.nodes:[]};
  svg.nodes=ids.map(id=>{
    const g={parentElement:svg,remove(){svg.nodes=svg.nodes.filter(p=>p.parentElement!==g);}};
    return {style:{},classList:{contains:()=>false},getAttribute:k=>k==='data-r15-instance'?null:id,hasAttribute:()=>false,parentElement:g};
  });return svg;
}
function fixture(quantity,second=false,round=false) {
  const mold=(id,fabric)=>({id,fabric_id:fabric,svgPath:'M0 0H40V60H0Z',qty_per_unit:1,rotaciones_permitidas:[0]});
  return {materialCatalog:{test:{nombre:'Tela de prueba',densidad_kg_m2:0.18,precio_por_m2:0,ancho_rollo:140,longitud_maxima_rollo:1000}},definicionesProductos:{p:{prioridad:1,moldes:[mold('front','principal'),...(second?[mold('back','secundaria')]:[])]},other:{prioridad:2,moldes:[mold('other','principal')]}},orden:[{producto:'p',cantidad:quantity}],telas:{principal:{material_id:"test",ancho:100,alto:100},...(second?{secundaria:{material_id:"test",ancho:140,alto:100}}:{})},productoRelleno:null,config:{r15_activo:false,redondeo_lienzo:round}};
}
function motor(failResidual=false) {return {calls:[],nestear(pieces,canvas) {
  this.calls.push(pieces);const count=pieces.reduce((n,p)=>n+p.cantidad_total,0);
  const fits=count<=Math.floor(canvas.ancho/40) && !(failResidual && count===1);
  const ids=pieces.flatMap(p=>Array.from({length:fits?p.cantidad_total:0},()=>p.molde_id));
  return Promise.resolve({fitsCompletely:fits,svg_element:svgCounts(ids),placements:ids.map(piece_id=>({piece_id})),porcentaje_uso:fits?count*2400/(canvas.ancho*canvas.alto):0,area_piezas_mm2:fits?count*2400:0});
}};}
for(const [quantity,expected] of [[1,[1,1]],[4,[1,2]],[5,[2,3]]]) test('pedido exacto de '+quantity+' conserva todas las unidades',async()=>{
  const res=await runtime().ejecutarPipeline(fixture(quantity),motor(),{onLog(){}});
  assert.equal(res.total_plantillas,expected[0]);assert.equal(res.total_lienzos_fisicos,expected[1]);
  assert.equal(res.completitud_productos[0].completable,quantity);
});
test('dos telas con redondeo sincronizan 2 y 3 unidades por capa a 6 prendas',async()=>{
  const res=await runtime().ejecutarPipeline(fixture(5,true,true),motor(),{onLog(){}});
  assert.equal(res.sincronizacion_mcm.mcm,6);assert.equal(res.total_lienzos_fisicos,5);
  assert.equal(res.completitud_productos[0].completable,6);
  const model=results.build(res);assert.equal(model.produced,6);assert.equal(model.entries.length,2);assert.equal(model.layers,5);
});
test('dos telas sin redondeo conservan sus cuatro plantillas, sin sumar dos veces la prenda',async()=>{
  const res=await runtime().ejecutarPipeline(fixture(5,true,false),motor(),{onLog(){}});
  const model=results.build(res);assert.equal(model.entries.length,4);assert.equal(model.layers,5);assert.equal(model.produced,5);
});
test('rescate explícitamente desactivado no busca otra prenda de prioridad 2',async()=>{
  const nt=runtime();nt.ejecutarEtapaRelleno=()=>{throw Error('No debe llamarse');};
  await nt.ejecutarPipeline(fixture(5),motor(),{onLog(){}});
});
test('un residual fallido recupera conjuntos completos del estándar confirmado',async()=>{
  const result=await runtime().ejecutarPipeline(fixture(5),motor(true),{onLog(){}});
  assert.equal(result.completitud_productos[0].completable,5);
  assert.equal(result.gruposPorTela[0].plantillas[1].resultado.svg_element.nodes.length,1);
});
test('errores de motor y cancelación no se interpretan como falta de capacidad',async()=>{
  const error=Object.assign(Error('cancelado'),{name:'AbortError'});
  await assert.rejects(runtime().ejecutarPipeline(fixture(5),{nestear(){return Promise.reject(error);}},{onLog(){}}),{name:'AbortError'});
});
test('MCM no admite una tela donde no cabe ningún conjunto',async()=>{
  const input=fixture(5,true,true);input.telas.secundaria.ancho=20;
  await assert.rejects(runtime().ejecutarPipeline(input,motor(),{onLog(){}}),/No cabe/);
});
test('el reporte cuenta moldes colocados, sin asumir que se completó la orden',()=>{
  const nt=runtime(), input=fixture(5);
  const c=nt.calcularCompletitud(input.definicionesProductos,input.orden,[{fabric_id:'principal',repeticiones:2,resultado:{placements:[{piece_id:'front'}]}}],[]);
  assert.equal(c[0].completable,2);
});
test('cantidades fraccionarias, cero e infinitas son rechazadas',()=>{
  const nt=runtime();for(const q of [0,-1,1.5,Infinity,NaN]) {const f=fixture(q);assert.throws(()=>nt.expandirOrden(f.definicionesProductos,f.orden));}
});

function rescueFixture(){
  const input=fixture(5,true,false);
  input.definicionesProductos.other.moldes.push({...input.definicionesProductos.other.moldes[0],id:'other-back',qty_per_unit:2});
  input.productoRelleno={producto:'other'};
  input.config={...input.config,franja_devolucion_min_pct:100,buscarMaximoRelleno:true,spacing:0};
  return input;
}
function rescueMotor(missing=false){return {nestear(pieces,canvas){
  const primary=pieces.filter(p=>!p.molde_id.startsWith('other'));
  const rescue=pieces.filter(p=>p.molde_id.startsWith('other'));
  const fits=primary.reduce((n,p)=>n+p.cantidad_total,0)<=Math.floor(canvas.ancho/40)&&rescue.every(p=>p.cantidad_total<=p.qty_per_unit);
  const ids=pieces.flatMap(p=>Array.from({length:fits?p.cantidad_total:0},()=>p.molde_id)).filter(id=>!(missing&&id==='other-back'));
  const area=ids.reduce((n,id)=>n+(id.startsWith('other')?200:2400),0);
  return Promise.resolve({fitsCompletely:fits,svg_element:svgCounts(ids),area_piezas_mm2:area,porcentaje_uso:area/(canvas.ancho*canvas.alto)});
}};}
test('rescue explores standard and residual on both canvases of the same SQL material',async()=>{
  const nt=runtime(),input=rescueFixture();nt.calcularAreaPorUnidad=molds=>molds[0].id.startsWith('other')?600:2400;
  nt.prepararDestinosRescate(input.definicionesProductos.other,input.telas,{}, {},preflight.rotations);
  const result=await nt.ejecutarPipeline(input,rescueMotor(),{onLog(){}});
  assert.equal(result.cuota_rescate.completas,5);
  assert.equal(result.completitud_rescate[0].completable,5);
  assert.equal(result.gruposPorTela.flatMap(g=>g.plantillas).length,4);
  result.gruposPorTela.forEach(g=>g.plantillas.forEach(t=>assert.equal(t.resultado_relleno.unidades_colocadas_por_lienzo,1)));
});
test('a candidate claiming success but missing one panel cannot place any incomplete P2 garment',async()=>{
  const nt=runtime(),input=rescueFixture();nt.calcularAreaPorUnidad=molds=>molds[0].id.startsWith('other')?600:2400;
  nt.prepararDestinosRescate(input.definicionesProductos.other,input.telas,{}, {},preflight.rotations);
  const result=await nt.ejecutarPipeline(input,rescueMotor(true),{onLog(){}});
  assert.equal(result.cuota_rescate.completas,0);assert.equal(result.completitud_rescate[0].completable,0);
  assert.equal(result.completitud_productos[0].completable,5);
});
test('different SQL materials do not silently receive rescue assigned to the principal material',async()=>{
  const nt=runtime(),input=rescueFixture();input.telas.secundaria.material_id='another';
  input.materialCatalog.another={...input.materialCatalog.test,nombre:'Otra tela'};
  nt.calcularAreaPorUnidad=molds=>molds[0].id.startsWith('other')?600:2400;
  nt.prepararDestinosRescate(input.definicionesProductos.other,input.telas,{}, {},preflight.rotations);
  const result=await nt.ejecutarPipeline(input,rescueMotor(),{onLog(){}});
  assert.equal(result.cuota_rescate.completas,3);
  assert.ok(result.gruposPorTela.find(g=>g.fabric_id==='secundaria').plantillas.every(t=>!t.resultado_relleno?.unidades_colocadas_por_lienzo));
});
test('fixed P2 quantity remains global across compatible canvases and their repetitions',async()=>{
  const nt=runtime(),input=rescueFixture();input.config.buscarMaximoRelleno=false;input.config.cantidadFijaRelleno=3;
  nt.calcularAreaPorUnidad=molds=>molds[0].id.startsWith('other')?600:2400;
  nt.prepararDestinosRescate(input.definicionesProductos.other,input.telas,{}, {},preflight.rotations);
  const result=await nt.ejecutarPipeline(input,rescueMotor(),{onLog(){}});
  assert.equal(result.cuota_rescate.completas,3);assert.equal(result.completitud_rescate[0].completable,3);
});
test('hilo y giros se intersectan por lienzo, sin agregar rotaciones',()=>{
  assert.deepEqual(preflight.rotations([0,90,180,270],{respetarHilo:true,hilo:'largo'}),[0,180]);
  assert.deepEqual(preflight.rotations([0,90,180,270],{respetarHilo:true,hilo:'ancho'}),[90,270]);
  assert.throws(()=>preflight.rotations([0,180],{respetarHilo:true,hilo:'ancho'}));
});
test('el adaptador conserva polígonos y no inventa cuadrados si falta geometría',()=>{
  const input=adapter.buildInput([{id:'p',cantidad_total:2,poligono:[{x:0,y:0},{x:42.25,y:0},{x:0,y:30}]}],{ancho:100.125,alto:200.25});
  assert.equal(input.total,2);assert.match(input.svg,/42.25/);assert.equal(input.width,100.125);
  assert.throws(()=>adapter.buildInput([{id:'missing'}],{ancho:100,alto:100}),/geometría/);
});
test('la conversión de lienzos conserva décimas de milímetro y no cambia la tela desconocida',()=>{
  const state=canvases.createState();state.principal.ancho=160.125;
  const fabrics=[{id:state.principal.telaId,material_id:'a',gramaje_g:180,precio_m:0,ancho_m:1.6,ancho_cm:160,largo_cm:250}];
  assert.equal(canvases.buildInput(state,fabrics,{},false).telas.principal.ancho,1561.25);
  state.principal.telaId='missing';assert.throws(()=>canvases.buildInput(state,fabrics,{},false));assert.equal(state.principal.telaId,'missing');
});
test('el marco físico agrega márgenes exteriores sin escalar el área útil ni los moldes',()=>{
  const entry={width:1500,height:2500,cutHeight:1000,margins:{measurement:'useful',lateral:2,superior:1,inferior:1,usarOrillos:true}};
  assert.deepEqual(results.physicalFrame(entry),{width:1520,height:2520,left:10,top:10,bottom:10,cut:1020});
  assert.deepEqual(results.physicalFrame({...entry,margins:undefined}),{width:1500,height:2500,left:0,top:0,bottom:0,cut:1000});
});

test('el marco nuevo conserva 150 × 150 totales y coloca 146 × 146 útiles a 2 cm de los bordes',()=>{
  const entry={width:1460,height:1460,cutHeight:1000,margins:{measurement:'gross',ancho:150,largo:150,lateral:2,superior:2,inferior:2,usarOrillos:true}};
  assert.deepEqual(results.physicalFrame(entry),{width:1500,height:1500,left:20,top:20,bottom:20,cut:1040});
  assert.deepEqual(results.physicalFrame({...entry,cutHeight:1460}).cut,1500);
});
test('un resultado vacío o incompleto nunca se presenta como un corte válido',()=>{
  assert.throws(()=>results.build({gruposPorTela:[]}));
  assert.throws(()=>results.build({gruposPorTela:[{canvas:{ancho:100,alto:200},plantillas:[{resultado:{fitsCompletely:false}}]}]}));
});
test('aprovechamiento neto pondera área y repeticiones; distingue P1, P2 y la franja devuelta',()=>{
  const t=(primary,fill,cut,repeticiones)=>({resultado:{fitsCompletely:true,area_piezas_mm2:primary},repeticiones,unidades_por_plantilla:1,
    resultado_relleno:{unidades_colocadas_por_lienzo:1,resultado_combinado:{area_piezas_mm2:primary+fill,principal_fijo:true}},
    evaluacion_franja:{corte_30:true,punto_corte_mm:cut}});
  const model=results.build({gruposPorTela:[{fabric_id:'principal',canvas:{ancho:100,alto:200},plantillas:[t(5000,1000,100,3),t(2000,500,50,1)]}]});
  assert.equal(model.efficiency,20500/35000*100);assert.equal(model.fullEfficiency,20500/80000*100);
  assert.equal(model.primaryEfficiency,17000/35000*100);assert.equal(model.rescueEfficiency,3500/35000*100);
  assert.equal(model.returnedArea,.045);assert.equal(model.entries[0].principalFixed,true);
});
test('un aprovechamiento imposible no se disimula limitándolo a 100%',()=>{
  assert.throws(()=>results.build({gruposPorTela:[{fabric_id:'principal',canvas:{ancho:100,alto:100},plantillas:[{repeticiones:1,unidades_por_plantilla:1,resultado:{fitsCompletely:true,area_piezas_mm2:10001}}]}]}),/excede/);
});

test('100 prendas sin redondeo: solo un estándar repetido 33 veces y un residual',async()=>{
  const input=fixture(100);input.telas.principal.ancho=140;
  const res=await runtime().ejecutarPipeline(input,motor(),{onLog(){}});
  const plans=res.gruposPorTela[0].plantillas;
  assert.equal(plans.length,2);assert.equal(plans[0].unidades_por_plantilla,3);assert.equal(plans[0].repeticiones,33);
  assert.equal(plans[1].unidades_por_plantilla,1);assert.equal(plans[1].repeticiones,1);
  assert.equal(res.completitud_productos[0].completable,100);
});

test('el rescate que usa dos telas cuenta prendas completas una sola vez',async()=>{
  const input=fixture(1,true);input.definicionesProductos.other.moldes.push({id:'fill_back',fabric_id:'secundaria',svgPath:'M0 0H40V60H0Z',qty_per_unit:1,rotaciones_permitidas:[0]});
  input.productoRelleno={producto:'other'};input.config.buscarMaximoRelleno=false;input.config.cantidadFijaRelleno=1;
  const res=await runtime().ejecutarPipeline(input,motor(),{onLog(){}});
  assert.equal(res.completitud_rescate[0].completable,1);assert.equal(results.build(res).rescueUnits,1);
});
