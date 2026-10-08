import { HistoryService } from '../services/history.js';
import { catalogReady } from './sqlite-catalog-sync.js';
import { parseSvg } from './report-svg.js';
import { engineLabel } from './engine-description.mjs';

await catalogReady;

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

function firstPattern(product) {
  const groups = product?.moldesPorTalla || {};
  const preferred = [...(product?.sizes || []), ...Object.keys(groups)];
  for (const size of [...new Set(preferred)]) {
    if (Array.isArray(groups[size]) && groups[size].length) return groups[size][0];
  }
  return null;
}

function productArt(product) {
  const pattern = firstPattern(product);
  let markup = product?.garmentSvg;
  if (pattern?.svgShape) markup = pattern.svgShape;
  else if (pattern?.svgPath) {
    const viewBox = pattern.svgViewBox || `0 0 ${Number(pattern.width_cm || pattern.ancho_cm || 40) * 10} ${Number(pattern.height_cm || pattern.alto_cm || 50) * 10}`;
    markup = `<svg viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet"><path d="${pattern.svgPath}"/></svg>`;
  }
  const art = garmentArt(markup);
  if (pattern) {
    art.classList.add('home-garment-pattern');
    art.dataset.garmentPreview = pattern.previewFlipY && !art.querySelector('[transform]') ? 'raw' : 'source';
  }
  return art;
}

let initialCatalog=true;
async function loadCatalog(){if(initialCatalog){initialCatalog=false;return catalogReady;}return DoliOpDB.getProducts();}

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
    art.append(make('span', 'home-garment-code', product.sku || 'PRENDA'), productArt(product), make('span', 'home-garment-arrow', '↗'));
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
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? 'Fecha no registrada' : new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(parsed);
}

const statusLabel = status => ({ COMPLETADO: 'Completado', ERROR: 'Con error', CANCELADO: 'Cancelado', DETENIDO: 'Detenido', EN_CURSO: 'Sin finalizar' }[status] || status || 'Sin estado');

function renderResults() {
  const best = results.best;
  text('homeRunCount', number(results.totalRuns));
  text('homeRunHint', results.totalRuns ? 'Ver actividad reciente ↗' : 'Tu próximo paso');
  $('homeLayoutFallback').hidden = Boolean(best);
  $('homeLayoutImage').hidden = !best;
  $('homeLayoutStage').classList.toggle('has-result', Boolean(best));
  $('homeStartLayout').hidden = Boolean(best);
  $('homeViewLayout').hidden = !best;
  if (layoutUrl) { URL.revokeObjectURL(layoutUrl); layoutUrl = null; }
  if (best) {
    layoutUrl = URL.createObjectURL(new Blob([best.svg], { type: 'image/svg+xml' }));
    for (const id of ['homeLayoutImage', 'homeDialogImage']) {
      const preview = $(id), svg = parseSvg(best.svg);
      preview.replaceChildren(document.importNode(svg, true));
      preview.setAttribute('aria-label', 'Lienzo de ' + best.product + ' en ' + best.fabric);
      // Fit the real sheet with its original aspect ratio. Rotation belongs to CSS presentation only.
      const view = svg.getAttribute('viewBox')?.split(/[ ,]+/).map(Number);
      const ratio = view?.[2] > 0 && view?.[3] > 0 ? view[2] / view[3] : best.widthMm / best.heightMm;
      preview.style.setProperty('--layout-ratio', String(ratio));
    }
    $('homeDownloadLayout').href = layoutUrl;
    $('homeDownloadLayout').download = 'doliop-' + best.id + '.svg';
    text('homeLayoutTitle', 'Tu mejor acomodo');
    text('homeDialogTitle', best.product + (best.size ? ' · ' + best.size : ''));
    text('homeLayoutStatus', 'Optimizado');
    text('homeBestUsage', number(best.utilization) + '%');
    text('homeBestHint', best.product);
    const output = Number.isFinite(best.produced) ? best.produced + ' prendas previstas' : Number.isFinite(best.pieces) ? best.pieces + ' piezas colocadas' : 'resultado guardado';
    text('homeCanvasCaption', number(best.widthMm / 10) + ' × ' + number(best.heightMm / 10) + ' cm · ' + output + ' · ' + number(best.utilization) + '% de aprovechamiento');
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
    const row = make(run.reportId ? 'a' : 'div', 'home-recent-row');
    if (run.reportId) row.href = 'doliop-reportes.html?id=' + encodeURIComponent(run.reportId);
    const copy = make('div');
    const detail = [dateLabel(run.createdAt), statusLabel(run.status), Number.isFinite(run.produced) ? run.produced + ' prendas' : run.fabric, run.engine?engineLabel({engine:run.engine,engine_info:run.engineInfo}):''].filter(Boolean).join(' · ');
    copy.append(make('strong', '', run.product + (run.size ? ' · ' + run.size : '')), make('p', '', detail));
    const score = make('div', 'home-recent-usage', Number.isFinite(run.utilization) ? number(run.utilization) + '%' : '—');
    score.append(make('small', '', Number.isFinite(run.utilization) ? 'aprovechamiento' : 'sin resultado'));
    row.append(make('span', 'home-recent-symbol', '↗'), copy, score);
    recent.append(row);
  }
  if (!results.recent.length) recent.append(emptyState('Tu primer corte está por llegar', 'Las optimizaciones completadas aparecerán aquí, con su tela y aprovechamiento.'));
}

