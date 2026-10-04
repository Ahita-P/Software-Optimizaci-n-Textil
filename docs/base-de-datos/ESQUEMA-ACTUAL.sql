-- DoliOp Studio: esquema instalado, extraído en modo de solo lectura el 2026-10-03.
-- Documento de consulta, no es una migración. No contiene datos ni instrucciones INSERT.
-- Incluye la tabla técnica _sqlx_migrations; sqlite_sequence queda fuera del MER.

-- TABLA: Producto
CREATE TABLE Producto (
    idProducto          INTEGER PRIMARY KEY AUTOINCREMENT,
    nomProd             TEXT    NOT NULL,
    sku                 TEXT,               -- Código SKU identificador
    categoria           TEXT,               -- Deportivo, Camisetas, Pantalones, Accesorios
    descripcion         TEXT,               -- Descripción de confección
    prioridad_defecto   INTEGER DEFAULT 1 CHECK (prioridad_defecto IN (1, 2)), -- 1: Principal/Ancla, 2: Relleno/Rescate
    esUsuario           INTEGER DEFAULT 1,  -- 1 si fue creado por usuario, 0 si es del sistema
    
    -- Trazabilidad y Eliminación Lógica
    activo              INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en           DATETIME DEFAULT CURRENT_TIMESTAMP,
    eliminado_en        DATETIME NULL
, clave_local TEXT, tela_descripcion TEXT NOT NULL DEFAULT '');

-- TABLA: Talla
CREATE TABLE Talla (
    idTalla       INTEGER PRIMARY KEY AUTOINCREMENT,
    numTalla      TEXT    NOT NULL,   -- T-4, T-6, T-8, T-S, T-M, T-L, T-XL, etc.
    activo        INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en     DATETIME DEFAULT CURRENT_TIMESTAMP,
    eliminado_en  DATETIME NULL
);

