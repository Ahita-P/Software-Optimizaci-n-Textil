const test = require('node:test');
const assert = require('node:assert/strict');
const canvases = require('../src/scripts/nesting-canvases.js');

const createState=()=>{const state=canvases.createState();Object.assign(state.principal,{telaId:'algodon_24_1',ancho:160,largo:250});Object.assign(state.secundaria,{telaId:'poliester_dryfit',ancho:150,largo:220});return state;};
const fabrics = [
  { id: 'algodon_24_1', material_id: 'algodon_24_1', nombre: 'Algodón', ancho_cm: 160, ancho_m: 1.6, largo_cm: 250, gramaje_g: 180, precio_m: 3.5 },
  { id: 'poliester_dryfit', material_id: 'poliester_dryfit', nombre: 'Dry Fit', ancho_cm: 150, ancho_m: 1.5, largo_cm: 220, gramaje_g: 140, precio_m: 2.8 }
];

test('editing the secondary canvas leaves primary settings unchanged', () => {
  const state = createState();
  const primary = structuredClone(state.principal);
  Object.assign(state.secundaria, { ancho: 180, largo: 310, padding: 0, lateral: 3, superior: 4, inferior: 5, tipo: 'fijo' });
  state.active = 'secundaria';
  const input = canvases.buildInput(state, fabrics, {}, true);
  assert.deepEqual(state.principal, primary);
  assert.deepEqual(input.telas.principal, { material_id: 'algodon_24_1', ancho: 1540, alto: 2440, largo_lienzo: 2440, ancho_bruto_mm:1600, margen_largo_mm:60 });
  assert.deepEqual(input.telas.secundaria, { material_id: 'poliester_dryfit', ancho: 1740, alto: 3010, largo_lienzo: 3010, ancho_bruto_mm:1800, margen_largo_mm:90 });
  assert.equal(canvases.geometry(state.secundaria).area, 5.2374);
});

test('zero margins are valid and disabling selvedges only removes lateral margins', () => {
  const canvas = createState().secundaria;
  Object.assign(canvas, { padding: 0, superior: 0, inferior: 0, usarOrillos: false });
  assert.equal(canvases.validate(canvas), '');
  assert.deepEqual(canvases.geometry(canvas), { ancho: 150, largo: 220, area: 3.3 });
});

test('a configured canvas without assigned molds is omitted from the motor input', () => {
  const state = createState();
  state.secondaryEnabled = true;
  assert.deepEqual(Object.keys(canvases.buildInput(state, fabrics, {}, false).telas), ['principal']);
});

test('invalid and incomplete dimensions are rejected instead of replaced with defaults', () => {
  for (const change of [{ ancho: NaN }, { largo: 0 }, { ancho: 401 }, { padding: -1 }, { superior: 11 }]) {
    const state = createState();
    Object.assign(state.secundaria, change);
    assert.notEqual(canvases.validate(state.secundaria), '');
    assert.throws(() => canvases.buildInput(state, fabrics, {}, true));
  }
});

test('selected fabrics are included without mutating the shared material catalog', () => {
  const catalog = { algodon_24_1: { nombre: 'Original', precio_por_m2: 12.5 } };
  const original = structuredClone(catalog);
  const input = canvases.buildInput(createState(), fabrics, catalog, true);
  assert.deepEqual(catalog, original);
  assert.equal(input.materialCatalog.poliester_dryfit.nombre, 'Dry Fit');
  assert.equal(input.materialCatalog.poliester_dryfit.densidad_kg_m2, 0.14);
  assert.equal(input.materialCatalog.poliester_dryfit.precio_por_m2, 2.8 / 1.5);
});

test('the same fabric can use different dimensions on both canvases', () => {
  const state = createState();
  state.secundaria.telaId = 'algodon_24_1';
  state.secundaria.largo = 320;
  const input = canvases.buildInput(state, fabrics, {}, true);
  assert.equal(input.telas.principal.material_id, input.telas.secundaria.material_id);
  assert.equal(input.telas.principal.alto, 2440);
  assert.equal(input.telas.secundaria.alto, 3140);
});

test('el costo por metro cuadrado no se divide nuevamente por el ancho del rollo',()=>{
  const input=canvases.buildInput(createState(),[{...fabrics[0],costo_m2:14,precio_m:22.4}],{},false);
  assert.equal(input.materialCatalog.algodon_24_1.precio_por_m2,14);
  const free=canvases.buildInput(createState(),[{...fabrics[0],costo_m2:0}],{},false);
  assert.equal(free.materialCatalog.algodon_24_1.precio_por_m2,0);
});
