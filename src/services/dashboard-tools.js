import {getDb} from './db.js';

// Small, read-only summaries. Viewers load the actual file only when requested.
export const DashboardToolsService={
 async summary(){
  const db=await getDb();
  const [reports,books,plans]=await Promise.all([
   db.select("SELECT v.id,v.producto,v.talla,v.fecha,v.analisis_svg,(SELECT idArchivo FROM ArchivoEjecucion a WHERE a.idEjecucion=v.id AND a.tipo='pdf' ORDER BY a.idArchivo DESC LIMIT 1) pdf FROM v_reportes v WHERE v.estado='COMPLETADO' ORDER BY v.fecha DESC,v.id DESC LIMIT 1"),
   db.select("SELECT json_extract(c.valor_json,'$') path,(SELECT COUNT(*) FROM CorteExportacion e JOIN CorteArchivo a ON a.idExcel=e.idExcel WHERE a.ruta=json_extract(c.valor_json,'$') AND e.estado='COMPLETADO') cuts,(SELECT MAX(e.confirmado_en) FROM CorteExportacion e JOIN CorteArchivo a ON a.idExcel=e.idExcel WHERE a.ruta=json_extract(c.valor_json,'$') AND e.estado='COMPLETADO') updated FROM Configuracion c WHERE c.clave='corte.ultimo_archivo'"),
   db.select('SELECT COUNT(*) count FROM PlanoPreacomodado p LEFT JOIN ProductoTalla pt ON pt.idProdTalla=p.idProductoTalla LEFT JOIN Producto pr ON pr.idProducto=pt.idProducto WHERE p.activo=1 AND (p.idProductoTalla IS NULL OR (pt.activo=1 AND pr.activo=1))')
  ]);
  return {report:reports[0]||null,book:books[0]?.path?books[0]:null,plans:Number(plans[0]?.count||0)};
 }
};
