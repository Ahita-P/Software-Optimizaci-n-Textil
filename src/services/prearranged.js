import {getDb} from './db.js';
const columns='p.idPlano AS id,p.nombre AS name,p.archivo_nombre AS filename,p.ancho_mm AS width,p.alto_mm AS height,p.area_piezas_mm2 AS area,p.prendas_por_capa AS capacity,p.creado_en AS created,pt.idProducto AS productId,t.numTalla AS size';
const joins='FROM PlanoPreacomodado p LEFT JOIN ProductoTalla pt ON pt.idProdTalla=p.idProductoTalla LEFT JOIN Producto product ON product.idProducto=pt.idProducto LEFT JOIN Talla t ON t.idTalla=pt.idTalla';
export const PrearrangedService={
 async list(productId=null,size=null){
  const db=await getDb();
  return db.select('SELECT '+columns+' '+joins+' WHERE p.activo=1 AND (p.idProductoTalla IS NULL OR (pt.activo=1 AND product.activo=1))'+(productId!=null?' AND pt.idProducto=$1 AND t.numTalla=$2':'')+' ORDER BY p.creado_en DESC,p.idPlano DESC',productId!=null?[Number(productId),size]:[]);
 },
 async get(id){
  const db=await getDb();const rows=await db.select('SELECT '+columns+',p.svg_original AS original,p.svg_normalizado AS svg,p.geometria_json AS geometry '+joins+' WHERE p.idPlano=$1 AND p.activo=1',[Number(id)]);
  if(!rows.length)throw Error('El plano ya no está disponible.');return {...rows[0],geometry:JSON.parse(rows[0].geometry)};
 },
 async save({name,filename,original,geometry,productId=null,size=null,capacity=null}){
  if(!name?.trim()||!geometry?.svg||!(geometry.width>0&&geometry.height>0))throw Error('Revisa el nombre y las medidas del plano.');
  const db=await getDb();let link=null;
  if(productId!=null){
   if(!Number.isSafeInteger(capacity)||capacity<1)throw Error('Indica cuántas prendas completas contiene una capa de este plano.');
   const rows=await db.select('SELECT pt.idProdTalla FROM ProductoTalla pt JOIN Producto p ON p.idProducto=pt.idProducto JOIN Talla t ON t.idTalla=pt.idTalla WHERE pt.idProducto=$1 AND t.numTalla=$2 AND pt.activo=1 AND p.activo=1',[Number(productId),size]);
   if(!rows.length)throw Error('La talla seleccionada ya no pertenece al producto.');link=rows[0].idProdTalla;
  }
  const saved=await db.execute('INSERT INTO PlanoPreacomodado(idProductoTalla,nombre,archivo_nombre,svg_original,svg_normalizado,ancho_mm,alto_mm,area_piezas_mm2,prendas_por_capa,geometria_json) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[link,name.trim(),filename,original,geometry.svg,geometry.width,geometry.height,geometry.area,link?capacity:null,JSON.stringify(geometry)]);
  window.dispatchEvent(new CustomEvent('doliop:svg-library-changed',{detail:{productId,size}}));return this.get(saved.lastInsertId);
 },
 async remove(id){const db=await getDb();await db.execute("UPDATE PlanoPreacomodado SET activo=0,eliminado_en=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE idPlano=$1 AND activo=1",[Number(id)]);window.dispatchEvent(new Event('doliop:svg-library-changed'));}
};