async function refresh() {
  const errors = [];
  try {
    products = await loadCatalog();
    const selectedCategory = $('homeCategory').value;
    $('homeCategory').replaceChildren(new Option('Todas las categorías', ''));
    [...new Set(products.map(product => product.category).filter(Boolean))].sort().forEach(category => $('homeCategory').add(new Option(category, category)));
    $('homeCategory').value = selectedCategory;
    renderProducts();
    renderCatalogStatus();
  } catch (error) { console.error('No se pudo cargar el catálogo de Inicio:', error); errors.push('No se pudo cargar el catálogo. Vuelve a abrir Inicio para intentarlo de nuevo.'); }
  try {
    results = DoliopResults.fromHistory(await HistoryService.dashboard());
    renderResults();
  } catch (error) { console.error('No se pudo cargar el historial de Inicio:', error); errors.push('No se pudo consultar la actividad de Reportes. Los datos existentes se han conservado.'); }
  $('homeStatus').hidden = !errors.length;
  text('homeStatus', errors.join(' '));
}

$('homeCategory').addEventListener('change', () => { page = 0; renderProducts(); });
$('homeProductsPrev').addEventListener('click', () => { page--; renderProducts(); });
$('homeProductsNext').addEventListener('click', () => { page++; renderProducts(); });
window.addEventListener("doliop:data-changed",refresh);
window.addEventListener('doliop:job-state', ({ detail }) => {
  if (detail?.history_id && ['done', 'cancelled', 'error'].includes(detail.state)) refresh();
});
window.addEventListener('pageshow', event => { if(event.persisted)refresh(); });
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
  window.DoliopPreferences?.setTheme(theme).catch(console.error);
}
document.querySelectorAll('.theme-chip-btn').forEach(button => button.addEventListener('click', () => applyTheme(button.dataset.themeVal)));
for (const id of ['btnNuevoProcesoTop', 'btnSidebarNestingLauncher']) $(id).addEventListener('click', () => { location.href = 'doliop-nesting.html'; });
for (const id of ['btnExportarTop', 'sidebarBtnPdf']) {
  $(id).setAttribute('aria-label', 'Historial y reportes PDF');
  $(id).title = 'Historial y reportes PDF';
  const label = $(id).querySelector('span');
  if (label) label.textContent = 'Reportes PDF';
  $(id).addEventListener('click', event => { event.preventDefault(); location.href='doliop-reportes.html'; });
}
document.querySelector('[aria-label="Historial de Reportes"]').href = 'doliop-reportes.html';
const today = new Date();
$('homeToday').dateTime = today.toISOString().slice(0, 10);
text('homeToday', new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'long' }).format(today));
refresh();
