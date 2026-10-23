import {CorteService} from '../services/corte.js';
import {createExcelViewer,node} from './excel-viewer-layout.js';
import {renderGrid} from './excel-viewer-grid.js';
import {cellAddress,columnName,displayValue} from './excel-viewer-format.mjs';
import '../styles/excel-viewer.css';

const $=id=>document.getElementById(id);
let dialog,book,page,selected,busy=false,revision=0,timer,returnFocus;
function status(message,error=false){$('excelStatus').textContent=message;$('excelStatus').classList.toggle('excel-error',error);}
function controls(){
  for(const id of ['excelOpen','excelLast','excelClose'])$(id).disabled=busy;
  for(const id of ['excelSearch','excelHidden','excelZoom','excelAddress'])$(id).disabled=busy||!book;
  $('excelPrev').disabled=busy||!page||page.offset===0;$('excelNext').disabled=busy||!page||page.offset+100>=page.matches;
  for(const tab of $('excelTabs').children)tab.disabled=busy;
  $('excelViewer').setAttribute('aria-busy',String(busy));
}
function select(td,cell){
  $('excelStage').querySelector('.is-selected')?.classList.remove('is-selected');td.classList.add('is-selected');td.focus({preventScroll:true});
  selected={td,cell};$('excelAddress').value=td.dataset.address;$('excelFormula').value=cell.formula?'='+cell.formula:cell.text;$('excelCopy').disabled=false;
}
function render(){
  if(!book||!page)return;selected=null;$('excelCopy').disabled=true;$('excelFormula').value='';$('excelAddress').value='';
  renderGrid($('excelStage'),page,book,$('excelHidden').checked,select);
  dialog.dataset.sheet=String(book.index);dialog.dataset.rendered='true';
  $('excelStage').scrollTo(0,0);$('excelPage').textContent=page.matches?`${page.offset+1}–${Math.min(page.offset+100,page.matches)} de ${page.matches} filas`:'0 filas';
  status(book.sheets[book.index].name+' · '+book.sheets[book.index].columns+' columnas · '+(page.compatibility?'Esta hoja contiene fórmulas de compatibilidad; se muestran sus valores guardados.':'Consulta del archivo local.'));
  for(const button of $('excelTabs').children){const active=Number(button.dataset.index)===book.index;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;}
}
async function fetchPage(offset=0){
  if(!book)return;busy=true;controls();dialog.dataset.rendered='false';const version=++revision;status('Cargando la hoja…');
  try{const result=await CorteService.sheet({token:book.token,index:book.index,offset,query:$('excelSearch').value});if(version!==revision)return;page=result;render();}
  catch(e){if(version===revision){page=null;$('excelStage').replaceChildren(node('p','excel-placeholder','No se pudo cargar esta hoja. Prueba otra hoja o vuelve a abrir el libro.'));status(String(e.message||e),true);}}
  finally{if(version===revision){busy=false;controls();}}
}
async function load(options){
  if(busy)return;busy=true;controls();dialog.dataset.rendered='false';status('Abriendo el libro y sus hojas…');const version=++revision;
  try{
    const result=await CorteService.viewer(options);if(version!==revision)return;if(!result){status('Selección cancelada.');return;}
    book={...result,index:Math.max(0,result.sheets.findIndex(s=>s.name.toLowerCase()==='corte'))};page=null;$('excelSearch').value='';
    $('excelTitle').textContent=result.path.split(/[\\/]/).pop();$('excelPath').textContent=result.path;$('excelPath').title=result.path;
    $('excelTabs').replaceChildren(...result.sheets.map((s,index)=>{const b=node('button','',s.name+(s.hidden?' · oculta':''));b.type='button';b.dataset.index=index;b.setAttribute('role','tab');b.onclick=()=>{book.index=index;$('excelSearch').value='';fetchPage();};return b;}));
    busy=false;await fetchPage();
  }catch(e){status(String(e.message||e),true);}
  finally{busy=false;controls();}
}
function ensure(){
  if(dialog)return;dialog=createExcelViewer();
  $('excelClose').onclick=()=>{if(!busy)dialog.close();};$('excelOpen').onclick=()=>load({});$('excelLast').onclick=()=>load({reuse:true});
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',()=>{++revision;clearTimeout(timer);if(book)CorteService.closeViewer(book.token).catch(console.error);book=null;page=null;selected=null;$('excelStage').replaceChildren();$('excelTabs').replaceChildren();returnFocus?.focus();});
  $('excelSearch').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>fetchPage(),220);};
  $('excelHidden').onchange=render;$('excelZoom').onchange=()=>{$('excelStage').style.setProperty('--sheet-zoom',$('excelZoom').value);};
  $('excelPrev').onclick=()=>fetchPage(page.offset-100);$('excelNext').onclick=()=>fetchPage(page.offset+100);
  $('excelAddress').onkeydown=async e=>{
    if(e.key!=='Enter')return;e.preventDefault();const address=cellAddress(e.target.value),sheet=book?.sheets[book.index];
    if(!address||address.row>sheet.rows||address.column>sheet.columns){status('Indica una celda dentro de la hoja, por ejemplo A1.',true);return;}
    $('excelSearch').value='';await fetchPage(Math.floor((address.row-1)/100)*100);
    const cell=$('excelStage').querySelector(`[data-address="${columnName(address.column)+address.row}"]`);if(cell){cell.click();cell.scrollIntoView({block:'center',inline:'center'});}else status('La celda está oculta o pertenece a un rango combinado. Activa las filas y columnas ocultas para consultarla.');
  };
  $('excelCopy').onclick=async()=>{if(selected)try{await navigator.clipboard.writeText(displayValue(selected.cell,book.date1904));status('Valor copiado.');}catch{status('No se pudo copiar. Puedes seleccionar el contenido de la barra de fórmula.',true);}};
  dialog.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();$('excelSearch').focus();}
    if(!selected||!e.target.classList.contains('excel-cell')||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    const a=cellAddress(selected.td.dataset.address);if(e.key==='ArrowLeft')a.column--;if(e.key==='ArrowRight')a.column++;if(e.key==='ArrowUp')a.row--;if(e.key==='ArrowDown')a.row++;
    const cell=$('excelStage').querySelector(`[data-address="${columnName(a.column)+a.row}"]`);if(cell){e.preventDefault();cell.click();cell.scrollIntoView({block:'nearest',inline:'nearest'});}
  });
}
export async function openExcelViewer(options={reuse:true}){
  ensure();if(busy)return;returnFocus=document.activeElement;if(!dialog.open)dialog.showModal();await load(options);
}
