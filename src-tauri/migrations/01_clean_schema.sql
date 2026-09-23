-- ============================================================
-- MODELO FÍSICO V2 (ESQUEMA LIMPIO PARA DISTRIBUCIÓN)
-- Sistema de Optimización y Corte Textil DoliOp Studio
-- Motor: SQLite
-- Trazabilidad: Eliminación y Edición Lógica (Soft Delete + Partial Unique Indexes)
-- Persistencia: Registro Total de Ejecuciones (Multi-Tela, Métricas y Planos SVG)
-- ============================================================

-- Habilitar soporte estricto de claves foráneas en SQLite
PRAGMA foreign_keys = ON;

-- ============================================================
-- TABLA: Material
-- Descripción: Catálogo maestro de tipos de telas/textiles.
-- ============================================================
CREATE TABLE IF NOT EXISTS Material (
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
);

-- Evita nombres duplicados únicamente entre materiales ACTIVOS
CREATE UNIQUE INDEX IF NOT EXISTS idx_material_nombre_activo 
ON Material(nombre) 
WHERE activo = 1;


-- ============================================================
-- TABLA: Rollo
-- Descripción: Inventario físico de rollos de tela disponibles.
-- ============================================================
CREATE TABLE IF NOT EXISTS Rollo (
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
    eliminado_en  DATETIME NULL,
    
    FOREIGN KEY (idMaterial) REFERENCES Material(idMaterial)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- Evita lotes duplicados entre rollos activos
CREATE UNIQUE INDEX IF NOT EXISTS idx_rollo_lote_activo 
ON Rollo(lote) 
WHERE activo = 1 AND lote IS NOT NULL;


-- ============================================================
-- TABLA: Producto
-- Descripción: Catálogo de prendas de confección (polos, shorts, gorros, etc.)
-- ============================================================
CREATE TABLE IF NOT EXISTS Producto (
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
);

-- Permite reutilizar el mismo SKU o nombre si el anterior fue borrado lógicamente
CREATE UNIQUE INDEX IF NOT EXISTS idx_producto_sku_activo 
ON Producto(sku) 
WHERE activo = 1 AND sku IS NOT NULL;


-- ============================================================
-- TABLA: Talla
-- Descripción: Catálogo de tallas comerciales o industriales.
-- ============================================================
CREATE TABLE IF NOT EXISTS Talla (
    idTalla       INTEGER PRIMARY KEY AUTOINCREMENT,
    numTalla      TEXT    NOT NULL,   -- T-4, T-6, T-8, T-S, T-M, T-L, T-XL, etc.
    activo        INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en     DATETIME DEFAULT CURRENT_TIMESTAMP,
    eliminado_en  DATETIME NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_talla_num_activo 
ON Talla(numTalla) 
WHERE activo = 1;


-- ============================================================
-- TABLA: ProductoTalla
-- Descripción: Vincula productos con sus tallas habilitadas.
-- ============================================================
CREATE TABLE IF NOT EXISTS ProductoTalla (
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

-- Evita asociar la misma talla activa dos veces al mismo producto
CREATE UNIQUE INDEX IF NOT EXISTS idx_prodtalla_activo 
ON ProductoTalla(idProducto, idTalla) 
WHERE activo = 1;


-- ============================================================
-- TABLA: Molde
-- Descripción: Piezas de moldería SVG requeridas por producto y talla.
-- ============================================================
CREATE TABLE IF NOT EXISTS Molde (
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
    eliminado_en    DATETIME NULL,
    
    FOREIGN KEY (idProductoTalla) REFERENCES ProductoTalla(idProdTalla)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);


-- ============================================================
-- TABLA: Ejecucion
-- Descripción: Cabecera inmutable de cada corrida del motor de corte.
-- ============================================================
CREATE TABLE IF NOT EXISTS Ejecucion (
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
);


-- ============================================================
-- TABLA: Lienzo
-- Descripción: Lienzos de tendido y corte físico calculados en la ejecución.
--              Soporta múltiples lienzos (Tela Principal, Secundaria, etc.).
-- ============================================================
CREATE TABLE IF NOT EXISTS Lienzo (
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
    
    activo               INTEGER DEFAULT 1 CHECK (activo IN (0, 1)),
    
    FOREIGN KEY (idEjecucion) REFERENCES Ejecucion(idEjecucion)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    FOREIGN KEY (idRollo) REFERENCES Rollo(idRollo)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);


-- ============================================================
-- TABLA: DetalleCorte
-- Descripción: Desglose de cada molde acomodado en un lienzo específico.
-- ============================================================
CREATE TABLE IF NOT EXISTS DetalleCorte (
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


-- ============================================================
-- TABLA: SolEjec
-- Descripción: Solicitudes de fabricación que alimentaron la ejecución.
--              Registra Prenda Principal (P1) y Prenda de Relleno (P2).
-- ============================================================
CREATE TABLE IF NOT EXISTS SolEjec (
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


-- ============================================================
-- TABLA: Registro
-- Descripción: Balance Integral de Materiales y Costeo por Tela.
--              Permite 1 a N registros por Ejecución (soporta multi-tela).
-- ============================================================
CREATE TABLE IF NOT EXISTS Registro (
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


-- ============================================================
-- ÍNDICES DE RENDIMIENTO (OPTIMIZACIÓN DE BÚSQUEDAS)
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_rollo_material     ON Rollo(idMaterial);
CREATE INDEX IF NOT EXISTS idx_lienzo_rollo       ON Lienzo(idRollo);
CREATE INDEX IF NOT EXISTS idx_lienzo_ejecucion   ON Lienzo(idEjecucion);
CREATE INDEX IF NOT EXISTS idx_prodtalla_producto ON ProductoTalla(idProducto);
CREATE INDEX IF NOT EXISTS idx_prodtalla_talla    ON ProductoTalla(idTalla);
CREATE INDEX IF NOT EXISTS idx_molde_prodtalla    ON Molde(idProductoTalla);
CREATE INDEX IF NOT EXISTS idx_detcorte_lienzo    ON DetalleCorte(idLienzo);
CREATE INDEX IF NOT EXISTS idx_detcorte_molde     ON DetalleCorte(idMolde);
CREATE INDEX IF NOT EXISTS idx_solejec_prodtalla  ON SolEjec(idProductoTalla);
CREATE INDEX IF NOT EXISTS idx_solejec_ejecucion  ON SolEjec(idEjecucion);
CREATE INDEX IF NOT EXISTS idx_registro_ejecucion ON Registro(idEjecucion);


-- ============================================================
-- VISTAS SQL PARA CONSULTAS ACTIVAS (ABSTRACCIÓN DE SOFT DELETE)
-- ============================================================

-- Vista: Materiales vigentes
CREATE VIEW IF NOT EXISTS v_materiales_activos AS
SELECT idMaterial, nombre, tipo, color, gramaje, costo_m2, creado_en
FROM Material
WHERE activo = 1;

-- Vista: Rollos en stock activo
CREATE VIEW IF NOT EXISTS v_rollos_activos AS
SELECT r.idRollo, r.idMaterial, m.nombre AS material_nombre, m.tipo AS material_tipo,
       r.lote, r.longRollo, r.anchoRollo, r.restante, r.costoTotal, r.estado, r.fecha_ingreso
FROM Rollo r
JOIN Material m ON r.idMaterial = m.idMaterial
WHERE r.activo = 1 AND m.activo = 1;

-- Vista: Catálogo de productos activos con sus tallas
CREATE VIEW IF NOT EXISTS v_productos_activos AS
SELECT p.idProducto, p.nomProd, p.sku, p.categoria, p.descripcion, p.prioridad_defecto, p.esUsuario,
       pt.idProdTalla, t.idTalla, t.numTalla
FROM Producto p
JOIN ProductoTalla pt ON p.idProducto = pt.idProducto AND pt.activo = 1
JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
WHERE p.activo = 1;

-- Vista: Moldes activos listos para cálculo
CREATE VIEW IF NOT EXISTS v_moldes_activos AS
SELECT m.idMolde, m.idProductoTalla, p.nomProd, t.numTalla,
       m.Nom_Mol, m.Cantidad, m.Ancho, m.Alto, m.Rotaciones, m.Color,
       m.fabric_id, m.rutaSvg, m.svgPath
FROM Molde m
JOIN ProductoTalla pt ON m.idProductoTalla = pt.idProdTalla AND pt.activo = 1
JOIN Producto p ON pt.idProducto = p.idProducto AND p.activo = 1
JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
WHERE m.activo = 1;

-- Vista: Resumen de historial de ejecuciones para el Dashboard
CREATE VIEW IF NOT EXISTS v_historial_ejecuciones AS
SELECT 
    e.idEjecucion, 
    e.fecha_hora, 
    e.motor, 
    e.estado,
    (SELECT COUNT(*) FROM Lienzo l WHERE l.idEjecucion = e.idEjecucion AND l.activo = 1) AS total_lienzos,
    (SELECT COALESCE(MAX(r.prendas_producidas), 0) FROM Registro r WHERE r.idEjecucion = e.idEjecucion AND r.activo = 1) AS total_prendas,
    (SELECT ROUND(AVG(r.porcentaje_util), 2) FROM Registro r WHERE r.idEjecucion = e.idEjecucion AND r.activo = 1) AS promedio_aprovechamiento,
    (SELECT ROUND(SUM(COALESCE(r.costo_util_usd, 0) + COALESCE(r.costo_desperdicio_usd, 0)), 2) FROM Registro r WHERE r.idEjecucion = e.idEjecucion AND r.activo = 1) AS costo_total_usd,
    (SELECT ROUND(SUM(COALESCE(r.area_devuelta_rollo_m2, 0)), 3) FROM Registro r WHERE r.idEjecucion = e.idEjecucion AND r.activo = 1) AS m2_devueltos_rollo,
    (SELECT COALESCE(SUM(r.moldes_juntados_r15), 0) FROM Registro r WHERE r.idEjecucion = e.idEjecucion AND r.activo = 1) AS total_moldes_juntados
FROM Ejecucion e
WHERE e.activo = 1;

-- ============================================================
-- CATÁLOGO BASE DE MEDIDAS (TALLAS ESTÁNDAR DE SISTEMA)
-- Nota: Solo se precargan las etiquetas de tallas estándar.
-- Materiales, Rollos, Prendas, Moldes y Cortes inician en CERO (BD Limpia).
-- ============================================================
INSERT OR IGNORE INTO Talla (idTalla, numTalla) VALUES
(1, 'T-4'), (2, 'T-6'), (3, 'T-8'), (4, 'T-10'), (5, 'T-12'), (6, 'T-14'), (7, 'T-16'),
(8, 'T-S'), (9, 'T-M'), (10, 'T-L'), (11, 'T-XL'), (12, 'T-XXL');
