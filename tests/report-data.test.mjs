import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize,number,money,templateRows,materialStory,outcome,rulesTable,canvasRows,consumptionTable,productionTable} from '../src/scripts/report-data.mjs';
import {engineLabel} from '../src/scripts/engine-description.mjs';
test('new harmonic R15 is described by its saved version without reinterpreting older reports',()=>{
 const old=rulesTable({r15:true,config:{}}).rows.find(r=>r[0]==='Compartir bordes de corte');assert.ok(old);
 const current=rulesTable({r15:true,config:{r15_version:'armonica-1'}}).rows.find(r=>r[0]==='Disposición armónica');
 assert.ok(current);assert.match(current[2],/filas y conjuntos/);assert.match(current[2],/más tela/);
});
test('the report distinguishes an internal joint reference from a shared cutting stroke',()=>{
 const m={fabric_id:'principal',corte_compartido_r15:{longitud_compartida_m:.617,referencia_interna:true}};
 assert.match(materialStory(m,[],false).shared,/referencia/);
 assert.doesNotMatch(materialStory(m,[],false).shared,/línea de corte/);
});
test('the report distinguishes useful dimensions, extra margins and confirmed stock movements',()=>{
  const dimensions=canvasRows({measurement:'useful',ancho:150,largo:250,lateral:2,superior:1,inferior:1,usarOrillos:true});
  assert.deepEqual(dimensions.slice(0,2),[['Área útil','150 × 250 cm'],['Tela con márgenes','152 × 252 cm']]);
  const table=consumptionTable({consumption:[{idRollo:1,lote:'L1',material_nombre:'Lycra',restante_antes:80,metros:36.3,restante_despues:43.7}]});
  assert.equal(table.rows[0][2],'36.3 m');assert.equal(table.rows[0][3],'43.7 m');
});

test('el reporte distingue el tamaño total de 150 × 150 del área útil con márgenes interiores',()=>{
  const rows=canvasRows({measurement:'gross',ancho:150,largo:150,lateral:2,superior:2,inferior:2,usarOrillos:true});
  assert.deepEqual(rows.slice(0,3),[['Tamaño total del lienzo','150 × 150 cm'],['Área útil','146 × 146 cm'],['Margen en cada lateral','2 cm']]);
  const t={fabric:'principal',kind:'estandar',repetitions:14,units:7};
  assert.deepEqual(productionTable({templates:[t]}).headers,['Tela / plantilla','Prendas por capa','Capas','Total en esta tela']);
  assert.equal(productionTable({templates:[t]}).rows[0][2],'14');
  assert.equal(templateRows(t).find(r=>r[0]==='Capas')[1],'14');
  const band=rulesTable({config:{franja_solo_una_capa:true,franja_devolucion_min_pct:0}}).rows.find(r=>r[0]==='Devolución de franja al rollo');
  assert.match(band[1],/solo 1 capa/);assert.match(band[2],/varias capas/);
});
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
  const band=t=>t.rows.find(row=>row[0]==='Devolución de franja al rollo');
  assert.equal(band(current)[1],'0% mínimo');assert.match(band(current)[2],/cualquier franja horizontal/);
  assert.equal(band(rulesTable({config:{franja_devolucion_min_pct:30}}))[1],'30% mínimo');
  assert.equal(band(rulesTable({config:{}}))[1],'No registrada');
});
test('report rules distinguish optimized repeated cuts from the historical single-layer restriction',()=>{
 const rows=rulesTable({config:{franja_devolucion_min_pct:0,franja_solo_una_capa:false}}).rows;
 const rule=rows.find(r=>r[0]==='Devolución de franja al rollo');
 assert.match(rule[1],/todas las capas/);assert.match(rule[2],/multiplican/);
 const old=rulesTable({config:{franja_devolucion_min_pct:0,franja_solo_una_capa:true}}).rows.find(r=>r[0]==='Devolución de franja al rollo');
 assert.match(old[1],/solo 1 capa/);assert.match(old[2],/largo completo/);
});

test('reports and PDF explain orientation while old records retain automatic meaning',()=>{
  const edge=t=>t.rows.find(row=>row[0]==='Orientación del acomodo');
  assert.equal(edge(rulesTable({config:{}}))[1],'Automático');
  assert.equal(edge(rulesTable({config:{orientacion_acomodo:'right'}}))[1],'Derecha');
  assert.match(edge(rulesTable({config:{orientacion_acomodo:'top'}}))[2],/rescate no alarga/);
});
test('reports identify the effective backend without relabeling historical executions as native Deepnest',()=>{
  const data={engine:'deepnest',engine_info:{backend:'svgnest-js',native:false,use_holes:true,display_name:'SVGnest · con huecos'}};
  assert.equal(rulesTable(data).rows[0][1],'SVGnest · con huecos');
  assert.match(rulesTable(data).rows[0][2],/Modo de SVGnest/);
  assert.equal(engineLabel({engine:'deepnest'}),'Deepnest · registro anterior');
  assert.match(rulesTable({engine:'deepnest'}).rows[0][2],/no identifica/);
  assert.equal(engineLabel({}),'No registrado');
});

test('los precios de Rollos se muestran en soles sin convertir valores ni inventar costos ausentes',()=>{
  const material={precio_por_m2:14,total_cortado:{costo_usd:663.86},
    comparativa_eficiencia:{residuo_bruto:{costo_usd:20},residuo_final:{costo_usd:12.5}}};
  const original=structuredClone(material),story=materialStory(material,[],true);
  assert.equal(money(663.86),'S/ 663.86');assert.equal(money(0),'S/ 0.00');
  for(const missing of [null,undefined,NaN,Infinity,''])assert.equal(money(missing),'No registrado');
  assert.equal(story.composition.headers.at(-1),'Costo (S/)');
  assert.equal(story.consumption.at(-1)[1],'S/ 14.00 / m²');
  assert.equal(story.comparison.rows.at(-1)[1],'S/ 20.00');
  assert.equal(story.comparison.rows.at(-1)[2],'S/ 12.50');
  assert.ok(!JSON.stringify(story).includes('USD'));
  assert.deepEqual(material,original);
});
