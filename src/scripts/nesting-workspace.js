import { SettingsService } from '../services/db.js';
import { createDraftWriter, validSelections, selectedSizes, forSession, spacingForEditing } from './nesting-workspace-core.mjs';

const enabled=location.pathname.endsWith('doliop-nesting.html')&&!new URLSearchParams(location.search).has('engine-host')&&!!window.__TAURI__;
if(enabled){
  const key='nesting.workspace', root=window;
  const globals=['_productoActivoKey','_productoRellenoKey','_ultimoProductoRellenoKey','_prioridadSeleccionActiva',
    '_moldePreviewIndexP1','_moldePreviewIndexP2','_fase2TabActiva','_modoMaxRelleno','_cantFijaRelleno',
    '_rotacionesRelleno','_catFiltroActual','_sortActual','_proporcionBloqueada','_ratioProporcion',
    '_moldesSecundariosIds','_filtroTextoMolde','_filtroCanvasMoldes'];
  let restoring=true,timer=null,resultId=null,jobUid=null,baseline='',sessionId=null;
  const decisionFields=['inputCantidad','selMotor','inputIteraciones','inputSpacing','selRotaciones','chkR15','chkR16','inputR15MinEdge',
    'selR15Cascada','chkR15Relleno','chkRedondeoLienzo','inputReturnStripThreshold','selOrientation'];
  function decisions(){
    const sizes=['_productoActivoKey','_productoRellenoKey'].map(k=>root[k]?root.NestingTextil.gestorProductos.obtenerTallaActiva(root[k]):null);
    const {active,...canvases}=root._lienzosFase3;
    return JSON.stringify({products:[root._productoActivoKey,root._productoRellenoKey],sizes,canvases,
      assignments:root._moldesSecundariosIds,rescue:[root._modoMaxRelleno,root._cantFijaRelleno,root._rotacionesRelleno],
      fields:decisionFields.map(id=>{const el=document.getElementById(id);return el?[el.value,el.checked]:null;})});
  }
  function clearResult(){
    resultId=null;jobUid=null;root._resultadoNestingActual=null;root._contextoResultadoActual={};
    const url=new URL(location.href);url.searchParams.delete('resultado');history.replaceState(null,'',url);
    root.DoliopNestingView?.clear();root.DoliopPlanStorage?.clear();
    document.getElementById('cutHistoryStatus').textContent='';document.getElementById('cutHistoryLink').removeAttribute('href');
    document.getElementById('cutRunStatus').textContent='Prepara tu pedido y genera un nuevo plan con esta configuración.';
    if(!root.DoliopJobs?.active)root.DoliopNestingFeedback?.reset();
    root.dispatchEvent(new Event('doliop:draft-reset'));
  }
  const controls=()=>[...document.querySelectorAll('#panelFase1 :is(input,select),#panelFase2 :is(input,select),#panelFase3 :is(input,select),#panelFase4 :is(input,select)')]
    .filter(el=>el.id&&el.type!=='file');
  function capture(){
    const fields=Object.fromEntries(controls().map(el=>[el.id,{value:el.value,checked:el.checked}]));
    const sizes=Object.fromEntries([root._productoActivoKey,root._productoRellenoKey].filter(Boolean)
      .map(id=>[id,root.NestingTextil.gestorProductos.obtenerTallaActiva(id)]));
    return JSON.parse(JSON.stringify({version:1,sessionId,phase:root._faseActual,globals:Object.fromEntries(globals.map(k=>[k,root[k]])),
      fields,fieldUnits:{inputSpacing:'cm'},sizes,canvases:root._lienzosFase3,resultId,jobUid,view:root.DoliopNestingView?.selection?.()}));
  }
  const writer=createDraftWriter(capture,draft=>SettingsService.set(key,draft));
  function notice(error){
    let el=document.getElementById('nestingDraftNotice');
    if(!el){el=document.createElement('p');el.id='nestingDraftNotice';el.className='cut-notice';el.setAttribute('role','status');document.querySelector('.flow-header-title-box')?.append(el);}
    el.textContent='No se pudo guardar la preparación en SQLite: '+String(error.message||error);
  }
  async function flush(){clearTimeout(timer);if(restoring)return;writer.dirty();try{await writer.flush();}catch(error){notice(error);throw error;}}
  function schedule(){if(restoring)return;const next=decisions();if(baseline&&next!==baseline){clearResult();root.actualizarStickyOrderStrip();}
    baseline=next;writer.dirty();clearTimeout(timer);timer=setTimeout(()=>writer.flush().catch(notice),300);}
  function fresh(){
    clearResult();root._moldesSecundariosIds=[];root.seleccionarProductoRelleno('');root.sincronizarCantidadP1(1);root.onCambioCantidad(1);
    root._lienzosFase3.active='principal';root._lienzosFase3.secondaryEnabled=false;root.cargarEditorLienzo();
    root.seleccionarModoPrioridad(1);root.irAFase(1);root.actualizarStickyOrderStrip();root.actualizarDockResumen();
    root.DoliopNestingFeedback?.reset();document.getElementById('cutRunStatus').textContent='Prepara tu próximo pedido. Los resultados anteriores siguen en Historial.';
    baseline=decisions();
  }
  function apply(draft){
    const products=root.NestingTextil.gestorProductos.obtenerTodosLosProductos();
    const sizes=selectedSizes(draft,Object.fromEntries(Object.keys(products).map(id=>[id,root.NestingTextil.gestorProductos.obtenerTallasDeProducto(id)])));
    for(const [id,size] of Object.entries(sizes))root.NestingTextil.gestorProductos.establecerTallaActiva(id,size);
    const molds=['_productoActivoKey','_productoRellenoKey'].flatMap(key=>{
      const candidate=draft.globals?.[key];
      const size=products[candidate]?root.NestingTextil.gestorProductos.obtenerTallaActiva(candidate):null;
      return size?root.NestingTextil.gestorProductos.obtenerMoldesPorTalla(candidate,size):[];
    });
    const saved=validSelections(draft,Object.keys(products),root._telasDisponibles.map(t=>t.id),molds.map(m=>m.id));
    Object.entries(saved.globals).forEach(([k,v])=>{if(globals.includes(k))root[k]=v;});
    if(root._productoActivoKey)root.seleccionarProductoPrincipal(root._productoActivoKey);
    root.seleccionarProductoRelleno(root._productoRellenoKey||'');
    Object.entries(saved.globals).forEach(([k,v])=>{if(globals.includes(k))root[k]=v;});
    if(saved.canvases){
      root._lienzosFase3=saved.canvases;
      for(const key of ['principal','secundaria'])root._lienzosFase3[key]=root.DoliopCanvases.forEditing(root._lienzosFase3[key]);
      if(!['principal','secundaria'].includes(root._lienzosFase3.active))root._lienzosFase3.active='principal';
      root.sincronizarLienzosCompatibilidad();root.cargarEditorLienzo();
    }
    for(const [id,field] of Object.entries(saved.fields||{})){
      const el=document.getElementById(id);if(!el||!controls().includes(el))continue;
      if(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===field.value))el.value=field.value;
      if(['checkbox','radio'].includes(el.type))el.checked=!!field.checked;
    }
    document.getElementById('inputSpacing').dispatchEvent(new Event('input'));
    root.cargarEditorLienzo();
    if(!saved.fields?.selOrientation)document.getElementById('selOrientation').value='auto';
    root.DoliopNestingRules?.updateOrientation();
    root.DoliopNestingRules?.updateHarmony();
    root.actualizarControlRescate?.();
    root.seleccionarModoPrioridad(root._prioridadSeleccionActiva);
    root.cambiarTabMoldesFase2?.(root._fase2TabActiva);
    root.actualizarSelectTallasRelleno?.();
    root.onToggleMaxRellenoFase1?.(root._modoMaxRelleno);root.onCambioMotorSeleccionado?.(document.getElementById('selMotor').value);
    root.actualizarSimuladorRollo();root.actualizarResumenSidebarFase3();
    root.actualizarStickyOrderStrip();root.actualizarDockResumen();root.irAFase(saved.phase);
    resultId=Number(saved.resultId)>0?Number(saved.resultId):null;jobUid=saved.jobUid||null;
    return saved;
  }
  const ready=(async()=>{
    await root.__DOLIOP_NESTING_READY__;
    await root.DoliopNestingRules?.ready;
    try{sessionId=await root.__TAURI__.core.invoke('nesting_session_id');
      const draft=await SettingsService.get(key);writer.initialize(draft);
      const saved=draft?.version===1?apply(spacingForEditing(forSession(draft,sessionId))):null;
      if(saved)await root.cargarTelasDesdeInventario();
      if(new URLSearchParams(location.search).has('nuevo')){fresh();history.replaceState(null,'',location.pathname);return null;}return saved;}
    catch(error){notice(error);}finally{restoring=false;baseline=decisions();}
    return null;
  })();
  document.addEventListener('input',schedule);document.addEventListener('change',schedule);
  root.addEventListener('doliop:canvas-inventory-refreshed',schedule);
  document.addEventListener('click',()=>queueMicrotask(schedule));
  root.DoliopWorkspace={ready,flush,get resultId(){return resultId;},get jobUid(){return jobUid;},
    async begin(uid){await ready;clearResult();jobUid=uid;baseline=decisions();await flush();},
    async result(id){resultId=Number(id);jobUid=null;await flush();},
    async newDraft(){await ready;fresh();await flush();}};
}
