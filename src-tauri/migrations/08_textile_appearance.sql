ALTER TABLE Material ADD COLUMN color_textil TEXT NOT NULL DEFAULT '';
ALTER TABLE Material ADD COLUMN acabado TEXT NOT NULL DEFAULT 'sin_definir' CHECK(acabado IN ('sin_definir','liso','estampado'));
ALTER TABLE Material ADD COLUMN estampado TEXT NOT NULL DEFAULT '';
ALTER TABLE Rollo ADD COLUMN color_textil TEXT;
ALTER TABLE Rollo ADD COLUMN acabado TEXT CHECK(acabado IS NULL OR acabado IN ('sin_definir','liso','estampado'));
ALTER TABLE Rollo ADD COLUMN estampado TEXT;

DROP VIEW v_materiales_activos;
CREATE VIEW v_materiales_activos AS
SELECT idMaterial,nombre,tipo,color,gramaje,costo_m2,creado_en,color_textil,acabado,estampado
FROM Material WHERE activo=1;

DROP VIEW v_rollos_activos;
CREATE VIEW v_rollos_activos AS
SELECT r.idRollo,r.idMaterial,m.nombre AS material_nombre,m.tipo AS material_tipo,
 r.lote,r.longRollo,r.anchoRollo,r.restante,r.costoTotal,r.estado,r.fecha_ingreso,r.ubicacion,r.clave_local,
 r.color_textil,r.acabado,r.estampado,
 COALESCE(r.color_textil,m.color_textil) AS color_textil_efectivo,
 COALESCE(r.acabado,m.acabado) AS acabado_efectivo,
 CASE WHEN COALESCE(r.acabado,m.acabado)='liso' THEN '' ELSE COALESCE(r.estampado,m.estampado) END AS estampado_efectivo
FROM Rollo r JOIN Material m ON m.idMaterial=r.idMaterial WHERE r.activo=1 AND m.activo=1;
