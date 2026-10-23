/* A live order review: quantities, destinations, stock and computed consumption. */
(function(root){
  'use strict';
  const $=id=>document.getElementById(id),fmt=n=>root.DoliopNestingPresentation.number(n);
  const node=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
  const viewedResult=()=>root._faseActual===5?root.DoliopNestingView?.orderSummary():null;
  function draft(){
    const saved=viewedResult();
    if(saved?.analysisOnly)return [];
    if(saved?.requests.length)return saved.requests.map(p=>({...p,quantity:p.priority===2&&p.quantity===0?null:p.quantity,
      molds:p.molds.map(m=>({...m,qty_per_unit:m.quantity}))}));
    const all=root.NestingTextil?.gestorProductos.obtenerTodosLosProductos()||{};
    return [['_productoActivoKey',1],['_productoRellenoKey',2]].map(([key,priority])=>{
      const id=root[key],product=all[id];if(!product)return null;
      const size=root.NestingTextil.gestorProductos.obtenerTallaActiva(id),molds=root.NestingTextil.gestorProductos.obtenerMoldesPorTalla(id,size)||[];
      return {priority,name:product.nombre,size,molds,quantity:priority===1?Number($('inputCantidad').value):(root._modoMaxRelleno?null:root._cantFijaRelleno)};
    }).filter(Boolean);
  }
  function inventory(){
    const saved=viewedResult();
    if(saved?.canvases)return saved.fabrics.map(key=>{
      const canvas=saved.canvases[key],material=saved.materials[key],fabric=root._telasDisponibles.find(f=>f.id===canvas.telaId)||{nombre:material?.name};
      return {key,canvas,fabric,roll:root.DoliopNestingInventory.rollFor(fabric,canvas)};
    });
    const molds=draft().find(p=>p.priority===1)?.molds||[];
    const {keys}=root.DoliopCanvases.assigned(root._lienzosFase3,molds,root._moldesSecundariosIds);
    return keys.map(key=>{const canvas=root._lienzosFase3[key],fabric=root._telasDisponibles.find(f=>f.id===canvas.telaId);
      return {key,canvas,fabric,roll:root.DoliopNestingInventory.rollFor(fabric,canvas)};});
  }
  function update(){
    if(!$('bottomStripMetraje')||!root._lienzosFase3)return;
    const result=root.DoliopNestingView?.orderSummary(),job=root.DoliopJobs?.state,items=inventory(),products=draft(),rescue=products.find(p=>p.priority===2);
    $('bottomStripProdSub').textContent=result?.analysisOnly?'SVG importado · análisis de áreas':rescue?'P2 · '+rescue.name:'P1 · Producción principal';
    const label=$('bottomStripFabricLabel'),value=$('bottomStripMetraje');
    if(job&&['running','saving'].includes(job.state)){value.textContent='Calculando';label.textContent='Ver progreso';value.title=job.stage;}
    else if(result){value.textContent=fmt(result.meters)+' m';label.textContent='Revisar plan de corte';value.title=result.templates+' plantillas · '+result.layers+' capas';}
    else {const rolls=[...new Map(items.filter(i=>i.roll).map(i=>[i.roll.id,i.roll])).values()];
      value.textContent=rolls.length?fmt(rolls.reduce((n,r)=>n+Number(r.longDisponible),0))+' m disp.':'Elegir tela';
      label.textContent=rolls.length?rolls.length+(rolls.length===1?' rollo · revisar pedido':' rollos · revisar pedido'):'Revisar materiales';value.title='Existencias de los rollos elegidos; el consumo se obtiene al optimizar.';
    }
    for(const id of ['orderEditProduct','orderEditSize','orderEditQuantity','orderEditMolds'])$(id).disabled=!products.length;
    if($('nestingOrderDialog').open)render();
  }
  function render(){
    const body=$('nestingOrderBody');body.replaceChildren();
    const analysis=viewedResult();
    if(analysis?.analysisOnly){body.append(node('h3',analysis.product),node('p','Análisis del SVG original · '+analysis.layers+' capas · '+fmt(analysis.meters)+' m de lienzo evaluado.'),node('p','Este resultado mide áreas y espacio libre. No declara producción de prendas ni descuenta inventario.'));return;}
    const products=draft(),table=node('table'),head=node('thead'),hrow=node('tr');
    for(const title of ['Prenda','Talla','Cantidad','Piezas por prenda'])hrow.append(node('th',title));head.append(hrow);table.append(head);
    const tbody=node('tbody');for(const p of products){const row=node('tr');row.append(node('th','P'+p.priority+' · '+p.name),node('td',p.size),node('td',p.quantity==null?'Máximo en retazos':fmt(p.quantity)+' prendas'),node('td',fmt(p.molds.reduce((n,m)=>n+(m.qty_per_unit||1),0))));tbody.append(row);}table.append(tbody);
    if(products.length)body.append(table);else body.append(node('p','Elige una prenda para preparar tu pedido.'));
    const materials=node('div');materials.className='order-review-materials';
    for(const i of inventory()){
      const section=node('section');section.append(node('h3',(i.key==='principal'?'Tela 1':'Tela 2')+' · '+(i.fabric?.nombre||'Sin seleccionar')),
        node('p',fmt(root.DoliopCanvases.geometry(i.canvas).ancho)+' × '+fmt(root.DoliopCanvases.geometry(i.canvas).largo)+' cm útiles · tamaño total '+fmt(root.DoliopCanvases.gross(i.canvas).ancho)+' × '+fmt(root.DoliopCanvases.gross(i.canvas).largo)+' cm'),
        node('p',root.DoliopNestingInventory.rollText(i.fabric,i.canvas)));
      for(const warning of root.DoliopNestingInventory.warnings(i.fabric,i.canvas)){const notice=node('p',warning);notice.className='order-review-warning';section.append(notice);}materials.append(section);
    }body.append(materials);
    const result=root.DoliopNestingView?.orderSummary();
    if(result){const outcome=node('section');outcome.className='order-review-outcome';outcome.append(node('h3','Consumo del plan calculado'),node('p',fmt(result.meters)+' m en '+result.layers+' capas · '+result.templates+' plantillas distintas. Incluye los márgenes de cada capa.'));
      const b=node('button','Ver resultado');b.type='button';b.onclick=()=>go(5);outcome.append(b);body.append(outcome);}
    else body.append(node('p','El consumo se calcula al optimizar. Las existencias mostradas no se descuentan hasta confirmar el corte.'));
  }
  function go(phase,focus){$('nestingOrderDialog').close();root.irAFase(phase);if(focus)$(focus)?.focus();}
  function open(){const job=root.DoliopJobs?.state;if(job&&['running','saving'].includes(job.state)){root.DoliopJobs.open();return;}
    render();$('nestingOrderDialog').showModal();}
  root.DoliopOrderBar={update,open,go};
  root.addEventListener('doliop:job-state',update);root.addEventListener('doliop:canvas-inventory-refreshed',update);
  root.addEventListener('DOMContentLoaded',()=>{$('orderReviewClose').onclick=()=>$('nestingOrderDialog').close();});
})(window);
