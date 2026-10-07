import { InventoryService } from '../services/inventory.js';

const $=id=>document.getElementById(id);
let executionId=null,busy=false,revision=0;
const number=n=>Number(n).toLocaleString('es-PE',{maximumFractionDigits:3});
const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
async function bind(id){
  if(!$('cutConfirmCut'))return;
  const current=++revision;executionId=Number(id);$('cutConfirmCut').hidden=false;$('cutConfirmCut').disabled=true;
  try{
    const receipt=await InventoryService.cutStatus(executionId);if(current!==revision)return;
    $('cutConfirmCut').textContent=receipt.confirmed?'Corte confirmado':'Confirmar corte';
    $('cutConfirmCut').disabled=receipt.confirmed||!receipt.can_confirm;
    $('cutInventoryStatus').textContent=receipt.confirmed?'Consumo registrado: '+receipt.rolls.map(r=>number(r.meters)+' m de '+(r.lot||r.material)).join(' · ')+'.':receipt.reason||'Plan preparado. El rollo se descontará únicamente al confirmar el corte.';
  }catch(error){if(current===revision)$('cutInventoryStatus').textContent=String(error.message||error);}
}
function reset(){++revision;executionId=null;if($('cutConfirmCut')){$('cutConfirmCut').hidden=true;$('cutInventoryStatus').textContent='';}}
function render(receipt){
  const body=$('cutConsumptionTable');body.replaceChildren();
  for(const roll of receipt.rolls){
    const row=node('tr');
    row.append(node('th',(roll.lot||'Rollo #'+roll.roll_id)+' · '+roll.material),...['before','meters','after'].map(key=>node('td',number(roll[key])+' m')));
    row.firstElementChild.scope='row';body.append(row);
  }
  $('cutConsumptionError').textContent=receipt.reason||'';
  $('cutCommitCut').disabled=!receipt.can_confirm;
}
async function open(){
  if(busy||!executionId)return;
  $('cutConsumptionDialog').showModal();$('cutCommitCut').disabled=true;$('cutConsumptionError').textContent='Verificando el metraje disponible…';
  try{render(await InventoryService.cutStatus(executionId));}catch(error){$('cutConsumptionError').textContent=String(error.message||error);}
}
document.addEventListener('DOMContentLoaded',()=>{
  if(!$('cutConfirmCut'))return;
  $('cutConfirmCut').onclick=open;
  $('cutConsumptionClose').onclick=()=>{if(!busy)$('cutConsumptionDialog').close();};
  $('cutConsumptionDialog').addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  $('cutCommitCut').onclick=async()=>{
    if(busy||!executionId)return;busy=true;$('cutCommitCut').disabled=true;$('cutConsumptionClose').disabled=true;
    try{
      await InventoryService.confirmCut(executionId);$('cutConsumptionDialog').close();await bind(executionId);
      window.dispatchEvent(new Event('doliop:inventory-changed'));
    }catch(error){$('cutConsumptionError').textContent=String(error.message||error);}
    finally{busy=false;$('cutConsumptionClose').disabled=false;}
  };
});
window.DoliopCutInventory={bind,reset};
