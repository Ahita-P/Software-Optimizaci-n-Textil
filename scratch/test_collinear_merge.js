// scratch/test_collinear_merge.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Simulate a pattern where bottom crotch has a notch at center
// Bounding box: 300 x 454 mm
// Crotch tab: from x=110 to x=190 at y=454 mm (total width = 80mm)
// But CAD has an intermediate notch/vertex at x=150, y=454
const pathWithNotch = 'M 50 10 C 100 0 200 0 250 10 L 300 120 L 260 300 L 220 400 L 190 454 L 150 454 L 110 454 L 80 400 L 40 300 L 0 120 Z';

console.log('Testing path with split crotch tab:');
console.log('Path:', pathWithNotch);

// Let's test the fusion logic
function fusionarSegmentosColineales(segmentos, tolDeg) {
  if (!segmentos || segmentos.length < 2) return segmentos || [];
  tolDeg = tolDeg || 1.0;
  var minCos = Math.cos(tolDeg * Math.PI / 180);

  var fusionados = [];
  var actual = Object.assign({}, segmentos[0]);

  for (var i = 1; i < segmentos.length; i++) {
    var sig = segmentos[i];

    if (actual.esLineal && sig.esLineal && actual.longitud > 1e-4 && sig.longitud > 1e-4) {
      var u1x = actual.dx / actual.longitud;
      var u1y = actual.dy / actual.longitud;
      var u2x = sig.dx / sig.longitud;
      var u2y = sig.dy / sig.longitud;
      var dot = u1x * u2x + u1y * u2y;

      if (dot >= minCos) {
        // Son colineales con la misma dirección! Fusionar
        actual.fin = { x: sig.fin.x, y: sig.fin.y };
        actual.dx = actual.fin.x - actual.inicio.x;
        actual.dy = actual.fin.y - actual.inicio.y;
        actual.longitud = Math.sqrt(actual.dx * actual.dx + actual.dy * actual.dy);
        continue;
      }
    }

    fusionados.push(actual);
    actual = Object.assign({}, sig);
  }
  fusionados.push(actual);

  // Verificar cierre wrap-around (último con primero)
  if (fusionados.length >= 2) {
    var primero = fusionados[0];
    var ultimo = fusionados[fusionados.length - 1];

    if (primero.esLineal && ultimo.esLineal && primero.longitud > 1e-4 && ultimo.longitud > 1e-4) {
      // Verificar si se tocan
      var distTouch = Math.hypot(ultimo.fin.x - primero.inicio.x, ultimo.fin.y - primero.inicio.y);
      if (distTouch < 0.1) {
        var uPx = primero.dx / primero.longitud;
        var uPy = primero.dy / primero.longitud;
        var uUx = ultimo.dx / ultimo.longitud;
        var uUy = ultimo.dy / ultimo.longitud;
        var dotWrap = uPx * uUx + uPy * uUy;

        if (dotWrap >= minCos) {
          // Fusionar último con primero
          primero.inicio = { x: ultimo.inicio.x, y: ultimo.inicio.y };
          primero.dx = primero.fin.x - primero.inicio.x;
          primero.dy = primero.fin.y - primero.inicio.y;
          primero.longitud = Math.sqrt(primero.dx * primero.dx + primero.dy * primero.dy);
          fusionados.pop();
        }
      }
    }
  }

  return fusionados;
}

// Check on our sample
// L 190 454 -> L 150 454 is dx = -40, dy = 0, len = 40
// L 150 454 -> L 110 454 is dx = -40, dy = 0, len = 40
const seg1 = { inicio: {x: 190, y: 454}, fin: {x: 150, y: 454}, esLineal: true, dx: -40, dy: 0, longitud: 40 };
const seg2 = { inicio: {x: 150, y: 454}, fin: {x: 110, y: 454}, esLineal: true, dx: -40, dy: 0, longitud: 40 };
const fused = fusionarSegmentosColineales([seg1, seg2]);
console.log('Fused count:', fused.length);
console.log('Fused segment:', fused[0]);
assert.strictEqual(fused.length, 1);
assert.strictEqual(fused[0].longitud, 80);
assert.strictEqual(fused[0].inicio.x, 190);
assert.strictEqual(fused[0].fin.x, 110);
console.log('✓ Collinear fusion correctly combined two 40mm segments into one 80mm segment!');
