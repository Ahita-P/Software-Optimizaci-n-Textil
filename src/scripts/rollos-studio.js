import { catalogReady } from './sqlite-catalog-sync.js';
import { InventoryService } from '../services/inventory.js';
import {appearanceLabel} from '../services/textile-appearance.mjs';
import {setupAppearance} from './textile-appearance-form.js';
await catalogReady;
const db = window.DoliOpRollosDB;
const $ = id => document.getElementById(id);
const materialAppearance=setupAppearance('mat'),rollAppearance=setupAppearance('roll',true);
const number = value => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(Number(value) || 0);
const money = value => 'S/ ' + new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const color = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : 'var(--sidebar-accent)';
const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const iconRoll = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M9 6h15c3 0 5 3 5 6v13H10"/><ellipse cx="9" cy="12" rx="6" ry="7"/><ellipse cx="9" cy="12" rx="2" ry="3"/><path d="M15 12h14M10 19v6"/></svg>';
let materials = [], rolls = [], activeTab = 'rolls', status = 'all';
let editingRoll = null, editingMaterial = null, detailId = null, rollAfterMaterial = false;
let toastTimer;
let lowThreshold=await InventoryService.threshold();
const statusOf = roll => Number(roll.longDisponible) <= 0 ? 'agotado' : roll.estado;
const available = roll => statusOf(roll) === 'agotado' ? 0 : Math.max(0, Number(roll.longDisponible) || 0);
const low = roll => available(roll) > 0 && available(roll) <= lowThreshold;
const materialOf = roll => materials.find(m => m.id === roll.material_id);
const materialName = roll => materialOf(roll)?.nombre || 'Material sin referencia';
const statusNames = { disponible: 'Disponible', en_uso: 'En uso', agotado: 'Agotado' };
const percentage = roll => Number(roll.longRollo) > 0 ? Math.max(0, Math.min(100, available(roll) / Number(roll.longRollo) * 100)) : 0;
function statusMarkup(roll) {
  const key = statusOf(roll);
  return '<span class="roll-state state-' + escapeHtml(key) + '"><span aria-hidden="true"></span>' + (statusNames[key] || 'Sin estado') + '</span>';
}
function notify(message) {
  clearTimeout(toastTimer);
  $('inventoryToast').textContent = message;
  $('inventoryToast').hidden = false;
  toastTimer = setTimeout(() => { $('inventoryToast').hidden = true; }, 4500);
}
function errorAt(id, error) {
  $(id).textContent = error.message || 'No se pudo completar la operación.';
  $(id).hidden = false;
}
function empty(container, title, description, actionText, action) {
  container.innerHTML = '<div class="inventory-empty">' + iconRoll + '<h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(description) + '</p><button type="button" class="rolls-secondary">' + actionText + '</button></div>';
  container.querySelector('button').addEventListener('click', action);
}
function chooseTab(next, focus = false) {
  activeTab = next;
  for (const tab of ['rolls', 'materials']) {
    $(tab + 'Tab').setAttribute('aria-selected', String(tab === next));
    $(tab + 'Tab').tabIndex = tab === next ? 0 : -1;
    $(tab + 'Panel').hidden = tab !== next;
  }
  $('inventoryMaterial').hidden = next !== 'rolls';
  $('rollsSearchInput').placeholder = next === 'rolls' ? 'Buscar material, lote o ubicación…' : 'Buscar nombre o tejido…';
  if (focus) $(next + 'Tab').focus();
  renderList();
}
function clearFilters() {
  status = 'all';
  $('rollsSearchInput').value = '';
  $('inventoryMaterial').value = '';
  renderList();
}
function filterStatus(roll) { return status === 'all' || (status === 'low' ? low(roll) : statusOf(roll) === status); }
function selectMaterial(id) {
  status = 'all';
  $('rollsSearchInput').value = '';
  $('inventoryMaterial').value = id;
  chooseTab('rolls', true);
}
function renderList() {
  const search = fold($('rollsSearchInput').value.trim());
  if (activeTab === 'materials') { renderMaterials(search); return; }
  let filtered = rolls.filter(roll => filterStatus(roll) &&
    (!$('inventoryMaterial').value || roll.material_id === $('inventoryMaterial').value) &&
    fold([roll.lote, materialName(roll), roll.ubicacion,appearanceLabel(roll)].join(' ')).includes(search));
  if ($('inventorySort').value === 'stock') filtered.sort((a,b) => available(a) - available(b));
  else if ($('inventorySort').value === 'material') filtered.sort((a,b) => materialName(a).localeCompare(materialName(b), 'es'));
  else filtered.sort((a,b) => (Date.parse(b.fechaIngreso) || 0) - (Date.parse(a.fechaIngreso) || 0));
  document.querySelectorAll('[data-status]').forEach(button => {
    button.setAttribute('aria-pressed', String(status === button.dataset.status));
    button.querySelector('span').textContent = rolls.filter(r => button.dataset.status === 'all' || (button.dataset.status === 'low' ? low(r) : statusOf(r) === button.dataset.status)).length;
  });
  const count = filtered.reduce((sum,r) => sum + available(r), 0);
  $('rollCountLabel').textContent = filtered.length + ' de ' + rolls.length + ' rollos · ' + number(count) + ' m en esta selección';
  if (!filtered.length) {
    empty($('rollsGrid'), rolls.length ? 'Sin rollos con estos filtros' : 'Dale lugar a tu primera tela', rolls.length ? 'Prueba otro material, estado o término de búsqueda.' : 'Registra un rollo para conocer sus medidas y llevar el control de tu metraje.', rolls.length ? 'Limpiar filtros' : 'Registrar primer rollo', rolls.length ? clearFilters : () => openRoll());
    return;
  }
  const table = document.createElement('table');
  table.className = 'inventory-table';
  table.innerHTML = '<caption class="sr-only">Rollos de tela, medidas, disponibilidad y estado</caption><thead><tr><th scope="col">Rollo / material</th><th scope="col">Ancho</th><th scope="col">Metraje disponible</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody></tbody>';
  for (const roll of filtered) {
    const row = document.createElement('tr');
    row.innerHTML = '<td class="roll-cell-main"><button type="button" class="roll-open" aria-label="Ver rollo ' + escapeHtml(roll.lote) + '"><span class="roll-mini-art">' + iconRoll + '</span><span><strong>' + escapeHtml(materialName(roll)) + '</strong><small>' + escapeHtml(roll.lote || roll.id) + '</small><span class="roll-location">' + escapeHtml(roll.ubicacion || 'Sin ubicación') + '</span></span></button></td>' +
      '<td class="roll-cell-width" data-label="Ancho"><strong>' + number(roll.anchoRollo) + '<small> cm</small></strong></td>' +
      '<td class="roll-cell-stock" data-label="Disponible"><div class="roll-meter-label"><strong>' + number(available(roll)) + '<small> m</small></strong><span>de ' + number(roll.longRollo) + ' m</span></div><div class="roll-meter-track" aria-hidden="true"><span style="width:' + percentage(roll) + '%"></span></div><small class="roll-stock-note">' + (low(roll) ? 'Poco metraje' : statusOf(roll) === 'agotado' ? 'Sin existencias' : number(percentage(roll)) + '% restante') + '</small></td>' +
      '<td class="roll-cell-status">' + statusMarkup(roll) + '</td><td class="roll-cell-actions"><button class="roll-edit" type="button" aria-label="Editar rollo ' + escapeHtml(roll.lote) + '">Editar <span aria-hidden="true">↗</span></button></td>';
    const look=document.createElement('small');look.className='textile-appearance-caption';look.textContent=appearanceLabel(roll);row.querySelector('.roll-open>span:last-child').append(look);
    row.querySelector('.roll-open').addEventListener('click', () => openDetail(roll.id));
    row.querySelector('.roll-edit').addEventListener('click', () => openRoll(roll.id));
    table.querySelector('tbody').append(row);
  }
  $('rollsGrid').replaceChildren(table);
}
function renderMaterials(search) {
  const filtered = materials.filter(m => fold(m.nombre + ' ' + m.tipo+' '+appearanceLabel(m)).includes(search));
  $('materialsCountLabel').textContent = filtered.length + ' de ' + materials.length + ' materiales';
  if (!filtered.length) {
    empty($('materialsGrid'), materials.length ? 'No encontramos ese material' : 'Cada tela tiene sus propiedades', materials.length ? 'Busca por el nombre del material o el tipo de tejido.' : 'Añade tu primer material para empezar a registrar rollos.', materials.length ? 'Limpiar búsqueda' : 'Registrar material', materials.length ? () => { $('rollsSearchInput').value = ''; renderList(); } : () => openMaterial());
    return;
  }
  $('materialsGrid').replaceChildren();
  for (const mat of filtered) {
    const associated = rolls.filter(r => r.material_id === mat.id);
    const meters = associated.reduce((sum,r) => sum + available(r), 0);
    const card = document.createElement('article');
    card.className = 'material-studio-card';
    card.innerHTML = '<div class="material-card-heading"><span class="material-swatch" style="--material-color:' + color(mat.color) + '" aria-hidden="true"></span><span>' + escapeHtml(mat.tipo || 'Tejido') + '</span><button type="button" class="roll-edit" aria-label="Editar material ' + escapeHtml(mat.nombre) + '">Editar ↗</button></div><h3>' + escapeHtml(mat.nombre) + '</h3><dl class="material-properties"><div><dt>Densidad</dt><dd>' + number(mat.densidad_kg_m2 * 1000) + ' <small>g/m²</small></dd></div><div><dt>Precio por m²</dt><dd>' + money(mat.precio_por_m2) + '</dd></div></dl><button class="material-stock-link" type="button"><span><strong>' + number(meters) + ' m</strong><small>' + associated.length + (associated.length === 1 ? ' rollo registrado' : ' rollos registrados') + '</small></span><span aria-hidden="true">↗</span></button>';
    const look=document.createElement('p');look.className='textile-appearance-caption';look.textContent=appearanceLabel(mat);card.querySelector('h3').after(look);
    card.querySelector('.roll-edit').addEventListener('click', () => openMaterial(mat.id));
    card.querySelector('.material-stock-link').addEventListener('click', () => selectMaterial(mat.id));
    $('materialsGrid').append(card);
  }
}
function renderSummary() {
  const meters = rolls.reduce((sum,r) => sum + available(r), 0);
  const exhausted = rolls.filter(r => statusOf(r) === 'agotado');
  const lowRolls = rolls.filter(low).sort((a,b) => available(a) - available(b));
  $('statTotalRolls').textContent = rolls.length;
  $('statTotalMeters').textContent = number(meters);
  $('statTotalMaterials').textContent = materials.length;
  $('statLowStock').textContent = lowRolls.length;
  $('rollsActiveNote').textContent = (rolls.length - exhausted.length) + ' con existencias · ' + exhausted.length + (exhausted.length === 1 ? ' agotado' : ' agotados');
  $('rollCountBadge').textContent = rolls.length;
  $('materialCountBadge').textContent = materials.length;
  const distribution = materials.map(m => ({ ...m, meters: rolls.filter(r => r.material_id === m.id).reduce((s,r) => s + available(r),0) })).filter(m => m.meters > 0).sort((a,b) => b.meters - a.meters);
  const unknown = rolls.filter(r => !materialOf(r)).reduce((sum,r) => sum + available(r),0);
  if (unknown > 0) distribution.push({nombre: 'Sin material asociado', meters: unknown});
  $('stockDistBars').replaceChildren();
  for (const mat of distribution) {
    const row = document.createElement('div');
    row.className = 'stock-distribution-item';
    row.innerHTML = '<div><span>' + escapeHtml(mat.nombre) + '</span><strong>' + number(mat.meters) + ' m</strong></div><div class="roll-meter-track" aria-hidden="true"><span style="width:' + (meters ? mat.meters / meters * 100 : 0) + '%"></span></div>';
    $('stockDistBars').append(row);
  }
  if (!distribution.length) $('stockDistBars').innerHTML = '<p class="stock-panel-hint">Aún no hay metraje disponible.</p>';
  $('stockAlertCount').textContent = lowRolls.length;
  $('stockAlertsList').replaceChildren();
  for (const roll of lowRolls) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'stock-alert-item';
    button.innerHTML = '<span><strong>' + escapeHtml(roll.lote) + '</strong><small>' + escapeHtml(materialName(roll)) + '</small></span><span>' + number(available(roll)) + ' m <span aria-hidden="true">↗</span></span>';
    button.addEventListener('click', () => openDetail(roll.id));
    $('stockAlertsList').append(button);
  }
  if (!lowRolls.length) $('stockAlertsList').innerHTML = '<p class="stock-panel-hint">' + (rolls.length ? 'No hay rollos con poco metraje.' : 'Los avisos aparecerán al registrar tus rollos.') + '</p>';
  if (exhausted.length) {
    const link = document.createElement('button');
    link.type = 'button'; link.className = 'stock-exhausted-link';
    link.textContent = 'Ver ' + exhausted.length + (exhausted.length === 1 ? ' rollo agotado' : ' rollos agotados') + ' ↗';
    link.addEventListener('click', () => { clearFilters(); status = 'agotado'; chooseTab('rolls',true); });
    $('stockAlertsList').append(link);
  }
}
let refreshRevision = 0;
async function refresh() {
  const revision = ++refreshRevision;
  try {
    const data = await Promise.all([db.getMaterials(), db.getRolls(),InventoryService.threshold()]);
    if (revision !== refreshRevision) return;
    [materials, rolls,lowThreshold] = data;
    $('lowStockThreshold').value=lowThreshold;
    const selected = $('inventoryMaterial').value;
    $('inventoryMaterial').replaceChildren(new Option('Todos los materiales',''));
    materials.forEach(mat => $('inventoryMaterial').append(new Option(mat.nombre,mat.id)));
    if (materials.some(m => m.id === selected)) $('inventoryMaterial').value = selected;
    $('inventoryError').hidden = true;
    renderSummary();
    renderList();
  } catch(error) {
    errorAt('inventoryError', new Error('No se pudo cargar el inventario. Tus datos guardados no se han reemplazado. ' + error.message));
  }
}
function openDetail(id) {
  const roll = rolls.find(r => r.id === id);
  if (!roll) return;
  detailId = id;
  $('rollDetailTitle').textContent = roll.lote || roll.id;
  $('rollDetailMaterial').textContent = materialName(roll);
  $('rollDetailStatus').innerHTML = statusMarkup(roll);
  $('rollDetailGauge').innerHTML = '<strong>' + number(available(roll)) + '<small> m disponibles</small></strong><div class="roll-meter-track" aria-hidden="true"><span style="width:' + percentage(roll) + '%"></span></div><p>' + number(percentage(roll)) + '% de los ' + number(roll.longRollo) + ' m registrados</p>';
  const date = new Date(roll.fechaIngreso);
  const facts = [['Ancho del rollo',number(roll.anchoRollo)+' cm'],['Longitud total',number(roll.longRollo)+' m'],['Ubicación',roll.ubicacion || 'Sin ubicación asignada'],['Fecha de ingreso',Number.isNaN(date.getTime()) ? 'Sin fecha' : date.toLocaleDateString('es-PE',{day:'numeric',month:'short',year:'numeric'})],['Costo de compra',money(roll.costoTotal)]];
  facts.push(['Aspecto de la tela',appearanceLabel(roll)]);
  $('rollDetailFacts').innerHTML = facts.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+escapeHtml(value)+'</dd></div>').join('');
  $('rollDetailDialog').showModal();
}
function updateFormMeter() {
  const total = Number($('inpRollLong').value), remaining = Number($('inpRollDisponible').value);
  const valid = total > 0 && remaining >= 0 && remaining <= total;
  $('rollFormMeter').innerHTML = valid ? '<div><strong>'+number(remaining)+' m disponibles</strong><span>'+number(Math.max(0,total - remaining))+' m utilizados</span></div><div class="roll-meter-track" aria-hidden="true"><span style="width:'+(remaining/total*100)+'%"></span></div>' : '<span>El metraje disponible debe estar entre 0 y la longitud total.</span>';
}
async function openRoll(id = null) {
  if (!materials.length) { rollAfterMaterial = true; openMaterial(); return; }
  editingRoll = id;
  const roll = id ? rolls.find(r => r.id === id) : null;
  if (id && !roll) return;
  $('rollForm').reset();
  $('rollFormError').hidden = true;
  $('selectRollMaterial').replaceChildren(...materials.map(m => new Option(m.nombre,m.id)));
  if (roll && !materials.some(m => m.id === roll.material_id)) $('selectRollMaterial').append(new Option('Material sin referencia: selecciona otro',roll.material_id));
  $('formRollTitle').textContent = roll ? 'Editar rollo' : 'Registrar rollo';
  $('selectRollMaterial').value = roll?.material_id || $('inventoryMaterial').value || materials[0].id;
  for (const [field,key,fallback] of [['inpRollAncho','anchoRollo',150],['inpRollLong','longRollo',80],['inpRollDisponible','longDisponible',80],['inpRollCosto','costoTotal',0],['selectRollEstado','estado','disponible'],['inpRollLote','lote',''],['inpRollUbicacion','ubicacion','']]) $(field).value = roll ? (roll[key] ?? fallback) : fallback;
  $('deleteRoll').hidden = !roll;
  rollAppearance.load(roll||{},materials.find(m=>m.id===$('selectRollMaterial').value));
  updateFormMeter();
  $('modalRollForm').showModal();
}
function openMaterial(id = null) {
  editingMaterial = id;
  const mat = materials.find(m => m.id === id);
  $('materialForm').reset();
  $('materialFormError').hidden = true;
  $('formMaterialTitle').textContent = mat ? 'Editar material' : rollAfterMaterial ? 'Primero, registra tu material' : 'Nuevo material';
  for (const [field,key,fallback] of [['inpMatNombre','nombre',''],['inpMatDensidad','densidad_kg_m2',.18],['inpMatPrecio','precio_por_m2',0],['selectMatTipo','tipo','Jersey'],['inpMatColor','color','#38bdf8']]) {
    if (field === 'selectMatTipo' && mat && ![...$(field).options].some(o => o.value === mat.tipo)) $(field).append(new Option(mat.tipo, mat.tipo));
    $(field).value = mat ? (mat[key] ?? fallback) : fallback;
  }
  $('inpMatColorHex').textContent = $('inpMatColor').value;
  materialAppearance.load(mat||{});
  const count = rolls.filter(r => r.material_id === id).length;
  $('materialUsageNote').textContent = count ? 'Este material está vinculado a ' + count + (count === 1 ? ' rollo. Reasígnalo' : ' rollos. Reasígnalos') + ' antes de eliminarlo.' : '';
  $('deleteMaterial').hidden = !mat;
  $('deleteMaterial').disabled = count > 0;
  $('modalMaterialForm').showModal();
}
async function saveForm(event, kind) {
  event.preventDefault();
  const roll = kind === 'Roll';
  const errorId = roll ? 'rollFormError' : 'materialFormError';
  $(errorId).hidden = true;
  const submit = $('btnSave' + kind + 'Form');
  submit.disabled = true;
  try {
    if (roll) {
      const payload = {};
      for (const [field,key] of [['selectRollMaterial','material_id'],['inpRollAncho','anchoRollo'],['inpRollLong','longRollo'],['inpRollDisponible','longDisponible'],['inpRollCosto','costoTotal'],['selectRollEstado','estado'],['inpRollLote','lote'],['inpRollUbicacion','ubicacion']]) payload[key] = $(field).value.trim();
      Object.assign(payload,rollAppearance.read());
      if (editingRoll) await db.updateRoll(editingRoll, payload);
      else await db.createRoll(payload);
    } else {
      const payload = {nombre:$('inpMatNombre').value.trim(), densidad_kg_m2:$('inpMatDensidad').value, precio_por_m2:$('inpMatPrecio').value, tipo:$('selectMatTipo').value, color:$('inpMatColor').value,...materialAppearance.read()};
      if (editingMaterial) await db.updateMaterial(editingMaterial,payload);
      else await db.createMaterial(payload);
    }
    $(roll ? 'modalRollForm' : 'modalMaterialForm').close();
    await refresh();
    window.dispatchEvent(new Event('doliop:inventory-changed'));
    notify(roll ? 'Rollo guardado en tu inventario.' : 'Material guardado en tu catálogo.');
    if (!roll && rollAfterMaterial) { rollAfterMaterial = false; await openRoll(); }
  } catch(error) { errorAt(errorId, error); }
  finally { submit.disabled = false; }
}
$('rollForm').addEventListener('submit', event => saveForm(event,'Roll'));
$('materialForm').addEventListener('submit', event => saveForm(event,'Material'));
$('selectRollMaterial').addEventListener('change',()=>rollAppearance.load(rollAppearance.read(),materials.find(m=>m.id===$('selectRollMaterial').value)));
for (const kind of ['Roll','Material']) {
  const dialog = $('modal' + kind + 'Form');
  ['Close','Cancel'].forEach(action => $('btn' + action + kind + 'Form').addEventListener('click', () => { dialog.close(); if (kind === 'Material') rollAfterMaterial = false; }));
  dialog.addEventListener('cancel', () => { if (kind === 'Material') rollAfterMaterial = false; });
}
$('deleteRoll').addEventListener('click', async () => {
  if (!editingRoll || !confirm('¿Eliminar este rollo del inventario? Esta acción no se puede deshacer.')) return;
  try { await db.deleteRoll(editingRoll); $('modalRollForm').close(); await refresh();window.dispatchEvent(new Event('doliop:inventory-changed')); notify('Rollo eliminado.'); }
  catch(error) { errorAt('rollFormError',error); }
});
$('deleteMaterial').addEventListener('click', async () => {
  if (!editingMaterial || !confirm('¿Eliminar este material del catálogo? Esta acción no se puede deshacer.')) return;
  try { await db.deleteMaterial(editingMaterial); $('modalMaterialForm').close(); await refresh();window.dispatchEvent(new Event('doliop:inventory-changed')); notify('Material eliminado.'); }
  catch(error) { errorAt('materialFormError',error); }
});
$('closeRollDetail').addEventListener('click', () => $('rollDetailDialog').close());
$('editRollDetail').addEventListener('click', () => { const id = detailId; $('rollDetailDialog').close(); openRoll(id); });
$('btnRegistrarRolloTop').addEventListener('click', () => openRoll());
$('btnNuevoMaterial').addEventListener('click', () => { rollAfterMaterial = false; openMaterial(); });
$('inpMatColor').addEventListener('input', () => { $('inpMatColorHex').textContent = $('inpMatColor').value; });
$('inpRollLong').addEventListener('input', () => {
  if (!editingRoll && !$('inpRollDisponible').dataset.edited) $('inpRollDisponible').value = $('inpRollLong').value;
  updateFormMeter();
});
$('inpRollDisponible').addEventListener('input', () => { $('inpRollDisponible').dataset.edited = 'true'; updateFormMeter(); });
$('modalRollForm').addEventListener('close', () => { delete $('inpRollDisponible').dataset.edited; });
['rolls','materials'].forEach(tab => {
  $(tab+'Tab').addEventListener('click', () => chooseTab(tab));
  $(tab+'Tab').addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    chooseTab(event.key === 'Home' ? 'rolls' : event.key === 'End' ? 'materials' : tab === 'rolls' ? 'materials' : 'rolls',true);
  });
});
$('showMaterials').addEventListener('click', () => { $('rollsSearchInput').value = ''; chooseTab('materials',true); });
$('showLowStock').addEventListener('click', () => { clearFilters(); status = 'low'; chooseTab('rolls',true); });
document.querySelectorAll('[data-status]').forEach(button => button.addEventListener('click', () => { status = button.dataset.status; renderList(); }));
$('rollsSearchInput').addEventListener('input',renderList);
$('inventoryMaterial').addEventListener('change',renderList);
$('inventorySort').addEventListener('change',renderList);
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { event.preventDefault(); $('rollsSearchInput').focus(); }
});
function applyTheme(theme, save = true) {
  theme = ['dark','warm','cold','light'].includes(theme) ? theme : 'warm';
  document.documentElement.setAttribute('data-theme',theme);
  document.querySelectorAll('.theme-chip-btn').forEach(button => {
    const selected = button.dataset.themeVal === theme;
    button.classList.toggle('active',selected); button.setAttribute('aria-checked',String(selected)); button.tabIndex = selected ? 0 : -1;
  });
  if (save) window.DoliopPreferences.setTheme(theme).catch(console.error);
}
document.querySelectorAll('.theme-chip-btn').forEach(button => button.addEventListener('click', () => applyTheme(button.dataset.themeVal)));
try { applyTheme(document.documentElement.dataset.theme || 'warm', false); } catch { applyTheme('warm',false); }
$('btnSidebarNestingLauncher').addEventListener('click', () => { location.href = 'doliop-nesting.html'; });
$('sidebarBtnPdf').addEventListener('click', event => { event.preventDefault(); location.href='doliop-reportes.html'; });
$('exportInventory').addEventListener('click', () => {
  const cell = value => '"' + String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g,'""') + '"';
  const rows = [['Lote','Material','Ancho (cm)','Longitud total (m)','Disponible (m)','Estado','Ubicación','Costo de compra (S/)','Fecha de ingreso'], ...rolls.map(r=>[r.lote,materialName(r),r.anchoRollo,r.longRollo,available(r),statusNames[statusOf(r)] || r.estado,r.ubicacion,r.costoTotal,r.fechaIngreso])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = 'doliop-inventario-rollos.csv'; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
});
window.addEventListener('doliop:inventory-changed',refresh);
$('stockThresholdForm').onsubmit=async event=>{
  event.preventDefault();try{await InventoryService.setThreshold($('lowStockThreshold').valueAsNumber);notify('Umbral de aviso guardado.');}
  catch(error){notify(String(error.message||error));}
};
window.addEventListener('pageshow', event => { if(event.persisted)refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !document.querySelector('dialog[open]')) refresh(); });
const query = new URLSearchParams(location.search).get('q') || new URLSearchParams(location.search).get('search');
if (query) $('rollsSearchInput').value = query;
refresh().then(()=>{const params=new URLSearchParams(location.search),rollId=params.get('rollo');if(rollId&&rolls.some(r=>String(r.id)===rollId))openDetail(rollId);else if(params.get('crear')==='material')openMaterial();});
