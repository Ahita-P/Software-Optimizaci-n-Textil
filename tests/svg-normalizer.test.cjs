const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// Cargar el normalizador
const {
  detectarInversionY,
  limpiarMetadatosSvg,
  extraerGeometriaLimpia,
  normalizarSvgTextil
} = require('../src/utils/svgGeometryNormalizer.js');

test('detecta inversión vertical en transform matrix CAD (matrix(1 0 0 -1 ...))', () => {
  const svgConMatrix = `
    <svg viewBox="0 0 500 800">
      <g transform="matrix(1, 0, 0, -1, 0, 800)">
        <path d="M 50 100 L 200 100 L 200 400 Z" />
      </g>
    </svg>
  `;
  assert.equal(detectarInversionY(svgConMatrix), true);

  const svgNormal = `
    <svg viewBox="0 0 500 800">
      <g transform="matrix(1, 0, 0, 1, 0, 0)">
        <path d="M 50 100 L 200 100 L 200 400 Z" />
      </g>
    </svg>
  `;
  assert.equal(detectarInversionY(svgNormal), false);
});

test('elimina perfiles de color ICC embebidos y metadatos pesados', () => {
  const base64Fake = 'A'.repeat(5000);
  const svgPesado = `
    <svg viewBox="0 0 100 100">
      <color-profile name="sRGB" xlink:href="data:image/icc;base64,${base64Fake}" />
      <metadata><rdf:RDF>garbage metadata</rdf:RDF></metadata>
      <path d="M 10 10 L 90 90 Z" />
    </svg>
  `;
  const limpio = limpiarMetadatosSvg(svgPesado);
  assert.equal(limpio.includes('color-profile'), false);
  assert.equal(limpio.includes('metadata'), false);
  assert.equal(limpio.includes('data:image/icc'), false);
  assert.ok(limpio.length < 200);
});

test('extrae viewBox y path d esenciales', () => {
  const svg = `<svg viewBox="0 0 300 400" width="30cm" height="40cm"><path d="M 10 20 L 50 60 Z"/></svg>`;
  const geo = extraerGeometriaLimpia(svg);
  assert.equal(geo.viewBox, '0 0 300 400');
  assert.equal(geo.pathD, 'M 10 20 L 50 60 Z');
  assert.ok(geo.widthCm > 0);
  assert.ok(geo.heightCm > 0);
});

test('normalizarSvgTextil genera SVG limpio, ligero y con orientación vertical correcta', () => {
  const svgInvertido = `
    <svg viewBox="0 0 200 300">
      <color-profile name="icc" xlink:href="data:base64,123456" />
      <g transform="matrix(1, 0, 0, -1, 0, 300)">
        <path d="M 20 50 L 100 50 L 100 250 Z" stroke="#000" />
      </g>
    </svg>
  `;
  const res = normalizarSvgTextil(svgInvertido, { color: '#38bdf8' });
  assert.equal(res.estaInvertido, true);
  assert.ok(res.svgShape.includes('viewBox="0 0 200 300"'));
  assert.ok(res.svgShape.includes('<path d='));
  assert.equal(res.svgShape.includes('color-profile'), false);
  assert.ok(res.svgPath.length > 0);
});
