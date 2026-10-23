import {catalogReady} from './sqlite-catalog-sync.js';
import {DashboardToolsService} from '../services/dashboard-tools.js';
import {HistoryService} from '../services/history.js';

const $=id=>document.getElementById(id);
const date=value=>{if(!value)return 'Sin registros';const d=new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(value)?value:value.replace(' ','T')+'Z');return Number.isNaN(d.getTime())?'Fecha no registrada':d.toLocaleDateString('es-PE',{day:'numeric',month:'short',year:'numeric'});};
let data=null,revision=0;
function notice(id,message){$(id).textContent=message;$(id).hidden=!message;}
async function refresh(){
 const token=++revision;
 try{
  await catalogReady;const next=await DashboardToolsService.summary();if(token!==revision)return;data=next;
  const {report,book,plans}=next;
  $('homeSvgCount').textContent=plans?plans+' '+(plans===1?'plano guardado':'planos guardados'):'Guarda tus distribuciones para reutilizarlas';
  $('homePdfMeta').textContent=report?[report.producto,report.talla,'#'+report.id].filter(Boolean).join(' · '):'Tu primer resultado tendrá su reporte aquí.';
  $('homePdfMeta').title=$('homePdfMeta').textContent;$('homeOpenPdf').disabled=!report;
  $('homeExcelName').textContent=book?book.path.split(/[\\/]/).pop():'Aún sin libro de Corte';
  $('homeExcelName').title=book?.path||'';$('homeExcelState').textContent=book?'Último libro utilizado en Corte':'Selecciona un .xlsx para consultarlo';
  $('homeExcelCuts').textContent=book?Number(book.cuts).toLocaleString('es-PE'):'—';$('homeExcelUpdated').textContent=book?date(book.updated):'Sin registros';
  $('homeExcelDescription').textContent=book?'Revisa las hojas, los lotes y las fórmulas en el visor. El archivo se abre en modo de consulta.':'Abre tu libro para explorar sus hojas y fórmulas. Los registros de producción se vinculan desde Historial.';
  $('homeOpenExcel').disabled=false;$('homeOpenExcel').lastChild.textContent=book?' Abrir visor Excel':' Elegir un Excel';
  $('homeChooseExcel').hidden=!book;notice('homeToolsNotice','');
 }catch(error){if(token!==revision)return;data=null;$('homeOpenPdf').disabled=true;$('homeOpenExcel').disabled=false;$('homeChooseExcel').hidden=true;
  $('homePdfMeta').textContent='Consulta tus resultados desde Historial.';$('homeSvgCount').textContent='Abrir biblioteca';$('homeExcelName').textContent='Libro no disponible';$('homeExcelState').textContent='Puedes elegir un archivo para consultarlo.';$('homeExcelCuts').textContent='—';$('homeExcelUpdated').textContent='—';
  notice('homeToolsNotice','No se pudieron recuperar los accesos recientes: '+String(error.message||error));}
}
async function action(button,noticeId,work){
 if(button.disabled)return;button.disabled=true;button.setAttribute('aria-busy','true');notice(noticeId,'');
 try{await work();}catch(error){notice(noticeId,String(error.message||error));}
 finally{button.disabled=false;button.removeAttribute('aria-busy');}
}
async function pdf(){
 const report=data?.report;if(!report)return;
 const {openReportPdf}=await import('./pdf-viewer.js');
 await openReportPdf({id:report.id,title:report.producto,subtitle:'Reporte #'+report.id+(report.talla?' · '+report.talla:''),load:async()=>{
  if(report.pdf){try{return await HistoryService.readPdf(report.pdf);}catch{/* Regenerate from the immutable result when the exported file was moved. */}}
  const [{normalize},{createReportPdf},detail]=await Promise.all([import('./report-data.mjs'),import('./report-pdf.js'),HistoryService.detail(report.id)]);
  return createReportPdf(normalize(detail));
 }});
}
async function excel(reuse){const {openExcelViewer}=await import('./excel-viewer.js');await openExcelViewer({reuse});}
$('homeOpenPdf').onclick=()=>action($('homeOpenPdf'),'homeToolsNotice',pdf);
$('homeOpenExcel').onclick=()=>action($('homeOpenExcel'),'homeExcelNotice',()=>excel(!!data?.book));
$('homeChooseExcel').onclick=()=>action($('homeChooseExcel'),'homeExcelNotice',()=>excel(false));
window.addEventListener('doliop:job-state',e=>{if(e.detail?.history_id&&e.detail.state==='done')refresh();});
window.addEventListener('doliop:corte-saved',refresh);window.addEventListener('doliop:report-file-saved',refresh);
window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
refresh();
