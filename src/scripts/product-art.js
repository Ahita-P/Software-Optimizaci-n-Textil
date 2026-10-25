/* A product's cover is a SQLite preference, independent of its physical cutting geometry. */
(function(root){
 const ns='http://www.w3.org/2000/svg';
 const molds=p=>Object.values(p?.moldesPorTalla||{}).flat();
 function choose(product,size){
  const art=product?.artwork||{};
  if(art.mode==='imagen'&&/^data:image\/(webp|png|jpeg);base64,/.test(art.data||''))return {image:art.data};
  if(art.mode==='molde'){const mold=molds(product).find(m=>String(m.id)===String(art.moldId));if(mold?.svgPath)return {mold};}
  const groups=product?.moldesPorTalla||product?.tallas||{},sizes=[...new Set([size,'T-M','M',...(product?.sizes||[]),...Object.keys(groups)].filter(Boolean))];
  const candidates=sizes.flatMap(s=>groups[s]||[]).filter(m=>m.svgPath);
  return {mold:candidates.find(m=>/\b(?:delanter[oa]|frontal|front)\b/i.test((m.name||m.nombre||'').replace(/[_-]/g,' ')))||candidates[0]||null};
 }
 function pattern(mold){
  if(!mold?.svgPath)return placeholder();
  const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  svg.setAttribute('data-garment-preview',mold.previewFlipY?'raw':'source');svg.setAttribute('viewBox',mold.svgViewBox||'0 0 500 500');
  svg.setAttribute('class','product-pattern-art molde-svg-element is-svg-upright');svg.setAttribute('preserveAspectRatio','xMidYMid meet');
  svg.setAttribute('aria-label',mold.name||mold.nombre||'Molde');svg.setAttribute('role','img');
  p.setAttribute('d',mold.svgPath);p.setAttribute('fill-rule','evenodd');p.setAttribute('fill','var(--studio-accent-soft)');p.setAttribute('stroke','currentColor');svg.append(p);return svg;
 }
 function placeholder(){const n=document.createElement('span');n.className='product-art-empty';n.textContent='Sin imagen';return n;}
 function node(product,options={}){
  const selected=choose(product,options.size);
  if(selected.image){const img=document.createElement('img');img.src=selected.image;img.alt='Imagen de '+(product.name||product.nombre||'producto');img.className='product-cover-image';return img;}
  return selected.mold?pattern(selected.mold):placeholder();
 }
 const number=value=>Number.isFinite(Number(value))?Number(value).toLocaleString('es-PE',{maximumFractionDigits:2}):'—';
 const api={choose,node,html:(p,o)=>node(p,o).outerHTML,patternHtml:m=>pattern(m).outerHTML,number};root.DoliopProductArt=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
