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

test('persists the best SVG across visits and retains it after a less efficient new run', () => {
  const db = storage();
  assert.equal(results.read(db).best, null);
  results.capture(run([template(.9)]), { product: 'Primera' }, db, serialize);
  results.capture(run([template(.75)]), { product: 'Segunda' }, db, serialize);
  const saved = results.read(db);
  assert.equal(saved.totalRuns, 2);
  assert.equal(saved.best.product, 'Primera');
  assert.equal(saved.best.svg, svg);
  assert.equal(saved.recent[0].product, 'Segunda');
  assert.equal('svg' in saved.recent[0], false);
  results.capture(run([]), {}, db, serialize);
  assert.equal(results.read(db).totalRuns, 2);
});

test('bounds recent metadata while keeping the total number of completed runs', () => {
  const db = storage();
  for (let i = 0; i < 12; i++) results.capture(run([template(.8)]), {}, db, serialize);
  assert.equal(results.read(db).recent.length, 8);
  assert.equal(results.read(db).totalRuns, 12);
});

test('storage failure is reported to the caller and does not pretend to save a cut', () => {
  const db = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  assert.throws(() => results.capture(run([template(.8)]), {}, db, serialize), /quota/);
  const broken = storage(); broken.setItem(results.STORAGE_KEY, '{broken');
  assert.throws(() => results.read(broken));
  assert.equal(broken.getItem(results.STORAGE_KEY), '{broken');
});

function catalog(db) {
  const scope = { window: {}, localStorage: db, console };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/scripts/product-catalog.js'), 'utf8'), scope);
  return scope.window.DoliOpDB;
}

test('Inicio and Productos read the same catalog, including edits and an explicitly empty collection', async () => {
  const db = storage();
  const first = catalog(db);
  const initial = await first.getProducts();
  assert.equal(initial.length, 0);
  const created = await first.createProduct({ name: 'Athletic personalizado', category: 'Deportivo', sizes: 'T-M' });
  assert.equal((await catalog(db).getProducts()).length, 1);
  await first.updateProduct(created.id, { name: 'Athletic modificado' });
  assert.equal((await catalog(db).getProducts())[0].name, 'Athletic modificado');
  db.setItem(first.STORAGE_KEY_PRODUCTS, '[]');
  assert.equal((await catalog(db).getProducts()).length, 0);
});

test('patterns belong to the selected size and empty sizes do not expose unsaved scaled copies', async () => {
  const db = catalog(storage());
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
