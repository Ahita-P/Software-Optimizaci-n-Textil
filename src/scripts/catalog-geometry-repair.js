/* One-time, backed-up correction of raw first-path CAD imports; never replace edited contours. */
export async function repairCatalogGeometry(db){
 const rows=await db.select('SELECT idMolde,Nom_Mol,svgPath,rutaSvg,svg_contenido,Ancho,Alto FROM Molde WHERE activo=1 AND geometria_version=0 AND rutaSvg IS NOT NULL AND rutaSvg<>\'\'');
 if(!rows.length)return {repaired:0,warnings:[]};
 if(!window.DoliopSvgReader)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/src/scripts/svg-reader-loader.js';s.onload=resolve;s.onerror=reject;document.head.append(s);});
 await window.DoliopSvgReader.ready();
 const repairs=[],warnings=[],invoke=window.__TAURI__?.core?.invoke||window.__TAURI_INTERNALS__?.invoke;
 for(const row of rows){
  try{
   const source=row.svg_contenido||await invoke('cmd_leer_molde_svg',{ruta:row.rutaSvg});
   if(row.svgPath&&!window.DoliopPatternSvg.sourceHasPath(source,row.svgPath))continue;
   const n=window.DoliopPatternSvg.normalize(source,{widthMm:row.Ancho*10,heightMm:row.Alto*10});
   repairs.push({id:row.idMolde,expected_path:row.svgPath||'',path:n.svgPath,viewbox:n.svgViewBox,svg:n.svgShape});
  }catch(error){warnings.push({id:row.idMolde,name:row.Nom_Mol,message:String(error.message||error)});}
 }
 const repaired=repairs.length?await invoke('reparar_geometria_catalogo',{repairs}):0;
 return {repaired,warnings};
}
