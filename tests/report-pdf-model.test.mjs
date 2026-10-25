import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../src/scripts/report-data.mjs';
import {buildPdfModel,pdfNumber,measure,soles} from '../src/scripts/report-pdf-model.mjs';

function record() {
  const templates=['principal','secundaria'].map(fabric=>({fabric,name:'Tela '+fabric,kind:'estandar',width_mm:1000,height_mm:3000,cut_mm:2000,gross_width_cm:102,gross_cut_cm:204,
    repetitions:3,units:2,rescue:1,primary_area_m2:1,rescue_area_m2:.25,principal_fixed:true,efficiency:62.5}));
  return normalize({row:{id:9,estado:'COMPLETADO',producto:'Prenda',talla:'M',solicitadas:6,producidas:6},consumption:[],files:[],
    data:{templates,requests:[{priority:1,name:'Prenda',quantity:6},{priority:2,name:'Accesorio',quantity:0}],snapshot:{rescueUnits:3,templates,
      materialReports:[{fabric_id:'principal',material_nombre:'Tela A',densidad_kg_m2:.2,precio_por_m2:10},{fabric_id:'secundaria',material_nombre:'Tela B',densidad_kg_m2:.3,precio_por_m2:20}]},
      bindings:['principal','secundaria'].map(fabric=>({fabric,roll:{sql_id:5,lot:'Lote A'}}))}});
}
test('PDF shares weighted areas, kg and value with the interface without counting garments twice',()=>{
  const r=record(),original=structuredClone(r),m=buildPdfModel(r),b=globalThis.DoliopResultBenefits.fromReport(r);
  assert.deepEqual(m.benefits,b);assert.equal(b.rescueUnits,3);assert.equal(b.total.area,12);assert.equal(b.rescue.area,1.5);assert.equal(b.rescue.kg,.375);assert.equal(b.rescue.cost,22.5);
  assert.equal(b.primaryEfficiency,50);assert.equal(b.efficiency,62.5);assert.equal(b.gain,12.5);
  assert.equal(m.comparisonRows[0][3],'+12.50 %');assert.equal(m.orders[1][2],'3');assert.deepEqual(r,original);
});
test('requirements for two materials bound to the same roll add gross metres once',()=>{
  const m=buildPdfModel(record());assert.equal(m.rolls.length,1);assert.equal(m.rolls[0].meters,12.24);assert.equal(m.inventory,'pending');
  assert.equal(m.plans.length,2);assert.equal(m.plans[0].primaryTotal,6);assert.equal(m.plans[0].rescueTotal,3);assert.equal(m.plans[0].gross,'102.00 x 204.00 cm');
  assert.equal(m.benefits.returned.area,6);assert.equal(m.multiFabric,true);
});
test('older or incomplete results do not claim a comparable improvement or a final cutting plan',()=>{
  const r=record();r.templates[0].principal_fixed=false;let m=buildPdfModel(r);assert.equal(m.comparison,false);assert.deepEqual(m.comparisonRows,[]);
  r.row.estado='CANCELADO';r.row.error_mensaje='internal stack trace';m=buildPdfModel(r);assert.equal(m.complete,false);assert.deepEqual(m.plans,[]);assert.equal(m.comparison,false);
  assert.ok(!m.status.includes('stack'));assert.equal(m.orders[0][2],'No registrado');
});
test('absent values stay unknown, true zero prices and tiny positive amounts remain distinguishable',()=>{
  const r=record();delete r.reports[0].densidad_kg_m2;r.reports[0].precio_por_m2=0;
  const m=buildPdfModel(r);assert.equal(m.benefits.rescue.kg,null);assert.equal(m.materials[0].rows[0][2],'No registrado');assert.equal(m.materials[0].rows[0][3],'0.00');
  assert.equal(measure(null,'kg'),'No registrado');assert.equal(soles(''),'No registrado');assert.equal(pdfNumber(.0001),'< 0.001');assert.equal(pdfNumber(0),'0.000');
});
test('inventory status comes from real receipt movements and does not depend on calculated consumption',()=>{
  const r=record();r.bindings=[];let m=buildPdfModel(r);assert.equal(m.inventory,'unlinked');
  r.consumption=[{metros:12.24,restante_antes:20,restante_despues:7.76}];m=buildPdfModel(r);assert.equal(m.inventory,'confirmed');assert.match(m.status,/registrado/);
});
test('a global rescue total is not repeated for each rescue product',()=>{
  const r=record();r.requests.push({priority:2,name:'Otro accesorio',quantity:0});const m=buildPdfModel(r);
  assert.equal(m.orders.length,2);assert.equal(m.orders[1][2],'3');assert.match(m.orders[1][0],/Otro accesorio/);
});
test('fixed rescue requests show the remaining target without claiming it was met',()=>{
  const r=record();r.requests[1].quantity=5;let m=buildPdfModel(r);assert.equal(m.orders[1][3],'2 pendientes');
  r.rescue=5;m=buildPdfModel(r);assert.equal(m.orders[1][3],'Meta alcanzada');
});

test('free SVG analysis reports areas and layers without invented garments or inventory pending',()=>{
 const r=record();r.data.source={kind:'svg_importado',analysis_only:true,contours:8};r.analysisOnly=true;r.imported=true;r.layers=2;r.requests=[];
 r.row.solicitadas=0;r.row.producidas=0;r.bindings=[];
 const m=buildPdfModel(r);assert.equal(m.inventory,'analysis');assert.match(m.status,/sin movimiento/);assert.equal(m.orders[0][1],'8');assert.equal(m.orders[0][2],'2');assert.equal(m.materials[0].rows[0][0],'Piezas del plano');
});
test('an empty rescue result uses the cut balance and does not print zero recovery comparisons',()=>{
 const r=record();r.rescue=0;r.data.snapshot.rescueUnits=0;
 for(const t of r.templates){t.rescue=0;t.rescue_area_m2=0;}
 const m=buildPdfModel(r);assert.equal(m.benefits.rescueOutcome,'empty');assert.equal(m.comparison,false);assert.deepEqual(m.comparisonRows,[]);
 assert.ok(m.materials.every(m=>!m.rows.some(r=>r[0]==='Prendas de rescate')));
 assert.equal(m.benefits.grossMeters,12.24);assert.equal(m.benefits.efficiency,50);
 assert.equal(m.orders[1][2],'Sin adicionales');assert.equal(m.orders[1][3],'Solo producción principal');
});
