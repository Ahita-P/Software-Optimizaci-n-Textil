const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const results = require('../src/scripts/dashboard-results.js');
const storage = () => { const entries = new Map(); return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) }; };
const svg = '<svg viewBox="0 0 800 2000"><g transform="rotate(180 50 50)"><path d="M0 0L50 0L30 90Z"/></g></svg>';
const serialize = node => node.xml;
function template(usage, id = 'one') {
  return { template_id: id, resultado: { porcentaje_uso: usage, piezas_colocadas: 4, svg_element: { xml: svg } }, escenario_1_svg: { xml: svg } };
}
function run(templates) { return { gruposPorTela: [{ fabric_id: 'principal', canvas: { ancho: 800, alto: 2000 }, plantillas: templates }] }; }

test('chooses the highest utilization across all fabrics and templates without altering orientation', () => {
  const input = run([template(.56), template(.84, 'two')]);
  input.gruposPorTela.push({ fabric_id: 'secundaria', canvas: { ancho: 600, alto: 2000 }, plantillas: [template(.95, 'three')] });
  const best = results.selectBest(input, { product: 'Athletic' }, serialize);
  assert.equal(best.utilization, 95);
  assert.equal(best.fabricId, 'secundaria');
  assert.equal(best.svg, svg);
  assert.equal(best.widthMm, 600);
  assert.equal(best.heightMm, 2000);
  assert.equal(input.gruposPorTela[0].plantillas[0].resultado.svg_element.xml, svg);
});

test('uses combined fill geometry and its matching efficiency when available', () => {
  const item = template(.6);
  const combinedSvg = svg.replace('rotate(180 50 50)', 'translate(12 20)');
  item.resultado_relleno = { resultado_combinado: { porcentaje_uso: .92, piezas_colocadas: 9, svg_element: { xml: combinedSvg } } };
  item.escenario_3_svg = { xml: combinedSvg };
  const best = results.selectBest(run([item]), {}, serialize);
  assert.equal(best.utilization, 92);
  assert.equal(best.pieces, 9);
  assert.equal(best.svg, combinedSvg);
});

test('ignores empty, unmeasured and invalid layouts rather than displaying a fake result', () => {
  const bad = template(.9); bad.resultado.piezas_colocadas = 0;
  assert.equal(results.selectBest(run([bad, template(NaN)]), {}, serialize), null);
  assert.equal(results.usage({ porcentaje_uso: 0, waste_percent: 100 }), 0);
  assert.equal(results.usage({ waste_percent: 8.2 }), 91.8);
});

test('maps the SQLite report history into Inicio without inventing activity', () => {
  const row = { id: 42, producto: 'Polo técnico', talla: 'T-M', motor: 'Deepnest', estado: 'COMPLETADO', aprovechamiento: 87.4, producidas: 100, fecha: '2026-10-02T10:30:00Z' };
  const view = results.fromHistory({
    total: 9,
    rows: [row],
    bestDetail: { row, data: { templates: [{ fabric: 'principal', name: 'Jersey', width_mm: 1600, height_mm: 2400, repetitions: 5, units: 20, efficiency: 87.4, svg }] } }
  });
  assert.equal(view.totalRuns, 9);
  assert.equal(view.recent.length, 1);
  assert.equal(view.recent[0].reportId, 42);
  assert.equal(view.recent[0].status, 'COMPLETADO');
  assert.equal(view.best.product, 'Polo técnico');
  assert.equal(view.best.produced, 100);
  assert.equal(view.best.widthMm, 1600);
  assert.equal(view.best.svg, svg);
});

async function catalog(shared){
 const setup=shared||require('./helpers/sqlite.cjs')();
 setup.load('product-catalog.js');const api=setup.scope.window.DoliOpDB;await api.refresh();api.markReady();return {api,setup};
}

test('dashboard preserves actual engine metadata without losing legacy activity',()=>{
  const info={adapter:'deepnest',backend:'svgnest-js',native:false,use_holes:true,display_name:'SVGnest · con huecos'};
  const view=results.fromHistory({rows:[{id:1,motor:'deepnest',registro_json:JSON.stringify({engine_info:info})},
    {id:2,motor:'deepnest',registro_json:'null'},{id:3,registro_json:'invalid old record'}]});
  assert.deepEqual(view.recent[0].engineInfo,info);
  assert.equal(view.recent[1].engineInfo,null);assert.equal(view.recent[2].engineInfo,null);
  assert.equal(view.recent.length,3);
});

test('all catalog adapters read the same SQLite data including an explicitly empty collection',async()=>{
 const {api:first,setup}=await catalog();assert.equal((await first.getProducts()).length,0);
 const created=await first.createProduct({name:'Prenda personalizada',category:'General',sizes:'T-M',fabric:'Tela elegida'});
 const {api:second}=await catalog(setup);assert.equal((await second.getProducts()).length,1);
 await first.updateProduct(created.id,{name:'Prenda modificada'});
 assert.equal((await second.getProducts())[0].name,'Prenda modificada');
 assert.equal((await second.getProducts())[0].fabric,'Tela elegida');
 await first.deleteProduct(created.id);assert.equal((await second.getProducts()).length,0);
});

test('patterns belong to the selected size and empty sizes do not expose unsaved scaled copies', async () => {
  const {api:db} = await catalog();
  const product = await db.createProduct({ name: 'Polo Test', sizes: 'T-S, T-M', category: 'Deportivo' });
  await db.addPattern(product.id, 'T-M', { name: 'Torso Base', width_cm: 40, height_cm: 50 });
  const base = await db.getPatternsBySize(product.id, 'T-M');
  assert.ok(base.length > 0);
  assert.equal((await db.getPatternsBySize(product.id, 'T-S')).length, 0);
  const saved = await db.addPattern(product.id, 'T-S', { name: 'Pieza pequeña', width_cm: 20, height_cm: 30 });
  await db.updatePattern(product.id, 'T-S', saved.id, { width_cm: 22 });
  assert.equal((await db.getPatternsBySize(product.id, 'T-S'))[0].width_cm, 22);
  assert.equal((await db.getPatternsBySize(product.id, 'T-M')).length, base.length);
  await db.deletePattern(product.id, 'T-S', saved.id);
  assert.equal((await db.getPatternsBySize(product.id, 'T-S')).length, 0);
});
