const $ = id => document.getElementById(id);
const number = value => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 }).format(value);
const text = (id, value) => { $(id).textContent = value; };
const make = (tag, className, value) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
};
const patternCount = product => Object.values(product.moldesPorTalla || {}).reduce((sum, patterns) => sum + (Array.isArray(patterns) ? patterns.length : 0), 0);
const productUrl = product => 'doliop-productos.html?producto=' + encodeURIComponent(product.id);
let products = [];
let page = 0;
const pageSize = 6;
let layoutUrl = null;
let results = DoliopResults.empty();

// Only geometric SVG content enters the live document; no scripts, links or event attributes.
function garmentArt(markup) {
  const ns = 'http://www.w3.org/2000/svg';
  const allowedTags = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'title']);
  const allowedAttributes = new Set(['viewBox', 'd', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'transform', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'fill-rule', 'opacity']);
  const parsed = new DOMParser().parseFromString(markup || '<svg viewBox="0 0 100 120"><rect x="20" y="20" width="60" height="80" rx="8"/></svg>', 'image/svg+xml');
  function copy(source) {
    if (!allowedTags.has(source.localName)) return null;
    const target = document.createElementNS(ns, source.localName);
    for (const attr of source.attributes) {
      if (allowedAttributes.has(attr.name) && !/url\s*\(|javascript:|https?:/i.test(attr.value)) target.setAttribute(attr.name, attr.value);
    }
    for (const child of source.children) { const cloned = copy(child); if (cloned) target.append(cloned); }
    return target;
  }
  const svg = copy(parsed.documentElement) || document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}

function emptyState(title, description) {
  const box = make('div', 'home-empty');
  box.innerHTML = '<svg viewBox="0 0 32 36" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="5" y="3" width="22" height="30" rx="3"/><path d="M11 12h10m-10 6h7m-7 6h10"/></svg>';
  const copy = make('div');
  copy.append(make('strong', '', title), make('p', '', description));
  box.append(copy);
  return box;
}

function renderProducts() {
  const category = $('homeCategory').value;
  const list = products.filter(product => !category || product.category === category);
  page = Math.max(0, Math.min(page, Math.ceil(list.length / pageSize) - 1));
  const visible = list.slice(page * pageSize, (page + 1) * pageSize);
  $('homeGarments').replaceChildren();
  for (const product of visible) {
    const link = make('a', 'home-garment');
    link.href = productUrl(product);
    const art = make('div', 'home-garment-art');
    art.append(make('span', 'home-garment-code', product.sku || 'PRENDA'), garmentArt(product.garmentSvg), make('span', 'home-garment-arrow', '↗'));
    const info = make('div', 'home-garment-info');
    const sizes = Array.isArray(product.sizes) ? product.sizes.length : 0;
    const molds = patternCount(product);
    info.append(make('span', 'home-garment-category', product.category || 'General'), make('h3', '', product.name), make('p', '', sizes + (sizes === 1 ? ' talla · ' : ' tallas · ') + molds + (molds === 1 ? ' molde' : ' moldes')));
    link.append(art, info);
    $('homeGarments').append(link);
  }
  if (!visible.length) $('homeGarments').append(emptyState('Tu colección empieza aquí', 'Añade prendas y sus moldes en Productos para preparar tu primer corte.'));
  text('homePageLabel', list.length ? (page * pageSize + 1) + '–' + Math.min((page + 1) * pageSize, list.length) + ' de ' + list.length + ' prendas' : 'Sin prendas registradas');
  $('homeProductsPrev').disabled = page === 0;
  $('homeProductsNext').disabled = (page + 1) * pageSize >= list.length;
}

