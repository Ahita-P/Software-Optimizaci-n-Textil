(function() {
  'use strict';
  var model, benefits, selected = 0, scenario = 3, zoom = 1;
  var $ = function(id) { return document.getElementById(id); };
  var fmt = function(n, digits) { return Number(n).toLocaleString('es-PE',{ maximumFractionDigits:digits ?? 2 }); };
  function node(tag, className, text) {
    var el = document.createElement(tag); el.className = className || ''; if (text !== undefined) el.textContent = text; return el;
  }
  function download(content, type, filename) {
    var url = URL.createObjectURL(new Blob([content],{type:type}));
    var link = node('a'); link.href=url;link.download=filename;link.hidden=true;document.body.append(link);link.click();link.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);
  }
  function fit() {
    if (!model) return;
    var e = model.entries[selected], stage = $('cutViewport'), sheet = $('cutSheet');
    var frame=DoliopNestingResults.physicalFrame(e);
    var scale = Math.min((stage.clientWidth-100)/frame.width,(stage.clientHeight-80)/frame.height);
    sheet.style.width = Math.max(1,frame.width*scale*zoom)+'px';
    sheet.style.height = Math.max(1,frame.height*scale*zoom)+'px';
    $('cutZoomValue').textContent = Math.round(zoom*100)+'%';
  }
  function renderSelected() {
    var e = model.entries[selected];
    $('cutTemplateTitle').textContent = e.title;
    $('cutTemplateSubtitle').textContent = e.fabricName+' · '+(model.analysisOnly?'Análisis de áreas':e.units+(e.units===1?' prenda':' prendas')+' por capa')+' · '+e.repeats+' '+(e.repeats===1?'capa':'capas');
    var edge=model.context.persistence?.config?.orientacion_acomodo;
    if(model.context.persistence?.config?.r15_version?.startsWith('armonica-'))$('cutTemplateSubtitle').textContent+=' · Disposición armónica';
    if(edge&&e.template.origen!=='svg_importado')$('cutTemplateSubtitle').textContent+=' · Borde '+NestingOrientation.labels[edge];
    var frame=DoliopNestingResults.physicalFrame(e);
    $('cutWidth').textContent = fmt(frame.width/10)+' cm';
    $('cutHeight').textContent = fmt(frame.height/10)+' cm';
    $('cutSheet').replaceChildren(DoliopNestingResults.physicalSvg(e,scenario));
    document.querySelector('.cut-scale-note').textContent=(['gross','useful'].includes(e.margins?.measurement)?'Medidas totales con márgenes':'Medidas del área útil')+' · geometría en mm · vista proporcional';
    if($('cutSpaceLegend'))$('cutSpaceLegend').hidden=scenario!==2;
    if($('cutRescueLegend'))$('cutRescueLegend').hidden=scenario!==3||!(e.rescue||e.template.origen==='svg_importado'&&model.context.persistence?.source?.priorities?.some(p=>p.priority===2&&p.count>0));
    if($('cutReturnLegend'))$('cutReturnLegend').hidden=scenario===1 || e.cutHeight>=e.height;
    DoliopBenefitsUI.renderSelection($('cutSelectionStats'),e,frame,benefits.materials.find(m=>m.fabric===e.fabric));
    var note = scenario===1 ? 'P1 · Prenda principal en las posiciones del plan optimizado. Marca y corta usando la línea de corte prevista para el plan final.' : scenario===2 ? 'Solo se destaca la tela libre: los huecos entre las piezas y la franja devuelta al rollo. P1 conserva las mismas posiciones del plan final.' : (e.rescue ? 'P1 · contorno continuo. P2 · relleno verde y contorno discontinuo. '+e.rescue+' prendas de rescate por capa.'+(e.principalFixed?' Las tres vistas usan el mismo acomodo optimizado de P1.':' Este registro anterior puede incluir un nuevo acomodo de P1: utiliza siempre el plan final para marcar.') : 'Plan final de P1. Este lienzo no incluye prendas de rescate.');
    if(scenario===3 && e.cutHeight<e.height)note+=' La banda del final permanece sin cortar y vuelve al rollo.';
    if(scenario===3&&model.context.persistence?.config?.r15_version==='armonica-2')note+=' Las uniones internas se conservan como referencia; el rescate respeta el acomodo principal.';
    $('cutDescription').textContent = e.template.advertencia || note;
    if(e.template.origen==='svg_importado')$('cutDescription').textContent=scenario===2?'Se destaca el espacio libre del plano importado. Sus piezas conservan las posiciones originales.':'Plano importado: posiciones, orientación y prioridades conservadas.'+(model.analysisOnly?(model.context.persistence?.source?.measurement_basis==='usable'?' Se evalúa el área útil, excluyendo los márgenes y la franja devuelta.':' Se evalúa el lienzo completo.'):' Capacidad por capa declarada por el usuario.');
    $('cutTemplateList').querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',String(Number(b.dataset.index)===selected));});
    $('cutScenarioTabs').querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',String(Number(b.dataset.scenario)===scenario));});
    zoom=1; fit();
  }
  function renderList() {
    $('cutTemplateCount').textContent=model.entries.filter(function(e){return e.fabric===$('cutFabric').value;}).length;
    var list=$('cutTemplateList');list.replaceChildren();
    model.entries.forEach(function(e,i){
      if(e.fabric!==$('cutFabric').value)return;
      var button=node('button','cut-template');button.type='button';button.dataset.index=i;button.setAttribute('aria-label',e.fabricName+', '+e.title+', '+e.repeats+(e.repeats===1?' capa':' capas'));
      var mini=node('span','cut-mini'); mini.append(DoliopNestingResults.physicalSvg(e,3));
      var text=node('span','cut-template-copy');text.append(node('small','',e.fabricName),node('strong','',e.title),node('span','',(model.analysisOnly?'Análisis de áreas':e.units+' u. por capa')+' · '+e.repeats+(e.repeats===1?' capa':' capas')));
      button.append(mini,text);button.onclick=function(){selected=i;renderSelected();};list.append(button);
    });
  }
  function showSizingWarnings(warnings) {
    var card=$('cutSizingWarnings');if(!card)return;
    warnings=warnings||[];card.hidden=!warnings.length;
    card.querySelector('summary').textContent='Medidas ajustadas para este corte · '+warnings.length+' '+(warnings.length===1?'molde':'moldes');
    card.querySelector('ul').replaceChildren(...warnings.map(function(message){return node('li','',message);}));
  }
  function render(result,context) {
    context=context || {};
    model = DoliopNestingResults.build(result,context); selected=0; scenario=3;
    benefits = DoliopResultBenefits.fromNesting(model);
    showSizingWarnings(context.warnings);
    if(context.persistence?.source&&context.warnings?.length&&$('cutSizingWarnings'))$('cutSizingWarnings').querySelector('summary').textContent='Notas del plano importado · '+context.warnings.length;
    if (window.DoliopPlanStorage) window.DoliopPlanStorage.setModel(model);
    $('cutEmpty').hidden=true;$('cutResults').hidden=false;
    $('cutJobName').textContent = (context.product || 'Plan de corte')+(context.size?' · '+context.size:'');
    $('cutJobMeta').replaceChildren(...[fmt(model.requested,0)+' prendas solicitadas',
      model.entries.length+' '+(model.entries.length===1?'plano':'planos'),
      new Set(model.entries.map(function(e){return e.fabric;})).size+' '+(new Set(model.entries.map(function(e){return e.fabric;})).size===1?'tela':'telas')
    ].map(function(text){return node('span','cut-meta-chip',text);}));
    if($('cutHistoryStatus'))$('cutHistoryStatus').textContent='';
    const source=context.persistence?.source;
    if(source){$('cutJobMeta').prepend(node('span','cut-meta-chip','SVG importado'));if(model.analysisOnly)$('cutJobMeta').firstElementChild.nextElementSibling?.remove();}
    $('cutKpiUnits').textContent = model.analysisOnly?fmt(source?.contours||0,0):fmt(model.produced,0);
    const unitsLabel=$('cutKpiUnits').parentElement.querySelector('.benefit-label');if(unitsLabel)unitsLabel.replaceChildren(document.createTextNode(model.analysisOnly?'Contornos del plano':'Prendas principales'));
    if($('cutSavePlan'))$('cutSavePlan').hidden=model.analysisOnly;
    if($('cutConfirmCut'))$('cutConfirmCut').hidden=model.analysisOnly;
    $('cutKpiLayers').textContent = fmt(model.layers,0);
    $('cutKpiUse').textContent = fmt(model.efficiency,2)+'%';
    DoliopBenefitsUI.renderSummary($('cutBenefits'),benefits);
    DoliopBenefitsUI.renderMaterials($('cutBalances'),benefits);
    DoliopBenefitsUI.setInventoryState($('cutResults'),null);
    if($('cutRuleOutcome')) {
      var quota=result.cuota_rescate,sync=result.sincronizacion_mcm,notes=[];
      if(quota?.meta!=null&&quota.completas>0)notes.push('Rescate: '+quota.completas+' de '+quota.meta+' prendas completas en todo el pedido.'+(quota.completas<quota.meta?' Faltan '+(quota.meta-quota.completas)+'; no se fabricaron extras.':''));
      if(quota?.materiales_sin_retazos?.length)notes.push('El rescate necesita retazos en '+quota.materiales_sin_retazos.join(' y ')+'. Asigna piezas principales a esas telas para disponer de ellos.');
      if(sync)notes.push('Capas completas sincronizadas: capacidades '+sync.capacidades.join(' / ')+', '+sync.unidades_sincronizadas+' prendas ('+sync.demasia_unidades+' adicionales).');
      $('cutRuleOutcome').textContent=notes.join(' ');$('cutRuleOutcome').hidden=!notes.length;
    }
    $('cutExtra').textContent = model.produced>model.requested ? '+'+(model.produced-model.requested)+' por redondeo' : model.produced<model.requested?'Faltan '+(model.requested-model.produced)+' prendas':'Pedido exacto';
    if(model.analysisOnly)$('cutExtra').textContent='Sin cantidad de prendas declarada';
    var fabrics=$('cutFabric');fabrics.replaceChildren();
    var seen=new Set();model.entries.forEach(function(e){if(seen.has(e.fabric))return;seen.add(e.fabric);var option=node('option','',e.fabricName);option.value=e.fabric;fabrics.append(option);});
    fabrics.onchange=function(){selected=model.entries.findIndex(function(e){return e.fabric===fabrics.value;});renderList();renderSelected();};
    renderList();
    renderSelected();window.DoliopOrderBar?.update();return model;
  }
  document.addEventListener('DOMContentLoaded',function(){
    if(!$('cutViewport'))return;
    document.querySelectorAll('#cutOrderOverview [data-result-note]').forEach(n=>n.append(DoliopResultHelp.info(n.textContent||'Descuento de inventario',n.dataset.resultNote)));
    $('cutScenarioTabs').querySelectorAll('button').forEach(function(b){b.onclick=function(){if(!model)return;scenario=Number(b.dataset.scenario);renderSelected();};});
    $('cutZoomIn').onclick=function(){if(!model)return;zoom=Math.min(4,zoom+.25);fit();};
    $('cutZoomOut').onclick=function(){if(!model)return;zoom=Math.max(.5,zoom-.25);fit();};
    $('cutFit').onclick=function(){zoom=1;fit();};
    $('cutDownload').onclick=function(){if(!model)return;var e=model.entries[selected];download(new XMLSerializer().serializeToString(DoliopNestingResults.physicalSvg(e,scenario)),'image/svg+xml','DoliOp_'+e.fabric+'_'+e.template.template_id+'_vista'+scenario+'.svg');};
    $('cutDownloadPlan').onclick=function(){if(model){var url=$('cutHistoryLink').getAttribute('href');if(window.DoliopDesktop)DoliopDesktop.navigate(url);else location.href=url;}};
    new ResizeObserver(fit).observe($('cutViewport'));
  });
  function renderOrderStrip() {
    if(!model)return false;
    var requests=model.context.persistence?.requests||[],p1=requests.find(r=>r.priority===1),p2=requests.find(r=>r.priority===2);
    var values={bottomStripProdNombre:model.context.product||'Plan de corte',bottomStripProdSub:'Resultado del motor',
      bottomStripTalla:model.context.size||'Sin vínculo',bottomStripCantidad:model.analysisOnly?'Análisis de áreas':fmt(model.requested,0)+' u.',
      bottomStripMoldesCount:model.analysisOnly?(model.context.persistence.source.contours+' contornos'):p1?.molds? p1.molds.length+' moldes':'No registrado',
      bottomStripP2Nombre:p2?.name||'Desactivado',bottomStripP2Modo:p2?(p2.quantity>0?fmt(p2.quantity,0)+' u.':'Máx Auto'):'Desactivado',bottomStripMetraje:'No registrado'};
    try{values.bottomStripMetraje=fmt(DoliopPlanStorage.requirements(model).reduce((n,r)=>n+r.meters,0))+' m';}catch{}
    Object.entries(values).forEach(([id,value])=>{if($(id))$(id).textContent=value;});
    if($('bottomStripThumb'))$('bottomStripThumb').replaceChildren(DoliopNestingResults.physicalSvg(model.entries[0],1));
    return true;
  }
  function orderSummary(){
    if(!model)return null;
    return {analysisOnly:model.analysisOnly,meters:model.entries.reduce((sum,e)=>sum+DoliopNestingResults.physicalFrame(e).cut*e.repeats/1000,0),
      layers:model.layers,templates:model.entries.length,product:model.context.product,
      requests:model.context.persistence?.requests||[],canvases:model.context.persistence?.canvases,
      materials:model.context.persistence?.materials||{},fabrics:[...new Set(model.entries.map(e=>e.fabric))]};
  }
  window.DoliopNestingView={render:render,showSizingWarnings:showSizingWarnings,renderOrderStrip:renderOrderStrip,orderSummary:orderSummary,
    clear:function(){model=null;benefits=null;selected=0;scenario=3;zoom=1;$('cutResults').hidden=true;$('cutEmpty').hidden=false;
      DoliopResultHelp.close();$('cutBenefits').replaceChildren();$('cutBalances').replaceChildren();
      $('cutSheet').replaceChildren();showSizingWarnings([]);window.DoliopOrderBar?.update();},
    selection:function(){return model?{fabric:$('cutFabric').value,index:selected,scenario:scenario,zoom:zoom}:null;},
    restoreSelection:function(value){if(!model||!value)return;var index=Number(value.index);if(!model.entries[index]||model.entries[index].fabric!==value.fabric)return;
      selected=index;scenario=[1,2,3].includes(value.scenario)?value.scenario:3;$('cutFabric').value=value.fabric;
      renderList();renderSelected();zoom=Number.isFinite(value.zoom)?Math.max(.5,Math.min(4,value.zoom)):1;fit();}};
})();
