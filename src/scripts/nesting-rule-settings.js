import { SettingsService } from '../services/db.js';

const key='nesting.returnStripThresholdPct';
const input=document.getElementById('inputReturnStripThreshold');
const status=document.getElementById('returnStripSettingsStatus');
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
const ready=(async()=>{
  if(!(window.__TAURI__ || window.__TAURI_INTERNALS__))return;
  await window.__DOLIOP_CATALOG_READY__;
  const saved=await SettingsService.get(key);
  if(saved!==null) input.value=String(window.NestingTextil.validarUmbralDevolucion(saved));
})().catch(error=>{
  status.textContent='No se pudo recuperar la preferencia: '+String(error.message||error);
  throw error;
}).finally(()=>{input.disabled=false;updateDescription();input.dispatchEvent(new Event('input'));});
ready.catch(()=>{});
input.addEventListener('input',updateDescription);
input.addEventListener('change',()=>{
  let value;try {value=read();} catch(error){input.reportValidity();return;}
  if(!(window.__TAURI__ || window.__TAURI_INTERNALS__))return;
  status.textContent='Guardando preferencia…';
  pending=pending.catch(()=>{}).then(()=>SettingsService.set(key,value)).then(()=>{status.textContent='Preferencia guardada';}).catch(error=>{status.textContent='No se pudo guardar: '+String(error.message||error);});
});
window.DoliopNestingRules={read,ready};
