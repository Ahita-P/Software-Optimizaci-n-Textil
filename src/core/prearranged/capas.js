/* A saved layout is immutable. Only its layer count and an optional residual vary. */
(function(root){
 'use strict';
 function plan(quantity,capacity,rounded){
  if(!Number.isSafeInteger(quantity)||quantity<1||!Number.isSafeInteger(capacity)||capacity<1)throw Error('Pedido y capacidad del plano deben ser enteros positivos.');
  const layers=rounded?Math.ceil(quantity/capacity):Math.floor(quantity/capacity);
  const residual=rounded?0:quantity%capacity,produced=layers*capacity+residual;
  if(!Number.isSafeInteger(produced))throw Error('La cantidad del pedido excede el rango seguro.');
  return {layers,residual,produced,requested:quantity,capacity,extra:produced-quantity};
 }
 function clearUnknown(report,material){
  const density=Number.isFinite(material?.densidad_kg_m2)&&material.densidad_kg_m2>0;
  const price=Number.isFinite(material?.precio_por_m2)&&material.precio_por_m2>=0;
  function visit(obj){for(const [key,v]of Object.entries(obj)){
   if(v&&typeof v==='object')visit(v);
   else if((!density&&(/_kg$/.test(key)||key==='densidad_kg_m2'))||(!price&&(/_usd$/.test(key)||key==='precio_por_m2')))obj[key]=null;
  }}visit(report);return report;
 }
 const nt=root.NestingTextil=root.NestingTextil||{};nt.PrearrangedLayers={plan,clearUnknown};
 if(typeof module!=='undefined'&&module.exports)module.exports={plan,clearUnknown};
})(typeof globalThis==='undefined'?this:globalThis);
