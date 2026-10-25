import { catalogReady } from './sqlite-catalog-sync.js';
import { ProductoService } from '../services/db.js';
import './nesting-job-ui.js';
import './nesting-workspace.js';
import './nesting-cut-confirmation.js';
import '../styles/nesting-jobs.css';

const header = document.querySelector('.desktop-topbar');
const viewport = document.querySelector('.canvas-inner-body > :is(main, .main-viewport, .dashboard-viewport, .report-main)');
const routes = new Set(['doliop-bento-dashboard.html', 'doliop-productos.html', 'doliop-nesting.html', 'doliop-rollos.html', 'doliop-reportes.html']);
const routeName = url => url.pathname.split('/').pop();
let leaving = false;

function reveal() {
  viewport?.removeAttribute('aria-busy');
}
viewport?.classList.add('desktop-workspace');
viewport?.setAttribute('aria-busy', 'true');
Promise.all([catalogReady,window.DoliopWorkspace?.ready]).then(reveal,reveal);
window.addEventListener('pageshow', event => { if (event.persisted) { leaving = false; reveal(); } });

async function navigate(target) {
  if (!target || target === '#' || leaving) return;
  const destination = new URL(target, location.href);
  if (destination.origin !== location.origin || !routes.has(routeName(destination))) return;
  if (destination.href === location.href) return;
  leaving = true;
  window.dispatchEvent(new CustomEvent('doliop:navigating',{detail:{href:destination.href}}));
  try { await window.DoliopWorkspace?.flush(); }
  catch(error) { leaving=false;window.dispatchEvent(new Event('doliop:navigation-cancelled'));console.error('No se guardó la preparación:',error);return; }
  await window.DoliopJobs?.dispose();
  location.assign(destination.href);
}
window.DoliopDesktop = Object.freeze({ navigate });
window.navigateToModule = navigate;

// File drops belong to the active module's upload area, never to WebView navigation.
for(const type of ['dragover','drop'])document.addEventListener(type,event=>{
  if(Array.from(event.dataTransfer?.types||[]).includes('Files'))event.preventDefault();
},true);

// Capture navigation once; module-specific handlers cannot add a second transition.
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const control = event.target.closest('a, button');
  if (!control) return;
  const commands = { winBtnMinimize: 'app_minimize', winBtnMaximize: 'app_toggle_maximize', winBtnClose: 'app_close' };
  const command = commands[control.id];
  if (command) {
    event.preventDefault(); event.stopImmediatePropagation();
    const invoke = window.__TAURI__?.core?.invoke || window.__TAURI_INTERNALS__?.invoke;
    if (invoke) (async()=>{if(command==='app_close')await window.DoliopWorkspace?.flush();await invoke(command);})().catch(error => console.error('Control de ventana:', error));
    return;
  }
  // In Historial this control exports the selected report; its module owns that action.
  if (control.id === 'sidebarBtnPdf' && header.dataset.shellModule === 'reportes') return;
  let target = control.getAttribute('href');
  if (control.id === 'btnNuevoProcesoTop' || control.id === 'btnSidebarNestingLauncher') {
    event.preventDefault(); event.stopImmediatePropagation();
    if (header.dataset.shellModule === 'nesting') {if(control.id==='btnNuevoProcesoTop')window.DoliopWorkspace?.newDraft().catch(console.error);}
    else navigate(control.id==='btnNuevoProcesoTop'?'doliop-nesting.html?nuevo=1':'doliop-nesting.html');
    return;
  }
  if (control.id === 'sidebarBtnPdf') target = 'doliop-reportes.html';
  if (!target || target.startsWith('#') || control.hasAttribute('download') || control.target && control.target !== '_self') return;
  const destination = new URL(target, location.href);
  if (destination.origin !== location.origin || !routes.has(routeName(destination))) return;
  event.preventDefault(); event.stopImmediatePropagation(); navigate(destination.href);
}, true);

