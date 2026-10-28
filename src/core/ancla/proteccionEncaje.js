/* Choose complete P1 plans by physical consumption, never by a pleasing SVG alone. */
(function(root){
 'use strict';
 const nt=root.NestingTextil=root.NestingTextil||{};
 const enabled=config=>!!config?.r15_activo&&config.r16_encaje_armonico===true;
 const without=config=>({...config,r16_encaje_armonico:false,r16_version:null});
 function measure(plan,canvas,fabric={},config={}){
  let area=0,units=0;
  for(const t of plan.plantillas){
   const strip=nt.evaluarFranjaDevolucion({canvas,resultado:t.resultado,repeticiones:t.repeticiones},config);
   const cut=strip.corte_devolucion?strip.punto_corte_mm:canvas.alto;
   area+=(cut+(fabric.margen_largo_mm||0))*(fabric.ancho_bruto_mm||canvas.ancho)*t.repeticiones;
   units+=t.unidades_por_plantilla*t.repeticiones;
  }
  return {area,units};
 }
 function choose(base,candidate,canvas,fabric,config){
  if(!base)return candidate;if(!candidate)return base;
  const a=measure(base,canvas,fabric,config),b=measure(candidate,canvas,fabric,config);
  return b.area<=a.area+.001&&b.units<=a.units?candidate:base;
 }
 async function protect(params,solve){
  let base;
  params.onProgreso?.('Comprobando el acomodo inicial antes de optimizar giros.');
  try{base=await solve({...params,config:without(params.config),onProgreso:()=>{}});}catch(e){if(e.name==='AbortError')throw e;}
  let candidate;
  try{candidate=await solve(params);}catch(e){if(e.name==='AbortError'||!base)throw e;params.onProgreso?.('Se conserva el acomodo completo ya verificado.');}
  const selected=choose(base,candidate,params.canvas,params.medidasFisicas,params.config);
  return {...selected,r16_encaje:{version:'encaje-4',conservado:selected===base}};
 }
 nt.EncajePlan={enabled,without,measure,choose,protect};
 if(typeof module!=='undefined'&&module.exports)module.exports=nt.EncajePlan;
})(typeof globalThis!=='undefined'?globalThis:this);
