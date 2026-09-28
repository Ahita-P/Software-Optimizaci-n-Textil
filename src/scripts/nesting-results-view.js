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
    $('cutSelectionStats').replaceChildren();
    [['Área útil del lienzo',fmt(e.width/10)+' × '+fmt(e.height/10)+' cm'],['Producción principal',e.units+' × '+e.repeats+' = '+e.total+' u.'],['Rescate por capa',e.rescue+' prendas'],['Aprovechamiento neto',fmt(e.efficiency,1)+'%'],['Largo de corte útil',fmt(e.cutHeight/10)+' cm']].forEach(function(pair){
      var row=node('div','cut-spec');row.append(node('dt','',pair[0]),node('dd','',pair[1]));$('cutSelectionStats').append(row);
    });
    var note = scenario===1 ? 'Distribución de la prenda principal antes del rescate.' : scenario===2 ? 'El fondo cálido señala espacio libre. La línea discontinua marca la franja recuperable, cuando alcanza el 30%.' : (e.rescue ? 'Plan final con '+e.rescue+' prendas de rescate por capa. El motor puede recolocar la prenda principal para aprovechar mejor el espacio.' : 'Plan final de la prenda principal. Este lienzo no incluye prendas de rescate.');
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
    $('cutKpiRescue').textContent = fmt(model.rescueUnits,0);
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
  window.DoliopNestingView={render:render,showSizingWarnings:showSizingWarnings};
})();
