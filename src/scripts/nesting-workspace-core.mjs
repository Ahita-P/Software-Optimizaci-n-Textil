// Serialize writes so an older draft cannot overwrite a newer one during navigation.
export function createDraftWriter(capture, persist) {
  let chain=Promise.resolve(), pending=false, saved;
  return {
    initialize(draft){saved=JSON.stringify(draft);},
    dirty(){pending=true;},
    flush(){
      chain=chain.catch(()=>{}).then(async()=>{
        while(pending){
          pending=false;
          try{
            const draft=capture(),serialized=JSON.stringify(draft);
            if(serialized===saved)continue;
            await persist(draft);saved=serialized;
          }catch(error){pending=true;throw error;}
        }
      });
      return chain;
    }
  };
}
export function validSelections(draft, products, fabrics, molds) {
  const next=structuredClone(draft);
  const g=next.globals||{};
  for(const key of ['_productoActivoKey','_productoRellenoKey','_ultimoProductoRellenoKey']){
    if(!products.includes(g[key]))g[key]='';
  }
  if(g._productoActivoKey===g._productoRellenoKey)g._productoRellenoKey='';
  g._moldesSecundariosIds=(g._moldesSecundariosIds||[]).filter(id=>molds.includes(id));
  next.globals=g;
  for(const key of ['principal','secundaria']){
    if(next.canvases?.[key]&&!fabrics.includes(next.canvases[key].telaId))next.canvases[key].telaId='';
  }
  next.phase=Number.isInteger(next.phase)&&next.phase>=1&&next.phase<=5?next.phase:1;
  if(!g._productoActivoKey&&next.phase<5)next.phase=1;
  return next;
}
// Preparation survives restarts; an old result/running UID belongs only to its native app session.
export function forSession(draft,sessionId) {
  if(!draft)return null;
  const next=structuredClone(draft);
  if(next.sessionId!==sessionId){
    next.phase=1;next.resultId=null;next.jobUid=null;next.view=null;
  }
  next.sessionId=sessionId;
  return next;
}
export function spacingForEditing(draft){
  const next=structuredClone(draft);
  if(next.fields?.inputSpacing&&next.fieldUnits?.inputSpacing!=='cm'){
    const mm=Number(next.fields.inputSpacing.value);
    if(Number.isFinite(mm)&&mm>=0&&String(next.fields.inputSpacing.value).trim()!=='')
      next.fields.inputSpacing.value=String(Number((mm/10).toFixed(8)));
  }
  next.fieldUnits={...next.fieldUnits,inputSpacing:'cm'};
  return next;
}
export function selectedSizes(draft, available) {
  const sizes={...draft.sizes},g=draft.globals||{};
  for(const [field,product] of [
    ['containerTallaPillsFase1Select',g._prioridadSeleccionActiva===2?g._productoRellenoKey:g._productoActivoKey],
    ['containerTallaPillsSelect',g._fase2TabActiva==='p2'?g._productoRellenoKey:g._productoActivoKey],
    ['selTallaRelleno',g._productoRellenoKey]
  ])if(product&&!sizes[product]&&draft.fields?.[field])sizes[product]=draft.fields[field].value;
  return Object.fromEntries(Object.entries(sizes).filter(([product,size])=>available[product]?.includes(size)));
}
