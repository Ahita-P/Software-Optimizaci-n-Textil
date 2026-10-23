// Inventory proposals use the saved geometry and live SQL stock; they never consume fabric.
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0;
export function cutRequirements(data){
  if(!data?.uid||!data.templates?.length)throw Error('Este registro no conserva un plan completo. Genera un nuevo acomodo en Nesting.');
  return [...new Set(data.templates.map(t=>t.fabric))].map(fabric=>{
    const templates=data.templates.filter(t=>t.fabric===fabric);
    const material=data.materials?.[fabric]||data.bindings?.find(b=>b.fabric===fabric)?.material;
    if(!material||!positive(material.sql_id))throw Error('Este registro no conserva el material de '+fabric+'. Genera un nuevo acomodo para vincularlo al inventario.');
    for(const t of templates)if(!positive(t.gross_width_cm)||!positive(t.gross_cut_cm)||!Number.isSafeInteger(t.repetitions)||t.repetitions<1)throw Error('Faltan medidas brutas o una cantidad de capas válida para este corte.');
    return {fabric,material,width_cm:Math.max(...templates.map(t=>t.gross_width_cm)),
      meters:templates.reduce((sum,t)=>sum+t.gross_cut_cm*t.repetitions/100,0),selectedRoll:data.canvases?.[fabric]?.rollId};
  });
}
export function cutChoices(data,rows){
  return cutRequirements(data).map(need=>{
    const options=rows.filter(r=>Number(r.idMaterial)===Number(need.material.sql_id)&&r.activo!==0&&r.estado!=='agotado'&&positive(r.restante)).map(r=>{
      const roll={sql_id:Number(r.idRollo),key:String(r.idRollo),lot:r.lote||'',width_cm:Number(r.anchoRollo),total_m:Number(r.longRollo),remaining_m:Number(r.restante)};
      return {material:need.material,roll,valid:roll.width_cm+.0001>=need.width_cm&&roll.remaining_m+.000001>=need.meters};
    });
    const preferred=options.findIndex(o=>String(o.roll.sql_id)===String(need.selectedRoll)&&o.valid);
    return {...need,options,preferred};
  });
}
export function linkedCutPlan(data,bindings){
  const needs=cutRequirements(data),used=new Map();
  if(bindings.length!==needs.length||needs.some(n=>bindings.filter(b=>b.fabric===n.fabric).length!==1))throw Error('Selecciona un rollo para cada tela del resultado.');
  for(const need of needs){
    const binding=bindings.find(b=>b.fabric===need.fabric),roll=binding.roll;
    if(Number(binding.material.sql_id)!==Number(need.material.sql_id)||!positive(roll.sql_id))throw Error('El rollo debe pertenecer al material usado en el cálculo.');
    if(!positive(roll.width_cm)||roll.width_cm+.0001<need.width_cm)throw Error('El rollo no cubre el ancho del lienzo y sus márgenes.');
    const id=Number(roll.sql_id),total=(used.get(id)||0)+need.meters;used.set(id,total);
    if(!positive(roll.remaining_m)||total>roll.remaining_m+.000001)throw Error('El metraje del rollo no alcanza para todas las telas, capas y márgenes.');
  }
  return {...data,bindings:bindings.map(({fabric,material,roll})=>({fabric,material,roll}))};
}
export function selectedCutPlan(data,rows){
  const bindings=cutChoices(data,rows).map(choice=>{
    if(choice.preferred<0)throw Error('Revisa y vincula los rollos: la selección de Telas ya no está disponible o no cubre este corte.');
    return {fabric:choice.fabric,...choice.options[choice.preferred]};
  });
  return linkedCutPlan(data,bindings);
}
