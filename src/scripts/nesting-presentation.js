/* Display formatting never changes stored dimensions or the geometry passed to the engine. */
(function(root){
  'use strict';
  const number=(value,digits=2)=>Number.isFinite(Number(value))?Number(value).toLocaleString('es-PE',{maximumFractionDigits:digits}):'—';
  const dimensions=m=>number(m.ancho_cm)+' × '+number(m.alto_cm)+' cm';
  const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
  function svg(m,cls){
    const ns='http://www.w3.org/2000/svg',el=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    el.setAttribute('viewBox',m.svgViewBox||root.calcViewBoxFromPath(m.svgPath));el.setAttribute('preserveAspectRatio','xMidYMid meet');
    el.setAttribute('data-garment-preview',m.previewFlipY?'raw':'source');if(cls)el.setAttribute('class',cls);
    path.setAttribute('d',m.svgPath||'');path.setAttribute('fill-rule','evenodd');path.setAttribute('fill','var(--studio-accent-soft)');path.setAttribute('stroke','var(--sidebar-accent)');
    path.setAttribute('vector-effect','non-scaling-stroke');path.setAttribute('stroke-width','1.2');el.append(path);return el;
  }
  function sizes(container,key,onChange){
    const select=node('select','nesting-size-select');select.id=container.id+'Select';select.setAttribute('aria-label','Talla de la prenda');
    const active=root.NestingTextil.gestorProductos.obtenerTallaActiva(key),list=root.NestingTextil.gestorProductos.obtenerTallasDeProducto(key)||[];
    for(const size of list){const option=node('option','',size);option.value=size;select.append(option);}select.value=active;
    select.disabled=!list.length;select.onchange=()=>{root.NestingTextil.gestorProductos.establecerTallaActiva(key,select.value);onChange(select.value);};
    const focused=document.activeElement?.id===select.id;container.replaceChildren(select);if(focused)select.focus();
  }
  function preview(container,m,index,total){
    const figure=node('figure','detail-mold-preview'),caption=node('figcaption','detail-mold-caption');
    const name=node('strong','',m.nombre||'Molde');name.title=m.nombre||'Molde';
    const detail=node('span','',number(index+1,0)+' de '+number(total,0)+' · '+dimensions(m));
    detail.title=String(m.ancho_cm)+' × '+String(m.alto_cm)+' cm (medidas completas)';
    caption.append(name,detail);figure.append(svg(m,'detail-mold-svg'),caption);container.replaceChildren(figure);
  }
  function moldCard(m,options){
    const card=node('article','molde-modern-card'+(options.secondary?' is-secondary':''));
    const head=node('header','molde-card-top-bar'),name=node('h3','molde-card-name',m.nombre||'Molde');name.title=m.nombre||'Molde';
    head.append(node('span','molde-index-badge',String(options.index+1).padStart(2,'0')),name);
    const inspect=()=>root.abrirEditorMoldeUI(options.product,options.size,m.id);
    const body=node('div','molde-card-body'),stage=node('button','molde-stage-wrapper');stage.type='button';stage.onclick=inspect;
    stage.setAttribute('aria-label','Inspeccionar '+(m.nombre||'molde'));stage.append(svg(m,'molde-svg-element'));
    const stats=node('dl','molde-dimensions');
    for(const [label,value,exact] of [['Ancho',number(m.ancho_cm)+' cm',m.ancho_cm],['Largo',number(m.alto_cm)+' cm',m.alto_cm],
      ['Envolvente',number(m.ancho_cm*m.alto_cm)+' cm²',m.ancho_cm*m.alto_cm],['Giros del molde',(m.rotaciones_permitidas||[]).map(a=>number(a,0)+'°').join(' · ')||'Según reglas']]){
      const row=node('div'),dd=node('dd','',value);if(exact!=null)dd.title=String(exact)+' (valor completo)';row.append(node('dt','',label),dd);stats.append(row);
    }
    body.append(stage,stats);
    const assignment=node('div','molde-assignment-row');assignment.append(node('span','','Tela de destino'));
    const switcher=node('div','molde-fabric-switcher-compact');switcher.setAttribute('role','group');switcher.setAttribute('aria-label','Tela para '+(m.nombre||'molde'));
    for(const [label,key,selected] of [['Tela 1','principal',!options.secondary],['Tela 2','secundaria',options.secondary]]){
      const b=node('button','fabric-switch-btn'+(selected?(key==='principal'?' active-t1':' active-t2'):''),label);b.type='button';b.setAttribute('aria-pressed',String(selected));
      b.onclick=()=>root.asignarMoldeATelaUI(m.id,key);switcher.append(b);
    }
    assignment.append(switcher);
    const footer=node('footer','molde-card-footer-bar'),qty=node('div','molde-qty-stepper-box');qty.append(node('span','qty-stepper-label','Piezas / prenda'));
    const controls=node('div','qty-stepper-controls');
    for(const delta of [-1,1]){const b=node('button','btn-step-qty',delta<0?'−':'+');b.type='button';b.setAttribute('aria-label',(delta<0?'Reducir':'Aumentar')+' piezas de '+m.nombre);b.onclick=()=>root.modificarQtyMoldeUI(options.product,options.size,m.id,delta);if(delta>0)controls.append(node('span','qty-step-value',number(m.qty_per_unit||1,0)));controls.append(b);}
    qty.append(controls);const total=node('span','molde-total-units-calc',options.quantity==null?'Según retazos':number((m.qty_per_unit||1)*options.quantity,0)+' piezas en el pedido');
    const edit=node('button','btn-edit-molde-trigger','Inspeccionar medidas ↗');edit.type='button';edit.onclick=inspect;
    footer.append(qty,total,edit);card.append(head,body,assignment,footer);return card;
  }
  const api={number,dimensions,sizes,preview,moldCard};
  if(typeof module!=='undefined'&&module.exports)module.exports={number,dimensions};else root.DoliopNestingPresentation=api;
})(typeof window!=='undefined'?window:globalThis);
