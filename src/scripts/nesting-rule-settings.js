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
    ? 'Busca reducir el largo de corte. Con R15 activa, conserva filas y conjuntos ordenados.'
    : roll?'Prioriza reducir el largo de P1 en cada plano y todas sus capas. El rescate conserva ese largo. Izquierda y Derecha son preferencias después del largo. Inferior requiere lienzos fijos.'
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
      ? 'Cada plano se acorta hasta el acomodo verificado. Toda franja horizontal libre permanece en el rollo, multiplicada por sus capas.'
      : `Cada plano se acorta si la franja libre alcanza el ${threshold}% del largo útil. El corte y la tela conservada se aplican a todas sus capas.`;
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
window.DoliopNestingRules={read,readOrientation,updateOrientation,updateHarmony,ready};
const harmonic=document.getElementById('chkR15');
function updateHarmony(){
  for(const id of ['inputR15MinEdge','selR15Cascada','chkR16'])document.getElementById(id).disabled=!harmonic.checked;
  document.getElementById('chkR15Relleno').disabled=!harmonic.checked||!window._productoRellenoKey;
  harmonic.dispatchEvent(new Event('input'));
}
harmonic.addEventListener('change',updateHarmony);
ready.then(updateHarmony).catch(()=>{});
