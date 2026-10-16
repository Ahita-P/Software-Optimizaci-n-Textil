import { SettingsService } from '../services/db.js';
import { updateOrientationPreview } from './nesting-orientation-preview.mjs';

const key='nesting.returnStripThresholdPct';
const input=document.getElementById('inputReturnStripThreshold');
const status=document.getElementById('returnStripSettingsStatus');
const orientation=document.getElementById('selOrientation');
const orientationStatus=document.getElementById('orientationSettingsStatus');
function readOrientation(canvases) {
  const value=window.NestingOrientation.normalize(orientation.value);
  for(const canvas of Object.values(canvases||{}))window.NestingOrientation.policy(value,canvas);
  return value;
}
function updateOrientation() {
  const state=window._lienzosFase3;
  const keys=[...new Set((window.NestingTextil?.gestorProductos?.obtenerTodosLosProductos()?.[window._productoActivoKey]?.moldes||[])
    .map(m=>window._moldesSecundariosIds?.includes(m.id)?'secundaria':'principal'))];
  const roll=!keys.length||keys.some(key=>state?.[key]?.tipo!=='fijo');
  updateOrientationPreview(orientation.value,roll);
  orientation.querySelector('[value="bottom"]').disabled=roll;
  orientation.setCustomValidity(orientation.value==='bottom'&&roll?'Elige otro borde o utiliza solo lienzos fijos.':'');
  document.getElementById('orientationDescription').textContent=orientation.value==='auto'
    ? 'Mantiene el criterio anterior. Puedes elegir un borde para concentrar el acomodo.'
    : roll?'En rollos, prioriza reducir el largo de P1; Izquierda y Derecha son preferencias después del largo. El rescate no alarga el acomodo principal. Inferior requiere lienzos fijos.'
    : 'Concentra las piezas hacia el borde elegido, respetando sus giros y el hilo. Un lienzo fijo se utiliza completo, sin devolución al rollo.';
}
let pending=Promise.resolve();
function read() {
  if(input.value.trim()==='') throw new Error('Indica el porcentaje mínimo de la franja devuelta al rollo.');
  return window.NestingTextil.validarUmbralDevolucion(Number(input.value));
}
function updateDescription() {
  try {
    const threshold=read();input.setCustomValidity('');
    document.getElementById('returnStripDescription').textContent=threshold===0
      ? 'Devuelve toda franja horizontal libre, por pequeña que sea. Los huecos entre piezas siguen disponibles para rescate.'
      : `Devuelve la franja horizontal si representa al menos ${threshold}% del largo útil. Una franja menor sigue disponible para rescate.`;
  } catch(error) { input.setCustomValidity(error.message); }
}
input.disabled=true;
orientation.disabled=true;
const ready=(async()=>{
  if(!(window.__TAURI__ || window.__TAURI_INTERNALS__))return;
  await window.__DOLIOP_CATALOG_READY__;
  const saved=await SettingsService.get(key);
  if(saved!==null) input.value=String(window.NestingTextil.validarUmbralDevolucion(saved));
  const edge=await SettingsService.get('nesting.orientation');
  if(edge!==null)orientation.value=window.NestingOrientation.normalize(edge);
})().catch(error=>{
  status.textContent='No se pudo recuperar la preferencia: '+String(error.message||error);
  throw error;
}).finally(()=>{input.disabled=false;orientation.disabled=false;updateDescription();updateOrientation();input.dispatchEvent(new Event('input'));});
ready.catch(()=>{});
input.addEventListener('input',updateDescription);
input.addEventListener('change',()=>{
  let value;try {value=read();} catch(error){input.reportValidity();return;}
  if(!(window.__TAURI__ || window.__TAURI_INTERNALS__))return;
  status.textContent='Guardando preferencia…';
  pending=pending.catch(()=>{}).then(()=>SettingsService.set(key,value)).then(()=>{status.textContent='Preferencia guardada';}).catch(error=>{status.textContent='No se pudo guardar: '+String(error.message||error);});
});
orientation.addEventListener('change',()=>{
  updateOrientation();
  const value=readOrientation();
  if(!(window.__TAURI__ || window.__TAURI_INTERNALS__))return;
  orientationStatus.textContent='Guardando preferencia…';
  pending=pending.catch(()=>{}).then(()=>SettingsService.set('nesting.orientation',value)).then(()=>{orientationStatus.textContent='Preferencia guardada';}).catch(error=>{orientationStatus.textContent='No se pudo guardar: '+String(error.message||error);});
});
document.addEventListener('click',()=>queueMicrotask(updateOrientation));
window.addEventListener('doliop:canvas-inventory-refreshed',updateOrientation);
window.DoliopNestingRules={read,readOrientation,updateOrientation,ready};
