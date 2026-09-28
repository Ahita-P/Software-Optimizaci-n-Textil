/* Physical cut orders: useful SVG dimensions and gross roll consumption stay distinct. */
(function(root) {
  'use strict';
  function requirements(model) {
    const c=model.context.persistence;
    if(!c)throw new Error('Genera un nuevo plan para vincularlo al inventario.');
    return [...new Set(model.entries.map(e=>e.fabric))].map(fabric=>{
      const canvas=c.canvases[fabric], entries=model.entries.filter(e=>e.fabric===fabric);
      const margin=canvas.largo-entries[0].height/10;
      return {fabric,material:c.materials[fabric],width_cm:canvas.ancho,margin_cm:margin,
        meters:entries.reduce((n,e)=>n+(e.cutHeight/10+margin)*e.repeats/100,0)};
    });
  }
  function payload(model,bindings,snapshot) {
    const c=model.context.persistence,needs=requirements(model),used=new Map();
    if(needs.some(n=>!bindings.some(b=>b.fabric===n.fabric)))throw new Error('Selecciona un rollo para cada tela.');
    needs.forEach(n=>{
      const r=bindings.find(b=>b.fabric===n.fabric).roll;
      if(r.width_cm+.0001<n.width_cm)throw new Error('El rollo no cubre el ancho del lienzo y sus márgenes.');
      const key=r.sql_id?'sql:'+r.sql_id:'local:'+r.key;
      used.set(key,(used.get(key)||0)+n.meters);
      if(used.get(key)>r.remaining_m+.000001)throw new Error('El metraje del rollo no alcanza para todas las capas y márgenes.');
    });
    return {uid:c.uid,engine:model.context.engine,iterations:c.iterations,spacing_mm:c.spacing_mm,rounded:c.rounded,r15:c.r15,
      elapsed_ms:model.result.tiempo_total_ms||0,requested:model.requested,produced:model.produced,bindings,requests:c.requests,
      templates:model.entries.map(e=>{
        const n=needs.find(n=>n.fabric===e.fabric);
        return {fabric:e.fabric,kind:e.template.tipo==='residual'?'residual':'estandar',width_mm:e.width,height_mm:e.height,
          gross_width_cm:n.width_cm,gross_cut_cm:e.cutHeight/10+n.margin_cm,cut_mm:e.cutHeight,repetitions:e.repeats,
          units:e.units,rescue:e.rescue,area_m2:e.area,efficiency:e.efficiency,
          svg:snapshot.templates.find(t=>t.fabric===e.fabric&&t.template===e.template.template_id).svg};
      }),snapshot};
  }
  const api={requirements,payload};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.DoliopPlanStorage=api;
  if(!root.document)return;
  let model,snapshot,choices=[],savedId,busy=false;
  const $=id=>document.getElementById(id);
  const fmt=n=>Number(n).toLocaleString('es-PE',{maximumFractionDigits:3});
  const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
  api.setModel=next=>{
    model=next;snapshot=root.DoliopNestingResults.snapshot(model);savedId=null;
    if($('cutSavePlan')){$('cutSavePlan').disabled=false;$('cutSavePlan').textContent='Guardar plan';$('cutSaveStatus').textContent='';}
  };
  function markSaved(id) {
    savedId=id;$('cutSavePlan').textContent='Plan guardado';$('cutSavePlan').disabled=true;
    $('cutSaveStatus').textContent='Plan #'+id+' en SQLite · '+model.entries.length+' plantillas · inventario sin descontar.';
  }
  function restore(p,id) {
    const groups=new Map(), parse=text=>{
      const doc=new DOMParser().parseFromString(text,'image/svg+xml');
      if(doc.querySelector('parsererror'))throw new Error('No se pudo leer el SVG guardado.');
      return doc.documentElement;
    };
    p.templates.forEach((t,i)=>{
      if(!groups.has(t.fabric))groups.set(t.fabric,{fabric_id:t.fabric,canvas:{ancho:t.width_mm,alto:t.height_mm},plantillas:[]});
      const original=p.snapshot.templates[i];
      const final={fitsCompletely:true,area_piezas_mm2:t.area_m2*1e6,svg_element:parse(t.svg)};
      groups.get(t.fabric).plantillas.push({tipo:t.kind,template_id:original.template,repeticiones:t.repetitions,unidades_por_plantilla:t.units,
        resultado:final,resultado_relleno:{unidades_colocadas_por_lienzo:t.rescue},
        evaluacion_franja:{corte_30:t.cut_mm<t.height_mm,punto_corte_mm:t.cut_mm},
        escenario_1_svg:parse(original.views?.[0]||t.svg),escenario_2_svg:parse(original.views?.[1]||t.svg),escenario_3_svg:parse(t.svg)});
    });
    const result={gruposPorTela:[...groups.values()],completitud_productos:[{solicitado:p.requested,completable:p.produced}],
      completitud_rescate:[{completable:p.snapshot.rescueUnits||0}],material_report:p.snapshot.materialReports||[],tiempo_total_ms:p.elapsed_ms};
    const context={product:p.snapshot.product,size:p.snapshot.size,engine:p.engine,warnings:p.snapshot.warnings||[],fabrics:Object.fromEntries(p.bindings.map(b=>[b.fabric,b.material.name]))};
    root.DoliopNestingView.render(result,context);markSaved(id);
    $('cutRunStatus').textContent='Plan #'+id+' recuperado de SQLite';$('cutHistoryDialog').close();
  }
  async function history() {
    $('cutHistoryDialog').showModal();$('cutHistoryList').textContent='Consultando planes…';
    try {
      const rows=await root.DoliOpDBService.NestingResultService.getPlanesGuardados();
      $('cutHistoryList').replaceChildren();
      if(!rows.length)$('cutHistoryList').textContent='Todavía no has guardado planes en SQLite.';
      rows.forEach(row=>{
        const button=node('button','#'+row.idEjecucion+' · '+(row.producto||'Plan de corte')+' · '+row.prendas+' prendas · '+row.fecha_hora);
        button.type='button';button.className='cut-history-item';
        button.onclick=async()=>{button.disabled=true;try{const p=await root.DoliOpDBService.NestingResultService.getPlan(row.idEjecucion);if(!p)throw new Error('El plan ya no está disponible.');restore(p,row.idEjecucion);}catch(e){$('cutHistoryList').append(node('p',String(e.message||e)));}finally{button.disabled=false;}};
        $('cutHistoryList').append(button);
      });
    } catch(e) {$('cutHistoryList').textContent=String(e.message||e);}
  }
  async function open() {
    if(!model||busy)return;
    $('cutSaveDialog').showModal();$('cutSaveOptions').replaceChildren();$('cutConfirmSave').disabled=true;
    $('cutSaveError').textContent='Consultando inventario…';
    if(!(root.__TAURI__||root.__TAURI_INTERNALS__)){
      $('cutSaveError').textContent='Abre DoliOp en Tauri para guardar en SQLite. Puedes descargar el plan completo desde esta vista.';return;
    }
    try {
      const needs=requirements(model);
      const [sqlRolls,localRolls]=await Promise.all([root.DoliOpDBService.NestingResultService.getRollosParaPlan(),root.DoliOpRollosDB.getRolls()]);
      choices=needs.map(n=>{
        const material=n.material;
        const sql=sqlRolls.filter(r=>material.sql_id?r.idMaterial===material.sql_id:
          r.material_local===material.key||(r.material_nombre===material.name&&Math.abs(r.gramaje-material.density*1000)<.001&&Math.abs(r.costo_m2-material.cost)<.001));
        const local=localRolls.filter(r=>String(r.material_id)===material.key);
        const localKeys=new Set(local.map(r=>String(r.id)));
        const options=[...sql.filter(r=>!localKeys.has(r.clave_local)).map(r=>({material:{...material,sql_id:r.idMaterial},roll:{sql_id:r.idRollo,key:r.clave_local||'',lot:r.lote||'',width_cm:Number(r.anchoRollo),total_m:Number(r.longRollo),remaining_m:Number(r.restante)}})),
          ...local.map(r=>({material,roll:{sql_id:null,key:String(r.id),lot:r.lote||'',width_cm:Number(r.anchoRollo),total_m:Number(r.longRollo),remaining_m:r.estado==='agotado'?0:Number(r.longDisponible)}}))];
        const section=node('section');section.className='cut-roll-choice';
        const label=node('label',material.name+' · '+(n.fabric==='principal'?'Tela principal':'Tela secundaria'));
        const select=node('select');select.id='cutRoll-'+n.fabric;label.htmlFor=select.id;
        const empty=node('option','Selecciona un rollo');empty.value='';select.append(empty);
        options.forEach((o,i)=>{
          const r=o.roll,valid=r.width_cm+.0001>=n.width_cm&&r.remaining_m+.000001>=n.meters;
          const option=node('option',(r.lot||'Rollo '+(r.sql_id||r.key))+' · '+fmt(r.width_cm)+' cm · '+fmt(r.remaining_m)+' m'+(valid?'':' · insuficiente'));
          option.value=i;option.disabled=!valid;select.append(option);
        });
        section.append(label,node('p','Necesitas '+fmt(n.meters)+' m, incluidos márgenes y repeticiones. Ancho mínimo: '+fmt(n.width_cm)+' cm.'),select);
        if(!options.length)section.append(node('p','No hay rollos de esta tela. Regístralo en Rollos y vuelve a abrir esta ventana.'));
        $('cutSaveOptions').append(section);return {fabric:n.fabric,options,select};
      });
      $('cutSaveError').textContent='';$('cutConfirmSave').disabled=false;
    }catch(e){$('cutSaveError').textContent=String(e.message||e);}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    if(!$('cutSavePlan'))return;
    $('cutSavePlan').onclick=open;
    $('cutSavedPlans').onclick=history;
    $('cutSaveClose').onclick=()=>{if(!busy)$('cutSaveDialog').close();};
    $('cutSaveDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    $('cutSaveForm').onsubmit=async e=>{
      e.preventDefault();if(busy||savedId)return;
      busy=true;$('cutConfirmSave').disabled=true;$('cutSaveClose').disabled=true;$('cutSaveError').textContent='Guardando…';
      try{
        const bindings=choices.map(c=>{if(c.select.value==='')throw new Error('Selecciona un rollo para cada tela.');return {fabric:c.fabric,...c.options[Number(c.select.value)]};});
        const saved=await root.DoliOpDBService.NestingResultService.guardarEjecucionCompleta(payload(model,bindings,snapshot));
        markSaved(saved.id);
        $('cutSaveDialog').close();
      }catch(error){$('cutSaveError').textContent=String(error.message||error);}
      finally{busy=false;$('cutConfirmSave').disabled=false;$('cutSaveClose').disabled=false;}
    };
  });
})(typeof globalThis!=='undefined'?globalThis:this);
