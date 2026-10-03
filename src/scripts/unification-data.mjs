// Convert retained historical summaries without inventing missing order quantities or settings.
export function prepareLegacyRuns(legacy) {
  const history=legacy.doliop_dashboard_results_v1;
  const summaries=Array.isArray(history?.recent)?[...history.recent]:[];
  if(history?.best&&!summaries.some(r=>r.id===history.best.id))summaries.push(history.best);
  const snapshot=legacy.doliop_last_cut_plan;
  return summaries.map(run=>{
    if(!run.id||!run.createdAt||!run.product)throw new Error('Un resultado anterior está incompleto. Se conserva el respaldo.');
    const sameSnapshot=snapshot&&run.product===snapshot.product&&run.size===snapshot.size&&Math.abs(Date.parse(run.createdAt)-Date.parse(snapshot.createdAt))<1000;
    const best=history?.best?.id===run.id?history.best:null;
    const templates=sameSnapshot?(snapshot.templates||[]).map(t=>({fabric:t.fabric,name:t.name,kind:/residual/i.test(t.template)?'residual':'estandar',width_mm:t.width_mm,height_mm:t.height_mm,repetitions:t.repetitions,units:t.units,rescue:t.rescue,efficiency:t.efficiency,svg:t.svg,views:t.views})):
      best?[{fabric:best.fabricId,name:best.fabric,kind:null,width_mm:best.widthMm,height_mm:best.heightMm,efficiency:best.utilization,svg:best.svg}]:[];
    return {uid:'legacy-'+run.id,createdAt:run.createdAt,product:run.product,size:run.size||'',engine:run.engine||'',
      requested:sameSnapshot?snapshot.requested:null,produced:sameSnapshot?snapshot.produced:null,
      efficiency:run.utilization??null,templates,...(sameSnapshot?{snapshot:{...snapshot,warnings:[...(snapshot.warnings||[]),"Registro recuperado de una versión anterior; configuración no registrada."]}}:{}),
      warnings:['Registro anterior recuperado. Solo se muestran los datos que se conservaron; la configuración del motor no quedó registrada.']};
  });
}
