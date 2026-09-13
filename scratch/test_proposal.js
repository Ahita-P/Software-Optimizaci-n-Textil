// scratch/test_proposal.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const onesieSvg = 'M 50 10 C 100 0 200 0 250 10 L 300 120 L 260 300 L 220 400 L 190 454 L 150 454 L 110 454 L 80 400 L 40 300 L 0 120 Z';

const ClipperLib = require('d:/Proyecto Practicas-Pre/SVGnest-master/util/clipper.js');
global.ClipperLib = ClipperLib;
global.window = global;

const Alineador = require('d:/Proyecto Practicas-Pre/src/core/alineadorBordes.js');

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

  if (fusionados.length >= 2) {
    var primero = fusionados[0];
    var ultimo = fusionados[fusionados.length - 1];

    if (primero.esLineal && ultimo.esLineal && primero.longitud > 1e-4 && ultimo.longitud > 1e-4) {
      var distTouch = Math.hypot(ultimo.fin.x - primero.inicio.x, ultimo.fin.y - primero.inicio.y);
      if (distTouch < 0.2) {
        var uPx = primero.dx / primero.longitud;
        var uPy = primero.dy / primero.longitud;
        var uUx = ultimo.dx / ultimo.longitud;
        var uUy = ultimo.dy / ultimo.longitud;
        var dotWrap = uPx * uUx + uPy * uUy;

        if (dotWrap >= minCos) {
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

function extraerBordesRectosMejorado(svgPath, minLengthMm) {
  minLengthMm = minLengthMm || 40;
  var vertices = Alineador.parsearVerticesSvg(svgPath, false);
  if (vertices.length < 2) return [];
  function detectarSegmentosLineales(svgPath) {
    if (!svgPath || typeof svgPath !== 'string') return [];
    var lineales = [];
    var tokens = svgPath.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+/g);
    if (!tokens) return [];
    var i = 0, cmd = '';
    while (i < tokens.length) {
      var t = tokens[i];
      if (/[a-zA-Z]/.test(t)) {
        cmd = t; i++;
        if (cmd === 'M' || cmd === 'm') {
          i += 2;
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) { i += 2; lineales.push(true); }
        } else if (cmd === 'L' || cmd === 'l') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) { i += 2; lineales.push(true); }
        } else if (cmd === 'H' || cmd === 'h' || cmd === 'V' || cmd === 'v' || cmd === 'Z' || cmd === 'z') {
          if (cmd === 'H' || cmd === 'h' || cmd === 'V' || cmd === 'v') i++;
          lineales.push(true);
        } else if (cmd === 'C' || cmd === 'c') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) { i += 6; lineales.push(false); }
        } else if (cmd === 'Q' || cmd === 'q') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) { i += 4; lineales.push(false); }
        } else { i++; lineales.push(false); }
      } else { i++; }
    }
    return lineales;
  }
  var lineales = detectarSegmentosLineales(svgPath);

  var segmentosPrimitivos = [];
  var numSegmentos = vertices.length - 1;

  for (var i = 0; i < numSegmentos; i++) {
    var a = vertices[i];
    var b = vertices[i + 1];
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var longitud = Math.sqrt(dx * dx + dy * dy);
    var esLineal = (i < lineales.length) ? (lineales[i] !== false) : true;

    segmentosPrimitivos.push({
      inicio: { x: a.x, y: a.y },
      fin: { x: b.x, y: b.y },
      dx: dx,
      dy: dy,
      longitud: longitud,
      esLineal: esLineal,
      indice_segmento: i
    });
  }

  var segmentosConsolidados = fusionarSegmentosColineales(segmentosPrimitivos, 1.0);

  var bordes = [];
  for (var j = 0; j < segmentosConsolidados.length; j++) {
    var seg = segmentosConsolidados[j];
    if (!seg.esLineal) continue;
    if (seg.longitud < minLengthMm) continue;

    var angulo_rad = Math.atan2(seg.dy, seg.dx);
    var angulo_deg = angulo_rad * (180 / Math.PI);
    var nx = seg.dy / seg.longitud;
    var ny = -seg.dx / seg.longitud;

    bordes.push({
      inicio: { x: seg.inicio.x, y: seg.inicio.y },
      fin: { x: seg.fin.x, y: seg.fin.y },
      longitud: seg.longitud,
      angulo_rad: angulo_rad,
      angulo_deg: angulo_deg,
      normal: { x: nx, y: ny },
      indice_segmento: seg.indice_segmento
    });
  }

  bordes.sort(function(a, b) { return b.longitud - a.longitud; });
  return bordes;
}

