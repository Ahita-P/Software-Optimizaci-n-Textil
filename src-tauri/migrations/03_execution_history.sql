-- Preserve earlier plans. Automatic history does not require an inventory reservation.
ALTER TABLE Ejecucion ADD COLUMN registro_json TEXT;
ALTER TABLE Ejecucion ADD COLUMN estado_registro TEXT CHECK (estado_registro IN ('EN_CURSO','COMPLETADO','CANCELADO','ERROR'));
ALTER TABLE Ejecucion ADD COLUMN actualizado_en TEXT;
ALTER TABLE Ejecucion ADD COLUMN error_mensaje TEXT;
CREATE INDEX idx_ejecucion_fecha ON Ejecucion(fecha_hora DESC, idEjecucion DESC);

CREATE TABLE ArchivoEjecucion (
  idArchivo INTEGER PRIMARY KEY AUTOINCREMENT,
  idEjecucion INTEGER NOT NULL REFERENCES Ejecucion(idEjecucion) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK (tipo IN ('pdf','svg')),
  plantilla INTEGER,
  ruta TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_archivo_ejecucion ON ArchivoEjecucion(idEjecucion);

-- Includes older normalized records, manually linked plans and automatic executions.
CREATE VIEW v_reportes AS
SELECT e.idEjecucion AS id, e.fecha_hora AS fecha, e.motor,
 COALESCE(e.estado_registro,e.estado) AS estado,
 COALESCE(json_extract(e.registro_json,'$.snapshot.product'),json_extract(e.registro_json,'$.product'),json_extract(e.plan_json,'$.snapshot.product'),
   (SELECT group_concat(p.nomProd, ', ') FROM SolEjec s JOIN ProductoTalla pt ON pt.idProdTalla=s.idProductoTalla JOIN Producto p ON p.idProducto=pt.idProducto WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1),'Ejecución sin nombre') AS producto,
 COALESCE(json_extract(e.registro_json,'$.size'),json_extract(e.plan_json,'$.snapshot.size'),
   (SELECT group_concat(t.numTalla, ', ') FROM SolEjec s JOIN ProductoTalla pt ON pt.idProdTalla=s.idProductoTalla JOIN Talla t ON t.idTalla=pt.idTalla WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1)) AS talla,
 COALESCE(json_extract(e.registro_json,'$.requested'),json_extract(e.plan_json,'$.requested'),
   (SELECT SUM(s.cantidadSol) FROM SolEjec s WHERE s.idEjecucion=e.idEjecucion AND s.prioridad=1)) AS solicitadas,
 COALESCE(json_extract(e.registro_json,'$.produced'),json_extract(e.plan_json,'$.produced'),h.total_prendas) AS producidas,
 COALESCE(json_extract(e.registro_json,'$.efficiency'),h.promedio_aprovechamiento) AS aprovechamiento,
 COALESCE(json_array_length(e.registro_json,'$.templates'),json_array_length(e.plan_json,'$.templates'),h.total_lienzos) AS plantillas,
 e.tiempo_calculo_ms AS duracion_ms, e.plan_json IS NOT NULL AS vinculado
FROM Ejecucion e LEFT JOIN v_historial_ejecuciones h ON h.idEjecucion=e.idEjecucion WHERE e.activo=1;
