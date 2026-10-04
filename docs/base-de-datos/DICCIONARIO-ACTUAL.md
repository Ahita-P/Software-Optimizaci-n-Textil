# Diccionario de la base instalada

Extraído el 3 de octubre de 2026 en modo de solo lectura. Tipos y valores predeterminados son los de SQLite.

PK = clave primaria; FK = clave foránea. Las FK no crean filas automáticamente. Los campos JSON son columnas TEXT.

La nulabilidad refleja el DDL. SQLite asigna un ID al insertar NULL en una PK INTEGER; una PK TEXT sin NOT NULL puede admitir NULL en una tabla rowid.

## Relaciones verificadas

| Código | Clave foránea real | Referencia | Padre por fila hija | Hijas por padre | Borrado del padre |
|---|---|---|---|---|---|
| R01 | `ProductoTalla.idProducto` | `Producto.idProducto` | 1 | 0..N | `RESTRICT` |
| R02 | `ProductoTalla.idTalla` | `Talla.idTalla` | 1 | 0..N | `RESTRICT` |
| R03 | `Molde.idProductoTalla` | `ProductoTalla.idProdTalla` | 1 | 0..N | `RESTRICT` |
| R04 | `Rollo.idMaterial` | `Material.idMaterial` | 1 | 0..N | `RESTRICT` |
| R05 | `SolEjec.idEjecucion` | `Ejecucion.idEjecucion` | 1 | 0..N | `CASCADE` |
| R06 | `SolEjec.idProductoTalla` | `ProductoTalla.idProdTalla` | 1 | 0..N | `RESTRICT` |
| R07 | `Lienzo.idEjecucion` | `Ejecucion.idEjecucion` | 1 | 0..N | `RESTRICT` |
| R08 | `Lienzo.idRollo` | `Rollo.idRollo` | 1 | 0..N | `RESTRICT` |
| R09 | `DetalleCorte.idLienzo` | `Lienzo.idLienzo` | 1 | 0..N | `CASCADE` |
| R10 | `DetalleCorte.idMolde` | `Molde.idMolde` | 1 | 0..N | `RESTRICT` |
| R11 | `Registro.idEjecucion` | `Ejecucion.idEjecucion` | 1 | 0..N | `CASCADE` |
| R12 | `Registro.idLienzo` | `Lienzo.idLienzo` | 0..1 | 0..N | `SET NULL` |
| R13 | `ArchivoEjecucion.idEjecucion` | `Ejecucion.idEjecucion` | 1 | 0..N | `RESTRICT` |

## Producto

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idProducto` | `INTEGER` | No | PK | — |
| `nomProd` | `TEXT` | No | — | — |
| `sku` | `TEXT` | Sí | — | — |
| `categoria` | `TEXT` | Sí | — | — |
| `descripcion` | `TEXT` | Sí | — | — |
| `prioridad_defecto` | `INTEGER` | Sí | — | `1` |
| `esUsuario` | `INTEGER` | Sí | — | `1` |
| `activo` | `INTEGER` | Sí | — | `1` |
| `creado_en` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `eliminado_en` | `DATETIME` | Sí | — | — |
| `clave_local` | `TEXT` | Sí | — | — |
| `tela_descripcion` | `TEXT` | No | — | `''` |

Índices únicos: `idx_producto_local` (clave_local; parcial, ver condición en el SQL); `idx_producto_sku_activo` (sku; parcial, ver condición en el SQL).

## Talla

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idTalla` | `INTEGER` | No | PK | — |
| `numTalla` | `TEXT` | No | — | — |
| `activo` | `INTEGER` | Sí | — | `1` |
| `creado_en` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `eliminado_en` | `DATETIME` | Sí | — | — |

Índices únicos: `idx_talla_num_activo` (numTalla; parcial, ver condición en el SQL).

## ProductoTalla

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idProdTalla` | `INTEGER` | No | PK | — |
| `idProducto` | `INTEGER` | No | FK → Producto | — |
| `idTalla` | `INTEGER` | No | FK → Talla | — |
| `activo` | `INTEGER` | Sí | — | `1` |
| `creado_en` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `eliminado_en` | `DATETIME` | Sí | — | — |

Índices únicos: `idx_prodtalla_activo` (idProducto, idTalla; parcial, ver condición en el SQL).

## Molde

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idMolde` | `INTEGER` | No | PK | — |
| `idProductoTalla` | `INTEGER` | No | FK → ProductoTalla | — |
| `Nom_Mol` | `TEXT` | No | — | — |
| `Cantidad` | `INTEGER` | Sí | — | `1` |
| `Ancho` | `REAL` | Sí | — | — |
| `Alto` | `REAL` | Sí | — | — |
| `Rotaciones` | `INTEGER` | Sí | — | `2` |
| `Color` | `TEXT` | Sí | — | `'#38bdf8'` |
| `fabric_id` | `TEXT` | Sí | — | `'principal'` |
| `rutaSvg` | `TEXT` | Sí | — | — |
| `svgPath` | `TEXT` | No | — | — |
| `activo` | `INTEGER` | Sí | — | `1` |
| `creado_en` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `eliminado_en` | `DATETIME` | Sí | — | — |
| `clave_local` | `TEXT` | Sí | — | — |
| `svg_viewbox` | `TEXT` | Sí | — | — |
| `svg_contenido` | `TEXT` | Sí | — | — |
| `rotaciones_json` | `TEXT` | Sí | — | — |
| `permitir_espejo` | `INTEGER` | No | — | `0` |
| `preview_invertido` | `INTEGER` | No | — | `1` |