-- TABLA: ProductoTalla
CREATE TABLE ProductoTalla (
    idProdTalla   INTEGER PRIMARY KEY AUTOINCREMENT,
    idProducto    INTEGER NOT NULL,
    idTalla       INTEGER NOT NULL,
    
    -- Trazabilidad y Eliminación Lógica
    activo        INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en     DATETIME DEFAULT CURRENT_TIMESTAMP,
    eliminado_en  DATETIME NULL,
    
    FOREIGN KEY (idProducto) REFERENCES Producto(idProducto)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    FOREIGN KEY (idTalla) REFERENCES Talla(idTalla)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- TABLA: Molde
CREATE TABLE Molde (
    idMolde         INTEGER PRIMARY KEY AUTOINCREMENT,
    idProductoTalla INTEGER NOT NULL,
    Nom_Mol         TEXT    NOT NULL,  -- Delantero, Espaldar, Manga, Cuello, etc.
    Cantidad        INTEGER DEFAULT 1, -- Piezas necesarias por cada prenda terminada
    Ancho           REAL,              -- Ancho del molde en centímetros
    Alto            REAL,              -- Alto del molde en centímetros
    Rotaciones      INTEGER DEFAULT 2, -- Grados de libertad (2: 0°/180°, 4: cada 90°, etc.)
    Color           TEXT DEFAULT '#38bdf8',
    fabric_id       TEXT DEFAULT 'principal', -- 'principal' (Lienzo 1) o 'secundaria' (Lienzo 2)
    
    -- Almacenamiento eficiente de geometría y archivos
    rutaSvg         TEXT,              -- Ruta relativa en disco (ej. Moldes/POLOS/T-M/delantero.svg)
    svgPath         TEXT NOT NULL,     -- Silueta vectorial limpia (M... L... Z en mm) para el motor
    
    -- Trazabilidad y Eliminación Lógica
    activo          INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en       DATETIME DEFAULT CURRENT_TIMESTAMP,
    eliminado_en    DATETIME NULL, clave_local TEXT, svg_viewbox TEXT, svg_contenido TEXT, rotaciones_json TEXT CHECK(rotaciones_json IS NULL OR json_valid(rotaciones_json)), permitir_espejo INTEGER NOT NULL DEFAULT 0, preview_invertido INTEGER NOT NULL DEFAULT 1,
    
    FOREIGN KEY (idProductoTalla) REFERENCES ProductoTalla(idProdTalla)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- TABLA: Material
CREATE TABLE Material (
    idMaterial    INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre        TEXT    NOT NULL,
    tipo          TEXT,               -- Jersey, Piqué, Rib, Polar, Nylon, etc.
    color         TEXT,               -- Código visual hexadecimal (#38bdf8)
    gramaje       REAL,               -- Densidad g/m² (o kg/m²)
    costo_m2      REAL,               -- Costo por metro cuadrado ($ USD / m²)
    
    -- Trazabilidad y Eliminación Lógica
    activo        INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en     DATETIME DEFAULT CURRENT_TIMESTAMP,
    eliminado_en  DATETIME NULL
, clave_local TEXT);

-- TABLA: Rollo
CREATE TABLE Rollo (
    idRollo       INTEGER PRIMARY KEY AUTOINCREMENT,
    idMaterial    INTEGER NOT NULL,
    lote          TEXT,               -- Código o lote de fabricación (ej. LOT-2026-001)
    longRollo     REAL    NOT NULL,   -- Longitud inicial total del rollo (metros)
    anchoRollo    REAL    NOT NULL,   -- Ancho útil transversal del rollo (metros o cm)
    restante      REAL    NOT NULL,   -- Metros lineales restantes disponibles en stock
    costoTotal    REAL,               -- Costo total de adquisición del rollo
    estado        TEXT    DEFAULT 'disponible' CHECK (estado IN ('disponible', 'en_uso', 'agotado')),
    fecha_ingreso DATETIME DEFAULT CURRENT_TIMESTAMP,
    
    -- Trazabilidad y Eliminación Lógica
    activo        INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    eliminado_en  DATETIME NULL, clave_local TEXT, ubicacion TEXT NOT NULL DEFAULT '',
    
    FOREIGN KEY (idMaterial) REFERENCES Material(idMaterial)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- TABLA: Ejecucion
CREATE TABLE Ejecucion (
    idEjecucion         INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha_hora          DATETIME DEFAULT CURRENT_TIMESTAMP,
    motor               TEXT    DEFAULT 'deepnest',  -- 'deepnest' o 'svgnest'
    iteraciones         INTEGER DEFAULT 3,           -- Iteraciones del algoritmo
    separacion_mm       REAL    DEFAULT 2.0,         -- Espaciado entre piezas
    modo_redondeo       INTEGER DEFAULT 0,           -- 1: Modo Redondeo de Lienzo sin residual
    mcm_activo          INTEGER DEFAULT 0,           -- 1: Sincronización multi-lienzo por MCM
    demasia_unidades    INTEGER DEFAULT 0,           -- Prendas extras generadas por redondeo/MCM
    r15_activo          INTEGER DEFAULT 1,           -- 1: Corte compartido / supermoldes activado
    tiempo_calculo_ms   INTEGER,                     -- Duración del cómputo en milisegundos
    estado              TEXT    DEFAULT 'COMPLETADO' CHECK (estado IN ('COMPLETADO', 'DETENIDO', 'ERROR', 'CANCELADO')),
    
    activo              INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    eliminado_en        DATETIME NULL
, plan_uid TEXT, plan_json TEXT, registro_json TEXT, estado_registro TEXT CHECK (estado_registro IN ('EN_CURSO','COMPLETADO','CANCELADO','ERROR')), actualizado_en TEXT, error_mensaje TEXT);

-- TABLA: SolEjec
CREATE TABLE SolEjec (
    idSolEjec       INTEGER PRIMARY KEY AUTOINCREMENT,
    idProductoTalla INTEGER NOT NULL,
    idEjecucion     INTEGER NOT NULL,
    prioridad       INTEGER DEFAULT 1,  -- 1: Principal / Ancla, 2: Relleno / Rescate
    cantidadSol     INTEGER NOT NULL,   -- Prendas completas solicitadas
    
    FOREIGN KEY (idProductoTalla) REFERENCES ProductoTalla(idProdTalla)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    FOREIGN KEY (idEjecucion) REFERENCES Ejecucion(idEjecucion)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- TABLA: Lienzo
CREATE TABLE Lienzo (
    idLienzo             INTEGER PRIMARY KEY AUTOINCREMENT,
    idEjecucion          INTEGER NOT NULL,
    idRollo              INTEGER NOT NULL,
    fabric_id            TEXT    DEFAULT 'principal', -- 'principal' o 'secundaria'
    ancho_cm             REAL    NOT NULL,            -- Ancho del lienzo en cm
    alto_cm              REAL    NOT NULL,            -- Longitud del corte en cm
    repeticiones_capas   INTEGER DEFAULT 1,           -- Capas de tendido físico (L = ⌈Q/C⌉)
    unidades_por_lienzo  INTEGER,                     -- Capacidad de prendas por lienzo
    desperdicio_pct      REAL,                        -- % de merma en este lienzo
    corte_30_aplicado    INTEGER DEFAULT 0,           -- 1 si se aplicó la regla del 30%
    largo_usado_cm       REAL,                        -- Longitud real ocupada por piezas
    plano_svg_resultado  TEXT,                        -- Plano CAD SVG final generado con piezas anidadas
    
    activo               INTEGER DEFAULT 1 CHECK (activo IN (0, 1)), tipo_plantilla TEXT, ancho_bruto_cm REAL, largo_bruto_corte_cm REAL,
    
    FOREIGN KEY (idEjecucion) REFERENCES Ejecucion(idEjecucion)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    FOREIGN KEY (idRollo) REFERENCES Rollo(idRollo)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- TABLA: DetalleCorte
CREATE TABLE DetalleCorte (
    idCorte      INTEGER PRIMARY KEY AUTOINCREMENT,
    idLienzo     INTEGER NOT NULL,
    idMolde      INTEGER NOT NULL,
    etapa        INTEGER DEFAULT 1,  -- 1: Prenda Ancla/Principal, 2: Prenda Rescate/Relleno
    cantidad     INTEGER NOT NULL,   -- Piezas totales cortadas de este molde en el lienzo
    rutaSvg      TEXT,               -- Ruta opcional al SVG individual posicionado
    
    FOREIGN KEY (idLienzo) REFERENCES Lienzo(idLienzo)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    FOREIGN KEY (idMolde) REFERENCES Molde(idMolde)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- TABLA: Registro
CREATE TABLE Registro (
    id_registro           INTEGER PRIMARY KEY AUTOINCREMENT,
    idEjecucion           INTEGER NOT NULL,
    idLienzo              INTEGER,            -- Vinculado al lienzo correspondiente
    fabric_id             TEXT    NOT NULL,   -- 'principal', 'secundaria', etc.
    
    -- 1. Métricas de Prendas Principales (Ancla):
    prendas_producidas    INTEGER NOT NULL,
    area_util_m2          REAL,               -- Área neta de moldes principales (m²)
    kg_util               REAL,               -- Peso de prendas útiles (kg)
    costo_util_usd        REAL,               -- Costo asignado a prendas útiles ($ USD)
    porcentaje_util       REAL,               -- % de aprovechamiento bruto
    
    -- 2. Rescate con Prenda de Relleno (Prioridad 2):
    unidades_relleno      INTEGER DEFAULT 0,  -- Gorros, shorts o piezas extra rescatadas
    area_relleno_m2       REAL    DEFAULT 0,  -- Área rescatada de retazos (m²)
    kg_relleno            REAL    DEFAULT 0,  -- Peso de prendas de relleno (kg)
    ganancia_relleno_usd  REAL    DEFAULT 0,  -- Valor económico rescatado ($ USD)
    
    -- 3. Residuos y Merma Neta:
    area_desperdicio_m2   REAL,               -- Retazos no aprovechables (m²)
    kg_desperdicio        REAL,               -- Peso de merma neta (kg)
    costo_desperdicio_usd REAL,               -- Costo de la tela desperdiciada ($ USD)
    porcentaje_merma      REAL,               -- % de merma final
    
    -- 4. Regla del 30% (Franja Devuelta al Rollo sin costo):
    area_devuelta_rollo_m2 REAL   DEFAULT 0,  -- Superficie no cortada devuelta (m²)
    costo_devuelto_usd     REAL   DEFAULT 0,  -- Dinero no cobrado devuelto a inventario
    
    -- 5. R15: Corte Compartido / Supermoldes:
    moldes_juntados_r15   INTEGER DEFAULT 0,  -- Moldes fusionados en borde recto
    longitud_compartida_m REAL    DEFAULT 0,  -- Metros de navaja/corte ahorrados
    
    -- 6. Respaldo íntegro e inmutable del cálculo:
    reporte_completo_json TEXT,               -- Objeto JSON íntegro generado por el motor
    fecha_registro        DATETIME DEFAULT CURRENT_TIMESTAMP,
    activo                INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    
    FOREIGN KEY (idEjecucion) REFERENCES Ejecucion(idEjecucion)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    FOREIGN KEY (idLienzo) REFERENCES Lienzo(idLienzo)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

-- TABLA: ArchivoEjecucion
CREATE TABLE ArchivoEjecucion (
  idArchivo INTEGER PRIMARY KEY AUTOINCREMENT,
  idEjecucion INTEGER NOT NULL REFERENCES Ejecucion(idEjecucion) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK (tipo IN ('pdf','svg')),
  plantilla INTEGER,
  ruta TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- TABLA: Configuracion
CREATE TABLE Configuracion (
  clave TEXT PRIMARY KEY,
  valor_json TEXT NOT NULL CHECK(json_valid(valor_json)),
  actualizado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- TABLA: MigracionDatos
CREATE TABLE MigracionDatos (
  clave TEXT PRIMARY KEY,
  origen_json TEXT NOT NULL CHECK(json_valid(origen_json)),
  resumen_json TEXT NOT NULL CHECK(json_valid(resumen_json)),
  creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- TABLA: _sqlx_migrations
CREATE TABLE _sqlx_migrations (
    version BIGINT PRIMARY KEY,
    description TEXT NOT NULL,
    installed_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    success BOOLEAN NOT NULL,
    checksum BLOB NOT NULL,
    execution_time BIGINT NOT NULL
);

-- INDEXES
-- idx_archivo_ejecucion
CREATE INDEX idx_archivo_ejecucion ON ArchivoEjecucion(idEjecucion);

-- idx_detcorte_lienzo
CREATE INDEX idx_detcorte_lienzo    ON DetalleCorte(idLienzo);

-- idx_detcorte_molde
CREATE INDEX idx_detcorte_molde     ON DetalleCorte(idMolde);

-- idx_ejecucion_fecha
CREATE INDEX idx_ejecucion_fecha ON Ejecucion(fecha_hora DESC, idEjecucion DESC);

-- idx_ejecucion_plan_uid
CREATE UNIQUE INDEX idx_ejecucion_plan_uid ON Ejecucion(plan_uid) WHERE plan_uid IS NOT NULL;

-- idx_lienzo_ejecucion
CREATE INDEX idx_lienzo_ejecucion   ON Lienzo(idEjecucion);

-- idx_lienzo_rollo
CREATE INDEX idx_lienzo_rollo       ON Lienzo(idRollo);

-- idx_material_local
CREATE UNIQUE INDEX idx_material_local ON Material(clave_local) WHERE clave_local IS NOT NULL;

-- idx_material_nombre_activo
CREATE UNIQUE INDEX idx_material_nombre_activo 
ON Material(nombre) 
WHERE activo = 1;

-- idx_molde_local
CREATE INDEX idx_molde_local ON Molde(idProductoTalla, clave_local) WHERE clave_local IS NOT NULL;

-- idx_molde_prodtalla
CREATE INDEX idx_molde_prodtalla    ON Molde(idProductoTalla);

-- idx_prodtalla_activo
CREATE UNIQUE INDEX idx_prodtalla_activo 
ON ProductoTalla(idProducto, idTalla) 
WHERE activo = 1;

-- idx_prodtalla_producto
CREATE INDEX idx_prodtalla_producto ON ProductoTalla(idProducto);

-- idx_prodtalla_talla
CREATE INDEX idx_prodtalla_talla    ON ProductoTalla(idTalla);

-- idx_producto_local
CREATE UNIQUE INDEX idx_producto_local ON Producto(clave_local) WHERE clave_local IS NOT NULL;

-- idx_producto_sku_activo
CREATE UNIQUE INDEX idx_producto_sku_activo 
ON Producto(sku) 
WHERE activo = 1 AND sku IS NOT NULL;

-- idx_registro_ejecucion
CREATE INDEX idx_registro_ejecucion ON Registro(idEjecucion);

-- idx_rollo_local
CREATE UNIQUE INDEX idx_rollo_local ON Rollo(clave_local) WHERE clave_local IS NOT NULL;

-- idx_rollo_lote_activo
CREATE UNIQUE INDEX idx_rollo_lote_activo 
ON Rollo(lote) 
WHERE activo = 1 AND lote IS NOT NULL;

-- idx_rollo_material
CREATE INDEX idx_rollo_material     ON Rollo(idMaterial);

-- idx_solejec_ejecucion
CREATE INDEX idx_solejec_ejecucion  ON SolEjec(idEjecucion);

-- idx_solejec_prodtalla
CREATE INDEX idx_solejec_prodtalla  ON SolEjec(idProductoTalla);

-- idx_talla_num_activo
CREATE UNIQUE INDEX idx_talla_num_activo 
ON Talla(numTalla) 
WHERE activo = 1;

-- VIEWS
-- v_historial_ejecuciones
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

-- v_materiales_activos
CREATE VIEW v_materiales_activos AS
SELECT idMaterial, nombre, tipo, color, gramaje, costo_m2, creado_en
FROM Material
WHERE activo = 1;

-- v_moldes_activos
CREATE VIEW v_moldes_activos AS
SELECT m.idMolde, m.idProductoTalla, p.nomProd, t.numTalla,
       m.Nom_Mol, m.Cantidad, m.Ancho, m.Alto, m.Rotaciones, m.Color,
       m.fabric_id, m.rutaSvg, m.svgPath
FROM Molde m
JOIN ProductoTalla pt ON m.idProductoTalla = pt.idProdTalla AND pt.activo = 1
JOIN Producto p ON pt.idProducto = p.idProducto AND p.activo = 1
JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
WHERE m.activo = 1;

-- v_productos_activos
CREATE VIEW v_productos_activos AS
SELECT p.idProducto, p.nomProd, p.sku, p.categoria, p.descripcion, p.prioridad_defecto, p.esUsuario,
       pt.idProdTalla, t.idTalla, t.numTalla
FROM Producto p
JOIN ProductoTalla pt ON p.idProducto = pt.idProducto AND pt.activo = 1
JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
WHERE p.activo = 1;

-- v_reportes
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

-- v_rollos_activos
CREATE VIEW v_rollos_activos AS
SELECT r.idRollo,r.idMaterial,m.nombre AS material_nombre,m.tipo AS material_tipo,
       r.lote,r.longRollo,r.anchoRollo,r.restante,r.costoTotal,r.estado,r.fecha_ingreso,r.ubicacion,r.clave_local
FROM Rollo r JOIN Material m ON m.idMaterial=r.idMaterial WHERE r.activo=1 AND m.activo=1;