function renderCatalogStatus() {
  const patterns = products.reduce((sum, product) => sum + patternCount(product), 0);
  const ready = products.filter(product => patternCount(product) > 0).length;
  const pending = products.length - ready;
  text('homeProductCount', number(products.length));
  text('homePatternCount', number(patterns));
  text('homeReadyCount', ready + ' prendas con moldes');
  text('homeCatalogDescription', products.length + ' prendas de Productos · abre una para revisar sus tallas y piezas.');
  const container = $('homeReadinessContent');
  container.replaceChildren(make('h3', '', products.length ? (pending ? pending + ' prendas por completar' : 'Tu colección tiene moldes') : 'Dale forma a tu catálogo'), make('p', '', pending ? 'Estas prendas aún no tienen moldes registrados. Completa sus piezas antes de preparar el corte.' : products.length ? 'Revisa las tallas, cantidades y la tela de cada prenda antes de optimizar.' : 'Registra una prenda y añade sus piezas para empezar a trabajar.'));
  const track = make('div', 'home-readiness-track');
  const fill = make('span');
  fill.style.width = (products.length ? ready / products.length * 100 : 0) + '%';
  track.setAttribute('role', 'img');
  track.setAttribute('aria-label', ready + ' prendas con moldes y ' + pending + ' por completar');
  track.append(fill);
  const legend = make('div', 'home-readiness-legend');
  legend.append(make('span', '', ready + ' con moldes'), make('span', '', pending + ' por completar'));
  container.append(track, legend);
}

function dateLabel(date) {
  return new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(date));
}

function renderResults() {
  const best = results.best;
  text('homeRunCount', number(results.totalRuns));
  text('homeRunHint', results.totalRuns ? 'Ver actividad reciente ↗' : 'Tu próximo paso');
  $('homeLayoutFallback').hidden = Boolean(best);
  $('homeLayoutImage').hidden = !best;
  $('homeStartLayout').hidden = Boolean(best);
  $('homeViewLayout').hidden = !best;
  if (layoutUrl) { URL.revokeObjectURL(layoutUrl); layoutUrl = null; }
  if (best) {
    layoutUrl = URL.createObjectURL(new Blob([best.svg], { type: 'image/svg+xml' }));
    for (const id of ['homeLayoutImage', 'homeDialogImage']) { $(id).src = layoutUrl; $(id).alt = 'Lienzo de ' + best.product + ' en ' + best.fabric; }
    $('homeDownloadLayout').href = layoutUrl;
    $('homeDownloadLayout').download = 'doliop-' + best.id + '.svg';
    text('homeLayoutTitle', 'Tu mejor acomodo');
    text('homeDialogTitle', best.product + (best.size ? ' · ' + best.size : ''));
    text('homeLayoutStatus', 'Optimizado');
    text('homeBestUsage', number(best.utilization) + '%');
    text('homeBestHint', best.product);
    text('homeCanvasCaption', number(best.widthMm / 10) + ' × ' + number(best.heightMm / 10) + ' cm · ' + best.pieces + ' piezas · ' + number(best.utilization) + '% de aprovechamiento');
    text('homeLayoutMeta', best.product + (best.size ? ' · ' + best.size : '') + ' / ' + best.fabric);
    text('homeDialogMeta', $('homeCanvasCaption').textContent + ' · ' + dateLabel(best.createdAt));
  } else {
    text('homeLayoutTitle', 'Así se ve un mejor acomodo');
    text('homeLayoutStatus', 'Por comenzar');
    text('homeBestUsage', '—');
    text('homeBestHint', 'Aún sin resultados');
    text('homeCanvasCaption', 'Tu primer resultado aparecerá aquí');
    text('homeLayoutMeta', 'Prepara tus moldes y deja que cada pieza encuentre su lugar.');
  }
  const recent = $('homeRecentList');
  recent.replaceChildren();
  for (const run of results.recent) {
    const row = make('div', 'home-recent-row');
    const copy = make('div');
    copy.append(make('strong', '', run.product + (run.size ? ' · ' + run.size : '')), make('p', '', dateLabel(run.createdAt) + ' · ' + run.fabric + ' · ' + run.pieces + ' piezas'));
    const score = make('div', 'home-recent-usage', number(run.utilization) + '%');
    score.append(make('small', '', 'aprovechamiento'));
    row.append(make('span', 'home-recent-symbol', '↗'), copy, score);
    recent.append(row);
  }
  if (!results.recent.length) recent.append(emptyState('Tu primer corte está por llegar', 'Las optimizaciones completadas aparecerán aquí, con su tela y aprovechamiento.'));
}

