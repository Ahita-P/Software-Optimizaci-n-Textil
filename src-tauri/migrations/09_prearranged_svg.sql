-- Imported layouts are independent of mold geometry and remain reusable by product/size.
CREATE TABLE PlanoPreacomodado (
 idPlano INTEGER PRIMARY KEY AUTOINCREMENT,
 idProductoTalla INTEGER REFERENCES ProductoTalla(idProdTalla) ON DELETE RESTRICT,
 nombre TEXT NOT NULL CHECK(length(trim(nombre))>0),
 archivo_nombre TEXT NOT NULL,
 svg_original TEXT NOT NULL,
 svg_normalizado TEXT NOT NULL,
 ancho_mm REAL NOT NULL CHECK(ancho_mm>0),
 alto_mm REAL NOT NULL CHECK(alto_mm>0),
 area_piezas_mm2 REAL NOT NULL CHECK(area_piezas_mm2>=0),
 prendas_por_capa INTEGER CHECK(prendas_por_capa>0),
 geometria_json TEXT NOT NULL CHECK(json_valid(geometria_json)),
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
 creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 eliminado_en TEXT,
 CHECK(idProductoTalla IS NULL OR prendas_por_capa IS NOT NULL)
);
CREATE INDEX idx_plano_producto_talla ON PlanoPreacomodado(idProductoTalla,activo);
DROP VIEW v_reportes;
CREATE VIEW v_reportes AS
SELECT e.idEjecucion AS id,e.fecha_hora AS fecha,e.motor,COALESCE(e.estado_registro,e.estado) AS estado,
 COALESCE(json_extract(e.registro_json,'$.snapshot.product'),json_extract(e.registro_json,'$.product'),json_extract(e.plan_json,'$.snapshot.product'),
 (SELECT group_concat(p.nomProd, ', ') FROM SolEjec s JOIN ProductoTalla pt ON pt.idProdTalla=s.idProductoTalla JOIN Producto p ON p.idProducto=pt.idProducto WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1),'Ejecución sin nombre') AS producto,
 COALESCE(json_extract(e.registro_json,'$.size'),json_extract(e.plan_json,'$.snapshot.size'),
 (SELECT group_concat(t.numTalla, ', ') FROM SolEjec s JOIN ProductoTalla pt ON pt.idProdTalla=s.idProductoTalla JOIN Talla t ON t.idTalla=pt.idTalla WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1)) AS talla,
 COALESCE(json_extract(e.registro_json,'$.requested'),json_extract(e.plan_json,'$.requested'),(SELECT SUM(s.cantidadSol) FROM SolEjec s WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1)) AS solicitadas,
 COALESCE(json_extract(e.registro_json,'$.produced'),json_extract(e.plan_json,'$.produced'),h.total_prendas) AS producidas,
 COALESCE(json_extract(e.registro_json,'$.efficiency'),h.promedio_aprovechamiento) AS aprovechamiento,
 COALESCE(json_array_length(e.registro_json,'$.templates'),json_array_length(e.plan_json,'$.templates'),h.total_lienzos) AS plantillas,
 e.tiempo_calculo_ms AS duracion_ms,e.plan_json IS NOT NULL AS vinculado,
 COALESCE(json_extract(e.registro_json,'$.source.analysis_only'),0) AS analisis_svg,
 COALESCE(json_extract(e.registro_json,'$.source.kind'),'motor') AS origen
FROM Ejecucion e LEFT JOIN v_historial_ejecuciones h ON h.idEjecucion=e.idEjecucion WHERE e.activo=1;
