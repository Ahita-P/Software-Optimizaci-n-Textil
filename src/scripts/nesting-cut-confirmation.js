import { InventoryService } from '../services/inventory.js';
import { openCutInventory } from './cut-inventory-dialog.js';
import { HistoryService } from '../services/history.js';

const $=id=>document.getElementById(id);
let executionId=null,revision=0;
const number=n=>Number(n).toLocaleString('es-PE',{maximumFractionDigits:3});
async function bind(id){
  if(!$('cutConfirmCut'))return;
  const current=++revision;executionId=Number(id);$('cutConfirmCut').hidden=false;$('cutConfirmCut').disabled=true;
  try{
    const detail=await HistoryService.detail(executionId);if(current!==revision)return;
    if(detail.data?.source?.analysis_only){reset();return;}
    const receipt=await InventoryService.cutStatus(executionId);if(current!==revision)return;
    window.DoliopBenefitsUI?.setInventoryState($('cutResults'),receipt.confirmed);
    $('cutConfirmCut').textContent=receipt.confirmed?'Corte confirmado':'Confirmar corte';
    $('cutConfirmCut').disabled=receipt.confirmed;
    $('cutInventoryStatus').textContent=receipt.confirmed?'Consumo registrado: '+receipt.rolls.map(r=>number(r.meters)+' m de '+(r.lot||r.material)).join(' · ')+'.':receipt.reason||'Rollo vinculado. Revisa el consumo y confirma el corte cuando vayas a realizarlo.';
  }catch(error){if(current===revision)$('cutInventoryStatus').textContent=String(error.message||error);}
}
function reset(){++revision;executionId=null;if($('cutConfirmCut')){$('cutConfirmCut').hidden=true;$('cutInventoryStatus').textContent='';}}
document.addEventListener('DOMContentLoaded',()=>{
  if($('cutConfirmCut'))$('cutConfirmCut').onclick=()=>{if(executionId)openCutInventory(executionId);};
});
window.addEventListener('doliop:inventory-changed',()=>{if(executionId)bind(executionId);});
window.addEventListener('doliop:plan-linked',event=>{if(executionId===event.detail.id)bind(executionId);});
window.DoliopCutInventory={bind,reset};
