import { readFile, writeFile } from 'node:fs/promises';
function removeWindowFunction(source) {
  const start = source.indexOf('      function initTauriWindowControls() {');
  if (start < 0) return source;
  const call = source.indexOf('      initTauriWindowControls();', start);
  if (call < 0) throw new Error('Window handler boundary missing');
  return source.slice(0, start) + source.slice(call + '      initTauriWindowControls();'.length);
}
for (const file of ['doliop-bento-dashboard.html', 'doliop-productos.html', 'doliop-rollos.html']) {
  let source = await readFile(file, 'utf8');
  source = removeWindowFunction(source);
  if (file === 'doliop-bento-dashboard.html') {
    source = source.replace('<img id="homeLayoutImage" alt="Lienzo optimizado por el motor" hidden>', '<div id="homeLayoutImage" class="home-layout-preview" role="img" aria-label="Lienzo optimizado por el motor" hidden></div>');
    source = source.replace('<img id="homeDialogImage" alt="Detalle del lienzo optimizado">', '<div id="homeDialogImage" class="home-layout-preview" role="img" aria-label="Detalle del lienzo optimizado"></div>');
  }
  if (file === 'doliop-productos.html') {
    const start = source.indexOf('      // 8. Transiciones Fluidas entre Módulos');
    const end = source.indexOf('      // Tecla Escape para cerrar modales', start);
    if (start < 0 || end < 0) throw new Error('Products navigation boundary missing');
    source = source.slice(0, start) + '      function navigateToModule(targetUrl) { window.DoliopDesktop.navigate(targetUrl); }\n\n' + source.slice(end);
  }
  await writeFile(file, source);
}
let nesting = await readFile('doliop-nesting.html', 'utf8');
const nav = nesting.indexOf('      // 4. Navegación Fluida entre Módulos DoliOp');
const end = nesting.indexOf('    // ═══ LOGGING EN EL DOCK LATERAL ═══', nav);
if (nav < 0 || end < 0) throw new Error('Nesting navigation boundary missing');
nesting = nesting.slice(0, nav) + '    }\n\n' + nesting.slice(end);
const windows = nesting.indexOf('      // 1. Manejadores de Controles de Ventana Nativa');
const ambient = nesting.indexOf('      // 2. Resplandor Ambiental', windows);
nesting = nesting.slice(0, windows) + nesting.slice(ambient);
await writeFile('doliop-nesting.html', nesting);
let dashboard = await readFile('src/scripts/dashboard-home.js', 'utf8');
const search = dashboard.indexOf("const search = $('globalSearchInput');");
const today = dashboard.indexOf('const today = new Date();', search);
if (search < 0 || today < 0) throw new Error('Dashboard search boundary missing');
dashboard = dashboard.slice(0, search) + dashboard.slice(today);
await writeFile('src/scripts/dashboard-home.js', dashboard);
let reports = await readFile('src/scripts/reportes.js', 'utf8');
reports = reports.replace(/^for\(const \[id,command\]of \[\['winBtnMinimize'[\s\S]*?^/m, '');
await writeFile('src/scripts/reportes.js', reports);
const packageFile = JSON.parse(await readFile('package.json', 'utf8'));
packageFile.scripts['prepare:ui'] = 'node scripts/sync-desktop-shell.mjs';
packageFile.scripts.dev = 'npm run prepare:ui && vite';
packageFile.scripts.build = 'npm run prepare:ui && npm run prepare:demo && vite build && node scripts/copy-runtime.mjs';
await writeFile('package.json', JSON.stringify(packageFile, null, 2) + '\n');
