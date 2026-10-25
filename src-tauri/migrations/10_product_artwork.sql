ALTER TABLE Molde ADD COLUMN geometria_version INTEGER NOT NULL DEFAULT 0;
CREATE TABLE MoldeGeometriaRevision (
 idRevision INTEGER PRIMARY KEY AUTOINCREMENT,
 idMolde INTEGER NOT NULL REFERENCES Molde(idMolde),
 version INTEGER NOT NULL,
 anterior_json TEXT NOT NULL CHECK(json_valid(anterior_json)),
 nuevo_json TEXT NOT NULL CHECK(json_valid(nuevo_json)),
 creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(idMolde,version)
);
CREATE TABLE ProductoImagen (
 idProducto INTEGER PRIMARY KEY REFERENCES Producto(idProducto),
 modo TEXT NOT NULL DEFAULT 'auto' CHECK(modo IN ('auto','molde','imagen')),
 idMolde INTEGER REFERENCES Molde(idMolde),
 imagen_data TEXT,
 actualizado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((modo='auto' AND idMolde IS NULL AND imagen_data IS NULL)
 OR (modo='molde' AND idMolde IS NOT NULL AND imagen_data IS NULL)
 OR (modo='imagen' AND idMolde IS NULL AND imagen_data LIKE 'data:image/%'))
);
