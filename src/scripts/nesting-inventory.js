/* Transient inventory projection. Material and roll identities always come from SQLite. */
(function(root){
  'use strict';
  const canvases=typeof module!=='undefined'&&module.exports?require('./nesting-canvases.js'):root.DoliopCanvases;
  const fmt=value=>Number(value).toLocaleString('es-PE',{maximumFractionDigits:2});
  function fabrics(materials,rolls){
    return materials.map(m=>{
      const available=rolls.filter(r=>String(r.material_id)===String(m.id)&&Number(r.longDisponible)>0&&r.estado!=='agotado'&&Number(r.anchoRollo)>0);
      return {id:String(m.id),sql_id:m.idMaterial,material_id:String(m.id),nombre:m.nombre,categoria:String(m.tipo||'').toLowerCase(),
        gramaje_g:Number(m.gramaje),costo_m2:Number(m.costo_m2),claseSwatch:'swatch-custom',colorPredeterminado:m.color,
        colores:[m.color],color_textil:m.color_textil,acabado:m.acabado,estampado:m.estampado,descripcion:m.tipo?'Tejido '+m.tipo+' del inventario.':'Material registrado.',rolls:available,
        available_m:available.reduce((sum,r)=>sum+Number(r.longDisponible),0)};
    });
  }
  function rollFor(fabric,canvas){return fabric?.rolls?.find(r=>String(r.id)===String(canvas.rollId))||null;}
  function resolve(fabric,canvas){
    if(!fabric)return null;
    const roll=rollFor(fabric,canvas),width=roll?Number(roll.anchoRollo):null;
    return {...fabric,roll,ancho_cm:width,ancho_m:width==null?null:width/100,largo_cm:roll?Number(roll.longDisponible)*100:0,
      precio_m:width==null?null:fabric.costo_m2*width/100};
  }
  function reconcile(state,list){
    for(const key of ['principal','secundaria']){
      const canvas=state[key],before=canvas.telaId;
      let fabric=list.find(f=>f.id===canvas.telaId);
      if(!fabric){fabric=list.find(f=>f.rolls.length)||list[0];canvas.telaId=fabric?.id||'';}
      if(!rollFor(fabric,canvas))canvas.rollId=fabric?.rolls[0]?.id||'';
      // Only initialize a new material; edited dimensions belong to the user's draft.
      if(before!==canvas.telaId){const roll=rollFor(fabric,canvas);if(roll)canvas.ancho=Number(roll.anchoRollo);}
    }
  }
  function warnings(fabric,canvas){
    const roll=rollFor(fabric,canvas);
    if(!roll)return ['No hay un rollo con tela disponible para este material. Puedes calcular un acomodo; registra un rollo antes de confirmar el corte.'];
    const physical=canvases.gross(canvas),messages=[];
    if(physical.ancho>Number(roll.anchoRollo)+.0001)messages.push('El lienzo mide '+fmt(physical.ancho)+' cm de ancho total; este rollo tiene '+fmt(roll.anchoRollo)+' cm. Ajusta el ancho del lienzo o elige otro rollo antes de cortar.');
    if(physical.largo/100>Number(roll.longDisponible)+.000001)messages.push('Una capa con márgenes requiere '+fmt(physical.largo/100)+' m; quedan '+fmt(roll.longDisponible)+' m en el rollo.');
    return messages;
  }
  function rollText(fabric,canvas){const r=rollFor(fabric,canvas);return r?(r.lote||'Rollo #'+r.id)+' · '+fmt(r.anchoRollo)+' cm · '+fmt(r.longDisponible)+' m disponibles':'Sin rollo disponible';}
  function choices(list){
    return list.flatMap(fabric=>fabric.rolls.length?fabric.rolls.map(roll=>({fabric,roll,value:String(roll.id),
      label:fabric.nombre+' · '+(roll.lote||'Rollo #'+roll.id)+' · '+fmt(roll.anchoRollo)+' cm · '+fmt(roll.longDisponible)+' m'})):
      [{fabric,roll:null,value:'material:'+fabric.id,label:fabric.nombre+' · Sin rollo disponible'}]);
  }
  function selection(list,value){return choices(list).find(item=>item.value===String(value))||null;}
  function render(canvas,fabric,list=root._telasDisponibles||[]){
    if(!root.document)return;
    const $=id=>root.document.getElementById(id),select=$('selRolloLienzo');
    if(!select)return;
    select.replaceChildren();
    for(const item of choices(list)){const option=root.document.createElement('option');option.value=item.value;option.textContent=item.label;select.append(option);}
    if(!select.options.length){const option=root.document.createElement('option');option.value='';option.textContent='Registra una tela en Rollos';select.append(option);}
    select.value=rollFor(fabric,canvas)?String(canvas.rollId):'material:'+canvas.telaId;select.disabled=!list.length;
    select.title=select.selectedOptions[0]?.textContent||'';
    const r=rollFor(fabric,canvas);
    const look=r?[r.color_textil_efectivo,r.acabado_efectivo==='liso'?'Lisa':r.acabado_efectivo==='estampado'?'Estampado: '+(r.estampado_efectivo||'sin referencia'):''].filter(Boolean).join(' · '):'';
    $('canvasRollStock').textContent=r?fmt(r.longDisponible)+' m disponibles de '+fmt(r.longRollo)+' m · '+(r.estado==='en_uso'?'En uso':'Disponible')+(look?' · '+look:''):'Registra un rollo de este material en Rollos.';
    const messages=fabric?warnings(fabric,canvas):['Selecciona un material del inventario.'];
    $('canvasStockWarning').textContent=messages.join(' ');$('canvasStockWarning').hidden=!messages.length;
    $('btnUseRollWidth').disabled=!r;
  }
  const api={fabrics,rollFor,resolve,reconcile,warnings,rollText,choices,selection,render};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.DoliopNestingInventory=api;
})(typeof window!=='undefined'?window:globalThis);
