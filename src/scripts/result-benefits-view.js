(function(root) {
  'use strict';
  const help=(title,key,extra)=>root.DoliopResultHelp.info(title,key,extra);
  const number=(v,d=2)=>v===null||v===undefined||!Number.isFinite(v)?'No registrado':(Math.abs(v)<1e-10?0:v).toLocaleString('es-PE',{maximumFractionDigits:d});
  const measure=(v,unit,d=3)=>v===null||v===undefined?'No registrado':number(v,d)+' '+unit;
  const weight=v=>v===null||v===undefined?'Peso no registrado':measure(v,'kg');
  const money=v=>root.DoliopCurrency.format(v);
  function node(tag,cls,text) {const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function label(text,key,tag='span',extra) {const n=node(tag,'benefit-label',text);n.append(help(text,key,extra));return n;}
  function stat(title,text,key,cls='') {
    const n=node('div','benefit-stat '+cls);n.append(label(title,key),node('strong','benefit-number',text));return n;
  }
  function pair(title,text,key) {const row=node('div','benefit-pair');row.append(label(title,key,'dt'),node('dd','',text));return row;}
  function bar(title,values,total) {
    const figure=node('figure','benefit-bar-row'),caption=node('figcaption');
    caption.append(node('span','',title),node('strong','',measure((values[0]+values[1])/total*100,'%',2)+' en piezas'));figure.append(caption);
    const drawing=node('div','benefit-bar');drawing.setAttribute('role','img');
    drawing.setAttribute('aria-label',title+': principal '+measure(values[0],'m²')+', rescate '+measure(values[1],'m²')+', merma '+measure(values[2],'m²')+'.');
    values.forEach((v,i)=>{if(v<=0)return;const segment=node('span',['benefit-primary','benefit-rescue','benefit-waste'][i]);segment.style.width=(v/total*100)+'%';drawing.append(segment);});
    figure.append(drawing);return figure;
  }
  function legend(rescue=true) {
    const list=node('ul','benefit-legend');
    [['Principal','benefit-primary'],...(rescue?[['Rescate','benefit-rescue']]:[]),['Merma','benefit-waste']].forEach(([text,cls])=>{const item=node('li','',text),swatch=node('i',cls);swatch.setAttribute('aria-hidden','true');item.prepend(swatch);list.append(item);});return list;
  }
  function comparison(data) {
    const box=node('section','benefit-comparison'),heading=node('header','benefit-section-heading');
    const compare=data.comparable&&data.hasRescue;
    heading.append(label(compare?'Sin rescate frente a con rescate':'Destino de la tela cortada',compare?'comparison':data.hasRescue?'legacy':'efficiency','h3'));
    box.append(heading);
    if(!data.valid){box.append(node('p','benefit-empty-note','Este registro no conserva las áreas necesarias para representar la distribución.'));return box;}
    const layout=node('div','benefit-comparison-layout'),chart=node('div','benefit-chart');
    if(compare)chart.append(bar('Sin rescate',[data.primary.area,0,data.before.area],data.total.area));
    chart.append(bar(data.hasRescue?'Con rescate':data.imported?'Piezas del plano':'Prendas principales y merma',[data.primary.area,data.rescue.area,data.waste.area],data.total.area),legend(data.rescue.area>0));layout.append(chart);
    if(compare){
      const wrap=node('div','benefit-table-wrap'),table=node('table','benefit-comparison-table'),head=node('thead'),tr=node('tr');
      for(const title of ['Indicador','Sin rescate','Con rescate']){const th=node('th','',title);th.scope='col';tr.append(th);}head.append(tr);table.append(head);
      const body=node('tbody');
      [['En piezas',measure(data.primaryEfficiency,'%',2),measure(data.efficiency,'%',2),'efficiency'],
        ['Merma',measure(data.before.area,'m²'),measure(data.waste.area,'m²'),'waste'],
        ['Peso de merma',measure(data.before.kg,'kg'),measure(data.waste.kg,'kg'),'weight'],
        ['Valor en merma',money(data.before.cost),money(data.waste.cost),'waste']].forEach(([title,a,b,key])=>{
          const row=node('tr'),th=node('th');th.scope='row';th.append(label(title,key));row.append(th,node('td','',a),node('td','',b));body.append(row);
        });table.append(body);wrap.append(table);layout.append(wrap);
    }else{
      const values=node('dl','benefit-distribution-values');
      values.append(pair('Tela en piezas',measure(data.primary.area+data.rescue.area,'m²'),'area'),pair('Merma del corte',measure(data.waste.area,'m²'),'waste'));
      if(data.returned.area>0)values.append(pair('Franja sin cortar',measure(data.returned.area,'m²'),'returned'));
      layout.append(values);
    }
    box.append(layout);return box;
  }
  function renderSummary(target,data) {
    root.DoliopResultHelp.close();target.replaceChildren();target.classList.add('result-presentation');
    target.dataset.resultMode=data.imported?'imported':data.rescueOutcome;
    const head=node('header','benefit-heading'),identity=node('div');
    identity.append(node('p','benefit-eyebrow','RESULTADO DE TODO EL PEDIDO'),node('h3','',data.hasRescue?'Lo que aporta el rescate':'Tu balance de corte'));
    head.append(identity,node('span','benefit-scope',data.templateCount+(data.templateCount===1?' plano':' planos')+' · '+data.fabricCount+(data.fabricCount===1?' tela':' telas')));target.append(head);
    const cards=node('div','benefit-cards');
    if(data.imported){
      identity.querySelector('p').textContent=data.analysisOnly?'ANÁLISIS DEL LIENZO':'RESULTADO DEL PEDIDO';
      cards.append(stat('Tela en piezas',measure(data.primary.area,'m²'),'area'),stat('Espacio sin aprovechar',measure(data.waste.area,'m²'),'waste'),stat('Aprovechamiento',measure(data.efficiency,'%',2),'efficiency'));
      target.append(cards,comparison(data));return;
    }
    if(!data.hasRescue){
      target.dataset.resultMode=data.rescueOutcome;
      const status=node('div','benefit-outcome-note');status.setAttribute('role','status');
      status.append(label(data.rescueOutcome==='empty'?'Este plan no incluye prendas de rescate completas':data.rescueOutcome==='disabled'?'Solo acomodo principal':'Balance del corte registrado',data.rescueOutcome==='empty'?'rescueEmpty':'primary'));
      const use=stat('Aprovechamiento del corte',measure(data.efficiency,'%',2),'efficiency');use.dataset.metric='efficiency';
      if(data.primary.area!==null)use.append(node('span','benefit-subline',measure(data.primary.area,'m²')+' en prendas principales'));
      const cut=stat('Tela útil cortada',measure(data.total.area,'m²'),'area');cut.dataset.metric='cut-area';
      if(data.total.kg!==null){const mass=node('div','benefit-secondary');mass.append(node('strong','',measure(data.total.kg,'kg')),help('Peso del área útil cortada','weight'));cut.append(mass);}
      const meters=stat('Metraje a preparar',measure(data.grossMeters,'m'),'gross');meters.dataset.metric='gross-meters';
      meters.append(node('span','benefit-subline','Incluye todas las capas y sus márgenes'));
      cards.classList.add('benefit-cards-balance');
      if(data.efficiency!==null)cards.append(use);if(data.total.area!==null)cards.append(cut);if(data.grossMeters!==null)cards.append(meters);
      target.append(status);if(cards.childElementCount)target.append(cards);target.append(comparison(data));return;
    }
    target.dataset.resultMode='included';
    const units=stat('Prendas de rescate',data.rescueEnabled?number(data.rescueUnits,0):'Desactivado','rescueUnits');
    units.dataset.metric='rescue-units';units.append(node('span','benefit-subline',data.rescueEnabled?data.rescueName:'Solo prendas principales'));
    const recovered=stat('Tela recuperada',data.rescueEnabled?measure(data.rescue.area,'m²'):'—','recovered','benefit-stat-recovery');
    recovered.dataset.metric='rescue-area';
    if(data.rescueEnabled){const mass=node('div','benefit-secondary');mass.append(node('strong','',weight(data.rescue.kg)),help('Peso recuperado','weight'));recovered.append(mass);
      const valuation=node('dl','benefit-valuation');valuation.append(pair('Valor recuperado',money(data.rescue.cost),'recoveredValue'));recovered.append(valuation);}
    const gain=stat(data.comparable?'Mejora del aprovechamiento':'Aprovechamiento del corte',data.comparable?'+'+number(data.gain,2)+' %':measure(data.efficiency,'%',2),data.comparable?'gain':'efficiency');
    gain.dataset.metric='gain';
    if(data.rescueEnabled&&data.comparable){gain.append(label('Merma evitada','avoided'),node('span','benefit-subline',measure(data.avoided.area,'m²')+' · '+weight(data.avoided.kg)));}
    else gain.append(label('Tela convertida en piezas','legacy'));
    cards.append(units,recovered,gain);target.append(cards,comparison(data));
  }
  function inventoryBadge(confirmed) {
    const badge=node('span','benefit-badge');badge.dataset.inventoryState='';
    badge.textContent=confirmed===true?'Corte confirmado':confirmed===false?'Pendiente de confirmar':'Consumo previsto';return badge;
  }
  function renderMaterials(target,data) {
    target.replaceChildren();target.classList.add('result-presentation','benefit-materials');
    for(const m of data.materials){
      const card=node('section','benefit-material'),head=node('header','benefit-material-heading'),identity=node('div');
      identity.append(node('span','benefit-eyebrow',m.fabric==='principal'?'TELA PRINCIPAL':m.fabric==='secundaria'?'TELA SECUNDARIA':m.fabric),node('h3','',m.name));
      const valuation=node('div','benefit-material-value');valuation.append(label('Valor de tela cortada','cutValue'),node('strong','',money(m.total.cost)));head.append(identity,valuation);card.append(head);
      const wrap=node('div','benefit-table-wrap'),table=node('table','benefit-material-table');
      const caption=node('caption','','Todos los planos de esta tela · incluye todas las capas');table.append(caption);
      const thead=node('thead'),tr=node('tr');
      [['Destino',null],['Área (m²)','area'],['Peso (kg)','weight'],['Valor (S/)','materialValue']].forEach(([text,key])=>{const th=node('th');th.scope='col';th.append(key?label(text,key,'span',key==='weight'&&m.density>0?'Densidad aplicada a esta tela: '+measure(m.density,'kg/m²')+'.':''):document.createTextNode(text));tr.append(th);});thead.append(tr);table.append(thead);
      const body=node('tbody');
      [['Principal',m.primary,'materialPrimary'],...(data.hasRescue&&m.rescue.area>0?[['Rescate',m.rescue,'recovered']]:[]),['Merma',m.waste,'waste'],['Total útil cortado',m.total,'cutValue']].forEach(([text,amount,key])=>{
        const row=node('tr'),th=node('th');th.scope='row';th.append(label(text,key));row.append(th,node('td','',number(amount.area,3)),node('td','',number(amount.kg,3)),node('td','',amount.cost===null?'No registrado':number(amount.cost)));body.append(row);
      });table.append(body);wrap.append(table);
      const layout=node('div','benefit-material-body'),meta=node('div','benefit-material-meta');layout.append(wrap,meta);card.append(layout);
      const retained=node('dl','benefit-retained');retained.append(pair('Franja conservada en el rollo',measure(m.returned.area,'m²')+' · '+weight(m.returned.kg),'returned'));
      const physical=node('dl','benefit-physical');physical.append(pair('Metraje con márgenes',measure(m.grossMeters,'m'),'gross'),pair('Precio registrado',m.price===null?'No registrado':money(m.price)+' / m²','price'));meta.append(retained,physical);
      if(m.sharedLength>0)physical.append(pair('Borde de corte compartido',measure(m.sharedLength,'m'),'shared'));
      const foot=node('div','benefit-material-footer');foot.append(inventoryBadge(data.confirmed),help('Descuento de inventario','inventory'));meta.append(foot);
      if(m.warning&&!data.analysisOnly){const notice=node('details','benefit-stock-note');notice.append(node('summary','','Aviso del rollo'),node('p','',m.warning));card.append(notice);}
      if(data.analysisOnly)foot.querySelector('[data-inventory-state]').textContent='Análisis del lienzo';
      target.append(card);
    }
  }
  function renderSelection(target,entry,frame,material) {
    target.replaceChildren();target.classList.add('result-presentation','benefit-plane');
    target.append(label('Este plano · una capa','plane','h4'));
    const stats=node('dl','benefit-plane-values');
    stats.append(pair(entry.analysisOnly?'En piezas':'Principal',measure(entry.primaryArea,'m²'),'plane'),pair('Aprovechamiento',measure(entry.efficiency,'%',2),'efficiency'));
    if(entry.rescueArea>0)stats.append(pair('Rescate',measure(entry.rescueArea,'m²'),'plane'));
    const density=material?.density;
    if(density>0)stats.append(pair('Peso en piezas',measure((entry.primaryArea+entry.rescueArea)*density,'kg'),'weight'));
    target.append(stats);
    const production=node('dl','benefit-plane-production');
    if(entry.analysisOnly)production.append(pair('Capas evaluadas',entry.repeats+' capas','layers'));
    else production.append(pair(entry.template.origen==='svg_importado'?'Capacidad declarada':'Producción P1',entry.units+' u. × '+entry.repeats+' capas = '+entry.total+' u.','primary'));
    if(entry.rescue)production.append(pair('Rescate por capa',entry.rescue+' u.','plane'));target.append(production);
    const details=node('details','benefit-plane-dimensions');details.append(node('summary','','Medidas del plano'));
    const dimensions=node('dl','benefit-plane-values');dimensions.append(pair('Área útil',measure(entry.width/10,'cm')+' × '+measure(entry.height/10,'cm'),'dimensions'),pair('Largo útil de corte',measure(entry.cutHeight/10,'cm'),'dimensions'));
    dimensions.append(pair('Uso del lienzo completo',measure(entry.fullEfficiency,'%',2),'fullEfficiency'));
    if(entry.cutHeight<entry.height)dimensions.append(pair('Franja sin cortar',measure((entry.height-entry.cutHeight)/10,'cm'),'returned'));
    if(['gross','useful'].includes(entry.margins?.measurement))dimensions.append(pair('Corte con márgenes',measure(frame.width/10,'cm')+' × '+measure(frame.cut/10,'cm'),'dimensions'));
    details.append(dimensions);target.append(details);
  }
  function setInventoryState(target,confirmed) {target?.querySelectorAll('[data-inventory-state]').forEach(n=>n.textContent=confirmed===true?'Corte confirmado':confirmed===false?'Pendiente de confirmar':'Consumo previsto');}
  root.DoliopBenefitsUI={renderSummary,renderMaterials,renderSelection,setInventoryState,label,number,measure};
})(typeof globalThis!=='undefined'?globalThis:this);
