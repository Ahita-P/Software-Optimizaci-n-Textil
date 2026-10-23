import { getDb } from './db.js';

export const isDesktop = () => Boolean(window.__TAURI__ || window.__TAURI_INTERNALS__);
async function database() {
  if (!isDesktop()) throw new Error('Abre este módulo en DoliOp Studio para consultar tu historial de SQLite.');
  return getDb();
}
async function invoke(command, args) {
  await database();
  return (window.__TAURI__?.core?.invoke || window.__TAURI_INTERNALS__.invoke)(command, args);
}
export const HistoryService = {
  async byUid(uid){const db=await database();return (await db.select('SELECT idEjecucion AS id,COALESCE(estado_registro,estado) AS state FROM Ejecucion WHERE plan_uid=$1 AND activo=1',[uid]))[0]||null;},
  async list({ query = '', status = '', from = '', to = '', page = 0 } = {}) {
    const db = await database(), values = [], where = [];
    const add = value => { values.push(value); return '$' + values.length; };
    if (query.trim()) {
      const p = add('%' + query.trim().replace(/[\\%_]/g, '\\$&') + '%');
      where.push(`(producto LIKE ${p} ESCAPE '\\' OR CAST(id AS TEXT) LIKE ${p} ESCAPE '\\' OR talla LIKE ${p} ESCAPE '\\')`);
    }
    if (status) where.push('estado=' + add(status));
    if (from) where.push("date(fecha,'localtime')>=" + add(from));
    if (to) where.push("date(fecha,'localtime')<=" + add(to));
    const filter = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const totals = await db.select('SELECT COUNT(*) AS total, SUM(estado=\'COMPLETADO\') AS completadas, SUM(estado IN (\'ERROR\',\'CANCELADO\',\'DETENIDO\',\'EN_CURSO\')) AS incidencias, SUM(CASE WHEN estado=\'COMPLETADO\' THEN producidas ELSE 0 END) AS prendas FROM v_reportes' + filter, values);
    const size = 15, total = totals[0].total;
    page = Math.min(Math.max(0, Math.floor(page)), Math.max(0, Math.ceil(total / size) - 1));
    const rows = await db.select('SELECT * FROM v_reportes' + filter + ' ORDER BY fecha DESC,id DESC LIMIT 15 OFFSET ' + add(page * size), values);
    return { rows, ...totals[0], page, pages: Math.ceil(total / size) };
  },
  async dashboard() {
    const db = await database();
    const totals = await db.select('SELECT COUNT(*) AS total FROM v_reportes');
    const rows = await db.select('SELECT v.*,e.registro_json FROM v_reportes v JOIN Ejecucion e ON e.idEjecucion=v.id ORDER BY v.fecha DESC,v.id DESC LIMIT 8');
    const best = await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' AND analisis_svg=0 AND aprovechamiento IS NOT NULL ORDER BY aprovechamiento DESC,fecha DESC,id DESC LIMIT 1");
    const bestDetail = best.length ? await this.detail(best[0].id) : null;
    return { total: Number(totals[0]?.total || 0), rows, bestDetail };
  },
  async detail(id) {
    const db = await database();
    const rows = await db.select('SELECT e.*,v.* FROM Ejecucion e JOIN v_reportes v ON v.id=e.idEjecucion WHERE e.idEjecucion=$1 AND e.activo=1', [Number(id)]);
    if (!rows.length) throw new Error('La ejecución ya no está disponible.');
    const row = rows[0];
    const data = JSON.parse(row.registro_json || row.plan_json || 'null');
    const plan = JSON.parse(row.plan_json || 'null');
    const files = await db.select('SELECT * FROM ArchivoEjecucion WHERE idEjecucion=$1 ORDER BY idArchivo DESC', [Number(id)]);
    const consumption=await db.select('SELECT * FROM MovimientoRollo WHERE idEjecucion=$1 ORDER BY idRollo',[Number(id)]);
    const excelCuts=await db.select('SELECT e.*,a.ruta FROM CorteExportacion e JOIN CorteArchivo a ON a.idExcel=e.idExcel WHERE e.idEjecucion=$1 ORDER BY e.idExportacion DESC',[Number(id)]);
    if (data) return { row, data, plan, files, consumption, excelCuts };
    // Read previous normalized executions without inventing missing configuration.
    const templates = await db.select('SELECT l.*,r.unidades_relleno,m.nombre AS material_nombre,ro.lote FROM Lienzo l LEFT JOIN Registro r ON r.idLienzo=l.idLienzo AND r.activo=1 LEFT JOIN Rollo ro ON ro.idRollo=l.idRollo LEFT JOIN Material m ON m.idMaterial=ro.idMaterial WHERE l.idEjecucion=$1 AND l.activo=1 ORDER BY l.idLienzo', [Number(id)]);
    const requests = await db.select('SELECT p.nomProd AS name,t.numTalla AS size,s.prioridad AS priority,s.cantidadSol AS quantity FROM SolEjec s JOIN ProductoTalla pt ON pt.idProdTalla=s.idProductoTalla JOIN Producto p ON p.idProducto=pt.idProducto JOIN Talla t ON t.idTalla=pt.idTalla WHERE s.idEjecucion=$1 ORDER BY s.prioridad', [Number(id)]);
    const records = await db.select('SELECT * FROM Registro WHERE idEjecucion=$1 AND activo=1 ORDER BY id_registro', [Number(id)]);
    return { row, files, plan, consumption, excelCuts, legacy: true, data: { requests, records, requested: row.solicitadas, produced: row.producidas,
      iterations: row.iteraciones, spacing_mm: row.separacion_mm, rounded: Boolean(row.modo_redondeo), r15: Boolean(row.r15_activo), elapsed_ms: row.tiempo_calculo_ms,
      templates: templates.map(t => ({ fabric: t.fabric_id, name: t.material_nombre, kind: t.tipo_plantilla, width_mm: t.ancho_cm*10, height_mm: t.alto_cm*10,
        cut_mm: t.largo_usado_cm == null ? null : t.largo_usado_cm*10, gross_width_cm: t.ancho_bruto_cm, gross_cut_cm: t.largo_bruto_corte_cm,
        repetitions: t.repeticiones_capas, units: t.unidades_por_lienzo, rescue: t.unidades_relleno == null ? null : t.unidades_relleno / t.repeticiones_capas,
        efficiency: t.desperdicio_pct == null ? null : 100-t.desperdicio_pct, svg: t.plano_svg_resultado, lot: t.lote })) } };
  },
  record(data, status, message = null) { return invoke('guardar_registro_ejecucion', { data, status, message }); },
  export(id, tipo, plantilla = null, pdf = null) { return invoke('exportar_archivo_ejecucion', { id, tipo, plantilla, pdf }); },
  savePdf(id, pdf) { return invoke('guardar_pdf_ejecucion', { id, pdf: Array.from(pdf) }); },
  async readPdf(archivo) { return new Uint8Array(await invoke('leer_pdf_ejecucion', { archivo })); },
  showFile(archivo) { return invoke('mostrar_archivo_ejecucion', { archivo }); }
};
window.DoliOpHistory = HistoryService;
