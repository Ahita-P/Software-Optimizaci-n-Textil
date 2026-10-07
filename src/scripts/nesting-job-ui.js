import { HistoryService } from '../services/history.js';
import { InventoryService } from '../services/inventory.js';
import { createEventScope } from './native-event-scope.mjs';
import { createProcessLog } from './nesting-process-log.mjs';
const host=new URLSearchParams(location.search).has('engine-host');
const invoke=window.__TAURI__?.core.invoke;
if(!host&&invoke) {
  let events=createEventScope((...args)=>window.__TAURI__.event.listen(...args));
  const subscribe=()=>Promise.all([
    events.on('doliop-job-state',event=>apply(event.payload)),
    events.on('doliop-job-log',event=>processLog.accept(event.payload)),
    events.on('doliop-inventory-changed',()=>{refreshInventory();window.dispatchEvent(new Event('doliop:inventory-changed'));})
  ]);
  let job=null,dialog=null,bell=null,lastAnnounced='',loadedResult=null,alerts=[],inventoryError='',starting=false,resultRevision=0;
  let resultLoading=null;
  const processLog=createProcessLog(entry=>{
    const terminal=document.getElementById('dockTerminalLogs');if(!terminal)return;
    const follow=terminal.scrollHeight-terminal.scrollTop-terminal.clientHeight<24;
    const line=node('div','log-line');
    line.textContent='['+(entry.ms/1000).toLocaleString('es-PE',{maximumFractionDigits:1})+' s] '+entry.message;
    terminal.append(line);if(follow)terminal.scrollTop=terminal.scrollHeight;
  },()=>window.limpiarTerminalLogs?.());
  const busy=()=>job&&['running','saving'].includes(job.state);
  const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
  const navigate=target=>{if(window.DoliopDesktop)window.DoliopDesktop.navigate(target);else location.assign(target);};
  const seconds=()=>Math.max(0,Math.floor(((job?.finished_ms||Date.now())-(job?.started_ms||Date.now()))/1000));
  const duration=()=>seconds()<60?seconds()+' s':Math.floor(seconds()/60)+' min '+String(seconds()%60).padStart(2,'0')+' s';
  function open() { if(!dialog)return;if(!dialog.open)dialog.show();render();invoke('nesting_job_seen').catch(console.error);InventoryService.seen(alerts).then(()=>{alerts.forEach(a=>a.unread=false);render();}).catch(console.error);dialog.querySelector('button')?.focus(); }
  function action(label,fn){const button=node('button','job-action',label);button.type='button';button.onclick=async()=>{button.disabled=true;try{await fn();}catch(error){dialog.querySelector('.job-message').textContent=String(error.message||error);}finally{button.disabled=false;}};return button;}
  function render() {
    if(!bell)return;
    const running=busy(),unread=job&&!running&&!job.seen;
    bell.dataset.jobState=running?'running':unread?job.state:'idle';
    bell.dataset.stockUnread=String(alerts.some(a=>a.unread));
    bell.setAttribute('aria-label',(running?'Nesting en curso · '+job.stage:unread?'Nesting terminado · Ver resultado':'Centro de notificaciones')+(alerts.length?' · '+alerts.length+' avisos de tela':''));
    bell.title=running?job.stage:unread?job.stage:'Seguimiento del nesting';
    bell.querySelector('.sidebar-flyout-pill').textContent=running?'Nesting · '+duration():unread?job.stage:'Notificaciones';
    if(!dialog.open)return;
    dialog.replaceChildren();
    const head=node('div','job-head'),title=node('h2','','Tu proceso de corte'),close=node('button','job-close','×');close.type='button';close.setAttribute('aria-label','Cerrar notificaciones');close.onclick=()=>dialog.close();head.append(title,close);dialog.append(head);
    if(!job){dialog.append(node('p','job-message','No hay un cálculo activo. Puedes preparar uno desde Nesting.'));renderInventory();return;}
    dialog.append(node('p','job-product',job.product),node('p','job-stage',job.stage),node('p','job-message',job.error||(running?'El motor continúa aunque cambies de módulo. Puedes seguir usando la aplicación.':job.state==='done'?'El resultado está guardado en tu historial.':'')));
    if(running){const progress=node('div','job-progress');progress.setAttribute('role','progressbar');progress.setAttribute('aria-label','Optimización en curso');dialog.append(progress);}
    dialog.append(node('p','job-duration','Tiempo de proceso · '+duration()));
    const actions=node('div','job-actions');
    if(running){actions.append(action('Volver a Nesting',()=>navigate('doliop-nesting.html')));if(job.state==='running')actions.append(action('Detener',()=>invoke('nesting_job_cancel')));}
    else if(job.state==='done')actions.append(action('Ver plan de corte',()=>navigate('doliop-nesting.html?resultado='+job.history_id)),action('Abrir reporte',()=>navigate('doliop-reportes.html?id='+job.history_id)));
    else if(job.state==='save_error')actions.append(action('Reintentar guardar',()=>invoke('nesting_job_retry')));
    else if(job.history_id)actions.append(action('Ver registro',()=>navigate('doliop-reportes.html?id='+job.history_id)));
    dialog.append(actions);
    renderInventory();
  }
  function renderInventory(){
    const section=node('section','job-inventory');section.append(node('h3','','Existencias de tela'));
    if(inventoryError)section.append(node('p','job-message',inventoryError));
    else if(!alerts.length)section.append(node('p','job-message','Tus rollos están por encima del umbral de aviso.'));
    for(const alert of alerts){
      const card=node('div','job-stock-alert');
      card.append(node('strong','',alert.empty?'Rollo agotado':'El rollo está por acabarse'),node('p','',alert.nombre+' · '+(alert.lote||'Rollo #'+alert.idRollo)),node('p','',Number(alert.available).toLocaleString('es-PE',{maximumFractionDigits:3})+' m disponibles'));
      card.append(action('Ver rollo',()=>navigate('doliop-rollos.html?rollo='+alert.idRollo)));section.append(card);
    }
    dialog.append(section);
  }
  async function refreshInventory(){
    try{alerts=await InventoryService.alerts();inventoryError='';}catch(error){inventoryError='No se pudo consultar el inventario: '+String(error.message||error);}
    render();
  }
  async function restoreResult(id,revision,automatic) {
    await window.__DOLIOP_CATALOG_READY__;
    await window.DoliopWorkspace?.ready;
    const detail=await HistoryService.detail(id);
    if(revision!==resultRevision||(automatic&&window._faseActual!==5))return;
    if(!detail.data?.snapshot?.templates?.length)throw Error('Este registro no conserva las plantillas del corte.');
    const logUid=job?.history_id===id?job.uid:'history:'+id;
    processLog.select(logUid);processLog.accept({uid:logUid,start:0,entries:detail.data.logs||[]});
    window.DoliopPlanStorage.restore({...detail.data,bindings:detail.plan?.bindings||[]},id,{linked:!!detail.plan});
    loadedResult=id;window.irAFase?.(5);
    const draft=await window.DoliopWorkspace?.ready;
    if(draft?.resultId===id)window.DoliopNestingView?.restoreSelection(draft.view);
    await window.DoliopWorkspace?.result(id);
    document.getElementById('cutHistoryStatus').textContent='Guardado en Historial · ejecución #'+id;
    document.getElementById('cutHistoryLink').href='doliop-reportes.html?id='+id;
  }
  async function loadResult(id,automatic=false){
    id=Number(id);if(loadedResult===id||!window.DoliopPlanStorage?.restore)return;
    if(resultLoading?.id===id)return resultLoading.promise;
    const revision=++resultRevision;
    const promise=restoreResult(id,revision,automatic).catch(error=>{
      if(revision===resultRevision)document.getElementById('cutRunStatus').textContent='No se pudo abrir el resultado. Vuelve a entrar en el paso 5 para reintentar: '+String(error.message||error);
      throw error;
    }).finally(()=>{if(resultLoading?.promise===promise)resultLoading=null;});
    resultLoading={id,promise};return promise;
  }
  async function showPhaseResult(){
    const workspace=window.DoliopWorkspace;
    if(window._faseActual!==5||!workspace)return;
    let id=job?.state==='done'&&workspace.jobUid===job.uid?job.history_id:workspace.resultId;
    if(!id&&workspace.jobUid&&!busy()){
      const uid=workspace.jobUid;
      try{const previous=await HistoryService.byUid(uid);if(workspace.jobUid===uid&&previous?.state==='COMPLETADO')id=previous.id;}
      catch(error){console.error(error);}
    }
    if(id&&!busy()&&window._faseActual===5)loadResult(id,true).catch(console.error);
  }
  function updateModule() {
    if(!document.getElementById('cutRunStatus'))return;
    for(const id of ['btnLanzarNesting','btnStripNext']){const button=document.getElementById(id);if(button)button.disabled=!!busy();}
    document.getElementById('cutStop').hidden=!busy()||job.state==='saving';
    document.getElementById('btnDetenerNesting').style.display=busy()&&job.state==='running'?'block':'none';
    if(busy()) {
      document.getElementById('cutRunStatus').textContent=job.stage+' · '+duration()+' · puedes cambiar de módulo';
      window.DoliopNestingFeedback?.ingest(job.stage);
      const title=document.getElementById('dockProcessTitle');if(title)title.textContent=job.stage;
    }else if(job&&(window.DoliopWorkspace?.jobUid===job.uid||window.DoliopWorkspace?.resultId===job.history_id)){window.DoliopNestingFeedback?.end(job.state==='done'?'done':job.state==='cancelled'?'cancelled':'error',job.error||job.stage);}
    if(job&&(busy()||window.DoliopWorkspace?.jobUid===job.uid||window.DoliopWorkspace?.resultId===job.history_id)){
      const label=document.getElementById('engineStatusLabel');if(label)label.textContent=busy()?'Motor en ejecución':'Motor listo';
      if(!busy())document.getElementById('cutRunStatus').textContent=job.error||job.stage+' · '+duration();
    }
  }
  function notify() {
    const key=job.uid+':'+job.state;if(lastAnnounced===key||job.seen)return;lastAnnounced=key;
    const toast=node('div','job-toast');toast.setAttribute('role','status');toast.append(node('strong','',job.stage),node('span','',job.product));
    const link=node('button','',job.state==='done'?'Ver resultado':'Ver detalle');link.type='button';link.onclick=()=>{toast.remove();open();};toast.append(link);document.body.append(toast);setTimeout(()=>toast.remove(),10000);
  }
  function apply(next) {
    const wasBusy=busy();job=next;
    if(job&&(!loadedResult||loadedResult===job.history_id)&&processLog.uid!==job.uid){processLog.select(job.uid);invoke('nesting_job_logs',{uid:job.uid}).then(batch=>processLog.accept(batch)).catch(console.error);}
    if(busy()&&!wasBusy)window.DoliopNestingFeedback?.start();
    render();updateModule();
    if(job&&!busy()) {
      notify();
      showPhaseResult();
    }
    window.dispatchEvent(new CustomEvent('doliop:job-state',{detail:job}));
  }
  const ready=(async()=>{
    if(document.readyState==='loading')await new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true}));
    bell=document.querySelector('.sidebar-nav-item .notif-badge-dot')?.closest('.sidebar-nav-item');
    if(!bell)return;
    bell.setAttribute('href','#');
    bell.classList.add('job-bell');bell.setAttribute('role','button');bell.setAttribute('aria-haspopup','dialog');
    const ring=node('span','job-bell-ring');ring.setAttribute('aria-hidden','true');bell.append(ring);
    dialog=node('dialog','job-dialog');dialog.setAttribute('aria-label','Seguimiento del corte');document.body.append(dialog);
    bell.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();dialog.open?dialog.close():open();},true);
    bell.addEventListener('keydown',event=>{if(event.key===' '){event.preventDefault();open();}});
    await subscribe();if(events.closed)return;
    await window.DoliopWorkspace?.ready;
    apply(await invoke('nesting_job_state'));
    await refreshInventory();
    const id=Number(new URLSearchParams(location.search).get('resultado'));
    if(document.getElementById('panelFase5')){
      const workspace=window.DoliopWorkspace;
      const phase=window._faseActual;
      if(id>0)await loadResult(id);
      else if(phase===5&&job?.state==='done'&&workspace?.jobUid===job.uid)await loadResult(job.history_id);
      else if(phase===5&&workspace?.resultId&&!busy())await loadResult(workspace.resultId);
      else if(phase===5&&workspace?.jobUid&&!job){
        const previous=await HistoryService.byUid(workspace.jobUid);
        if(previous?.state==='COMPLETADO')await loadResult(previous.id);
        else document.getElementById('cutRunStatus').textContent=previous?.state==='ERROR'?'El cálculo anterior terminó con un error. Revisa el historial antes de repetirlo.':'El cálculo anterior quedó interrumpido al cerrar la aplicación. Puedes iniciarlo de nuevo con la configuración guardada.';
      }
      if(!id&&!busy()&&phase<5)window.irAFase?.(phase);
    }
  })();
  setInterval(()=>{if(busy()){const timer=dialog?.querySelector('.job-duration');if(timer)timer.textContent='Tiempo de proceso · '+duration();updateModule();if(bell)bell.querySelector('.sidebar-flyout-pill').textContent='Nesting · '+duration();}},1000);
  window.DoliopJobs={ready,get active(){return !!busy();},get state(){return job;},open,
    async start(request){
      if(starting)throw Error('El pedido ya se está preparando.');starting=true;
      try{await ready;const current=await invoke('nesting_job_state');
        if(current&&['running','saving','save_error'].includes(current.state)){apply(current);open();throw Error(current.state==='save_error'?'Guarda el resultado pendiente desde la campana antes de iniciar otro pedido.':'Ya hay un cálculo activo.');}
        const accepted=await invoke('nesting_job_start',{request});window.irAFase?.(5);await window.DoliopWorkspace?.begin(accepted.uid);
        apply(await invoke('nesting_job_state'));if(job?.state==='done')await loadResult(job.history_id);
      }finally{starting=false;}
    },
    cancel:()=>invoke('nesting_job_cancel'),loadResult,dispose:()=>events.close()};
  window.addEventListener('pagehide',()=>events.close());
  window.addEventListener('pageshow',event=>{if(event.persisted){
    events=createEventScope((...args)=>window.__TAURI__.event.listen(...args));
    subscribe().then(async()=>{apply(await invoke('nesting_job_state'));await refreshInventory();}).catch(console.error);
  }});
  window.addEventListener('doliop:inventory-changed',refreshInventory);
  window.addEventListener('doliop:phase-changed',showPhaseResult);
  window.addEventListener('doliop:draft-reset',()=>{loadedResult=null;resultLoading=null;++resultRevision;});
  setInterval(()=>{if(!document.hidden)refreshInventory();},30000);
  ready.catch(console.error);
}
