import { catalogReady } from './sqlite-catalog-sync.js';
await catalogReady;
import { HistoryService } from '../services/history.js';
import { normalize, states, number, date, templateName, templateRows, canvasRows, fabricName, outcome, orderComparison, productionTable, materialStory, rulesTable, consumptionTable } from './report-data.mjs';
import { parseSvg } from './report-svg.js';
import { openCutInventory } from './cut-inventory-dialog.js';

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const button=(label,fn,cls='report-btn')=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;};
const specs=items=>{const dl=el('dl','report-specs');for(const[k,v]of items){const row=el('div');row.append(el('dt','',k),el('dd','',v));dl.append(row);}return dl;};
function section(title,...children){const s=el('section');s.append(el('h3','',title),...children);return s;}
function comparison(model){const wrap=el('div','report-table-wrap'),table=el('table','report-table'),head=el('thead'),header=el('tr');for(const h of model.headers){const th=el('th','',h);th.scope='col';header.append(th);}head.append(header);table.append(head);const body=el('tbody');for(const row of model.rows){const tr=el('tr');row.forEach((cell,i)=>{const c=el(i===0?'th':'td','',cell);if(i===0)c.scope='row';tr.append(c);});body.append(tr);}table.append(body);wrap.append(table);return wrap;}
function notice(text,error=false){$('reportNotice').textContent=text;$('reportNotice').className=error?'report-note error':'';}
let page=0,pages=0,selected=null,detail=null,listVersion=0,detailVersion=0,filterTimer;
function empty(target,title,message,action){const box=el('div','report-empty');box.append(el('h2','',title),el('p','',message));if(action)box.append(action);target.replaceChildren(box);}
function filters(){return{query:$('reportSearch').value,status:$('reportState').value,from:$('reportFrom').value,to:$('reportTo').value,page};}
async function refresh(){
  const version=++listVersion;
  $('reportCount').textContent='Consultando historial…';$('reportPrev').disabled=true;$('reportNext').disabled=true;
  try{
    const f=filters();if(f.from&&f.to&&f.from>f.to)throw new Error('La fecha inicial debe ser anterior a la final.');
    const result=await HistoryService.list(f);if(version!==listVersion)return;
    page=result.page;pages=result.pages;
    for(const [id,key] of [['statTotal','total'],['statComplete','completadas'],['statUnits','prendas'],['statIssues','incidencias']])$(id).textContent=number(result[key]||0,0);
    $('reportCount').textContent=`${number(result.total,0)} ejecuciones`;$('reportPage').textContent=pages?`${page+1} de ${pages}`:'Sin registros';
    $('reportPrev').disabled=page===0;$('reportNext').disabled=page+1>=pages;
    $('reportList').replaceChildren();
    if(!result.rows.length){empty($('reportList'),'Todavía no hay cortes aquí',f.query||f.status||f.from||f.to?'No hay ejecuciones que coincidan con estos filtros.':'Al ejecutar el motor, sus parámetros y resultados quedarán guardados automáticamente.',button('Ir a Nesting',()=>window.DoliopDesktop.navigate('doliop-nesting.html')));return;}
    for(const row of result.rows){
      const b=button('',()=>select(row.id),'report-record');b.dataset.id=row.id;b.setAttribute('aria-pressed',String(selected===row.id));
      b.append(el('span','report-record-number','#'+row.id));
      const info=el('div');info.append(el('h3','',row.producto),el('p','',`${row.talla||'Sin talla'} · ${date(row.fecha)}`));
      const side=el('div','report-record-side');side.append(el('span','report-state state-'+row.estado,states[row.estado]||row.estado),el('strong','',row.estado==='COMPLETADO'?number(row.producidas,0)+' prendas':'Sin resultado'));
      b.append(info,side);$('reportList').append(b);
    }
    if(selected==null)select(result.rows[0].id);
  }catch(error){if(version!==listVersion)return;$('reportCount').textContent='Historial no disponible';for(const id of ['statTotal','statComplete','statUnits','statIssues'])$(id).textContent='—';empty($('reportList'),'No se pudo consultar el historial',String(error.message||error),button('Reintentar',refresh));}
}
async function select(id){
  const version=++detailVersion;selected=Number(id);detail=null;
  document.querySelectorAll('.report-record').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.id)===selected)));
  $('reportContent').hidden=true;$('reportWelcome').hidden=false;empty($('reportWelcome'),'Abriendo ejecución…','Recuperando los datos y planos guardados.');
  try{
    const data=await HistoryService.detail(id);if(version!==detailVersion)return;detail=normalize(data);
    history.replaceState(null,'','?id='+id);renderDetail();
  }catch(e){if(version===detailVersion)empty($('reportWelcome'),'No se pudo abrir la ejecución',String(e.message||e),button('Reintentar',()=>select(id)));}
}
function switchTab(name,focus=false){
  for(const b of document.querySelectorAll('[data-panel]')){const active=b.dataset.panel===name;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;$('panel'+b.dataset.panel).hidden=!active;if(active&&focus)b.focus();}
}
function renderDetail(){
  const r=detail;$('reportWelcome').hidden=true;$('reportContent').hidden=false;
  $('detailId').textContent='EJECUCIÓN #'+r.row.id;$('detailState').textContent=r.status;$('detailState').className='report-state state-'+r.row.estado;
  $('detailTitle').textContent=r.title;$('detailMeta').textContent=`${r.size||'Sin talla registrada'} · ${date(r.row.fecha)} · ${r.row.motor}`;notice('');switchTab('Summary');
  $('reportPdf').disabled=false;
  $('reportConfirmCut').hidden=r.row.estado!=='COMPLETADO';
  $('reportConfirmCut').disabled=!!r.consumption?.length;
  $('reportConfirmCut').textContent=r.consumption?.length?'Corte confirmado':'Confirmar corte';
  const summary=$('panelSummary');summary.replaceChildren();
  const result=outcome(r),insight=el('div','report-insight');insight.append(el('span','report-eyebrow','LO QUE OBTUVISTE'),el('h3','',result.title),el('p','',result.text));summary.append(insight);
  if(r.consumption?.length)summary.append(section('Corte confirmado · tela descontada',comparison(consumptionTable(r)),el('p','report-explanation','Confirmado el '+date(r.consumption[0].confirmado_en)+'. Incluye todas las capas y sus márgenes. Reabrir o exportar este reporte no vuelve a descontar tela.')));
  else if(r.row.estado==='COMPLETADO')summary.append(section('Corte pendiente de confirmación',el('p','report-explanation',r.bindings.length?'Los rollos están vinculados. Pulsa Confirmar corte para revisar el consumo y registrar el descuento cuando realices el corte.':'El cálculo está guardado sin descontar tela. Pulsa Confirmar corte: podrás revisar y vincular los rollos antes de descontar el metraje.')));
  summary.append(section('Pedido frente al resultado',comparison(orderComparison(r)),el('p','report-explanation','Son prendas completas previstas por el cálculo. La producción física y las existencias del inventario no se modifican al guardar este reporte.')));
  if(r.templates.length)summary.append(section('Cómo se completa el corte',comparison(productionTable(r)),el('p','report-explanation','Cada plantilla se muestra una sola vez: repítela la cantidad indicada. Si una prenda usa dos telas, ambas aportan piezas a las mismas prendas; sus totales no se suman.')));
  if(r.row.error_mensaje)summary.append(el('p','report-note error',r.row.error_mensaje));
  if(r.row.estado==='EN_CURSO')summary.append(el('p','report-note','No hay un cierre registrado. La ejecución puede seguir en curso o haber quedado interrumpida antes de guardar el resultado.'));
  if(r.legacy)summary.append(el('p','report-note','Registro anterior: los datos que no se conservaron se indican como no registrados.'));
  if(r.warnings.length){const d=el('details','report-note'),ul=el('ul');d.append(el('summary','',r.warnings.length+' advertencias de medidas'));r.warnings.forEach(w=>ul.append(el('li','',w)));d.append(ul);summary.append(d);}
  for(const report of r.reports){
    const story=materialStory(report,r.templates,r.requests.some(q=>q.priority===2));
    const block=section('Así se aprovecha '+story.name,el('p','report-explanation',story.intro));
    if(story.useful!=null){const visual=el('div','report-utilization');visual.setAttribute('role','img');visual.setAttribute('aria-label',number(story.useful)+' % de tela aprovechada');const fill=el('span');fill.style.width=Math.min(100,Math.max(0,story.useful))+'%';visual.append(fill);const legend=el('div','report-legend');legend.append(el('span','',number(story.useful,1)+' % en piezas'),el('span','',number(story.waste,1)+' % de merma'));block.append(visual,legend);}
    block.append(comparison(story.composition),specs(story.consumption),el('p','report-explanation',story.costNote));
    if(story.comparison)block.append(section('Qué aporta el rescate',comparison(story.comparison),el('p','report-explanation','Compara el mismo acomodo antes y después de añadir las piezas de rescate. Un punto equivale a un punto porcentual de aprovechamiento.')));
    else block.append(el('p','report-explanation','Rescate desactivado en este pedido: la tela sobrante se muestra como merma, sin atribuirle un ahorro.'));
    block.append(el('p','report-note',story.returnNote));if(story.shared)block.append(el('p','report-note',story.shared));summary.append(block);
  }
  if(r.bindings.length)summary.append(section('Rollos vinculados',...r.bindings.map(b=>specs([['Material',b.material.name],['Lote',b.roll.lot||'Sin lote'],['Ancho',number(b.roll.width_cm)+' cm']]))));
  else summary.append(el('p','report-note',r.row.estado==='COMPLETADO'?'Rollo pendiente de vinculación. Puedes completar este paso desde Confirmar corte, conservando los planos y parámetros del resultado.':'Esta ejecución no tiene un corte físico preparado. El inventario permanece sin cambios.'));
  renderPlans(0);renderRules();renderLogs();
}
function renderPlans(index){
  const target=$('panelPlans'),r=detail;target.replaceChildren();
  if(!r.templates.length){empty(target,'Sin planos de corte','Esta ejecución no conserva un resultado completo. Revisa el registro para conocer el motivo.');return;}
  const nav=el('div','report-templates');r.templates.forEach((t,i)=>{const b=button(templateName(t),()=>renderPlans(i));b.setAttribute('aria-pressed',String(i===index));b.append(el('small','',fabricName(t.fabric)+' · '+t.name+' · ×'+t.repetitions));nav.append(b);});target.append(nav);
  const t=r.templates[index],drawing=el('div','report-drawing');
  try{drawing.append(document.importNode(parseSvg(t.svg),true));}catch(e){drawing.append(el('p','report-note',e.message));}
  const caption=el('div','report-plan-caption'),label=el('div','',number(t.width_mm/10)+' × '+number(t.height_mm/10)+' cm');label.append(el('small','','Vista proporcional · SVG en milímetros'));
  const exportButton=button('↓ Descargar SVG',async()=>{exportButton.disabled=true;try{const path=await HistoryService.export(r.row.id,'svg',index);notice('SVG guardado en '+path);await updateFiles(r);}catch(e){notice(String(e.message||e),true);}finally{exportButton.disabled=false;}});exportButton.disabled=!t.svg;
  caption.append(label,exportButton);target.append(drawing,caption,el('p','report-explanation','P1 · Principal: gris y contorno continuo. P2 · Rescate: verde y contorno discontinuo. Las líneas verdes continuas señalan el corte compartido.'),specs(templateRows(t)));
}
function renderRules(){
  const target=$('panelRules'),r=detail;target.replaceChildren();
  for(const req of r.requests){
    const wrap=el('div','report-table-wrap'),table=el('table','report-table'),thead=el('thead'),tr=el('tr');
    ['Molde','Tela','Medidas (cm)','Piezas / prenda'].forEach(k=>tr.append(el('th','',k)));thead.append(tr);table.append(thead);const tbody=el('tbody');
    for(const m of req.molds||[]){const row=el('tr');[m.name,fabricName(m.fabric),number(m.width_cm)+' × '+number(m.height_cm),number(m.quantity,0)].forEach(v=>row.append(el('td','',v)));tbody.append(row);}table.append(tbody);wrap.append(table);
    target.append(section((req.priority===2?'P2 · ':'P1 · ')+req.name,el('p','report-note',`${req.size||'Sin talla'} · ${req.priority===2&&req.quantity===0?'Rescate automático':number(req.quantity,0)+' prendas solicitadas'}`),...(req.molds?.length?[wrap]:[])));
  }
  target.append(section('Decisiones para este corte',el('p','report-explanation','Estas opciones son las que se usaron al calcular el plan. Cambiar el catálogo después no altera este registro.'),comparison(rulesTable(r.data))));
  for(const [key,c]of Object.entries(r.data.canvases||{})){if(c&&typeof c==='object'&&r.data.materials?.[key])target.append(section(fabricName(key)+' · '+r.data.materials[key].name,specs(canvasRows(c))));}
}
function renderLogs(){
  const r=detail,target=$('panelLogs');target.replaceChildren();
  const files=el('div','report-files');
  for(const f of r.files){const row=el('div','report-file',f.tipo.toUpperCase()+' · '+date(f.creado_en));row.append(el('p','',f.ruta),button('Mostrar en carpeta',async()=>{try{await HistoryService.showFile(f.idArchivo);}catch(e){notice(String(e.message||e),true);}},'report-link'));files.append(row);}
  target.append(section('Archivos exportados',files));if(!r.files.length)files.append(el('p','report-note','Los PDF y SVG que exportes aparecerán aquí, con su ubicación en tu equipo.'));
  if(r.row.error_mensaje)target.append(el('p','report-note error',r.row.error_mensaje));
  const logs=el('ol','report-log');for(const item of r.logs){const li=el('li');li.append(el('time','',number(item.ms/1000)+' s'),el('span','',item.message));logs.append(li);}target.append(section('Registro del motor',logs));
  if(!r.logs.length)logs.append(el('li','','Este registro no conserva mensajes del motor.'));
}
async function updateFiles(r){const saved=await HistoryService.detail(r.row.id);if(detail===r){detail.files=saved.files;renderLogs();}}
$('reportPdf').onclick=async()=>{
  if(!detail)return;const report=detail;$('reportPdf').disabled=true;notice('Preparando el reporte con los planos guardados…');
  try{const {createReportPdf}=await import('./report-pdf.js');const bytes=await createReportPdf(report);const path=await HistoryService.export(report.row.id,'pdf',null,Array.from(bytes));if(detail===report){notice('PDF guardado en '+path);await updateFiles(report);}}
  catch(e){if(detail===report)notice('No se pudo exportar el PDF: '+String(e.message||e),true);}
  finally{if(detail===report)$('reportPdf').disabled=false;}
};
window.addEventListener('doliop:inventory-changed',()=>{if(selected)select(selected);});
window.addEventListener('doliop:plan-linked',event=>{if(selected===event.detail.id)select(selected);});
$('reportConfirmCut').onclick=()=>{if(detail)openCutInventory(detail.row.id);};
$('reportFilters').onsubmit=e=>{e.preventDefault();page=0;refresh();};
for(const id of ['reportState','reportFrom','reportTo'])$(id).onchange=()=>{page=0;refresh();};
$('reportSearch').oninput=()=>{clearTimeout(filterTimer);filterTimer=setTimeout(()=>{page=0;refresh();},220);};
$('reportClear').onclick=()=>{$('reportFilters').reset();page=0;refresh();};
$('reportRefresh').onclick=()=>{refresh();if(selected)select(selected);};
$('reportPrev').onclick=()=>{page--;refresh();};$('reportNext').onclick=()=>{page++;refresh();};
const tabs=[...document.querySelectorAll('[data-panel]')];tabs.forEach((b,i)=>{b.onclick=()=>switchTab(b.dataset.panel);b.onkeydown=e=>{const next=e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:null;if(next!=null){e.preventDefault();switchTab(tabs[next].dataset.panel,true);}};});
document.querySelectorAll('.theme-chip-btn').forEach(b=>b.onclick=()=>applyTheme(b.dataset.themeVal));
function applyTheme(theme){document.documentElement.dataset.theme=theme;window.DoliopPreferences.setTheme(theme).catch(console.error);document.querySelectorAll('.theme-chip-btn').forEach(b=>{b.classList.toggle('active',b.dataset.themeVal===theme);b.setAttribute('aria-checked',String(b.dataset.themeVal===theme));});}
$('sidebarBtnPdf').onclick=e=>{e.preventDefault();if(detail)$('reportPdf').click();else $('reportSearch').focus();};
const initial=Number(new URLSearchParams(location.search).get('id'));if(initial>0)select(initial);
refresh();
