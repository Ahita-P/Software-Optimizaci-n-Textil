const test=require('node:test'),assert=require('node:assert/strict');
const coupling=require('../src/core/alineador/acopladorSuperMoldes');
const policy=require('../src/core/alineador/politicaSuperMoldes');
const envelope=require('../src/core/alineador/envolventeSuperMolde');
const geometry=require('../src/core/alineador/geometriaSvg');
const collision=require('../src/core/alineador/validadorColisiones');
const clipper=collision.obtenerClipperLib();
const canvas={ancho:1500,alto:2500};
const rect='M0 0H200V400H0Z',sleeve='M0 0H100L200 400H0Z';
const piece=(id,path=rect,quantity=2,rotations=[0,180])=>({molde_id:id,svgPath:path,cantidad_total:quantity,rotaciones_permitidas:rotations});
function counts(prepared){
 const result={};prepared.piezasParaMotor.forEach(p=>{
  const group=prepared.superMoldesMap[p.molde_id];
  if(group)group.componentes.forEach(c=>result[c.molde_id]=(result[c.molde_id]||0)+1);
  else result[p.molde_id]=(result[p.molde_id]||0)+p.cantidad_total;
 });return result;
}
function area(path){return Math.abs(clipper.Clipper.Area(geometry.parsearVerticesSvg(path).map(p=>({X:p.x,Y:p.y}))));}
function verify(prepared){
 for(const group of Object.values(prepared.superMoldesMap)){
  assert.ok(group.rotaciones_permitidas.length);
  for(const rotation of group.rotaciones_permitidas)for(const c of group.componentes){
   assert.ok(c.rotaciones_permitidas.some(r=>policy.equalAngle(r,rotation+c.rotacion_deg)),JSON.stringify({rotation,c}));
  }
  for(let i=0;i<group.componentes.length;i++)for(let j=i+1;j<group.componentes.length;j++){
   const a=group.componentes[i],b=group.componentes[j];
   assert.equal(collision.poligonosSeSolapan(geometry.parsearVerticesSvg(a.svgPath),a.rotacion_deg,a.offset_x,a.offset_y,
    geometry.parsearVerticesSvg(b.svgPath),b.rotacion_deg,b.offset_x,b.offset_y,clipper),false);
  }
  const union=prepared.piezasParaMotor.find(p=>p.molde_id===group.id).svgPath;
  const sum=group.componentes.reduce((n,c)=>n+area(c.svgPath),0);
  assert.ok(Math.abs(area(union)-sum)<.2,'La envolvente conserva toda el área de los componentes');
 }
}
test('complementary sleeve geometry forms a compact pair and shares the actual long edge',()=>{
 const result=coupling.crearSuperMoldes([piece('sleeve',sleeve)],canvas,{activar_cascada:false});
 assert.equal(result.metricas.moldes_juntados,2);assert.deepEqual(counts(result),{sleeve:2});
 const group=Object.values(result.superMoldesMap)[0];
 assert.ok(group.calidad.ratio<.8);assert.ok(result.metricas.longitud_compartida_mm>400);verify(result);
});
test('a one-way drawing never gains a forbidden half-turn from grouping',()=>{
 const result=coupling.crearSuperMoldes([piece('oneway',sleeve,2,[0])],canvas);
 verify(result);for(const g of Object.values(result.superMoldesMap))assert.deepEqual(g.rotaciones_permitidas,[0]);
});
test('harmonic long-edge pairing keeps unequal complementary panels aligned, even with a larger bounding box',()=>{
 const a='M0 0H100V620Q50 700 0 620Q80 300 0 0Z',b='M0 0H110Q30 300 110 600H0Z';
 const input=[piece('first',a,1,[0]),piece('second',b,1,[0])];
 const prepared=coupling.crearSuperMoldes(input,canvas,{activar_cascada:false,priorizar_borde_largo:true});
 assert.deepEqual(counts(prepared),{first:1,second:1});assert.equal(prepared.metricas.moldes_juntados,2);
 const group=Object.values(prepared.superMoldesMap)[0];
 assert.equal(group.lineas_compartidas.length,1);assert.ok(Math.abs(group.lineas_compartidas[0].longitud-600)<1e-6);
 assert.ok(group.calidad.ratio>1);assert.ok(group.calidad.union.principal);
 assert.ok(group.calidad.union.desfase_extremos<1e-6);assert.ok(group.calidad.union.desfase_superior<1e-6);
 assert.ok(group.componentes.every(c=>c.rotacion_deg===0));assert.equal(group.lineas_compartidas[0].referencia,true);
 assert.deepEqual(group.componentes.map(c=>c.svgPath),[a,b]);
});
test('harmonic relaxation releases weak short-edge chains and preserves the useful long-edge pair',()=>{
 const input=[piece('body','M0 0Q200 -100 400 0Q200 300 400 600H300Q200 300 0 0Z'),piece('panel',sleeve)];
 const prepared=coupling.crearSuperMoldes(input,canvas,{priorizar_borde_largo:true});
 const selected=coupling.flexibilizar(prepared,input,canvas,{conservar_parejas:true});
 assert.deepEqual(counts(selected),{body:2,panel:2});
 assert.ok(Object.values(selected.superMoldesMap).every(g=>g.calidad.union.principal));
 assert.ok(Object.values(selected.superMoldesMap).some(g=>g.componentes.every(c=>c.molde_id==='panel')));
});
test('group rotations account for relative rotations, including different per-mold allowed sets',()=>{
 assert.deepEqual(policy.rotations([{rotaciones_permitidas:[90],rotacion_deg:0},{rotaciones_permitidas:[270],rotacion_deg:180}]),[90]);
 assert.deepEqual(policy.rotations([{rotaciones_permitidas:[0],rotacion_deg:0},{rotaciones_permitidas:[90],rotacion_deg:180}]),[]);
 const result=coupling.crearSuperMoldes([piece('a',rect,1,[90]),piece('b',rect,1,[270])],{ancho:1000,alto:250});
 assert.equal(result.metricas.moldes_juntados,2);verify(result);
});
test('a group may fit only after its legal rotation and is not rejected in the local frame',()=>{
 const result=coupling.crearSuperMoldes([piece('rotated',rect,2,[90])],{ancho:1000,alto:250});
 assert.equal(result.metricas.moldes_juntados,2);verify(result);
});
test('cascade preserves counts, stays small and uses only exposed portions of shared edges',()=>{
 const result=coupling.crearSuperMoldes([piece('many',rect,15)],canvas);
 assert.deepEqual(counts(result),{many:15});verify(result);
 assert.ok(Object.values(result.superMoldesMap).every(g=>g.componentes.length<=4));
 const triple=coupling.crearSuperMoldes([piece('three',rect,3)],canvas);
 const group=Object.values(triple.superMoldesMap)[0];assert.equal(group.componentes.length,3);
 assert.equal(group.lineas_compartidas.length,2);
 assert.ok(group.lineas_compartidas.every(l=>l.componentes.length===2));
});
test('relaxation keeps compact sleeve pairs, releases neutral groups and retains every mold',()=>{
 const input=[piece('sleeve',sleeve),piece('other','M0 0H500V600H0Z',3)];
 const result=coupling.crearSuperMoldes(input,canvas),flex=coupling.flexibilizar(result,input,canvas);
 assert.deepEqual(counts(flex),{sleeve:2,other:3});verify(flex);
 assert.ok(Object.values(flex.superMoldesMap).some(g=>g.componentes.every(c=>c.molde_id==='sleeve')));
 assert.ok(Object.values(flex.superMoldesMap).every(g=>g.componentes.length===2&&g.calidad.ratio<1));
});
test('opposite winding, scientific coordinates and arbitrary names do not change compatibility',()=>{
 const input=[piece('x','M0 0H2e2V4e2H0Z',1),piece('unrelated','M0 0V400H200V0Z',1)];
 const result=coupling.crearSuperMoldes(input,canvas);
 assert.equal(result.metricas.moldes_juntados,2);verify(result);
});
test('unsupported and compound paths keep their original geometry, identity and quantity',()=>{
 const input=[piece('arc','M0 0H200A100 100 0 0 1 0 0Z',3),piece('hole','M0 0H200V400H0Z M10 10H20V20H10Z',2),
  {molde_id:'polygon',poligono:[{x:0,y:0},{x:10,y:0},{x:0,y:10}],cantidad_total:2,rotaciones_permitidas:[0]}];
 const result=coupling.crearSuperMoldes(input,canvas);
 assert.deepEqual(counts(result),{arc:3,hole:2,polygon:2});assert.equal(result.metricas.moldes_juntados,0);
 assert.deepEqual(result.piezasParaMotor.find(p=>p.molde_id==='polygon').poligono,input[2].poligono);
});
test('disconnected islands cannot silently disappear behind the largest envelope',()=>{
 assert.equal(envelope({componentes:[{svgPath:rect},{svgPath:rect,offset_x:1000}]}),null);
});
test('a simplified curved envelope covers every component without changing the physical paths',()=>{
 const path='M0 0C0 -100 200 -100 200 0V400H0Z';
 const prepared=coupling.crearSuperMoldes([piece('curved',path)],canvas);
 assert.equal(prepared.metricas.moldes_juntados,2);
 for(const group of Object.values(prepared.superMoldesMap)){
  const outer=geometry.parsearVerticesSvg(prepared.piezasParaMotor.find(p=>p.molde_id===group.id).svgPath)
   .map(p=>({X:Math.round(p.x*1000),Y:Math.round(p.y*1000)}));
  for(const c of group.componentes){
   assert.equal(c.svgPath,path);
   const polygon=geometry.parsearVerticesSvg(c.svgPath).map(p=>{
    const v=geometry.rotarPunto(p.x,p.y,c.rotacion_deg);return {X:Math.round((v.x+c.offset_x)*1000),Y:Math.round((v.y+c.offset_y)*1000)};
   });
   const diff=new clipper.Clipper(),missing=[];diff.AddPath(polygon,clipper.PolyType.ptSubject,true);diff.AddPath(outer,clipper.PolyType.ptClip,true);
   diff.Execute(clipper.ClipType.ctDifference,missing,clipper.PolyFillType.pftNonZero,clipper.PolyFillType.pftNonZero);
   assert.ok(missing.reduce((n,p)=>n+Math.abs(clipper.Clipper.Area(p)),0)<=1);
  }
 }
});
test('partial shared edges remain available only on their unused lengths',()=>{
 const group={componentes:[{id_unico:'a',svgPath:rect,offset_x:0,offset_y:0}],lineas_compartidas:[{
  inicio:{x:200,y:100},fin:{x:200,y:300},longitud:200}]};
 const edges=coupling.obtenerBordesExteriorSuperMolde(group,50).filter(e=>Math.abs(e.inicio.x-200)<1e-6&&Math.abs(e.fin.x-200)<1e-6);
 assert.equal(edges.length,2);assert.ok(edges.every(e=>Math.abs(e.longitud-100)<1e-6));
});
test('unplaced groups do not create fictitious savings, and SM_1 does not match SM_10',()=>{
 const unpack=require('../src/core/alineador/desempaquetadorSuperMoldes');
 const group=(id,length)=>({id,componentes:[{},{}],lineas_compartidas:[{inicio:{x:0,y:0},fin:{x:length,y:0},longitud:length}]});
 const map={SM_1:group('SM_1',100),SM_10:group('SM_10',250)};
 assert.equal(unpack.desempaquetarSuperMoldes({placements:[]},map).moldes_juntados,0);
 const actual=unpack.desempaquetarSuperMoldes({placements:[{piece_id:'SM_10',x:5,y:7,rotation_deg:90}]},map);
 assert.equal(actual.lineas_compartidas_absolutas.length,1);assert.equal(actual.lineas_compartidas_absolutas[0].longitud,250);
 assert.ok(Math.abs(actual.lineas_compartidas_absolutas[0].y2-257)<1e-8);
});
test('nearly straight polylines cannot claim a fictitious common cutting line',()=>{
 const g=policy.create(canvas,{min_edge_length_mm:50}),p=piece('a','M0 0L200 1L400 0V200H0Z',1);
 p.id_unico='a';const b={...piece('b','M0 0H400V200H0Z',1),id_unico:'b'};
 const fake={inicio:{x:0,y:0},fin:{x:400,y:0},longitud:400};
 const other={inicio:{x:400,y:200},fin:{x:0,y:200},longitud:400};
 assert.equal(g.attach({componentes:[p],lineas_compartidas:[]},b,fake,other,0),null);
});
test('a shared subsegment stays valid when the closing vertex lies beyond its ends',()=>{
 const g=policy.create(canvas),component={svgPath:'M400 0V200H0V0Z'};
 assert.equal(g.covers(component,{inicio:{x:50,y:0},fin:{x:350,y:0},longitud:300}),true);
});
