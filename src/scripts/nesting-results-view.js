(function() {
  'use strict';
  var model, selected = 0, scenario = 3, zoom = 1;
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
    var scale = Math.min((stage.clientWidth-100)/e.width,(stage.clientHeight-80)/e.height);
    sheet.style.width = Math.max(1,e.width*scale*zoom)+'px';
    sheet.style.height = Math.max(1,e.height*scale*zoom)+'px';
    $('cutZoomValue').textContent = Math.round(zoom*100)+'%';
  }
  function renderSelected() {
    var e = model.entries[selected];
    $('cutTemplateTitle').textContent = e.title;
    $('cutTemplateSubtitle').textContent = e.fabricName+' · '+e.units+(e.units===1?' prenda':' prendas')+' por capa · repetir '+e.repeats+' '+(e.repeats===1?'vez':'veces');
    $('cutWidth').textContent = fmt(e.width/10)+' cm';
    $('cutHeight').textContent = fmt(e.height/10)+' cm';
    $('cutSheet').replaceChildren(DoliopNestingResults.physicalSvg(e,scenario));
    if($('cutSpaceLegend'))$('cutSpaceLegend').hidden=scenario!==2;
    if($('cutRescueLegend'))$('cutRescueLegend').hidden=scenario!==3||!e.rescue;
    if($('cutReturnLegend'))$('cutReturnLegend').hidden=scenario===1 || e.cutHeight>=e.height;
    $('cutSelectionStats').replaceChildren();
    [['Área útil del lienzo',fmt(e.width/10)+' × '+fmt(e.height/10)+' cm'],['Producción principal',e.units+' × '+e.repeats+' = '+e.total+' u.'],['Rescate por capa',e.rescue+' prendas'],['P1 · Área en piezas',fmt(e.primaryArea,3)+' m²'],['P2 · Área recuperada',fmt(e.rescueArea,3)+' m²'],['Aprovechamiento neto',fmt(e.efficiency,1)+'%'],['Sobre el lienzo completo',fmt(e.fullEfficiency,1)+'%'],['Largo de corte útil',fmt(e.cutHeight/10)+' cm']].forEach(function(pair){
      var row=node('div','cut-spec');row.append(node('dt','',pair[0]),node('dd','',pair[1]));$('cutSelectionStats').append(row);
    });
    if(e.cutHeight<e.height){var returned=node('div','cut-spec');returned.append(node('dt','','Franja que vuelve al rollo'),node('dd','',fmt((e.height-e.cutHeight)/10)+' cm por capa'));$('cutSelectionStats').append(returned);}
    var note = scenario===1 ? 'P1 · Prenda principal en las posiciones del plan optimizado. Marca y corta usando la línea de corte prevista para el plan final.' : scenario===2 ? 'Solo se destaca la tela libre: los huecos entre las piezas y la franja devuelta al rollo. P1 conserva las mismas posiciones del plan final.' : (e.rescue ? 'P1 · contorno continuo. P2 · relleno verde y contorno discontinuo. '+e.rescue+' prendas de rescate por capa.'+(e.principalFixed?' Las tres vistas usan el mismo acomodo optimizado de P1.':' Este registro anterior puede incluir un nuevo acomodo de P1: utiliza siempre el plan final para marcar.') : 'Plan final de P1. Este lienzo no incluye prendas de rescate.');
    if(scenario===3 && e.cutHeight<e.height)note+=' La banda del final permanece sin cortar y vuelve al rollo.';
    $('cutDescription').textContent = e.template.advertencia || note;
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
      var text=node('span','cut-template-copy');text.append(node('small','',e.fabricName),node('strong','',e.title),node('span','',e.units+' u. · repetir '+e.repeats+(e.repeats===1?' vez':' veces')));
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
    showSizingWarnings(context.warnings);
    if (window.DoliopPlanStorage) window.DoliopPlanStorage.setModel(model);
    $('cutEmpty').hidden=true;$('cutResults').hidden=false;
    $('cutJobName').textContent = (context.product || 'Plan de corte')+(context.size?' · '+context.size:'');
    $('cutJobMeta').textContent = model.requested+' prendas solicitadas · '+model.entries.length+' plantillas distintas';
    $('cutKpiUnits').textContent = fmt(model.produced,0);
    $('cutKpiLayers').textContent = fmt(model.layers,0);
    $('cutKpiUse').textContent = fmt(model.efficiency,1)+'%';
    if($('cutUseExplanation'))$('cutUseExplanation').textContent=fmt(model.piecesArea,3)+' m² de piezas / '+fmt(model.netArea,3)+' m² cortados. Sobre el lienzo completo: '+fmt(model.fullEfficiency,1)+'%.';
    if($('cutUseComposition'))$('cutUseComposition').textContent='P1: '+fmt(model.primaryEfficiency,1)+'% · P2: '+fmt(model.rescueEfficiency,1)+'% del corte útil. Excluye la franja devuelta y los márgenes.';
    $('cutKpiRescue').textContent = fmt(model.rescueUnits,0);
    if($('cutRuleOutcome')) {
      var quota=result.cuota_rescate,sync=result.sincronizacion_mcm,notes=[];
      if(quota?.meta!=null)notes.push('Rescate: '+quota.completas+' de '+quota.meta+' prendas completas en todo el pedido.'+(quota.completas<quota.meta?' Faltan '+(quota.meta-quota.completas)+'; no se fabricaron extras.':''));
      if(quota?.materiales_sin_retazos?.length)notes.push('El rescate necesita retazos en '+quota.materiales_sin_retazos.join(' y ')+'. Asigna piezas principales a esas telas para disponer de ellos.');
      if(sync)notes.push('Capas completas sincronizadas: capacidades '+sync.capacidades.join(' / ')+', '+sync.unidades_sincronizadas+' prendas ('+sync.demasia_unidades+' adicionales).');
      $('cutRuleOutcome').textContent=notes.join(' ');$('cutRuleOutcome').hidden=!notes.length;
    }
    $('cutExtra').textContent = model.produced>model.requested ? '+'+(model.produced-model.requested)+' prendas por redondeo de capas' : 'Cantidad exacta del pedido';
    var fabrics=$('cutFabric');fabrics.replaceChildren();
    var seen=new Set();model.entries.forEach(function(e){if(seen.has(e.fabric))return;seen.add(e.fabric);var option=node('option','',e.fabricName);option.value=e.fabric;fabrics.append(option);});
    fabrics.onchange=function(){selected=model.entries.findIndex(function(e){return e.fabric===fabrics.value;});renderList();renderSelected();};
    renderList();
    var balances=$('cutBalances');balances.replaceChildren();
    (result.material_report||[]).forEach(function(r){
      var card=node('section','cut-balance');card.append(node('h3','',r.material_nombre));
      var total=r.total_cortado||{}, waste=r.residuos_merma||{}, returned=r.devuelto_al_rollo||{};
      [['Tela útil cortada',fmt(total.longitud_m)+' m'],['Merma',fmt(waste.area_m2,3)+' m²'],['Franja recuperable',fmt(returned.area_m2,3)+' m²'],['Costo neto estimado','$'+fmt(total.costo_usd)]].forEach(function(p){var row=node('div','cut-spec');row.append(node('span','',p[0]),node('strong','',p[1]));card.append(row);});
      if(r.estado_rollo && r.estado_rollo.advertencia)card.append(node('p','cut-notice',r.estado_rollo.advertencia));
      balances.append(card);
    });
    renderSelected();return model;
  }
  document.addEventListener('DOMContentLoaded',function(){
    if(!$('cutViewport'))return;
    $('cutScenarioTabs').querySelectorAll('button').forEach(function(b){b.onclick=function(){if(!model)return;scenario=Number(b.dataset.scenario);renderSelected();};});
    $('cutZoomIn').onclick=function(){if(!model)return;zoom=Math.min(4,zoom+.25);fit();};
    $('cutZoomOut').onclick=function(){if(!model)return;zoom=Math.max(.5,zoom-.25);fit();};
    $('cutFit').onclick=function(){zoom=1;fit();};
    $('cutDownload').onclick=function(){if(!model)return;var e=model.entries[selected];download(new XMLSerializer().serializeToString(DoliopNestingResults.physicalSvg(e,scenario)),'image/svg+xml','DoliOp_'+e.fabric+'_'+e.template.template_id+'_vista'+scenario+'.svg');};
    $('cutDownloadPlan').onclick=function(){if(model)download(JSON.stringify(DoliopNestingResults.snapshot(model),null,2),'application/json','DoliOp_plan_completo.json');};
    new ResizeObserver(fit).observe($('cutViewport'));
  });
  function renderOrderStrip() {
    if(!model)return false;
    var requests=model.context.persistence?.requests||[],p1=requests.find(r=>r.priority===1),p2=requests.find(r=>r.priority===2);
    var values={bottomStripProdNombre:model.context.product||'Plan de corte',bottomStripProdSub:'Resultado del motor',
      bottomStripTalla:model.context.size||'No registrada',bottomStripCantidad:fmt(model.requested,0)+' u.',
      bottomStripMoldesCount:p1?.molds? p1.molds.length+' moldes':'No registrado',
      bottomStripP2Nombre:p2?.name||'Desactivado',bottomStripP2Modo:p2?(p2.quantity>0?fmt(p2.quantity,0)+' u.':'Máx Auto'):'Desactivado',bottomStripMetraje:'No registrado'};
    try{values.bottomStripMetraje=fmt(DoliopPlanStorage.requirements(model).reduce((n,r)=>n+r.meters,0))+' m';}catch{}
    Object.entries(values).forEach(([id,value])=>{if($(id))$(id).textContent=value;});
    if($('bottomStripThumb'))$('bottomStripThumb').replaceChildren(DoliopNestingResults.physicalSvg(model.entries[0],1));
    return true;
  }
  window.DoliopNestingView={render:render,showSizingWarnings:showSizingWarnings,renderOrderStrip:renderOrderStrip};
})();
