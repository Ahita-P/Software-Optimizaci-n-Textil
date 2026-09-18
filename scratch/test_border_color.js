const fs = require('fs');
const assert = require('assert');

console.log('--- Verificando Configuración de Color como Borde (Stroke) ---');

// 1. svgnest adapter
const svgnestAdapter = fs.readFileSync('src/engines/svgnest/adapter.js', 'utf8');
assert(svgnestAdapter.includes('fill="none" stroke="\' + color + \'" stroke-width="2"'), 'svgnest adapter debe tener fill="none" y stroke=color');
console.log('✓ svgnest/adapter.js usa fill="none" y stroke=color');

// 2. nestearUnaVez
const nestearUnaVez = fs.readFileSync('src/motor/nestearUnaVez.js', 'utf8');
assert(nestearUnaVez.includes('fill="none" stroke="\' + color + \'" stroke-width="2"'), 'nestearUnaVez debe tener fill="none" y stroke=color');
console.log('✓ motor/nestearUnaVez.js usa fill="none" y stroke=color');

// 3. alineadorBordes / desempaquetadorSuperMoldes
const alineadorBordes = fs.existsSync('src/core/alineador/desempaquetadorSuperMoldes.js') 
  ? fs.readFileSync('src/core/alineador/desempaquetadorSuperMoldes.js', 'utf8')
  : fs.readFileSync('src/core/alineadorBordes.js', 'utf8');
assert(alineadorBordes.includes("pathComp.setAttribute('fill', 'none')"), 'alineadorBordes debe desempaquetar con fill="none"');
assert(alineadorBordes.includes("pathComp.setAttribute('stroke', comp.color"), 'alineadorBordes debe mantener stroke con comp.color');
console.log('✓ core/alineadorBordes.js (desempaquetador) usa fill="none" y stroke=comp.color');

// 4. index.html
const indexHtml = fs.readFileSync('index.html', 'utf8');
assert(indexHtml.includes('Color del Borde:') || indexHtml.includes('Color del borde:'), 'index.html debe tener etiqueta de color de borde');
assert(indexHtml.includes('fill="none" stroke="\' + (m.color || \'#38bdf8\') + \'" stroke-width="2.5"') || indexHtml.includes('fill="none" stroke="\' + (m.color || \'#3498db\') + \'" stroke-width="2.5"'), 'index.html debe renderizar moldes preview con fill="none" y stroke-width="2.5"');
assert(indexHtml.includes('.molde-color { width: 14px; height: 14px; border-radius: 4px; flex-shrink: 0; background: transparent; border: 2.5px solid #38bdf8;'), 'CSS .molde-color debe ser un indicador de borde');
console.log('✓ index.html implementa preview, etiquetas y estilos de borde correctamente');

console.log('🎉 TODAS LAS VERIFICACIONES DE COLOR DE BORDE COMPLETADAS CON ÉXITO.');
