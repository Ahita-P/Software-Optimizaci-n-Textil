export const fold = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const words=value=>fold(value).split(' ').filter(w=>w.length>2&&!['para','del','las','los','una','con'].includes(w)).map(w=>w.length>4&&w.endsWith('es')?w.slice(0,-2):w.length>3&&w.endsWith('s')?w.slice(0,-1):w);
export const sizeKey=value=>fold(value).replace(/^(talla|t)\s+/,'');
export function variantLabel(variant){
  const f=variant.fields,attributes=f.slice(2,6).map(v=>v||'—').join(' / '),reference=variant.reference?' · Ref. '+variant.reference:'';
  const origin=!f[6]&&variant.source_variant?' · Talla/modelo de origen: '+variant.source_variant:'';
  return `${f[0]} · ${f[1]} · ${f[6]||'Talla sin registrar'} — ${attributes}${reference}${origin}${variant.matches>1?' · Duplicada':!variant.complete?' · Atributos sin completar':''}`;
}
function likeness(a,b){
  if(a===b)return 1;if(!a||!b)return 0;
  let previous=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));previous=row;}
  return 1-previous[b.length]/Math.max(a.length,b.length);
}
export function productScore(request,variant){
  const a=fold(request.product),b=fold(variant.fields[1]);if(a===b)return 1;
  const left=words(a),right=words(b);if(!left.length||!right.length)return 0;
  const scores=left.map(w=>Math.max(...right.map(v=>likeness(w,v))));
  if(scores.some(s=>s<.75))return 0;
  return .85*scores.reduce((n,s)=>n+s,0)/scores.length;
}
export function rankedVariants(request,variants){
  return variants.map((variant,index)=>({variant,index,score:productScore(request,variant),size:sizeKey(request.size)===sizeKey(variant.fields[6]||variant.source_variant)})).sort((a,b)=>b.score-a.score||Number(b.size)-Number(a.size)||a.index-b.index);
}
export function suggestedCatalog(request,catalogs){
  return catalogs.map((catalog,index)=>({catalog,index,best:Math.max(0,...catalog.variants.map(v=>productScore(request,v))),stock:catalog.columns?.[7]>0})).sort((a,b)=>b.best-a.best||Number(b.stock)-Number(a.stock)||a.index-b.index)[0]?.catalog;
}
