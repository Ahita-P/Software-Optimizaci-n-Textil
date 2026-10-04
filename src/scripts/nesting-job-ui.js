import { HistoryService } from '../services/history.js';
const host=new URLSearchParams(location.search).has('engine-host');
const invoke=window.__TAURI__?.core.invoke;
if(!host&&invoke) {
  let job=null,dialog=null,bell=null,lastAnnounced='',loadedResult=null;
  const busy=()=>job&&['running','saving'].includes(job.state);
  const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
  const navigate=target=>{if(window.DoliopDesktop)window.DoliopDesktop.navigate(target);else location.assign(target);};
  const seconds=()=>Math.max(0,Math.floor(((job?.finished_ms||Date.now())-(job?.started_ms||Date.now()))/1000));
  const duration=()=>seconds()<60?seconds()+' s':Math.floor(seconds()/60)+' min '+String(seconds()%60).padStart(2,'0')+' s';
  function open() { if(!dialog)return;if(!dialog.open)dialog.show();render();invoke('nesting_job_seen').catch(console.error);dialog.querySelector('button')?.focus(); }
  function action(label,fn){const button=node('button','job-action',label);button.type='button';button.onclick=async()=>{button.disabled=true;try{await fn();}catch(error){dialog.querySelector('.job-message').textContent=String(error.message||error);}finally{button.disabled=false;}};return button;}
  function render() {
    if(!bell)return;
    const running=busy(),unread=job&&!running&&!job.seen;
    bell.dataset.jobState=running?'running':unread?job.state:'idle';
    bell.setAttribute('aria-label',running?'Nesting en curso · '+job.stage:unread?'Nesting terminado · Ver resultado':'Centro de notificaciones');
    bell.title=running?job.stage:unread?job.stage:'Seguimiento del nesting';
    bell.querySelector('.sidebar-flyout-pill').textContent=running?'Nesting · '+duration():unread?job.stage:'Notificaciones';
    if(!dialog.open)return;
    dialog.replaceChildren();
    const head=node('div','job-head'),title=node('h2','','Tu proceso de corte'),close=node('button','job-close','×');close.type='button';close.setAttribute('aria-label','Cerrar notificaciones');close.onclick=()=>dialog.close();head.append(title,close);dialog.append(head);
    if(!job){dialog.append(node('p','job-message','No hay un cálculo activo. Puedes preparar uno desde Nesting.'));return;}
    dialog.append(node('p','job-product',job.product),node('p','job-stage',job.stage),node('p','job-message',job.error||(running?'El motor continúa aunque cambies de módulo. Puedes seguir usando la aplicación.':job.state==='done'?'El resultado está guardado en tu historial.':'')));
    if(running){const progress=node('div','job-progress');progress.setAttribute('role','progressbar');progress.setAttribute('aria-label','Optimización en curso');dialog.append(progress);}
    dialog.append(node('p','job-duration','Tiempo de proceso · '+duration()));
    const actions=node('div','job-actions');
    if(running){actions.append(action('Volver a Nesting',()=>navigate('doliop-nesting.html')));if(job.state==='running')actions.append(action('Detener',()=>invoke('nesting_job_cancel')));}
    else if(job.state==='done')actions.append(action('Ver plan de corte',()=>navigate('doliop-nesting.html?resultado='+job.history_id)),action('Abrir reporte',()=>navigate('doliop-reportes.html?id='+job.history_id)));
    else if(job.state==='save_error')actions.append(action('Reintentar guardar',()=>invoke('nesting_job_retry')));
    else if(job.history_id)actions.append(action('Ver registro',()=>navigate('doliop-reportes.html?id='+job.history_id)));
    dialog.append(actions);
  }
  async function loadResult(id) {
    if(loadedResult===id||!window.DoliopPlanStorage?.restore)return;
    await window.__DOLIOP_CATALOG_READY__;
    const detail=await HistoryService.detail(id);
    if(!detail.data?.snapshot?.templates?.length)throw Error('Este registro no conserva las plantillas del corte.');
    window.DoliopPlanStorage.restore({...detail.data,bindings:detail.plan?.bindings||[]},id,{linked:!!detail.plan});
    loadedResult=id;window.irAFase?.(5);
    document.getElementById('cutHistoryStatus').textContent='Ejecución #'+id+' guardada en SQLite.';
    document.getElementById('cutHistoryLink').href='doliop-reportes.html?id='+id;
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
    }else if(job){window.DoliopNestingFeedback?.end(job.state==='done'?'done':job.state==='cancelled'?'cancelled':'error',job.error||job.stage);}
  }
  function notify() {
    const key=job.uid+':'+job.state;if(lastAnnounced===key||job.seen)return;lastAnnounced=key;
    const toast=node('div','job-toast');toast.setAttribute('role','status');toast.append(node('strong','',job.stage),node('span','',job.product));
    const link=node('button','',job.state==='done'?'Ver resultado':'Ver detalle');link.type='button';link.onclick=()=>{toast.remove();open();};toast.append(link);document.body.append(toast);setTimeout(()=>toast.remove(),10000);
  }
  function apply(next) {
    const wasBusy=busy();job=next;
    if(busy()&&!wasBusy)window.DoliopNestingFeedback?.start();
    render();updateModule();
    if(job&&!busy()) {
      notify();
      if(wasBusy&&job.state==='done'&&document.getElementById('panelFase4')?.classList.contains('active'))loadResult(job.history_id).catch(console.error);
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
    await window.__TAURI__.event.listen('doliop-job-state',event=>apply(event.payload));
    apply(await invoke('nesting_job_state'));
    const id=Number(new URLSearchParams(location.search).get('resultado'));
    if(id>0&&document.getElementById('panelFase5'))await loadResult(id);
  })();
  setInterval(()=>{if(busy()){const timer=dialog?.querySelector('.job-duration');if(timer)timer.textContent='Tiempo de proceso · '+duration();updateModule();if(bell)bell.querySelector('.sidebar-flyout-pill').textContent='Nesting · '+duration();}},1000);
  window.DoliopJobs={ready,get active(){return !!busy();},get state(){return job;},open,
    async start(request){await ready;apply(await invoke('nesting_job_start',{request}));},
    cancel:()=>invoke('nesting_job_cancel'),loadResult};
  ready.catch(console.error);
}
