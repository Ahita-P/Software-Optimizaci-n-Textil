-- Additive migration: keep the existing catalog and execution history.
ALTER TABLE Ejecucion ADD COLUMN plan_uid TEXT;
ALTER TABLE Ejecucion ADD COLUMN plan_json TEXT;
CREATE UNIQUE INDEX idx_ejecucion_plan_uid ON Ejecucion(plan_uid) WHERE plan_uid IS NOT NULL;
ALTER TABLE Lienzo ADD COLUMN tipo_plantilla TEXT;
ALTER TABLE Lienzo ADD COLUMN ancho_bruto_cm REAL;
ALTER TABLE Lienzo ADD COLUMN largo_bruto_corte_cm REAL;
ALTER TABLE Material ADD COLUMN clave_local TEXT;
ALTER TABLE Rollo ADD COLUMN clave_local TEXT;
ALTER TABLE Producto ADD COLUMN clave_local TEXT;
ALTER TABLE Molde ADD COLUMN clave_local TEXT;
CREATE UNIQUE INDEX idx_material_local ON Material(clave_local) WHERE clave_local IS NOT NULL;
CREATE UNIQUE INDEX idx_rollo_local ON Rollo(clave_local) WHERE clave_local IS NOT NULL;
CREATE UNIQUE INDEX idx_producto_local ON Producto(clave_local) WHERE clave_local IS NOT NULL;
CREATE INDEX idx_molde_local ON Molde(idProductoTalla, clave_local) WHERE clave_local IS NOT NULL;

-- Count complete garments once, even when their molds use two fabrics.
DROP VIEW v_historial_ejecuciones;
CREATE VIEW v_historial_ejecuciones AS
SELECT e.idEjecucion,e.fecha_hora,e.motor,e.estado,
 (SELECT COUNT(*) FROM Lienzo l WHERE l.idEjecucion=e.idEjecucion AND l.activo=1) AS total_lienzos,
 COALESCE(json_extract(e.plan_json,'$.produced'),
   (SELECT COALESCE(MAX(r.prendas_producidas),0) FROM Registro r WHERE r.idEjecucion=e.idEjecucion AND r.activo=1)) AS total_prendas,
 (SELECT ROUND(SUM(r.porcentaje_util*l.ancho_cm*l.largo_usado_cm*l.repeticiones_capas)/NULLIF(SUM(l.ancho_cm*l.largo_usado_cm*l.repeticiones_capas),0),2)
  FROM Registro r JOIN Lienzo l ON l.idLienzo=r.idLienzo WHERE r.idEjecucion=e.idEjecucion AND r.activo=1 AND l.activo=1) AS promedio_aprovechamiento,
 (SELECT ROUND(SUM(COALESCE(r.costo_util_usd,0)+COALESCE(r.costo_desperdicio_usd,0)),2) FROM Registro r WHERE r.idEjecucion=e.idEjecucion AND r.activo=1) AS costo_total_usd,
 (SELECT ROUND(SUM(COALESCE(r.area_devuelta_rollo_m2,0)),3) FROM Registro r WHERE r.idEjecucion=e.idEjecucion AND r.activo=1) AS m2_devueltos_rollo,
 (SELECT COALESCE(SUM(r.moldes_juntados_r15),0) FROM Registro r WHERE r.idEjecucion=e.idEjecucion AND r.activo=1) AS total_moldes_juntados
FROM Ejecucion e WHERE e.activo=1;
