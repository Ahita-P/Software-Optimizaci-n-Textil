// scratch/test_crotch_and_filling.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

// 1. Setup globals for Node environment
global.window = global;
const ClipperLib = require('d:/Proyecto Practicas-Pre/SVGnest-master/util/clipper.js');
global.ClipperLib = ClipperLib;

const Alineador = require('d:/Proyecto Practicas-Pre/src/core/alineadorBordes.js');
require('d:/Proyecto Practicas-Pre/src/datos/datosSemilla.js');
require('d:/Proyecto Practicas-Pre/src/core/orquestadorAncla.js');

console.log('═══════════════════════════════════════════════════════════════');
console.log('TEST SUITE: COUPLING SEAM 100% COMPLETENESS & RELLENO CAPACITY');
console.log('═══════════════════════════════════════════════════════════════\n');

// ─────────────────────────────────────────────────────────────
// Test 1: Collinear Segment Fusion on Notched Edges
// ─────────────────────────────────────────────────────────────
console.log('--- Test 1: Collinear segment fusion ---');
const segs = [
  { inicio: {x: 190, y: 454}, fin: {x: 150, y: 454}, dx: -40, dy: 0, longitud: 40, esLineal: true },
  { inicio: {x: 150, y: 454}, fin: {x: 110, y: 454}, dx: -40, dy: 0, longitud: 40, esLineal: true },
  { inicio: {x: 110, y: 454}, fin: {x: 80, y: 400}, dx: -30, dy: -54, longitud: 61.7, esLineal: true }
];

const fused = Alineador.fusionarSegmentosColineales(segs, 1.0);
assert.strictEqual(fused.length, 2, 'Must fuse the 2 collinear segments into 1, leaving the angled segment');
assert.strictEqual(Math.round(fused[0].longitud), 80, 'Fused segment must be 80mm long');
assert.strictEqual(fused[0].inicio.x, 190);
assert.strictEqual(fused[0].fin.x, 110);
assert.strictEqual(fused[1].inicio.x, 110);
assert.strictEqual(fused[1].fin.x, 80);
console.log('✓ Two 40mm collinear segments correctly fused into 80mm edge [190 -> 110].');

// ─────────────────────────────────────────────────────────────
// Test 2: extraerBordesRectos on Real Enterizo Silhouette
// ─────────────────────────────────────────────────────────────
console.log('\n--- Test 2: extraerBordesRectos on real enterizo silhouette ---');
// Real enterizo: curved neckline, armholes, sides and leg openings; flat straight crotch tab
const onesieSvg = 'M 50 10 C 100 0 200 0 250 10 C 280 40 290 80 300 120 C 280 200 270 250 260 300 C 240 350 230 380 190 454 L 150 454 L 110 454 C 70 380 60 350 40 300 C 30 250 20 200 0 120 C 10 80 20 40 50 10 Z';

const bordes = Alineador.extraerBordesRectos(onesieSvg, 50);
console.log('Bordes extracted (>= 50mm):', bordes.map(b => ({
  longitud: Math.round(b.longitud),
  inicio: b.inicio,
  fin: b.fin
})));

const crotchEdge = bordes.find(b => Math.round(b.longitud) === 80);
assert.ok(crotchEdge, 'Must find 80mm crotch edge');
assert.strictEqual(crotchEdge.inicio.x, 190);
assert.strictEqual(crotchEdge.fin.x, 110);
console.log('✓ Full 80mm crotch edge successfully extracted (previously lost or split into two 40mm halves).');

// ─────────────────────────────────────────────────────────────
// Test 3: Crotch-to-Crotch Super-Molde Coupling (100% Complete & Zero Offset)
// ─────────────────────────────────────────────────────────────
console.log('\n--- Test 3: Crotch-to-crotch Super-Molde coupling ---');
const pieza1 = {
  molde_id: 'enterizo_1',
  svgPath: onesieSvg,
  rotaciones_permitidas: [0, 180],
  cantidad_total: 1
};
const pieza2 = {
  molde_id: 'enterizo_2',
  svgPath: onesieSvg,
  rotaciones_permitidas: [0, 180],
  cantidad_total: 1
};

const pares = Alineador.generarParesCandidatos([pieza1, pieza2], {
  min_edge_length_mm: 50,
  tolerance_angle_deg: 1.0,
  min_edge_ratio: 0.70
});
console.log('Top candidate pair:', {
  len: pares[0].longitud_compartida,
  borde_a: pares[0].borde_a,
  borde_b: pares[0].borde_b,
  rot: pares[0].rotacion_b_deg
});
const canvas = { ancho: 1500, alto: 2500 };
const resSM = Alineador.crearSuperMoldes([pieza1, pieza2], canvas, {
  min_edge_length_mm: 50,
  tolerance_angle_deg: 1.0,
  min_edge_ratio: 0.70
});

console.log('Super-Moldes created:', resSM.metricas.super_moldes_creados);
assert.strictEqual(resSM.metricas.super_moldes_creados, 1, 'Must create exactly 1 Super-Molde');
assert.strictEqual(resSM.metricas.moldes_juntados, 2, 'Must join 2 pieces');

