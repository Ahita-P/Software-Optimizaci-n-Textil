import { getDb, SettingsService, ProductoService } from '../services/db.js';
import { prepareLegacyRuns } from './unification-data.mjs';
import { repairCatalogGeometry } from './catalog-geometry-repair.js';

// Legacy storage is read solely during this transactional migration; never as a runtime fallback.
const legacyKeys=['doliop_products_catalog','doliop_materials_catalog','doliop_rolls_inventory','nestingTextil_productos_usuario','nestingTextil_moldes_editados','nestingTextil_tallas_activas','nestingTextil_productos','nestingTextil_telas','nestingTextil_umbral','doliop_dashboard_results_v1','doliop_last_cut_plan','doliop-bento-theme','doliop_theme'];
async function initialize() {
  const db=await getDb();
  const pending=legacyKeys.map(key=>[key,localStorage.getItem(key)]).filter(([,raw])=>raw!==null);
  const migrated=await db.select("SELECT "+(pending.length?'origen_json':'clave')+" FROM MigracionDatos WHERE clave='unified-storage-v1'");
  let legacy=migrated.length&&pending.length?JSON.parse(migrated[0].origen_json):{};
  if(!migrated.length) {
    for(const [key,raw] of pending) {
      if(key==='doliop-bento-theme'||key==='doliop_theme')legacy[key]=raw;
      else { try{legacy[key]=JSON.parse(raw);}catch{throw new Error('No se pudo leer el dato anterior '+key+'. Su respaldo se conserva.');} }
    }
    const invoke=window.__TAURI__?.core?.invoke || window.__TAURI_INTERNALS__?.invoke;
    await invoke('unificar_almacenamiento_local',{legacy,runs:prepareLegacyRuns(legacy)});
  }
  // A committed SQLite archive exists before removing the superseded browser copies.
  for(const [key,raw] of pending){
    let value=raw;try{if(!key.includes('theme'))value=JSON.parse(raw);}catch{continue;}
    if(JSON.stringify(value)===JSON.stringify(legacy[key]))localStorage.removeItem(key);
  }
  window.DoliopCatalogGeometry=await repairCatalogGeometry(db);
  const [products,saved]=await Promise.all([
    window.DoliOpDB ? window.DoliOpDB.refresh() : ProductoService.getAll(),
    SettingsService.get('appearance.theme')
  ]);
  window.DoliOpDB?.markReady();
  applyTheme(saved||'warm');
  window.dispatchEvent(new CustomEvent('doliop:catalog-ready',{detail:{products:products.length}}));
  return products;
}
function applyTheme(theme) {
  if(!['light','dark','warm','cold'].includes(theme))throw new Error('Tema no válido.');
  document.documentElement.dataset.theme=theme;
  window.name='doliop-paint:'+theme;
  document.querySelectorAll('.theme-chip-btn').forEach(b=>{
    const selected=b.dataset.themeVal===theme;b.classList.toggle('active',selected);b.setAttribute('aria-checked',String(selected));b.tabIndex=selected?0:-1;
  });
}
window.DoliopPreferences={applyTheme,async setTheme(theme){await SettingsService.set('appearance.theme',theme);applyTheme(theme);}};
export const catalogReady=initialize().catch(error=>{
  window.DoliOpDB?.markFailed(error);
  const banner=document.createElement('div');banner.setAttribute('role','alert');
  banner.textContent=String(error.message||error);banner.style.cssText='position:fixed;z-index:10000;bottom:16px;left:90px;right:16px;padding:16px;background:var(--card-bg,#fff);color:var(--text-primary,#222);border:1px solid currentColor;';document.body.append(banner);
  window.dispatchEvent(new CustomEvent('doliop:catalog-error',{detail:{message:String(error.message||error)}}));
  throw error;
});
catalogReady.catch(()=>{});
window.__DOLIOP_CATALOG_READY__=catalogReady;
