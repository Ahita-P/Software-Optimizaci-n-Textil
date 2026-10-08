import { readFile, writeFile } from 'node:fs/promises';
const fragment = await readFile(new URL('../src/components/desktop-topbar.html', import.meta.url), 'utf8');
const modules = [
  ['doliop-bento-dashboard.html', 'inicio', 'Inicio'],
  ['doliop-productos.html', 'productos', 'Productos'],
  ['doliop-nesting.html', 'nesting', 'Nesting'],
  ['doliop-rollos.html', 'rollos', 'Rollos'],
  ['doliop-reportes.html', 'reportes', 'Historial'],
];
// One source of markup for both the development pages and the packaged desktop app.
for (const [file, module, label] of modules) {
  const url = new URL('../' + file, import.meta.url);
  const source = await readFile(url, 'utf8');
  if (!/<header class="topbar(?: desktop-topbar)?"/.test(source)) throw new Error('Falta la cabecera de ' + file);
  let next = source.replace(/<header class="topbar(?: desktop-topbar)?"[^>]*>[\s\S]*?<\/header>/, fragment.replaceAll('{{module}}', module).replaceAll('{{label}}', label).trim());
  next=next.replace(/<link\b[^>]*href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/g,'');
  if(!next.includes('src/styles/desktop-fonts.css'))next=next.replace('</head>', '  <link rel="stylesheet" href="src/styles/desktop-fonts.css">\n</head>');
  next = next.replace('<script>document.documentElement.dataset.theme="warm";</script>', '<script src="src/scripts/desktop-paint.js"></script>');
  next = next.replace(/(<a\b[^>]*class="sidebar-top-box[^\"]*"[^>]*>)\s*(?:<svg\b[\s\S]*?<\/svg>|<span class="desktop-brand-symbol"[^>]*><\/span>)/,
    '$1\n              <span class="desktop-brand-symbol" aria-hidden="true"></span>');
  if (!next.includes('src/styles/desktop-shell.css')) next = next.replace('</head>', '  <link rel="stylesheet" href="src/styles/desktop-shell.css">\n  <script type="module" src="src/scripts/desktop-shell.js"></script>\n</head>');
  if (next !== source) await writeFile(url, next);
}