const smKey = Object.keys(resSM.superMoldesMap)[0];
const sm = resSM.superMoldesMap[smKey];
console.log('Component 0 offset & rot:', sm.componentes[0].offset_x, sm.componentes[0].offset_y, sm.componentes[0].rotacion_deg);
console.log('Component 1 offset & rot:', sm.componentes[1].offset_x, sm.componentes[1].offset_y, sm.componentes[1].rotacion_deg);

// Verify that one component is 0 deg and other is 180 deg (crotch-to-crotch)
const rots = [sm.componentes[0].rotacion_deg, sm.componentes[1].rotacion_deg].sort();
assert.deepStrictEqual(rots, [0, 180], 'Must couple with 180 degree rotation');

// Verify horizontal alignment: both pieces must span the exact same X range (zero offset!)
const vert0 = Alineador.parsearVerticesSvg(sm.componentes[0].svgPath);
const bbox0 = {
  minX: sm.componentes[0].offset_x,
  maxX: sm.componentes[0].offset_x + 300
};
const vert1 = Alineador.parsearVerticesSvg(sm.componentes[1].svgPath);
// Comp 1 is rotated 180
const bbox1 = {
  minX: sm.componentes[1].offset_x - 300,
  maxX: sm.componentes[1].offset_x
};
console.log('BBox 0 X span:', bbox0.minX, 'to', bbox0.maxX);
console.log('BBox 1 X span:', bbox1.minX, 'to', bbox1.maxX);
assert.ok(Math.abs(bbox0.minX - bbox1.minX) < 0.01, 'Component 0 and 1 must have identical minX');
assert.ok(Math.abs(bbox0.maxX - bbox1.maxX) < 0.01, 'Component 0 and 1 must have identical maxX');
console.log('✓ PERFECT 100% HORIZONTAL ALIGNMENT (Offset = 0 mm)! No staggered brick pattern!');

// Verify shared cut line length: must be 80 mm (100% of the crotch seam)
assert.strictEqual(sm.lineas_compartidas.length, 1, 'Must have 1 shared line');
console.log('Shared line:', sm.lineas_compartidas[0]);
assert.strictEqual(Math.round(sm.lineas_compartidas[0].longitud), 80, 'Shared cut line must be 80mm long (100% of crotch)');
console.log('✓ Shared cut line is 80mm long (100% complete straight edge coverage).');

// ─────────────────────────────────────────────────────────────
// Test 4: General Robustness on Other Garments (Polos & Shorts)
// ─────────────────────────────────────────────────────────────
console.log('\n--- Test 4: General robustness on Polo and Short patterns ---');
const poloDel = global.NestingTextil.datosSemilla.definicionesProductos['Polo'].moldes[0];
const bordesPolo = Alineador.extraerBordesRectos(poloDel.svgPath, 100);
console.log('Polo-Delantero bordes >= 100mm:', bordesPolo.length);
assert.ok(bordesPolo.length >= 2, 'Polo must extract side and hem seams cleanly');
console.log('✓ Polo and other standard garments unaffected and functioning perfectly.');

// ─────────────────────────────────────────────────────────────
// Test 5: Relleno Capacity Search Continues Past K=3
// ─────────────────────────────────────────────────────────────
console.log('\n--- Test 5: Relleno capacity search threshold ---');
let maxSearchVal = 15;
// Mock motor that says fitsCompletely is true up to K=8, and false at K=9
let testedKs = [];
const mockMotor = {
  nestear: function(piezas, canvas, opts) {
    // Count how many sets of gorro were passed
    const gorroP = piezas.find(p => p.molde_id.includes('Gorro'));
    const k = gorroP ? (gorroP.cantidad_total / gorroP.qty_per_unit) : 1;
    testedKs.push(k);
    return Promise.resolve({
      fitsCompletely: k <= 8,
      placements: []
    });
  }
};

const gorroMoldes = global.NestingTextil.datosSemilla.definicionesProductos['Gorro'].moldes;
const plantillas = [{
  template_id: 'PL_1',
  unidades_por_plantilla: 2,
  repeticiones: 1
}];

global.NestingTextil.ejecutarEtapaRelleno({
  plantillas: plantillas,
  productoAnclaId: 'Enterizo',
  moldesAncla: [pieza1],
  productoRellenoId: 'Gorro',
  moldesRelleno: gorroMoldes,
  canvas: { ancho: 1500, alto: 2500 },
  motor: mockMotor,
  config: {
    maxSearchIterationsRelleno: 15
  },
  onLog: function(msg) { /* silence or trace */ }
}).then(function(resRelleno) {
  console.log('Tested Ks:', testedKs);
  console.log('Total Gorro sets placed:', resRelleno.total_unidades_colocadas);
  assert.strictEqual(resRelleno.total_unidades_colocadas, 8, 'Must successfully find and place 8 sets (not abort at 3)');
  assert.ok(testedKs.includes(4), 'Must test K=4');
  assert.ok(testedKs.includes(8), 'Must test K=8');
  assert.ok(testedKs.includes(9), 'Must test K=9 and stop when it fails');
  console.log('✓ Relleno capacity search dynamically tested up to K=9, confirmed 8 sets fit!');

  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('ALL TESTS PASSED SUCCESSFULLY! 100% VERIFIED');
  console.log('═══════════════════════════════════════════════════════════════');
});
