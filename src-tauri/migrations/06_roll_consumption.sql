-- A saved layout is a proposal. Inventory changes only on explicit cut confirmation.
CREATE TABLE MovimientoRollo (
    idEjecucion INTEGER NOT NULL REFERENCES Ejecucion(idEjecucion),
    idRollo INTEGER NOT NULL REFERENCES Rollo(idRollo),
    material_nombre TEXT NOT NULL,
    lote TEXT NOT NULL,
    metros REAL NOT NULL CHECK(metros > 0),
    restante_antes REAL NOT NULL CHECK(restante_antes >= 0),
    restante_despues REAL NOT NULL CHECK(restante_despues >= 0),
    confirmado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(idEjecucion,idRollo)
);
CREATE INDEX idx_movimiento_rollo ON MovimientoRollo(idRollo,confirmado_en);
-- Preserve the previous inventory alert threshold, now configurable in SQLite.
INSERT INTO Configuracion(clave,valor_json) VALUES('inventory.low_stock_m','15')
ON CONFLICT(clave) DO NOTHING;
