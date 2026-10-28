const test=require('node:test'),assert=require('node:assert/strict');
const units=require('../src/scripts/nesting-spacing');
const coupling=require('../src/core/alineador/acopladorSuperMoldes');
const collisions=require('../src/core/alineador/validadorColisiones');
const geometry=require('../src/core/alineador/geometriaSvg');
const rect='M0 0H100V200H0Z',canvas={ancho:1000,alto:1000};
const piece=n=>({molde_id:'panel',svgPath:rect,cantidad_total:n,rotaciones_permitidas:[0]});
function physical(c){
 const polygon=geometry.parsearVerticesSvg(c.svgPath).map(p=>{
  const v=geometry.rotarPunto(p.x,p.y,c.rotacion_deg);
  return {X:Math.round((v.x+c.offset_x)*1000),Y:Math.round((v.y+c.offset_y)*1000)};
 });
 return collisions.prepararSeparacion([polygon],20);
}
test('centimetres convert to millimetres once and reject invalid distances',()=>{
 assert.equal(units.toMm('2'),20);assert.equal(units.toMm('.2'),2);assert.equal(units.toMm('0'),0);
 assert.equal(units.toMm('1.25'),12.5);assert.equal(units.fromMm(2),.2);assert.equal(units.formatMm(20),'2 cm');
 for(const value of ['',null,-1,Infinity,NaN])assert.throws(()=>units.toMm(value),/separación/);
});
test('legacy draft values keep their physical distance and new drafts are not converted twice',async()=>{
 const {spacingForEditing}=await import('../src/scripts/nesting-workspace-core.mjs');
 const old={version:1,fields:{inputSpacing:{value:'2',checked:false}},resultId:8};
 const migrated=spacingForEditing(old);
 assert.equal(migrated.fields.inputSpacing.value,'0.2');assert.equal(migrated.resultId,8);
 assert.equal(old.fields.inputSpacing.value,'2');assert.deepEqual(spacingForEditing(migrated),migrated);
 const current={...old,fieldUnits:{inputSpacing:'cm'}};
 assert.equal(spacingForEditing(current).fields.inputSpacing.value,'2');
});
test('history presents centimetres while keeping stored millimetres unchanged',async()=>{
 const {ruleRows}=await import('../src/scripts/report-data.mjs');
 const data={spacing_mm:20,config:{spacing_policy:'all-pieces-1'}};
 assert.equal(ruleRows(data).find(r=>r[0]==='Separación entre moldes')[1],'2 cm');
 assert.equal(data.spacing_mm,20);
});
test('R15 aligned panels reserve two centimetres internally without claiming shared cutting',()=>{
 const result=coupling.crearSuperMoldes([piece(2)],canvas,{spacing_mm:20,priorizar_borde_largo:true});
 assert.equal(result.metricas.moldes_juntados,2);assert.equal(result.metricas.longitud_compartida_mm,0);
 const group=Object.values(result.superMoldesMap)[0],parts=group.componentes;
 assert.equal(parts[1].offset_y,parts[0].offset_y);
 assert.ok(Math.abs(parts[1].offset_x-parts[0].offset_x)-100>=20);
 assert.equal(collisions.invadenSeparacion(physical(parts[0]),physical(parts[1])),false);
 assert.ok(parts.every(p=>p.svgPath===rect&&p.rotacion_deg===0));
 assert.ok(geometry.parsearVerticesSvg(result.piezasParaMotor[0].svgPath).some(p=>p.x>220));
});
test('R15 cascades preserve clearance between every component, not only the newest neighbour',()=>{
 const result=coupling.crearSuperMoldes([piece(4)],canvas,{spacing_mm:20,priorizar_borde_largo:true});
 assert.equal(result.metricas.moldes_juntados,4);assert.equal(result.metricas.longitud_compartida_mm,0);
 for(const group of Object.values(result.superMoldesMap)){
  const expanded=group.componentes.map(physical);
  for(let i=0;i<expanded.length;i++)for(let j=i+1;j<expanded.length;j++)
   assert.equal(collisions.invadenSeparacion(expanded[i],expanded[j]),false);
 }
});
test('contact remains available at zero and an oversized separated group never loses pieces',()=>{
 const direct=coupling.crearSuperMoldes([piece(2)],canvas,{spacing_mm:0,priorizar_borde_largo:true});
 assert.equal(direct.metricas.longitud_compartida_mm,200);
 const narrow=coupling.crearSuperMoldes([piece(2)],{ancho:210,alto:205},{spacing_mm:20,priorizar_borde_largo:true});
 assert.equal(narrow.piezasParaMotor.reduce((n,p)=>n+p.cantidad_total,0),2);
 assert.equal(narrow.metricas.super_moldes_creados,0);
 assert.throws(()=>coupling.crearSuperMoldes([piece(2)],canvas,{spacing_mm:-1}),/separación/);
});
test('clearance detects disjoint pieces that are too close and respects real holes',()=>{
 const lib=collisions.obtenerClipperLib();
 const polygon=(x,y,w,h)=>[{X:x,Y:y},{X:x+w,Y:y},{X:x+w,Y:y+h},{X:x,Y:y+h}].map(p=>({X:p.X*1000,Y:p.Y*1000}));
 const a=collisions.prepararSeparacion([polygon(0,0,100,100)],20);
 assert.equal(collisions.invadenSeparacion(a,collisions.prepararSeparacion([polygon(119,0,100,100)],20)),true);
 assert.equal(collisions.invadenSeparacion(a,collisions.prepararSeparacion([polygon(120,0,100,100)],20)),false);
 const hole=polygon(100,100,300,300).reverse();
 const frame=collisions.prepararSeparacion([polygon(0,0,500,500),hole],20,lib);
 assert.equal(collisions.invadenSeparacion(frame,collisions.prepararSeparacion([polygon(120,120,100,100)],20)),false);
 assert.equal(collisions.invadenSeparacion(frame,collisions.prepararSeparacion([polygon(105,120,100,100)],20)),true);
});
