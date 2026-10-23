import { HistoryService } from '../services/history.js';
import { InventoryService } from '../services/inventory.js';
import { CutPlanService } from '../services/cut-plan.js';
import { cutChoices } from './cut-plan.mjs';

const $=id=>document.getElementById(id);
const number=n=>Number(n).toLocaleString('es-PE',{maximumFractionDigits:3});
const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
let currentId=null,detail=null,choices=[],busy=false,revision=0;
function ensureDialog(){
  let dialog=$('cutConsumptionDialog');
  if(!dialog){
    dialog=node('dialog');dialog.id='cutConsumptionDialog';dialog.setAttribute('aria-labelledby','cutConsumptionTitle');
    dialog.innerHTML='<p class="cut-eyebrow">INVENTARIO DE TELA</p><h2 id="cutConsumptionTitle">Confirma el corte físico</h2><p>Se descontarán las capas y sus márgenes una sola vez. La franja sin cortar permanece disponible.</p><div class="cut-consumption-scroll"><table class="cut-consumption-table"><thead><tr><th scope="col">Rollo</th><th scope="col">Disponible</th><th scope="col">Consumo</th><th scope="col">Quedará</th></tr></thead><tbody id="cutConsumptionTable"></tbody></table></div><p id="cutConsumptionError" role="status" aria-live="polite"></p><div class="cut-save-actions"><button id="cutConsumptionClose" type="button">Volver sin descontar</button><button id="cutCommitCut" type="button">Confirmar y descontar tela</button></div>';
    document.body.append(dialog);
  }
  dialog.classList.add('cut-inventory-dialog');
  if($('cutRollLinkForm'))return dialog;
  const identity=node('p');identity.id='cutConsumptionExecution';
  dialog.insertBefore(identity,$('cutConsumptionTitle').nextSibling);
  const form=node('form');form.id='cutRollLinkForm';
  form.append(node('p','Revisa el rollo de cada tela. Vincular el plan conserva el inventario; el descuento requiere la confirmación final.'));
  const options=node('div');options.id='cutLinkOptions';form.append(options);
  const submit=node('button','Vincular rollos y revisar consumo');submit.type='submit';submit.id='cutLinkSave';form.append(submit);
  dialog.insertBefore(form,dialog.querySelector('.cut-consumption-scroll'));
  form.onsubmit=async event=>{
    event.preventDefault();if(busy||!detail)return;
    setBusy(true);
    try{
      const bindings=choices.map(c=>{
        if(c.select.value==='')throw Error('Selecciona un rollo para cada tela.');
        return {fabric:c.fabric,...c.options[Number(c.select.value)]};
      });
      const saved=await CutPlanService.link(detail.data,bindings);
      if(saved.id!==currentId)throw Error('La vinculación no corresponde a esta ejecución.');
      window.dispatchEvent(new CustomEvent('doliop:plan-linked',{detail:{id:currentId}}));
      detail=await HistoryService.detail(currentId);await renderStatus();
    }catch(error){$('cutConsumptionError').textContent=String(error.message||error);}
    finally{setBusy(false);}
  };
  $('cutConsumptionClose').onclick=()=>{if(!busy)dialog.close();};
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  $('cutCommitCut').onclick=async()=>{
    if(busy||!currentId)return;setBusy(true);
    try{
      await InventoryService.confirmCut(currentId);dialog.close();
      window.dispatchEvent(new Event('doliop:inventory-changed'));
    }catch(error){await renderStatus().catch(()=>{});$('cutConsumptionError').textContent=String(error.message||error);}
    finally{setBusy(false);}
  };
  return dialog;
}
function setBusy(value){
  busy=value;$('cutConsumptionClose').disabled=value;$('cutLinkSave').disabled=value;
  $('cutCommitCut').disabled=value||$('cutCommitCut').dataset.canConfirm!=='true';
  choices.forEach(c=>c.select.disabled=value);
}
async function renderChoices(){
  choices=[];$('cutLinkOptions').replaceChildren();
  const inventory=cutChoices(detail.data,await CutPlanService.rolls());
  for(const choice of inventory){
    const section=node('section');section.className='cut-roll-choice';
    const select=node('select');select.id='cutLinkRoll-'+choice.fabric;select.required=true;
    const label=node('label',choice.material.name+' · '+(choice.fabric==='principal'?'Tela principal':'Tela secundaria'));label.htmlFor=select.id;
    select.append(new Option('Selecciona un rollo',''));
    choice.options.forEach((option,i)=>{
      const roll=option.roll;
      const row=new Option((roll.lot||'Rollo #'+roll.sql_id)+' · '+number(roll.width_cm)+' cm · '+number(roll.remaining_m)+' m'+(option.valid?'':' · insuficiente'),String(i));
      row.disabled=!option.valid;select.append(row);
    });
    if(choice.preferred>=0)select.value=String(choice.preferred);
    section.append(label,node('p','Necesitas '+number(choice.meters)+' m para todas las capas, incluidos sus márgenes. Ancho mínimo: '+number(choice.width_cm)+' cm.'),select);
    if(!choice.options.length)section.append(node('p','No hay un rollo disponible de este material. Regístralo en Rollos y vuelve a abrir el corte.'));
    $('cutLinkOptions').append(section);choices.push({...choice,select});
  }
}
async function renderStatus(){
  const receipt=await InventoryService.cutStatus(currentId);
  const body=$('cutConsumptionTable');body.replaceChildren();
  for(const roll of receipt.rolls){
    const row=node('tr');row.append(node('th',(roll.lot||'Rollo #'+roll.roll_id)+' · '+roll.material),...['before','meters','after'].map(key=>node('td',number(roll[key])+' m')));
    row.firstElementChild.scope='row';body.append(row);
  }
  $('cutConsumptionDialog').querySelector('.cut-consumption-scroll').hidden=!receipt.rolls.length;
  $('cutRollLinkForm').hidden=!!detail.plan;
  $('cutCommitCut').dataset.canConfirm=String(receipt.can_confirm&&!receipt.confirmed);
  $('cutCommitCut').disabled=busy||!receipt.can_confirm||receipt.confirmed;
  $('cutCommitCut').textContent=receipt.confirmed?'Corte ya confirmado':'Confirmar y descontar tela';
  $('cutConsumptionError').textContent=receipt.confirmed?'El consumo ya está registrado. Este corte no volverá a descontar tela.':detail.plan?(receipt.reason||'Revisa el disponible y lo que quedará. Se descontará solo al confirmar.'):'Este resultado aún no está vinculado al inventario. Revisa la selección de Telas y vincúlala aquí.';
  if(!detail.plan)await renderChoices();
}
export async function openCutInventory(id){
  if(busy)return;
  const dialog=ensureDialog(),request=++revision;
  currentId=Number(id);detail=null;choices=[];$('cutLinkOptions').replaceChildren();$('cutRollLinkForm').hidden=true;
  $('cutConsumptionTable').replaceChildren();$('cutCommitCut').dataset.canConfirm='false';$('cutCommitCut').disabled=true;
  $('cutConsumptionError').textContent='Verificando el resultado y el metraje disponible…';
  $('cutConsumptionExecution').textContent='Ejecución #'+currentId;
  if(!dialog.open)dialog.showModal();
  setBusy(true);
  try{
    const saved=await HistoryService.detail(currentId);if(request!==revision)return;
    if(saved.row.estado!=='COMPLETADO')throw Error('Solo se puede confirmar un cálculo completado.');
    $('cutConsumptionExecution').textContent='Ejecución #'+currentId+' · '+saved.row.producto+(saved.row.talla?' · '+saved.row.talla:'');
    detail=saved;await renderStatus();
  }catch(error){$('cutConsumptionError').textContent=String(error.message||error);$('cutRollLinkForm').hidden=true;}
  finally{if(request===revision)setBusy(false);}
}