const bordesAfter = extraerBordesRectosMejorado(onesieSvg, 30);
console.log('\n--- Step 2: Checking extraerBordesRectosMejorado on split crotch ---');
console.log('Bordes >= 30mm found (after fusion):', bordesAfter.map(b => ({
  len: Math.round(b.longitud),
  inicio: b.inicio,
  fin: b.fin
})));

const crotchEdge = bordesAfter.find(b => Math.round(b.longitud) === 80);
assert.ok(crotchEdge, 'Must have consolidated the two 40mm segments into one 80mm crotch edge');
console.log('✓ Found 80mm crotch edge:', crotchEdge);

function rotarPunto(px, py, angulo_deg) {
  var rad = angulo_deg * (Math.PI / 180);
  var cos = Math.cos(rad);
  var sin = Math.sin(rad);
  return { x: px * cos - py * sin, y: px * sin + py * cos };
}
function calcularVectorAcoplamiento(bordeA, bordeB_local, rotB_deg) {
  var bInicio = rotarPunto(bordeB_local.inicio.x, bordeB_local.inicio.y, rotB_deg);
  var bFin = rotarPunto(bordeB_local.fin.x, bordeB_local.fin.y, rotB_deg);
  var cAx = (bordeA.inicio.x + bordeA.fin.x) / 2;
  var cAy = (bordeA.inicio.y + bordeA.fin.y) / 2;
  var cBx = (bInicio.x + bFin.x) / 2;
  var cBy = (bInicio.y + bFin.y) / 2;
  return { dx: cAx - cBx, dy: cAy - cBy };
}

// Now test coupling of two enterizos with this edge
const bordeA = crotchEdge;
const bordeB = crotchEdge;
const rotB = 180;
const vec = calcularVectorAcoplamiento(bordeA, bordeB, rotB);
console.log('\n--- Step 3: Coupling vector for Piece B (rotated 180) ---');
console.log('Translation vector:', vec);

const vertices = Alineador.parsearVerticesSvg(onesieSvg);
function calcularBBox(vertices, rotacion_deg, tx, ty) {
  var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (var i = 0; i < vertices.length; i++) {
    var p = rotarPunto(vertices[i].x, vertices[i].y, rotacion_deg);
    p.x += tx; p.y += ty;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
}
const bboxA = calcularBBox(vertices, 0, 0, 0);
const bboxB = calcularBBox(vertices, rotB, vec.dx, vec.dy);

console.log('Piece A X range:', bboxA.minX, 'to', bboxA.maxX);
console.log('Piece B X range:', bboxB.minX, 'to', bboxB.maxX);
assert.strictEqual(Math.round(bboxA.minX), Math.round(bboxB.minX), 'X min must match perfectly');
assert.strictEqual(Math.round(bboxA.maxX), Math.round(bboxB.maxX), 'X max must match perfectly');
console.log('✓ Piece A and Piece B have IDENTICAL horizontal span: [', bboxA.minX, ',', bboxA.maxX, ']');
console.log('✓ Horizontal offset: 0 mm! Perfectly centered!');

// Y range check
console.log('Piece A Y range:', bboxA.minY, 'to', bboxA.maxY);
console.log('Piece B Y range:', bboxB.minY, 'to', bboxB.maxY);
assert.strictEqual(Math.round(bboxA.maxY), Math.round(bboxB.minY), 'Piece A bottom touches Piece B top at crotch seam');
console.log('✓ Seam contact is 100% watertight at Y =', bboxA.maxY);
