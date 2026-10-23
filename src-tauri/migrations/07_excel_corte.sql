CREATE TABLE CorteArchivo (
    idExcel INTEGER PRIMARY KEY AUTOINCREMENT,
    ruta TEXT NOT NULL UNIQUE,
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE CorteExportacion (
    idExportacion INTEGER PRIMARY KEY AUTOINCREMENT,
    idExcel INTEGER NOT NULL REFERENCES CorteArchivo(idExcel) ON DELETE RESTRICT,
    idEjecucion INTEGER NOT NULL REFERENCES Ejecucion(idEjecucion) ON DELETE RESTRICT,
    lote TEXT NOT NULL,
    payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
    estado TEXT NOT NULL CHECK(estado IN ('PENDIENTE','COMPLETADO')),
    huella_antes TEXT NOT NULL,
    huella_despues TEXT,
    preparado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    confirmado_en TEXT,
    UNIQUE(idExcel,idEjecucion)
);
CREATE TABLE CorteVinculo (
    idExcel INTEGER NOT NULL REFERENCES CorteArchivo(idExcel) ON DELETE RESTRICT,
    clave_solicitud TEXT NOT NULL,
    variante_json TEXT NOT NULL CHECK(json_valid(variante_json)),
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY(idExcel,clave_solicitud)
);
