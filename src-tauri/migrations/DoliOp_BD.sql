-- ============================================================
-- MODELO FÍSICO - Sistema de Gestión de Corte de Materiales
-- Motor: SQLite
-- Autor: Generado a partir del Modelo Entidad-Relación
-- Fecha: 2026-09-18
-- ============================================================

-- Habilitar soporte de claves foráneas en SQLite
PRAGMA foreign_keys = ON;

-- ============================================================
-- TABLA: Material
-- Descripción: Almacena los tipos de materiales disponibles
--              para la producción (telas, textiles, etc.)
-- ============================================================
CREATE TABLE IF NOT EXISTS Material (
    idMaterial   INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre       TEXT    NOT NULL,
    gramaje      REAL,
    Costo_M      REAL    -- Costo por metro del material
);

-- ============================================================
-- TABLA: Rollo
-- Descripción: Representa los rollos físicos de material
--              disponibles en inventario.
-- ============================================================
CREATE TABLE IF NOT EXISTS Rollo (
    idRollo      INTEGER PRIMARY KEY AUTOINCREMENT,
    idMaterial   INTEGER NOT NULL,
    longRollo    REAL    NOT NULL,   -- Longitud total del rollo (metros)
    anchoRollo   REAL    NOT NULL,   -- Ancho del rollo (metros)
    costoTotal   REAL,               -- Costo total del rollo
    restante     REAL,               -- Metros restantes del rollo
    FOREIGN KEY (idMaterial) REFERENCES Material(idMaterial)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ============================================================
-- TABLA: Ejecucion
-- Descripción: Registra cada ejecución del motor de corte
--              con sus parámetros de configuración.
-- ============================================================
CREATE TABLE IF NOT EXISTS Ejecucion (
    idEjecucion         INTEGER PRIMARY KEY AUTOINCREMENT,
    motorMent           TEXT,    -- Tipo de motor de mentorización
    iterMotor           INTEGER, -- Número de iteraciones del motor
    logRedondeo         INTEGER, -- Flag de redondeo logarítmico
    porcentajeReciclado REAL,    -- Porcentaje de material reciclado
    metrosCReciclado    REAL     -- Metros cuadrados reciclados
);

-- ============================================================
-- TABLA: Lienzo
-- Descripción: Representa las secciones de material cortadas
--              de un rollo para una ejecución específica.
-- ============================================================
CREATE TABLE IF NOT EXISTS Lienzo (
    idLienzo     INTEGER PRIMARY KEY AUTOINCREMENT,
    idRollo      INTEGER NOT NULL,
    idEjecucion  INTEGER NOT NULL,
    Ancho_Li     REAL,    -- Ancho del lienzo
    Alto_Li      REAL,    -- Alto del lienzo
    Metros_ut    REAL,    -- Metros utilizados
    sepFx        REAL,    -- Separación fija entre piezas
    lngSupMoldea REAL,    -- Longitud de superficie moldeada
    FOREIGN KEY (idRollo) REFERENCES Rollo(idRollo)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    FOREIGN KEY (idEjecucion) REFERENCES Ejecucion(idEjecucion)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ============================================================
-- TABLA: Producto
-- Descripción: Catálogo de productos que se fabrican.
-- ============================================================
CREATE TABLE IF NOT EXISTS Producto (
    idProducto   INTEGER PRIMARY KEY AUTOINCREMENT,
    nomProd      TEXT    NOT NULL   -- Nombre del producto
);

-- ============================================================
-- TABLA: Talla
-- Descripción: Catálogo de tallas disponibles.
-- ============================================================
CREATE TABLE IF NOT EXISTS Talla (
    idTalla      INTEGER PRIMARY KEY AUTOINCREMENT,
    numTalla     TEXT    NOT NULL   -- Identificador de la talla (S, M, L, XL, etc.)
);

-- ============================================================
-- TABLA: ProductoTalla
-- Descripción: Tabla intermedia que relaciona productos
--              con sus tallas disponibles.
-- ============================================================
CREATE TABLE IF NOT EXISTS ProductoTalla (
    idProdTalla  INTEGER PRIMARY KEY AUTOINCREMENT,
    idProducto   INTEGER NOT NULL,
    idTalla      INTEGER NOT NULL,
    UNIQUE(idProducto, idTalla),  -- Evita duplicados de combinación
    FOREIGN KEY (idProducto) REFERENCES Producto(idProducto)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    FOREIGN KEY (idTalla) REFERENCES Talla(idTalla)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ============================================================
-- TABLA: Molde
-- Descripción: Define los moldes (patrones de corte) para
--              cada combinación de producto y talla.
-- ============================================================
CREATE TABLE IF NOT EXISTS Molde (
    idMolde         INTEGER PRIMARY KEY AUTOINCREMENT,
    idProductoTalla INTEGER NOT NULL,
    Nom_Mol         TEXT,      -- Nombre del molde
    Cantidad        INTEGER,   -- Cantidad de piezas del molde
    Ancho           REAL,      -- Ancho del molde
    Alto            REAL,      -- Alto del molde
    Rotaciones      INTEGER,   -- Número de rotaciones permitidas
    Color           TEXT,      -- Color identificador del molde
    FOREIGN KEY (idProductoTalla) REFERENCES ProductoTalla(idProdTalla)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ============================================================
-- TABLA: DetalleCorte
-- Descripción: Detalle de cada corte realizado sobre un
--              lienzo usando un molde específico.
-- ============================================================
CREATE TABLE IF NOT EXISTS DetalleCorte (
    idCorte      INTEGER PRIMARY KEY AUTOINCREMENT,
    idLienzo     INTEGER NOT NULL,
    idMolde      INTEGER NOT NULL,
    etapa        INTEGER,    -- Etapa del proceso de corte
    cantidad     INTEGER,    -- Cantidad de piezas cortadas
    rutaSvg      TEXT,       -- Ruta al archivo SVG del patrón
    FOREIGN KEY (idLienzo) REFERENCES Lienzo(idLienzo)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    FOREIGN KEY (idMolde) REFERENCES Molde(idMolde)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ============================================================
-- TABLA: SolEjec
-- Descripción: Solicitudes de ejecución que vinculan un
--              producto-talla con una ejecución de corte.
-- ============================================================
CREATE TABLE IF NOT EXISTS SolEjec (
    idSolEjec       INTEGER PRIMARY KEY AUTOINCREMENT,
    idProductoTalla INTEGER NOT NULL,
    idEjecucion     INTEGER NOT NULL,
    prioridad       INTEGER,   -- Nivel de prioridad (1=alta, 2=media, etc.)
    cantidadSol     INTEGER,   -- Cantidad solicitada de piezas
    FOREIGN KEY (idProductoTalla) REFERENCES ProductoTalla(idProdTalla)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    FOREIGN KEY (idEjecucion) REFERENCES Ejecucion(idEjecucion)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ============================================================
-- TABLA: Registro
-- Descripción: Registro de resultados y métricas de cada
--              ejecución de corte. Relación 1:1 con Ejecucion.
-- ============================================================
CREATE TABLE IF NOT EXISTS Registro (
    id_registro           INTEGER PRIMARY KEY AUTOINCREMENT,
    idEjecucion           INTEGER NOT NULL UNIQUE,  -- UNIQUE para garantizar relación 1:1
    Fecha                 TEXT    NOT NULL,          -- Formato: YYYY-MM-DD
    Hora                  TEXT    NOT NULL,          -- Formato: HH:MM:SS
    porcentajeUtil        REAL,     -- % de material aprovechado
    kgUtil                REAL,     -- Kilogramos utilizados
    gananciaUtil          REAL,     -- Ganancia por material utilizado
    porcentajeRecuperado  REAL,     -- % de material recuperado
    gananciaRecuperado    REAL,     -- Ganancia por material recuperado
    kgRecuperado          REAL,     -- Kilogramos recuperados
    porcentajeDesperdicio REAL,     -- % de material desperdiciado
    kgDesperdicio         REAL,     -- Kilogramos desperdiciados
    costoDesperdicio      REAL,     -- Costo del desperdicio
    nuevoPctDesperdicio   REAL,     -- Nuevo % de desperdicio (post-reciclaje)
    gananciaReciclado     REAL,     -- Ganancia por reciclaje
    nuevoKgDesperdicio    REAL,     -- Nuevos kg de desperdicio (post-reciclaje)
    nuevoCostoDesperdicio REAL,     -- Nuevo costo de desperdicio (post-reciclaje)
    FOREIGN KEY (idEjecucion) REFERENCES Ejecucion(idEjecucion)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ============================================================
-- ÍNDICES PARA OPTIMIZACIÓN DE CONSULTAS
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
-- DATOS DE EJEMPLO (TUPLAS)
-- ============================================================

-- Materiales
INSERT INTO Material (nombre, gramaje, Costo_M) VALUES ('Tela Algodón 100%', 180.0, 25.50);
INSERT INTO Material (nombre, gramaje, Costo_M) VALUES ('Tela Poliéster', 150.0, 18.00);
INSERT INTO Material (nombre, gramaje, Costo_M) VALUES ('Tela Mezclilla', 320.0, 42.00);
INSERT INTO Material (nombre, gramaje, Costo_M) VALUES ('Tela Lino', 200.0, 55.00);

-- Rollos
INSERT INTO Rollo (idMaterial, longRollo, anchoRollo, costoTotal, restante) VALUES (1, 100.0, 1.50, 2550.00, 72.5);
INSERT INTO Rollo (idMaterial, longRollo, anchoRollo, costoTotal, restante) VALUES (1, 80.0, 1.50, 2040.00, 80.0);
INSERT INTO Rollo (idMaterial, longRollo, anchoRollo, costoTotal, restante) VALUES (2, 120.0, 1.40, 2160.00, 95.0);
INSERT INTO Rollo (idMaterial, longRollo, anchoRollo, costoTotal, restante) VALUES (3, 60.0, 1.60, 2520.00, 45.0);

-- Ejecuciones
INSERT INTO Ejecucion (motorMent, iterMotor, logRedondeo, porcentajeReciclado, metrosCReciclado) VALUES ('Motor_A', 1000, 1, 12.5, 3.40);
INSERT INTO Ejecucion (motorMent, iterMotor, logRedondeo, porcentajeReciclado, metrosCReciclado) VALUES ('Motor_B', 1500, 0, 8.0, 2.10);
INSERT INTO Ejecucion (motorMent, iterMotor, logRedondeo, porcentajeReciclado, metrosCReciclado) VALUES ('Motor_A', 2000, 1, 15.0, 5.20);

-- Lienzos
INSERT INTO Lienzo (idRollo, idEjecucion, Ancho_Li, Alto_Li, Metros_ut, sepFx, lngSupMoldea) VALUES (1, 1, 1.50, 3.00, 4.50, 0.02, 4.20);
INSERT INTO Lienzo (idRollo, idEjecucion, Ancho_Li, Alto_Li, Metros_ut, sepFx, lngSupMoldea) VALUES (1, 1, 1.50, 2.50, 3.75, 0.02, 3.50);
INSERT INTO Lienzo (idRollo, idEjecucion, Ancho_Li, Alto_Li, Metros_ut, sepFx, lngSupMoldea) VALUES (3, 2, 1.40, 4.00, 5.60, 0.03, 5.30);

-- Productos
INSERT INTO Producto (nomProd) VALUES ('Camisa Formal');
INSERT INTO Producto (nomProd) VALUES ('Pantalón Casual');
INSERT INTO Producto (nomProd) VALUES ('Falda Corta');
INSERT INTO Producto (nomProd) VALUES ('Chaleco');

-- Tallas
INSERT INTO Talla (numTalla) VALUES ('S');
INSERT INTO Talla (numTalla) VALUES ('M');
INSERT INTO Talla (numTalla) VALUES ('L');
INSERT INTO Talla (numTalla) VALUES ('XL');

-- ProductoTalla
INSERT INTO ProductoTalla (idProducto, idTalla) VALUES (1, 1);  -- Camisa S
INSERT INTO ProductoTalla (idProducto, idTalla) VALUES (1, 2);  -- Camisa M
INSERT INTO ProductoTalla (idProducto, idTalla) VALUES (1, 3);  -- Camisa L
INSERT INTO ProductoTalla (idProducto, idTalla) VALUES (2, 2);  -- Pantalón M
INSERT INTO ProductoTalla (idProducto, idTalla) VALUES (2, 3);  -- Pantalón L
INSERT INTO ProductoTalla (idProducto, idTalla) VALUES (3, 1);  -- Falda S
INSERT INTO ProductoTalla (idProducto, idTalla) VALUES (4, 2);  -- Chaleco M

-- Moldes
INSERT INTO Molde (idProductoTalla, Nom_Mol, Cantidad, Ancho, Alto, Rotaciones, Color) VALUES (1, 'Manga_Izq_S', 2, 0.30, 0.55, 2, '#FF5733');
INSERT INTO Molde (idProductoTalla, Nom_Mol, Cantidad, Ancho, Alto, Rotaciones, Color) VALUES (1, 'Cuerpo_S', 1, 0.60, 0.70, 1, '#33FF57');
INSERT INTO Molde (idProductoTalla, Nom_Mol, Cantidad, Ancho, Alto, Rotaciones, Color) VALUES (2, 'Cuerpo_M', 1, 0.65, 0.75, 1, '#3357FF');
INSERT INTO Molde (idProductoTalla, Nom_Mol, Cantidad, Ancho, Alto, Rotaciones, Color) VALUES (4, 'Pierna_M', 2, 0.35, 0.95, 2, '#FF33A1');
INSERT INTO Molde (idProductoTalla, Nom_Mol, Cantidad, Ancho, Alto, Rotaciones, Color) VALUES (6, 'Panel_Falda_S', 4, 0.25, 0.45, 4, '#A1FF33');

-- DetalleCorte
INSERT INTO DetalleCorte (idLienzo, idMolde, etapa, cantidad, rutaSvg) VALUES (1, 1, 1, 4, '/cortes/ejec1/manga_izq_s.svg');
INSERT INTO DetalleCorte (idLienzo, idMolde, etapa, cantidad, rutaSvg) VALUES (1, 2, 1, 2, '/cortes/ejec1/cuerpo_s.svg');
INSERT INTO DetalleCorte (idLienzo, idMolde, etapa, cantidad, rutaSvg) VALUES (2, 3, 1, 3, '/cortes/ejec1/cuerpo_m.svg');
INSERT INTO DetalleCorte (idLienzo, idMolde, etapa, cantidad, rutaSvg) VALUES (3, 4, 1, 6, '/cortes/ejec2/pierna_m.svg');

-- Solicitudes de Ejecución
INSERT INTO SolEjec (idProductoTalla, idEjecucion, prioridad, cantidadSol) VALUES (1, 1, 1, 50);
INSERT INTO SolEjec (idProductoTalla, idEjecucion, prioridad, cantidadSol) VALUES (2, 1, 2, 30);
INSERT INTO SolEjec (idProductoTalla, idEjecucion, prioridad, cantidadSol) VALUES (4, 2, 1, 40);
INSERT INTO SolEjec (idProductoTalla, idEjecucion, prioridad, cantidadSol) VALUES (6, 3, 1, 25);

-- Registros
INSERT INTO Registro (idEjecucion, Fecha, Hora, porcentajeUtil, kgUtil, gananciaUtil, porcentajeRecuperado, gananciaRecuperado, kgRecuperado, porcentajeDesperdicio, kgDesperdicio, costoDesperdicio, nuevoPctDesperdicio, gananciaReciclado, nuevoKgDesperdicio, nuevoCostoDesperdicio)
VALUES (1, '2026-09-15', '08:30:00', 78.5, 12.40, 350.00, 10.0, 45.00, 1.58, 11.5, 1.82, 28.50, 5.0, 22.00, 0.79, 12.30);

INSERT INTO Registro (idEjecucion, Fecha, Hora, porcentajeUtil, kgUtil, gananciaUtil, porcentajeRecuperado, gananciaRecuperado, kgRecuperado, porcentajeDesperdicio, kgDesperdicio, costoDesperdicio, nuevoPctDesperdicio, gananciaReciclado, nuevoKgDesperdicio, nuevoCostoDesperdicio)
VALUES (2, '2026-09-16', '10:15:00', 82.0, 18.50, 520.00, 8.5, 38.00, 1.92, 9.5, 2.14, 35.00, 4.2, 18.50, 0.95, 15.60);

INSERT INTO Registro (idEjecucion, Fecha, Hora, porcentajeUtil, kgUtil, gananciaUtil, porcentajeRecuperado, gananciaRecuperado, kgRecuperado, porcentajeDesperdicio, kgDesperdicio, costoDesperdicio, nuevoPctDesperdicio, gananciaReciclado, nuevoKgDesperdicio, nuevoCostoDesperdicio)
VALUES (3, '2026-09-17', '14:00:00', 85.0, 22.10, 680.00, 7.0, 32.00, 1.82, 8.0, 2.08, 32.00, 3.5, 28.00, 0.91, 14.00);
