import { HistoryService } from '../services/history.js';
// The same nesting assets run in a hidden native webview. Module navigation cannot destroy its workers.
if(new URLSearchParams(location.search).has('engine-host')) {
  let controller=null,uid=null,pending=null,lastStage='',cancelRequested=new Set();
  const invoke=window.__TAURI__?.core.invoke;
  const update=(state,stage,historyId=null,error=null)=>invoke('nesting_engine_update',{uid,state,stage,historyId,error});
  async function save() {
    try {
      await update('saving','Guardando tu resultado en el historial');
      const historyId=await HistoryService.record(pending,'COMPLETADO');
      await update('done','Tu plan de corte está listo',historyId);pending=null;
    }catch(error){await update('save_error','El cálculo terminó. Falta guardar el resultado',null,String(error.message||error));}
  }
  async function run() {
    if(controller)return;
    const request=await invoke('nesting_engine_request');
    if(!request||request.record.uid===uid)return;
    uid=request.record.uid;
    // A pending WebLock keeps the hidden WebView active during long calculations.
    if(navigator.locks)await navigator.locks.request('doliop-nesting-engine',()=>compute(request));
    else await compute(request);
  }
  async function compute(request) {
    uid=request.record.uid;controller=new AbortController();lastStage='';
    const {input,record,context}=request,started=performance.now(),nt=window.NestingTextil;
    if(cancelRequested.delete(uid))controller.abort();
    try {
      await HistoryService.record(record,'EN_CURSO');
      const motor=nt.crearMotorNesting({engine:input.config.engine,signal:controller.signal,
        iteracionesMax:input.config.iteracionesMax,cache:nt.crearCacheLayouts(),
        configSvgNest:{spacing:input.config.spacing,rotations:input.config.rotations,populationSize:10,mutationRate:10,useHoles:input.config.engine==='deepnest',exploreConcave:false}});
      const result=await nt.ejecutarPipeline(input,motor,{onLog(message){
        record.logs.push({ms:Math.round(performance.now()-started),message:String(message)});
        const stage=window.DoliopNestingFeedback.messageForLog(String(message));
        if(stage&&stage!==lastStage){lastStage=stage;update('running',stage).catch(console.error);}
      }});
      if(controller.signal.aborted)throw Object.assign(Error('Optimización cancelada.'),{name:'AbortError'});
      result.tiempo_total_ms=Math.round(performance.now()-started);
      const model=window.DoliopNestingResults.build(result,context);
      pending={...record,...window.DoliopPlanStorage.resultPayload(model,window.DoliopNestingResults.snapshot(model)),efficiency:model.efficiency};
      await save();
    }catch(error){
      const cancelled=error.name==='AbortError';let historyId=null,message=String(error.message||error);
      try{historyId=await HistoryService.record({...record,elapsed_ms:Math.round(performance.now()-started)},cancelled?'CANCELADO':'ERROR',message);}
      catch(saveError){message+=' No se pudo guardar el cierre: '+String(saveError.message||saveError);}
      await update(cancelled?'cancelled':'error',cancelled?'Proceso detenido':'No se pudo completar el corte',historyId,message);
    }finally{controller=null;run().catch(console.error);}
  }
  await window.__TAURI__.event.listen('doliop-job-request',run);
  await window.__TAURI__.event.listen('doliop-job-cancel',event=>{
    if(event.payload===uid&&controller)controller.abort();else cancelRequested.add(event.payload);
  });
  await window.__TAURI__.event.listen('doliop-job-retry',()=>{if(pending)save();});
  if(document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  await run();
}
