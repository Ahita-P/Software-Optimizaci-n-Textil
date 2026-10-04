import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize,number,templateRows,materialStory,outcome,rulesTable} from '../src/scripts/report-data.mjs';
test('dos telas cuentan prendas una sola vez y mantienen las repeticiones de sus planos',()=>{
  const templates=['principal','secundaria'].flatMap(fabric=>[{fabric,kind:'estandar',repetitions:33,units:3},{fabric,kind:'residual',repetitions:1,units:1}]);
  const r=normalize({row:{id:1,estado:'COMPLETADO',solicitadas:100,producidas:100},data:{templates,snapshot:{rescueUnits:4}},files:[]});
  assert.equal(r.templates.length,4);assert.equal(r.layers,68);assert.equal(r.summary[1][1],'100');assert.equal(r.rescue,4);
});
test('los campos que no fueron guardados no se convierten en ceros ni costos inventados',()=>{
  const r=normalize({row:{estado:'ERROR'},data:{},files:[]});
  assert.equal(r.summary[1][1],'Sin resultado');assert.equal(number(null),'No registrado');
  assert.equal(r.rules.find(x=>x[0]==='Corte compartido R15')[1],'No registrado');
});
test('dimensiones y consumo se calculan sin confundir cm, mm y repeticiones',()=>{
  const rows=templateRows({width_mm:1540,height_mm:2440,cut_mm:1000,gross_width_cm:160,gross_cut_cm:106,repetitions:3,units:5});
  assert.equal(rows[0][1],'154 × 244 cm');assert.equal(rows.find(r=>r[0]==='Consumo bruto previsto')[1],number(3.18,3)+' m');
});
test('explica el beneficio real del rescate y distingue el consumo bruto del área útil',()=>{
  const story=materialStory({fabric_id:'principal',total_cortado:{longitud_m:2},comparativa_eficiencia:{residuo_bruto:{aprovechamiento_bruto_pct:60,area_m2:4,costo_usd:20},residuo_final:{aprovechamiento_final_pct:75,area_m2:2.5,costo_usd:12.5}}},[{fabric:'principal',gross_cut_cm:206,repetitions:1}],true);
  assert.equal(story.comparison.rows[0][3],'15 puntos más');assert.equal(story.comparison.rows[1][3],number(1.5,3)+' m² menos');assert.equal(story.consumption[0][1],number(2.06,3)+' m');
  assert.equal(materialStory({},[],false).comparison,null);
});
test('la explicación no afirma completar un pedido si falta su cantidad',()=>{
  assert.equal(outcome({row:{estado:'COMPLETADO',producidas:null,solicitadas:null}}).title,'Resultado conservado');
});
test('reportes conservan el umbral elegido sin reinterpretar reglas antiguas',()=>{
  const current=rulesTable({config:{franja_devolucion_min_pct:0}});
  assert.equal(current.rows.at(-1)[1],'0% mínimo');assert.match(current.rows.at(-1)[2],/cualquier franja horizontal/);
  assert.equal(rulesTable({config:{franja_devolucion_min_pct:30}}).rows.at(-1)[1],'30% mínimo');
  assert.equal(rulesTable({config:{}}).rows.at(-1)[1],'No registrada');
});