const input = document.getElementById('globalSearchInput');
const flyout = document.getElementById('searchFlyoutResults');
const list = document.getElementById('searchResultsList');
const catalogLink = document.getElementById('searchGoCatalogLink');
let catalog = [], active = -1, matches = [], searchFailure = null;
catalogReady.then(rows => { catalog = rows; if (input.value.trim()) renderSearch(); }, error => { searchFailure = error; });
window.addEventListener('doliop:data-changed', async () => {
  try { catalog = window.DoliOpDB ? window.DoliOpDB.getProductsSync() : await ProductoService.getAll(); searchFailure = null; if (!flyout.hidden) renderSearch(); }
  catch (error) { searchFailure = error; }
});
function closeSearch() { flyout.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
function selectResult(index) {
  active = index;
  Array.from(list.children).forEach((row, i) => row.setAttribute('aria-selected', String(i === active)));
  if (index >= 0) input.setAttribute('aria-activedescendant', 'shell-product-' + index);
  else input.removeAttribute('aria-activedescendant');
}
function renderSearch() {
  const query = input.value.trim().toLocaleLowerCase('es');
  list.replaceChildren(); active = -1; input.removeAttribute('aria-activedescendant');
  if (!query) { closeSearch(); return; }
  matches = catalog.filter(product => [product.name, product.sku, product.category, ...(product.sizes || [])].some(value => String(value || '').toLocaleLowerCase('es').includes(query))).slice(0, 6);
  for (const [index, product] of matches.entries()) {
    const row = document.createElement('a');
    row.className = 'desktop-search-result'; row.id = 'shell-product-' + index;
    row.href = 'doliop-productos.html?producto=' + encodeURIComponent(product.id);
    row.setAttribute('role', 'option'); row.setAttribute('aria-selected', 'false'); row.tabIndex = -1;
    const symbol = document.createElement('span'); symbol.className = 'desktop-search-symbol'; symbol.setAttribute('aria-hidden', 'true');
    symbol.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z"/></svg>';
    const info = document.createElement('span'), name = document.createElement('strong'), meta = document.createElement('small');
    name.textContent = product.name; meta.textContent = (product.category || 'Sin categoría') + ' · ' + (product.sizes || []).length + ' tallas';
    info.append(name, meta); row.append(symbol, info); list.append(row);
    row.addEventListener('pointerenter', () => selectResult(index));
  }
  if (!matches.length) {
    const empty = document.createElement('p'); empty.className = 'desktop-search-empty'; empty.setAttribute('role', 'status');
    empty.textContent = searchFailure ? 'No se pudo consultar el catálogo. Abre la aplicación de escritorio para acceder a SQLite.' : 'No encontramos prendas con ese nombre, talla o categoría.';
    list.append(empty);
  }
  catalogLink.href = 'doliop-productos.html?q=' + encodeURIComponent(input.value.trim());
  flyout.hidden = false; input.setAttribute('aria-expanded', 'true');
}
input.addEventListener('input', renderSearch);
input.addEventListener('focus', renderSearch);
input.addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); closeSearch(); }
  if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault(); if (flyout.hidden) renderSearch();
    if (matches.length) selectResult(active < 0 ? event.key === 'ArrowDown' ? 0 : matches.length - 1 : (active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
  }
  if (event.key === 'Enter' && input.value.trim()) {
    event.preventDefault(); navigate(active >= 0 ? list.children[active].href : catalogLink.href);
  }
});
document.addEventListener('pointerdown', event => { if (!document.getElementById('topbarSearchContainer').contains(event.target)) closeSearch(); });
document.getElementById('topbarSearchContainer').addEventListener('focusout', event => { if (!event.currentTarget.contains(event.relatedTarget)) closeSearch(); });
window.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open], .modal-backdrop.open')) {
    event.preventDefault(); event.stopImmediatePropagation(); input.focus(); input.select();
  }
}, true);
