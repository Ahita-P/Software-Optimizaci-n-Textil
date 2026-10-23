import {CorteService} from '../services/corte.js';
import {createCorteDialog} from './corte-dialog-layout.js';
import {rankedVariants,suggestedCatalog,fold,variantLabel as formatVariant} from './corte-matching.mjs';
import '../styles/corte-dialog.css';

const $=id=>document.getElementById(id),number=n=>Number(n).toLocaleString('es-PE');
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const fieldNames=['Código','Nombre del Producto','Marca','Modelo','Estampado','Color','Talla'];
const equal=(a,b)=>a?.length===b?.length&&a.every((v,i)=>String(v).toLowerCase()===String(b[i]).toLowerCase());
let context,preview,selections=new Map(),busy=false,revision=0,viewSaved=false;
function status(text,error=false){$('corteStatus').textContent=text;$('corteStatus').classList.toggle('corte-error',error);}
function update(){
  const ready=context&&preview&&$('corteLot').value.trim()&&context.requests.every(q=>selections.has(q.key));
  $('corteSave').disabled=busy||!ready;
  for(const id of ['corteClose','corteCancel','corteChooseFile','corteLastFile','corteLot'])$(id).disabled=busy;
  $('corteViewFile').disabled=busy||(!preview&&!viewSaved);
  $('corteSave').textContent=preview?.has_corte?'Actualizar Corte':'Guardar copia con Corte';
  $('corteDialog').setAttribute('aria-busy',String(busy));
  for(const input of $('corteRequests').querySelectorAll('input,select'))input.disabled=busy||input.dataset.locked==='true';
}
function close(){if(!busy){++revision;$('corteDialog').close();}}
function ensure(){
  let dialog=$('corteDialog');if(dialog)return dialog;dialog=createCorteDialog();
  $('corteClose').onclick=close;$('corteCancel').onclick=close;
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else ++revision;});
  $('corteLot').oninput=update;$('corteChooseFile').onclick=()=>openFile();$('corteLastFile').onclick=()=>openFile(true);$('corteSave').onclick=save;
  $('corteViewFile').onclick=async()=>{try{const {openExcelViewer}=await import('./excel-viewer.js');await openExcelViewer(preview?{sourceToken:preview.token}:{reuse:true});}catch(e){status(String(e.message||e),true);}};
  return dialog;
}
function summary(target,choice,variant){
  target.replaceChildren();
  if(!choice){target.append(node('p','corte-empty','Selecciona una variante para revisar sus datos y las existencias.'));return;}
  const fields=node('dl','corte-fields');choice.fields.forEach((text,index)=>{const group=node('div');group.append(node('dt','',fieldNames[index]),node('dd','',text||'No registrado'));fields.append(group);});
  for(const [label,value] of [['Referencia del catálogo',choice.reference],['Talla / modelo de origen',variant?.source_variant]]){if(value){const group=node('div');group.append(node('dt','',label),node('dd','',value));fields.append(group);}}
  const stock=node('div','corte-stock');stock.append(node('span','','Stock actual de tienda'),node('strong','',variant?.stock==null?'No registrado':number(variant.stock)+' u.'));
  target.append(fields,stock);
}
function card(request){
  const existing=preview?.existing.find(r=>r.uid===request.uid),article=node('article','corte-request');article.dataset.request=request.key;
  const head=node('header','corte-request-head'),identity=node('div');identity.append(node('span','corte-priority',request.priority===1?'P1 · Principal':'P2 · Rescate'),node('h4','',request.product),node('p','',request.size));
  const counts=node('dl','corte-quantities');for(const [title,value] of [['Previstas del lote',number(request.planned)+' u.'],['Cortadas del lote',context.confirmed?number(request.planned)+' u.':'Pendiente']]){const item=node('div');item.append(node('dt','',title),node('dd','',value));counts.append(item);}head.append(identity,counts);article.append(head);
  const controls=node('div','corte-variant-controls'),originLabel=node('label','','Catálogo de origen'),origin=node('select');origin.setAttribute('aria-label','Catálogo para '+request.product);originLabel.append(origin);
  const searchLabel=node('label','','Buscar variante'),search=node('input');search.type='search';search.placeholder='Código, producto, talla, estampado…';search.setAttribute('aria-label','Buscar variante de '+request.product);searchLabel.append(search);
  const variantLabel=node('label','corte-select-label','Variante comercial'),select=node('select');select.setAttribute('aria-label','Variante de '+request.product);variantLabel.append(select);controls.append(originLabel,searchLabel,variantLabel);
  const matching=node('div','corte-matching'),matchingText=node('span'),allButton=node('button','','Ver todo el catálogo');allButton.type='button';matching.append(matchingText,allButton);
  const details=node('div','corte-selected-variant'),message=node('p','corte-card-status');article.append(matching,controls,details,message);
  const catalogs=preview?.catalogs.filter(c=>!c.warning)||[];
  for(const cat of catalogs)origin.add(new Option(cat.sheet,cat.sheet));
  const saved=existing?.choice||preview?.suggestions?.[request.key];
  const suggested=suggestedCatalog(request,catalogs);if(suggested)origin.value=suggested.sheet;
  if(saved&&catalogs.some(c=>c.sheet===saved.sheet))origin.value=saved.sheet;
  let current=null,onlyMatches=true;
  function variants(){return catalogs.find(c=>c.sheet===origin.value)?.variants||[];}
  function accept(value){
    current=value;
    if(value){const choice={sheet:origin.value,fields:value.fields,reference:value.reference??null};selections.set(request.key,{key:request.key,choice});summary(details,choice,value);}
    else{selections.delete(request.key);summary(details,null);}
    update();
  }
  function options(){
    const ranked=rankedVariants(request,variants()),term=fold(search.value),near=ranked.filter(r=>r.score>0);
    const found=ranked.filter(r=>term?fold([...r.variant.fields,r.variant.reference,r.variant.source_variant].join(' ')).includes(term):!onlyMatches||!near.length||r.score>0).map(r=>r.variant);
    const visible=found.slice();if(current&&!visible.includes(current))visible.unshift(current);
    select.replaceChildren(new Option('Selecciona una variante…',''));
    for(const variant of visible){const option=new Option(formatVariant(variant),String(variant.row));option.disabled=!variant.selectable;select.add(option);}
    select.value=current?String(current.row):'';
    matchingText.textContent=near.length?`${near.length} variantes con nombres similares a «${request.product}». Revisa modelo, tela y talla antes de elegir.`:'No hay una coincidencia de nombre clara. Puedes buscar en el catálogo completo.';
    allButton.hidden=!!existing||!near.length;allButton.textContent=onlyMatches?'Ver todo el catálogo':'Ver coincidencias';
    message.textContent=existing?'Este detalle ya está registrado. La actualización sincroniza la confirmación y las consultas de stock.':`${found.length} variantes visibles. Puedes registrar una referencia única aunque falten otros atributos; se conservarán sin completar. Las referencias duplicadas necesitan revisión en el catálogo.`;
  }
  origin.onchange=()=>{search.value='';onlyMatches=true;accept(null);options();};search.oninput=options;
  allButton.onclick=()=>{onlyMatches=!onlyMatches;search.value='';options();};
  select.onchange=()=>{const selected=variants().find(v=>v.row===Number(select.value)&&v.selectable);accept(selected||null);};
  if(saved){const candidates=variants().filter(v=>equal(v.fields,saved.fields)&&v.selectable&&(!saved.reference||String(v.reference).toLowerCase()===saved.reference.toLowerCase()));if(candidates.length===1)accept(candidates[0]);}
  if(existing){for(const control of [origin,search,select])control.dataset.locked='true';}
  options();summary(details,current?{sheet:origin.value,fields:current.fields,reference:current.reference}:null,current);
  if(!catalogs.length)message.textContent=preview?'No se encontraron catálogos de datos utilizables. Revisa las hojas y sus fórmulas.':'Selecciona el Excel para vincular esta prenda.';
  return article;
}
function render(){
  selections.clear();const requests=$('corteRequests');requests.replaceChildren();
  for(const q of context.requests)requests.append(card(q));
  const existing=preview?.existing.filter(r=>context.requests.some(q=>q.uid===r.uid))||[];
  if(existing.length){$('corteLot').value=existing[0].lot;$('corteLot').dataset.locked='true';$('corteLot').readOnly=true;}
  else{$('corteLot').value=context.lot;}
  $('corteLot').readOnly=true;
  $('cortePrevious').hidden=!existing.length;$('cortePreviousBody').replaceChildren(...existing.map(r=>node('p','',`${r.lot} · ${r.choice.fields[0]} · ${r.cut==null?'Pendiente':number(r.cut)+' cortadas'}`)));
  update();
}
async function openFile(reuse=false){
  if(busy||!context)return;busy=true;update();status('Leyendo el catálogo y comprobando las variantes…');
  try{
    const result=await CorteService.open(reuse);if(!result){status('Selección cancelada.');return;}
    preview=result;viewSaved=false;$('corteFile').textContent=result.path;$('corteFile').title=result.path;
    $('corteFileMode').textContent=result.has_corte?'Este libro ya tiene Corte. Se actualizará conservando los registros anteriores y creando una copia de recuperación.':'Se guardará una copia con Corte. Las hojas existentes y sus fórmulas se conservan.';
    render();status(result.catalogs.some(c=>c.warning)?'Se detectaron vistas con fórmulas de compatibilidad. Puedes elegir los catálogos de datos disponibles.':'Catálogo leído. Revisa el lote y la variante de cada prenda.');
  }catch(error){status(String(error.message||error),true);}
  finally{busy=false;update();}
}
async function save(){
  if(busy||$('corteSave').disabled)return;busy=true;update();status('Verificando el resultado de SQLite y preparando el Excel…');
  try{
    const saved=await CorteService.save({id:context.execution,token:preview.token,selections:[...selections.values()],confirmed:context.confirmed});
    if(!saved){status('Guardado cancelado. El catálogo se conserva.');return;}
    status(`${saved.rows} detalles registrados ${saved.confirmed?'como corte confirmado':'como pendientes de corte'}. Archivo: ${saved.path}`);
    document.dispatchEvent(new CustomEvent('doliop:corte-saved',{detail:saved}));
    preview=null;viewSaved=true;selections.clear();$('corteFileMode').textContent='Registro guardado. Puedes ver el libro completo o usar el último Excel para actualizar sus detalles.';$('corteLastFile').hidden=false;
  }catch(error){status(String(error.message||error),true);}
  finally{busy=false;update();}
}
export async function openCorte(id){
  if(busy)return;const dialog=ensure(),version=++revision;
  context=null;preview=null;viewSaved=false;selections.clear();$('corteRequests').replaceChildren();$('corteLot').value='';$('corteLot').readOnly=true;
  $('corteFile').textContent='Selecciona el libro que contiene los productos y las variantes.';$('cortePrevious').hidden=true;$('corteLastFile').hidden=true;
  if(!dialog.open)dialog.showModal();busy=true;update();status('Recuperando las prendas completas y la confirmación del corte…');
  try{
    const result=await CorteService.context(Number(id));if(version!==revision)return;context=result;
    $('corteExecution').textContent='Ejecución #'+result.execution;
    $('corteState').textContent=result.confirmed?'Corte confirmado: se registrarán las unidades completas de este resultado.':'Corte pendiente: se guardarán las previstas. Las cortadas quedarán pendientes hasta confirmar el corte.';
    $('corteLastFile').hidden=!result.last_path;render();status('Selecciona el catálogo para revisar las variantes.');
  }catch(error){status(String(error.message||error),true);}
  finally{if(version===revision){busy=false;update();}}
}
