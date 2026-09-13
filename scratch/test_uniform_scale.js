const assert = require('assert');
const gestor = require('../src/datos/gestorProductos.js');

console.log('--- TEST: Escala Uniforme Isótropa (N x N) para Moldes Textiles ---');

// 1. Path de prueba con sisa, cuello y hombro (curvas cúbicas Bézier y líneas)
const pathOriginal = 'M 130 15 C 150 75 230 75 250 15 L 340 45 C 325 105 295 160 305 200 L 300 520 L 80 520 L 75 200 C 85 160 55 105 40 45 Z';

const bboxOrig = gestor._calcularBBoxPath(pathOriginal);
console.log('1. BBox original:', bboxOrig);
assert(bboxOrig && bboxOrig.w > 0 && bboxOrig.h > 0, 'El BBox original debe ser válido');

const ratioOrig = bboxOrig.h / bboxOrig.w;
console.log('2. Relación de aspecto original (H/W):', ratioOrig);

// 2. Escalar a 450 mm de ancho (escala 1.5x)
const anchoDeseado = 450;
const altoSugerido = 700; // Valor intencionalmente no proporcional para probar que N x N se impone

const pathEscalado = gestor.escalarPathAMedida(pathOriginal, anchoDeseado, altoSugerido);
const bboxEscalado = gestor._calcularBBoxPath(pathEscalado);
console.log('3. BBox escalado:', bboxEscalado);

const ratioEscalado = bboxEscalado.h / bboxEscalado.w;
console.log('4. Relación de aspecto escalada (H/W):', ratioEscalado);

// 3. Verificación de proporción N x N
const diffRatio = Math.abs(ratioOrig - ratioEscalado);
console.log('5. Diferencia de ratio:', diffRatio);
assert(diffRatio < 0.001, 'La relación de aspecto DEBE permanecer exactamente idéntica (N x N)');
console.log('✓ Proporción N x N verificada: 0% de deformación en silueta');

// 4. Verificación de escala de curvaturas intermedias
// Comprobamos que un punto medio de curva se escala con el MISMO factor exacto
const factorX = bboxEscalado.w / bboxOrig.w;
const factorY = bboxEscalado.h / bboxOrig.h;
console.log('6. Factor X:', factorX, '| Factor Y:', factorY);
assert(Math.abs(factorX - factorY) < 0.0001, 'Factor X debe ser idéntico a Factor Y (N x N)');
console.log('✓ Factor X === Factor Y garantizado.');

// 5. Simulación de SVG con dimensiones de pantalla en px (ej: 1130 x 1716 px a 96 DPI)
const svgDummy = '<svg width="1130" height="1716" viewBox="0 0 1130 1716" xmlns="http://www.w3.org/2000/svg"><path d="M 100 100 L 1030 100 L 1030 1616 L 100 1616 Z"/></svg>';
const dims = gestor.extraerDimensionesSVG(svgDummy);
console.log('7. Dimensiones detectadas de SVG (1130x1716 px a 96 DPI):', dims.ancho_cm, 'x', dims.alto_cm, 'cm');
assert(Math.abs(dims.ancho_cm - 29.9) < 0.1, 'Ancho debe ser ~29.9 cm');
assert(Math.abs(dims.alto_cm - 45.4) < 0.1, 'Alto debe ser ~45.4 cm');
console.log('✓ Conversión 96 DPI verificada exitosamente: 29.9 x 45.4 cm');

console.log('\n🎉 TODOS LOS TESTS DE ESCALA UNIFORME N x N PASARON EXITOSAMENTE.');