## Material

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idMaterial` | `INTEGER` | No | PK | — |
| `nombre` | `TEXT` | No | — | — |
| `tipo` | `TEXT` | Sí | — | — |
| `color` | `TEXT` | Sí | — | — |
| `gramaje` | `REAL` | Sí | — | — |
| `costo_m2` | `REAL` | Sí | — | — |
| `activo` | `INTEGER` | Sí | — | `1` |
| `creado_en` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `eliminado_en` | `DATETIME` | Sí | — | — |
| `clave_local` | `TEXT` | Sí | — | — |

Índices únicos: `idx_material_local` (clave_local; parcial, ver condición en el SQL); `idx_material_nombre_activo` (nombre; parcial, ver condición en el SQL).

## Rollo

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idRollo` | `INTEGER` | No | PK | — |
| `idMaterial` | `INTEGER` | No | FK → Material | — |
| `lote` | `TEXT` | Sí | — | — |
| `longRollo` | `REAL` | No | — | — |
| `anchoRollo` | `REAL` | No | — | — |
| `restante` | `REAL` | No | — | — |
| `costoTotal` | `REAL` | Sí | — | — |
| `estado` | `TEXT` | Sí | — | `'disponible'` |
| `fecha_ingreso` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `activo` | `INTEGER` | Sí | — | `1` |
| `eliminado_en` | `DATETIME` | Sí | — | — |
| `clave_local` | `TEXT` | Sí | — | — |
| `ubicacion` | `TEXT` | No | — | `''` |

Índices únicos: `idx_rollo_local` (clave_local; parcial, ver condición en el SQL); `idx_rollo_lote_activo` (lote; parcial, ver condición en el SQL).

## Ejecucion

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idEjecucion` | `INTEGER` | No | PK | — |
| `fecha_hora` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `motor` | `TEXT` | Sí | — | `'deepnest'` |
| `iteraciones` | `INTEGER` | Sí | — | `3` |
| `separacion_mm` | `REAL` | Sí | — | `2.0` |
| `modo_redondeo` | `INTEGER` | Sí | — | `0` |
| `mcm_activo` | `INTEGER` | Sí | — | `0` |
| `demasia_unidades` | `INTEGER` | Sí | — | `0` |
| `r15_activo` | `INTEGER` | Sí | — | `1` |
| `tiempo_calculo_ms` | `INTEGER` | Sí | — | — |
| `estado` | `TEXT` | Sí | — | `'COMPLETADO'` |
| `activo` | `INTEGER` | Sí | — | `1` |
| `eliminado_en` | `DATETIME` | Sí | — | — |
| `plan_uid` | `TEXT` | Sí | — | — |
| `plan_json` | `TEXT` | Sí | — | — |
| `registro_json` | `TEXT` | Sí | — | — |
| `estado_registro` | `TEXT` | Sí | — | — |
| `actualizado_en` | `TEXT` | Sí | — | — |
| `error_mensaje` | `TEXT` | Sí | — | — |

Índices únicos: `idx_ejecucion_plan_uid` (plan_uid; parcial, ver condición en el SQL).

## SolEjec

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idSolEjec` | `INTEGER` | No | PK | — |
| `idProductoTalla` | `INTEGER` | No | FK → ProductoTalla | — |
| `idEjecucion` | `INTEGER` | No | FK → Ejecucion | — |
| `prioridad` | `INTEGER` | Sí | — | `1` |
| `cantidadSol` | `INTEGER` | No | — | — |

