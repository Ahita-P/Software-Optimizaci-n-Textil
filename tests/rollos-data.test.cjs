const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/scripts/rollos-data.js'), 'utf8');
const MATERIALS = 'doliop_materials_catalog';
const ROLLS = 'doliop_rolls_inventory';

function inventory(initial = {}) {
  const entries = new Map(Object.entries(initial));
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value))
  };
  const context = vm.createContext({ localStorage: storage });
  vm.runInContext(source, context);
  return { db: context.DoliOpRollosDB, entries, storage };
}
const material = { nombre: 'Lino natural', densidad_kg_m2: .22, precio_por_m2: 0, tipo: 'Lino', color: '#c4b9a5' };
const roll = { material_id: 'mat-algodon-24', anchoRollo: 150, longRollo: 80, longDisponible: 80, costoTotal: 0, estado: 'disponible', lote: 'PRUEBA', ubicacion: 'A1' };

test('retains an explicitly empty inventory and catalog without restoring seed records', async () => {
  const { db, entries } = inventory({ [MATERIALS]: '[]', [ROLLS]: '[]' });
  assert.equal((await db.getMaterials()).length, 0);
  assert.equal((await db.getRolls()).length, 0);
  assert.equal(entries.get(MATERIALS), '[]');
  assert.equal(entries.get(ROLLS), '[]');
});

test('reads existing inventory unchanged and initializes only missing collections', async () => {
  const saved = JSON.stringify([{ ...roll, id: 'existing', longDisponible: 27 }]);
  const { db, entries } = inventory({ [ROLLS]: saved });
  assert.equal((await db.getRolls())[0].longDisponible, 27);
  assert.equal((await db.getMaterials()).length, 0);
  assert.equal(entries.get(ROLLS), saved);
  assert.equal((await db.getRolls()).length, 1);
});

test('surfaces corrupt saved data without replacing it', async () => {
  for (const raw of ['broken json', '{"rolls":[]}', 'null']) {
    const { db, entries } = inventory({ [ROLLS]: raw });
    await assert.rejects(db.getRolls());
    assert.equal(entries.get(ROLLS), raw);
  }
});

test('rejects invalid measures, unknown materials and inconsistent exhausted state without writing', async () => {
  const { db, entries } = inventory();
  await db.getMaterials();
  await db.getRolls();
  const original = entries.get(ROLLS);
  const invalid = [
    { longDisponible: 81 }, { longDisponible: -1 }, { anchoRollo: 0 },
    { longRollo: 0 }, { anchoRollo: '' }, { costoTotal: -1 },
    { costoTotal: Infinity }, { material_id: 'missing' },
    { estado: 'agotado' }, { estado: 'unknown' }, { longDisponible: null }
  ];
  for (const change of invalid) {
    await assert.rejects(db.createRoll({ ...roll, ...change }));
    assert.equal(entries.get(ROLLS), original);
  }
});

test('creates, updates and deletes a roll while preserving zero stock and cost', async () => {
  const { db } = inventory();
  const mat = await db.createMaterial(material);
  const created = await db.createRoll({ ...roll, material_id: mat.id, longDisponible: 0 });
  assert.equal(created.estado, 'agotado');
  assert.equal(created.costoTotal, 0);
  assert.equal((await db.getRollById(created.id)).longDisponible, 0);
  await db.updateRoll(created.id, { longDisponible: 20, estado: 'en_uso', ubicacion: 'Mesa 2' });
  const edited = await db.getRollById(created.id);
  assert.equal(edited.longDisponible, 20);
  assert.equal(edited.longRollo, 80);
  assert.equal(edited.ubicacion, 'Mesa 2');
  assert.equal(edited.fechaIngreso, created.fechaIngreso);
  await db.deleteRoll(created.id);
  assert.equal(await db.getRollById(created.id), null);
});

test('checks partial updates against original dimensions and leaves records untouched on error', async () => {
  const { db, entries } = inventory();
  const mat = await db.createMaterial(material);
  const created = await db.createRoll({ ...roll, material_id: mat.id, longRollo: 80, longDisponible: 50 });
  const original = entries.get(ROLLS);
  await assert.rejects(db.updateRoll(created.id, { longRollo: 10 }), /metraje disponible/);
  await assert.rejects(db.updateRoll(created.id, { estado: 'agotado' }), /cero metros/);
  assert.equal(entries.get(ROLLS), original);
  const empty = await db.updateRoll(created.id, { longDisponible: 0 });
  assert.equal(empty.estado, 'agotado');
});

test('protects materials linked to rolls while allowing unused material CRUD', async () => {
  const { db, entries } = inventory();
  const matLinked = await db.createMaterial({ ...material, nombre: 'Material Vinculado' });
  await db.createRoll({ ...roll, material_id: matLinked.id });
  const original = entries.get(MATERIALS);
  await assert.rejects(db.deleteMaterial(matLinked.id), /vinculado/);
  assert.equal(entries.get(MATERIALS), original);
  const created = await db.createMaterial(material);
  assert.equal(created.precio_por_m2, 0);
  await db.updateMaterial(created.id, { nombre: 'Lino lavado', precio_por_m2: 12 });
  assert.equal((await db.getMaterialById(created.id)).nombre, 'Lino lavado');
  await db.deleteMaterial(created.id);
  assert.equal(await db.getMaterialById(created.id), null);
});

test('rejects invalid material properties and propagates storage failures', async () => {
  const { db, storage } = inventory();
  for (const change of [{ nombre: ' ' }, { densidad_kg_m2: 0 }, { precio_por_m2: null }, { precio_por_m2: -1 }, { color: 'red' }]) {
    await assert.rejects(db.createMaterial({ ...material, ...change }));
  }
  await db.getMaterials();
  storage.setItem = () => { throw new Error('Storage full'); };
  await assert.rejects(db.createMaterial(material), /Storage full/);
  assert.equal((await db.getMaterials()).length, 0);
});
