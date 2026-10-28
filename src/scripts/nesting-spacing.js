/* UI distances use centimetres; solver requests and stored results retain millimetres. */
(function(root){
  function toMm(value){
    const cm=Number(value),mm=cm*10;
    if(value==null||String(value).trim()===''||!Number.isFinite(cm)||cm<0||!Number.isFinite(mm)||mm>Number.MAX_SAFE_INTEGER/10000)
      throw Error('Introduce una separación válida en centímetros, mayor o igual que cero.');
    return Number(mm.toFixed(6));
  }
  function fromMm(value){return Number((Number(value)/10).toFixed(8));}
  function formatMm(value){return new Intl.NumberFormat('es-PE',{maximumFractionDigits:4}).format(fromMm(value))+' cm';}
  const api={toMm,fromMm,formatMm};root.DoliopSpacing=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