## Lienzo

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idLienzo` | `INTEGER` | No | PK | — |
| `idEjecucion` | `INTEGER` | No | FK → Ejecucion | — |
| `idRollo` | `INTEGER` | No | FK → Rollo | — |
| `fabric_id` | `TEXT` | Sí | — | `'principal'` |
| `ancho_cm` | `REAL` | No | — | — |
| `alto_cm` | `REAL` | No | — | — |
| `repeticiones_capas` | `INTEGER` | Sí | — | `1` |
| `unidades_por_lienzo` | `INTEGER` | Sí | — | — |
| `desperdicio_pct` | `REAL` | Sí | — | — |
| `corte_30_aplicado` | `INTEGER` | Sí | — | `0` |
| `largo_usado_cm` | `REAL` | Sí | — | — |
| `plano_svg_resultado` | `TEXT` | Sí | — | — |
| `activo` | `INTEGER` | Sí | — | `1` |
| `tipo_plantilla` | `TEXT` | Sí | — | — |
| `ancho_bruto_cm` | `REAL` | Sí | — | — |
| `largo_bruto_corte_cm` | `REAL` | Sí | — | — |

## DetalleCorte

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idCorte` | `INTEGER` | No | PK | — |
| `idLienzo` | `INTEGER` | No | FK → Lienzo | — |
| `idMolde` | `INTEGER` | No | FK → Molde | — |
| `etapa` | `INTEGER` | Sí | — | `1` |
| `cantidad` | `INTEGER` | No | — | — |
| `rutaSvg` | `TEXT` | Sí | — | — |

## Registro

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `id_registro` | `INTEGER` | No | PK | — |
| `idEjecucion` | `INTEGER` | No | FK → Ejecucion | — |
| `idLienzo` | `INTEGER` | Sí | FK → Lienzo | — |
| `fabric_id` | `TEXT` | No | — | — |
| `prendas_producidas` | `INTEGER` | No | — | — |
| `area_util_m2` | `REAL` | Sí | — | — |
| `kg_util` | `REAL` | Sí | — | — |
| `costo_util_usd` | `REAL` | Sí | — | — |
| `porcentaje_util` | `REAL` | Sí | — | — |
| `unidades_relleno` | `INTEGER` | Sí | — | `0` |
| `area_relleno_m2` | `REAL` | Sí | — | `0` |
| `kg_relleno` | `REAL` | Sí | — | `0` |
| `ganancia_relleno_usd` | `REAL` | Sí | — | `0` |
| `area_desperdicio_m2` | `REAL` | Sí | — | — |
| `kg_desperdicio` | `REAL` | Sí | — | — |
| `costo_desperdicio_usd` | `REAL` | Sí | — | — |
| `porcentaje_merma` | `REAL` | Sí | — | — |
| `area_devuelta_rollo_m2` | `REAL` | Sí | — | `0` |
| `costo_devuelto_usd` | `REAL` | Sí | — | `0` |
| `moldes_juntados_r15` | `INTEGER` | Sí | — | `0` |
| `longitud_compartida_m` | `REAL` | Sí | — | `0` |
| `reporte_completo_json` | `TEXT` | Sí | — | — |
| `fecha_registro` | `DATETIME` | Sí | — | `CURRENT_TIMESTAMP` |
| `activo` | `INTEGER` | Sí | — | `1` |

## ArchivoEjecucion

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `idArchivo` | `INTEGER` | No | PK | — |
| `idEjecucion` | `INTEGER` | No | FK → Ejecucion | — |
| `tipo` | `TEXT` | No | — | — |
| `plantilla` | `INTEGER` | Sí | — | — |
| `ruta` | `TEXT` | No | — | — |
| `creado_en` | `TEXT` | No | — | `strftime('%Y-%m-%dT%H:%M:%fZ','now')` |

## Configuracion

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `clave` | `TEXT` | Sí | PK | — |
| `valor_json` | `TEXT` | No | — | — |
| `actualizado_en` | `TEXT` | No | — | `CURRENT_TIMESTAMP` |

Índices únicos: `sqlite_autoindex_Configuracion_1` (clave).

## MigracionDatos

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `clave` | `TEXT` | Sí | PK | — |
| `origen_json` | `TEXT` | No | — | — |
| `resumen_json` | `TEXT` | No | — | — |
| `creado_en` | `TEXT` | No | — | `CURRENT_TIMESTAMP` |

Índices únicos: `sqlite_autoindex_MigracionDatos_1` (clave).

## _sqlx_migrations

| Campo | Tipo SQL | Nulo | Clave | Predeterminado |
|---|---|---|---|---|
| `version` | `BIGINT` | Sí | PK | — |
| `description` | `TEXT` | No | — | — |
| `installed_on` | `TIMESTAMP` | No | — | `CURRENT_TIMESTAMP` |
| `success` | `BOOLEAN` | No | — | — |
| `checksum` | `BLOB` | No | — | — |
| `execution_time` | `BIGINT` | No | — | — |

Índices únicos: `sqlite_autoindex__sqlx_migrations_1` (version).

## Vistas SQL

- `v_historial_ejecuciones`.
- `v_materiales_activos`.
- `v_moldes_activos`.
- `v_productos_activos`.
- `v_reportes`.
- `v_rollos_activos`.

Las restricciones CHECK y las condiciones exactas de índices/vistas están en [ESQUEMA-ACTUAL.sql](ESQUEMA-ACTUAL.sql).
