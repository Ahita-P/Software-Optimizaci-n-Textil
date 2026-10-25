/* Read-only presentation metrics. Report totals already include all repetitions. */
(function(root) {
  'use strict';
  const value=n=>n!==null&&n!==undefined&&n!==''&&Number.isFinite(Number(n))&&Number(n)>=0?Number(n):null;
  const sum=items=>items.length&&items.every(n=>n!==null)?items.reduce((a,b)=>a+b,0):null;
  const difference=(a,b)=>a!==null&&b!==null?a-b:null;
  const percent=(n,d)=>n!==null&&d>0?n/d*100:null;
  const multiply=(a,b)=>a!==null&&b!==null?a*b:null;
  function areaOf(templates,key) {
    return sum(templates.map(t=>multiply(value(t[key]),value(t.repetitions))));
  }
  function material(report,templates) {
    const primary=report.material_util?.prendas_efectivas||{},rescue=report.material_util?.remanente_recuperado||{};
    const total=report.total_cortado||{},waste=report.residuos_merma||{},returned=report.devuelto_al_rollo||{};
    const precise=templates.length&&templates.every(t=>['netArea','primaryArea','rescueArea','repetitions'].every(k=>value(t[k])!==null));
    const area=precise?areaOf(templates,'netArea'):value(total.area_m2);
    const p1=precise?areaOf(templates,'primaryArea'):value(primary.area_m2);
    const p2=precise?areaOf(templates,'rescueArea'):value(rescue.area_m2);
    const remaining=area!==null&&p1!==null&&p2!==null?area-p1-p2:null;
    const valid=area>0&&remaining!==null&&remaining>=-(precise?1e-7:.001501);
    const merma=valid?Math.max(0,remaining):value(waste.area_m2);
    const density=value(report.densidad_kg_m2),price=value(report.precio_por_m2);
    const mass=(a,fallback)=>density>0&&a!==null?multiply(a,density):value(fallback);
    const cost=(a,fallback)=>price!==null&&a!==null?multiply(a,price):value(fallback);
    const category=(a,stored)=>({area:a,kg:mass(a,stored.peso_kg),cost:cost(a,stored.costo_usd)});
    const returnedArea=areaOf(templates,'returnedArea')??value(returned.area_m2);
    const baseline=valid?area-p1:null;
    const comparable=!!(valid&&templates.length&&templates.every(t=>t.primaryFixed===true));
    return {fabric:report.fabric_id,name:report.material_nombre||templates[0]?.name||report.fabric_id,
      density,price,valid,comparable,area,
      primary:category(p1,primary),rescue:category(p2,rescue),waste:category(merma,waste),total:category(area,total),
      before:{area:baseline,kg:mass(baseline,report.comparativa_eficiencia?.residuo_bruto?.peso_kg),
        cost:cost(baseline,report.comparativa_eficiencia?.residuo_bruto?.costo_usd)},
      returned:category(returnedArea,returned),
      grossMeters:sum(templates.map(t=>value(t.grossMeters))),
      efficiency:valid?percent(p1+p2,area):null,primaryEfficiency:valid?percent(p1,area):null,
      gain:valid?percent(p2,area):null,sharedLength:value(report.corte_compartido_r15?.longitud_compartida_m),jointReference:!!report.corte_compartido_r15?.referencia_interna,warning:report.estado_rollo?.advertencia||null};
  }
  function build(input) {
    const templates=input.templates||[],reports=input.reports||[];
    const fabrics=[...new Set([...reports.map(r=>r.fabric_id),...templates.map(t=>t.fabric)])];
    const materials=fabrics.map(fabric=>material(reports.find(r=>r.fabric_id===fabric)||{fabric_id:fabric},templates.filter(t=>t.fabric===fabric)));
    const aggregate=key=>({area:sum(materials.map(m=>m[key].area)),kg:sum(materials.map(m=>m[key].kg)),cost:sum(materials.map(m=>m[key].cost))});
    const primary=aggregate('primary'),rescue=aggregate('rescue'),waste=aggregate('waste'),before=aggregate('before'),total=aggregate('total');
    const comparable=!!(materials.length&&materials.every(m=>m.comparable));
    const rescueEnabled=!!input.rescueEnabled,rescueUnits=value(input.rescueUnits);
    const rescueOutcome=!rescueEnabled?'disabled':rescueUnits===0||rescue.area===0?'empty':rescueUnits>0||rescue.area>0?'included':'unknown';
    return {materials,primary,rescue,waste,before,total,returned:aggregate('returned'),comparable,
      grossMeters:sum(materials.map(m=>m.grossMeters)),rescueOutcome,hasRescue:rescueOutcome==='included',
      valid:!!(materials.length&&materials.every(m=>m.valid)),
      efficiency:materials.every(m=>m.valid)?percent(primary.area===null||rescue.area===null?null:primary.area+rescue.area,total.area):null,
      primaryEfficiency:percent(primary.area,total.area),gain:comparable?percent(rescue.area,total.area):null,
      avoided:{area:comparable?difference(before.area,waste.area):null,kg:comparable?difference(before.kg,waste.kg):null,cost:comparable?difference(before.cost,waste.cost):null},
      rescueEnabled,rescueUnits,rescueName:input.rescueName||'Prenda de rescate',imported:!!input.imported,analysisOnly:!!input.analysisOnly,
      requested:value(input.requested),produced:value(input.produced),confirmed:input.confirmed??null,
      templateCount:templates.length,fabricCount:materials.length};
  }
  function fromNesting(model) {
    const persistence=model.context.persistence||{},requests=persistence.requests||[];
    const enabled=requests.some(r=>r.priority===2)||model.rescueUnits>0;
    return build({reports:model.result.material_report,produced:model.produced,requested:model.requested,imported:!!persistence.source,analysisOnly:model.analysisOnly,
      rescueEnabled:enabled,rescueUnits:model.rescueUnits,rescueName:requests.filter(r=>r.priority===2).map(r=>r.name).join(' · '),
      templates:model.entries.map(e=>{
        const c=e.margins,margin=c?(c.measurement==='useful'?c.superior+c.inferior:c.largo-e.height/10):null;
        return {fabric:e.fabric,name:e.fabricName,repetitions:e.repeats,primaryFixed:e.principalFixed,
          primaryArea:e.primaryArea,rescueArea:e.rescueArea,netArea:e.netArea,
          returnedArea:e.width*(e.height-e.cutHeight)/1e6,grossMeters:margin!==null?(e.cutHeight/10+margin)*e.repeats/100:null};
      })});
  }
  function fromReport(report) {
    const originals=report.data.snapshot?.templates||[];
    return build({reports:report.reports,requested:report.row.solicitadas,produced:report.row.producidas,imported:!!report.data.source,analysisOnly:!!report.data.source?.analysis_only,
      rescueEnabled:report.requests.some(r=>r.priority===2)||report.rescue>0,rescueUnits:report.rescue,
      rescueName:report.requests.filter(r=>r.priority===2).map(r=>r.name).join(' · '),confirmed:!!report.consumption?.length,
      templates:report.templates.map((t,i)=>{
        const snap=originals[i]||{},width=value(t.width_mm),cut=value(t.cut_mm),height=value(t.height_mm),repetitions=value(t.repetitions);
        return {fabric:t.fabric,name:t.name,repetitions,primaryFixed:(t.principal_fixed??snap.principal_fixed)===true,
          primaryArea:value(t.primary_area_m2??snap.primary_area_m2),rescueArea:value(t.rescue_area_m2??snap.rescue_area_m2),
          netArea:multiply(width,cut)===null?null:width*cut/1e6,
          returnedArea:width!==null&&height!==null&&cut!==null&&height>=cut?width*(height-cut)/1e6:null,
          grossMeters:multiply(value(t.gross_cut_cm),repetitions)===null?null:Number(t.gross_cut_cm)*repetitions/100};
      })});
  }
  const api={build,fromNesting,fromReport};
  root.DoliopResultBenefits=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