async function refresh() {
  const errors = [];
  try {
    products = await DoliOpDB.getProducts();
    const selectedCategory = $('homeCategory').value;
    $('homeCategory').replaceChildren(new Option('Todas las categorías', ''));
    [...new Set(products.map(product => product.category).filter(Boolean))].sort().forEach(category => $('homeCategory').add(new Option(category, category)));
    $('homeCategory').value = selectedCategory;
    renderProducts();
    renderCatalogStatus();
  } catch { errors.push('No se pudo cargar el catálogo. Vuelve a abrir Inicio para intentarlo de nuevo.'); }
  try { results = DoliopResults.read(localStorage); renderResults(); }
  catch { errors.push('No se pudieron leer los cortes guardados. Los datos existentes se han conservado.'); }
  $('homeStatus').hidden = !errors.length;
  text('homeStatus', errors.join(' '));
}

$('homeCategory').addEventListener('change', () => { page = 0; renderProducts(); });
$('homeProductsPrev').addEventListener('click', () => { page--; renderProducts(); });
$('homeProductsNext').addEventListener('click', () => { page++; renderProducts(); });
window.addEventListener('storage', event => { if ([DoliOpDB.STORAGE_KEY_PRODUCTS, DoliopResults.STORAGE_KEY, null].includes(event.key)) refresh(); });
window.addEventListener('pageshow', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

const dialog = $('homeLayoutDialog');
$('homeViewLayout').addEventListener('click', () => dialog.showModal());
$('homeCloseLayout').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) { const box = dialog.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close(); } });
dialog.addEventListener('close', () => $('homeViewLayout').focus());

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('.theme-chip-btn').forEach(button => {
    const selected = button.dataset.themeVal === theme;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-checked', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  try { localStorage.setItem('doliop-bento-theme', theme); localStorage.setItem('doliop_theme', theme); } catch {}
}
document.querySelectorAll('.theme-chip-btn').forEach(button => button.addEventListener('click', () => applyTheme(button.dataset.themeVal)));
applyTheme(document.documentElement.dataset.theme || 'dark');
for (const id of ['btnNuevoProcesoTop', 'btnSidebarNestingLauncher']) $(id).addEventListener('click', () => { location.href = 'doliop-nesting.html'; });
for (const id of ['btnExportarTop', 'sidebarBtnPdf']) {
  $(id).setAttribute('aria-label', 'Imprimir resumen');
  $(id).title = 'Imprimir resumen';
  const label = $(id).querySelector('span');
  if (label) label.textContent = 'Imprimir resumen';
  $(id).addEventListener('click', event => { event.preventDefault(); window.print(); });
}
document.querySelector('[aria-label="Historial de Reportes"]').href = '#homeRecent';
document.querySelector('[aria-label="Centro de Notificaciones"]').href = '#homeReadiness';

const search = $('globalSearchInput');
const flyout = $('searchFlyoutResults');
function searchCatalog() {
  const query = search.value.trim().toLocaleLowerCase('es');
  const matches = products.filter(product => [product.name, product.category, product.sku, ...(product.sizes || [])].some(value => String(value || '').toLocaleLowerCase('es').includes(query)));
  const list = $('searchResultsList');
  list.replaceChildren();
  flyout.classList.toggle('open', Boolean(query));
  if (!query) return;
  for (const product of matches.slice(0, 5)) {
    const link = make('a', 'search-result-item');
    link.href = productUrl(product);
    const thumb = make('div', 'search-result-thumb');
    thumb.append(garmentArt(product.garmentSvg));
    const info = make('div', 'search-result-info');
    info.append(make('div', 'search-result-title', product.name), make('div', 'search-result-meta', product.category + ' · ' + product.sizes.length + ' tallas'));
    link.append(thumb, info);
    list.append(link);
  }
  if (!matches.length) list.append(make('div', 'search-empty-state', 'No encontramos prendas con ese nombre, talla o categoría.'));
  $('searchGoCatalogLink').href = 'doliop-productos.html?q=' + encodeURIComponent(search.value.trim());
}
search.addEventListener('input', searchCatalog);
search.addEventListener('focus', searchCatalog);
search.addEventListener('keydown', event => { if (event.key === 'Enter' && search.value.trim()) location.href = 'doliop-productos.html?q=' + encodeURIComponent(search.value.trim()); });
document.addEventListener('click', event => { if (!$('topbarSearchContainer').contains(event.target)) flyout.classList.remove('open'); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') flyout.classList.remove('open');
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !dialog.open) { event.preventDefault(); search.focus(); search.select(); }
});
const today = new Date();
$('homeToday').dateTime = today.toISOString().slice(0, 10);
text('homeToday', new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'long' }).format(today));
refresh();
