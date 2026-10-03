// Files are imported only on an explicit user action, never as a startup catalog.
export function patternFromSvg(svg,options={}) {
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
  if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg')throw new Error('El archivo SVG no es válido.');
  const source=doc.documentElement;
  const tags=new Set(['svg','g','path','polygon','polyline','rect','circle','ellipse','line']);
  const attrs=new Set(['viewBox','width','height','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','d','points','transform','fill-rule']);
  function clone(el){if(!tags.has(el.localName))return null;const n=document.createElementNS('http://www.w3.org/2000/svg',el.localName);for(const a of el.attributes)if(attrs.has(a.name)&&!/(?:url\s*\(|javascript:|https?:)/i.test(a.value))n.setAttribute(a.name,a.value);for(const c of el.children){const child=clone(c);if(child)n.append(child);}return n;}
  const clean=clone(source),markup=new XMLSerializer().serializeToString(clean);
  const dimensions=window.NestingTextil.extraerDimensionesSVG(markup);
  const width=dimensions.ancho_cm,height=dimensions.alto_cm;
  if(!(width>0&&height>0))throw new Error('Define las medidas del SVG antes de importarlo.');
  const first=dimensions.paths[0];
  if(!first)throw new Error('El SVG debe contener el contorno de la pieza.');
  const path=first.startsWith('POLYGON:')?first.slice(8).trim().split(/[\s,]+/).map(Number).reduce((result,n,i,list)=>i%2?result:result+(i?' L ':'M ')+n+' '+list[i+1],'')+' Z':first;
  return {name:options.name||'Pieza',qty:1,width_cm:width,height_cm:height,rotaciones:[0,180],color:'#808080',fabric_id:'principal',
    file:options.file||'',rutaSvg:options.file||'',svgPath:path,svgViewBox:dimensions.viewBox,
    svgShape:markup,svgContenidoOriginal:markup,previewFlipY:window.DoliOpSvgNormalizer?.detectarInversionY(markup)||false};
}
export function productsFromFiles(scanned) {
  return scanned.map(product=>{
    const groups={};
    for(const size of product.tallas||[])groups[size.talla]=(size.piezas||[]).map(piece=>patternFromSvg(piece.svg_content,{name:piece.nombre||piece.filename,file:piece.ruta_relativa}));
    return {name:product.nombre,category:'General',sizes:Object.keys(groups),moldesPorTalla:groups};
  });
}
