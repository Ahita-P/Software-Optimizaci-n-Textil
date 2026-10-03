-- One durable store for inventory, catalog, results and preferences.
CREATE TABLE Configuracion (
  clave TEXT PRIMARY KEY,
  valor_json TEXT NOT NULL CHECK(json_valid(valor_json)),
  actualizado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE MigracionDatos (
  clave TEXT PRIMARY KEY,
  origen_json TEXT NOT NULL CHECK(json_valid(origen_json)),
  resumen_json TEXT NOT NULL CHECK(json_valid(resumen_json)),
  creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE Rollo ADD COLUMN ubicacion TEXT NOT NULL DEFAULT '';
ALTER TABLE Molde ADD COLUMN svg_viewbox TEXT;
ALTER TABLE Molde ADD COLUMN svg_contenido TEXT;
ALTER TABLE Molde ADD COLUMN rotaciones_json TEXT CHECK(rotaciones_json IS NULL OR json_valid(rotaciones_json));
ALTER TABLE Molde ADD COLUMN permitir_espejo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE Molde ADD COLUMN preview_invertido INTEGER NOT NULL DEFAULT 1;
DROP VIEW v_rollos_activos;
CREATE VIEW v_rollos_activos AS
SELECT r.idRollo,r.idMaterial,m.nombre AS material_nombre,m.tipo AS material_tipo,
       r.lote,r.longRollo,r.anchoRollo,r.restante,r.costoTotal,r.estado,r.fecha_ingreso,r.ubicacion,r.clave_local
FROM Rollo r JOIN Material m ON m.idMaterial=r.idMaterial WHERE r.activo=1 AND m.activo=1;
DROP VIEW v_reportes;
CREATE VIEW v_reportes AS
SELECT e.idEjecucion AS id,e.fecha_hora AS fecha,e.motor,
 COALESCE(e.estado_registro,e.estado) AS estado,
 COALESCE(json_extract(e.registro_json,'$.snapshot.product'),json_extract(e.registro_json,'$.product'),json_extract(e.plan_json,'$.snapshot.product'),
   (SELECT group_concat(p.nomProd,', ') FROM SolEjec s JOIN ProductoTalla pt ON pt.idProdTalla=s.idProductoTalla JOIN Producto p ON p.idProducto=pt.idProducto WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1),'Ejecución sin nombre') AS producto,
 COALESCE(json_extract(e.registro_json,'$.size'),json_extract(e.plan_json,'$.snapshot.size'),
   (SELECT group_concat(t.numTalla,', ') FROM SolEjec s JOIN ProductoTalla pt ON pt.idProdTalla=s.idProductoTalla JOIN Talla t ON t.idTalla=pt.idTalla WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1)) AS talla,
 COALESCE(json_extract(e.registro_json,'$.requested'),json_extract(e.plan_json,'$.requested'),
   (SELECT SUM(s.cantidadSol) FROM SolEjec s WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1)) AS solicitadas,
 COALESCE(json_extract(e.registro_json,'$.produced'),json_extract(e.plan_json,'$.produced'),CASE WHEN e.registro_json IS NULL THEN h.total_prendas END) AS producidas,
 COALESCE(json_extract(e.registro_json,'$.efficiency'),h.promedio_aprovechamiento) AS aprovechamiento,
 COALESCE(json_array_length(e.registro_json,'$.templates'),json_array_length(e.plan_json,'$.templates'),h.total_lienzos) AS plantillas,
 e.tiempo_calculo_ms AS duracion_ms,e.plan_json IS NOT NULL AS vinculado
FROM Ejecucion e LEFT JOIN v_historial_ejecuciones h ON h.idEjecucion=e.idEjecucion WHERE e.activo=1;

ALTER TABLE Producto ADD COLUMN tela_descripcion TEXT NOT NULL DEFAULT '';
