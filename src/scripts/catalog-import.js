// Explicit imports share the physical contour reader used to repair legacy CAD files.
export function patternFromSvg(svg,options={}) {
  const n=window.DoliopPatternSvg.normalize(svg);
  return {name:options.name||'Pieza',qty:1,width_cm:n.widthCm,height_cm:n.heightCm,rotaciones:[0,180],color:'#808080',fabric_id:'principal',
    file:options.file||'',rutaSvg:options.file||'',svgPath:n.svgPath,svgViewBox:n.svgViewBox,
    svgShape:n.svgShape,svgContenidoOriginal:n.svgShape,previewFlipY:false,geometryVersion:n.version};
}
export async function productsFromFiles(scanned) {
  await window.DoliopSvgReader.ready();
  return scanned.map(product=>{
    const groups={};
    for(const size of product.tallas||[])groups[size.talla]=(size.piezas||[]).map(piece=>patternFromSvg(piece.svg_content,{name:piece.nombre||piece.filename,file:piece.ruta_relativa}));
    const name=String(product.nombre||'').trim().replace(/[._-]+$/u,'').trim()||product.nombre;
    return {name,category:'General',sizes:Object.keys(groups),moldesPorTalla:groups};
  });
}
