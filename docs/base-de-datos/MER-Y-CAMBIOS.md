# MER de SQLite y comparación con la propuesta original

Fecha: **3 de octubre de 2026**. Revisión de solo lectura: no se han ejecutado migraciones ni modificado datos.

El núcleo que propusiste sigue presente: Material, Rollo, Producto, Talla, ProductoTalla, Molde, Ejecucion, Lienzo, DetalleCorte, SolEjec y Registro. Se ampliaron sus campos y se añadieron **tres tablas de la aplicación**. La principal diferencia de arquitectura es que el historial actual combina relaciones SQL con fotografías completas de ejecuciones almacenadas como JSON dentro de SQLite.

## 1. Diagramas y fuentes

- [MER actual, SVG ampliable](MER-ACTUAL.svg).
- [MER de tu propuesta inicial](MER-INICIAL.svg).
- [MER de la propuesta V2](MER-V2.svg).
- [MER actual en Mermaid, con todos los atributos](MER-ACTUAL.mmd).
- [Diccionario completo: columnas, claves y cardinalidades](DICCIONARIO-ACTUAL.md).
- [Detalle de cambios de campos](CAMBIOS-DE-CAMPOS.md).
- [DDL exacto de la base instalada](ESQUEMA-ACTUAL.sql). Es documentación; no es un script de actualización.

Fuentes contrastadas:

1. [DoliOp_BD.sql](../archive/DoliOp_BD.sql), propuesta inicial archivada, encabezado del 18 de septiembre de 2026.
2. [DoliOp_BD_v2.sql](../archive/DoliOp_BD_v2.sql), propuesta intermedia archivada, encabezado del 20 de septiembre de 2026.
3. Base instalada: `C:\Users\tomin\AppData\Roaming\com.doliop.studio\doliop.db`. Se consultaron `sqlite_master`, `table_info`, claves foráneas, índices y versiones de migraciones.
4. Migraciones [01](../../src-tauri/migrations/01_clean_schema.sql), [02](../../src-tauri/migrations/02_cut_plans.sql), [03](../../src-tauri/migrations/03_execution_history.sql), [04](../../src-tauri/migrations/04_unified_storage.sql) y [05](../../src-tauri/migrations/05_legacy_history_identity.sql), registradas como aplicadas correctamente en esta base.

Los dos SQL archivados contienen datos de ejemplo. Para comparar sus modelos se ejecutó únicamente su DDL en bases temporales en memoria; no se importaron sus INSERT en la base instalada.

## 2. Cuánto cambió

| Elemento | Propuesta inicial | V2 | Base instalada |
|---|---:|---:|---:|
| Tablas de la aplicación | 11 | 11 | 14 |
| Columnas de esas tablas | 67 | 116 | 149 |
| Claves foráneas | 11 | 12 | 13 |
| Vistas de consulta | 0 | 5 | 6 |
| Tabla técnica de migraciones | No | No | `_sqlx_migrations` |

La base instalada tiene 15 tablas si contamos la tabla técnica, y 155 columnas. Las tablas internas de SQLite, como `sqlite_sequence`, quedan fuera de esta comparación.

Respecto a tu propuesta inicial hay un aumento neto de 82 columnas. No significa que todas sean conceptos nuevos: hay campos renombrados o sustituidos. Respecto a V2 se añadieron 33 columnas: 20 en tablas existentes y 13 repartidas entre las tres tablas nuevas. **Ninguna de las once entidades originales desapareció.**

En el SVG actual, el verde identifica lo añadido después de V2. El diagrama muestra los atributos principales para facilitar su lectura; Mermaid, el diccionario y el DDL contienen el modelo completo.

## 3. Cómo leer el MER actual

### Catálogo

`Producto` y `Talla` se unen mediante `ProductoTalla`. Cada combinación contiene sus `Molde`, con cantidades por prenda y medidas. Los contornos y el SVG original pueden almacenarse en la propia fila del molde; la ruta de archivo ya no es su única información geométrica.

La combinación producto/talla se mantiene única entre filas activas mediante un índice parcial. La baja lógica conserva registros anteriores para no romper su historial.

### Inventario de telas

`Material` describe el tejido y sus datos económicos. `Rollo` identifica el rollo concreto, su material, ancho, longitud, restante, lote y ubicación. Cada Rollo requiere un Material existente.

### Solicitudes y resultados

`SolEjec` vincula un producto/talla con una ejecución y su cantidad solicitada, distinguiendo prioridad principal o rescate. Una ejecución puede tener varias solicitudes; el esquema por sí solo no impone exactamente una P1 y una P2: esa regla se valida en la aplicación.

`Lienzo` representa una **plantilla de resultado vinculada a un rollo**, con SVG, unidades por plantilla, repeticiones y tipo estándar/residual. No es una entidad independiente de configuración de mesa de corte. Diez repeticiones del mismo dibujo no requieren diez filas de Lienzo.

`DetalleCorte` vincula la plantilla con los moldes y cantidades. No tiene columnas independientes de posición X/Y o giro por instancia; esos detalles quedan en la geometría SVG y/o el snapshot serializado.

`Registro` contiene balances de producción, aprovechamiento, merma, rescate y R15. Tiene una referencia obligatoria a Ejecucion y una referencia opcional a Lienzo.

### Archivos y soporte

`ArchivoEjecucion` registra las rutas de PDF/SVG exportados, el tipo y la plantilla correspondiente, ligado a una ejecución. Guarda la ruta y metadatos, no el archivo PDF binario dentro de esa tabla. La geometría SVG del resultado sí puede estar almacenada en SQLite, por lo que no depende exclusivamente de la exportación externa.

`Configuracion` conserva valores JSON asociados a una clave. `MigracionDatos` registra origen y resumen de importaciones/migraciones de datos. Son independientes y no tienen FK hacia entidades de producción.

`_sqlx_migrations` pertenece a SQLx y controla qué migraciones se aplicaron. Se documenta aparte; no es una entidad de negocio ni otro catálogo.

## 4. Relaciones que cambiaron realmente

### Registro por ejecución

En la propuesta inicial, `Registro.idEjecucion` era UNIQUE: una ejecución podía tener **como máximo un Registro**. Aunque el comentario original la llamaba 1:1, no se obligaba a crear ese registro; la cardinalidad física era 1 a 0..1.

V2 eliminó esa exclusividad y añadió `Registro.idLienzo`, opcional. El modelo actual conserva ese cambio: una ejecución admite varios balances y un registro puede referirse a una plantilla concreta. Esa modificación ya estaba en V2; no es una nueva ampliación de esta revisión.

### Archivos exportados

La nueva relación actual es `Ejecucion` 1 a 0..N `ArchivoEjecucion`. Un resultado puede exportarse varias veces o a distintos formatos. Borrar físicamente la ejecución está restringido mientras existan esas referencias.

### Bajas lógicas y protección del historial

Se añadieron campos como `activo` y `eliminado_en` y varias referencias del catálogo usan RESTRICT para el borrado físico. Esto permite retirar un producto del catálogo visible conservando sus moldes e historial. No todas las FK tienen la misma política de borrado; el diccionario enumera CASCADE, RESTRICT y SET NULL según cada relación real.

Las FK de `Registro.idEjecucion` y `Registro.idLienzo` son independientes: no garantizan por sí solas que el Lienzo pertenezca a esa misma ejecución. Esa coherencia requiere validación adicional o una futura restricción compuesta. No se ha cambiado ahora.

## 5. Cambios de información respecto al primer modelo

| Área | Propuesta inicial | Situación actual e implicación |
|---|---|---|
| Producto | Nombre y relación con tallas | SKU, categoría, descripción, prioridad, origen de usuario y baja lógica; más identidad del catálogo |
| Molde | Nombre, tamaño, cantidad y rotaciones | Grupo de tela, contorno, contenido SVG, viewBox, lista de giros y banderas de espejo/vista previa; menos dependencia de archivos externos |
| Rollo | Material, ancho, longitud, costo y restante | Lote, estado, fechas, identidad de importación y ubicación; sigue siendo inventario |
| Ejecucion | Motor, iteraciones y indicadores básicos | Estado, fecha, reglas efectivas, tiempo, UID y snapshots del resultado/plan; permite conservar también errores y cancelaciones |
| Lienzo | Dimensiones y datos de corte básicos | SVG completo, estándar/residual, unidades, repeticiones, medidas brutas/útiles y franja; permite describir plantillas repetidas |
| Registro | Balance único por ejecución | Balance por ejecución/lienzo y campos con unidades más explícitas; mantiene JSON completo para el reporte |
| Exportación | Rutas SVG principalmente en detalles | Tabla propia para registrar PDF/SVG exportados y sus rutas |
| Preferencias/importación | Sin entidades específicas | Configuracion y MigracionDatos, dentro de la misma SQLite |

Varias ampliaciones —SKU, bajas lógicas, `fabric_id`, `svgPath`, reglas básicas y balances por lienzo— ya estaban en V2. Las adiciones posteriores concretas son:

- `Ejecucion`: `plan_uid`, `plan_json`, `registro_json`, `estado_registro`, `actualizado_en`, `error_mensaje`.
- `Lienzo`: `tipo_plantilla`, `ancho_bruto_cm`, `largo_bruto_corte_cm`.
- `Molde`: `clave_local`, `svg_viewbox`, `svg_contenido`, `rotaciones_json`, `permitir_espejo`, `preview_invertido`.
- `Producto`: `clave_local`, `tela_descripcion`.
- `Material`: `clave_local`.
- `Rollo`: `clave_local`, `ubicacion`.
- Las tres tablas nuevas indicadas anteriormente.

## 6. Diferencias de unidades que no son simples renombres

- El `Material.Costo_M` inicial se describe como costo por metro. El actual `costo_m2` expresa costo por metro cuadrado. Convertirlos requiere conocer el ancho: no son intercambiables ni basta cambiar la etiqueta.
- El primer SQL describe `Rollo.anchoRollo` en metros; la aplicación actual trabaja ese ancho en centímetros. El tipo REAL no impone ninguna unidad. Cualquier importación de valores antiguos necesita una conversión explícita y comprobada.
- Las medidas de Molde y las columnas actuales de Lienzo terminadas en `_cm` se interpretan en centímetros; la geometría del motor y el SVG de corte se expresan en milímetros. La longitud/restante del rollo se maneja en metros y el gramaje en g/m².

Este documento verifica nombres, esquema y usos actuales; no demuestra que todas las importaciones históricas hayan convertido correctamente cada valor. La nueva planificación incluye controlar esas unidades en la entrada, los resultados y la persistencia.

## 7. La parte del historial que todavía no está completamente normalizada

Hay dos recorridos dentro de **la misma SQLite**:

1. El historial automático guarda el resultado completo en `Ejecucion.registro_json`, con plantillas, SVG, cantidades y datos de la corrida. No exige vincular un rollo de inventario ni crear filas Lienzo/DetalleCorte.
2. Guardar un plan vinculado agrega `plan_json`, solicitudes, plantillas Lienzo, DetalleCorte y Registro asociados a rollos concretos.

La vista `v_reportes` combina ambas representaciones. Por eso contar únicamente las filas de Lienzo no cuenta todos los SVG presentes en el historial. En esta lectura hay 11 filas Ejecucion, 1 Lienzo, 1 Registro y 2 DetalleCorte; son conteos físicos, **incluyen filas inactivas** y no equivalen al número de resultados completos visibles.

JSON guardado en una columna de SQLite sigue siendo dato de la base, no almacenamiento del catálogo en código. Sin embargo, sí deja parte del historial fuera de las relaciones SQL: consultar asignaciones o posiciones requiere leer ese snapshot. No existe hoy una tabla relacional independiente para «mesa configurada» ni para «asignación del molde a mesa en esta ejecución».

Hay otras diferencias que deben tenerse presentes al consultar directamente las columnas:

- `estado` y `estado_registro` coexisten por compatibilidad. Una corrida EN_CURSO usa el estado antiguo DETENIDO; la vista de reportes prioriza el estado nuevo.
- El guardado automático no actualiza todas las columnas que sí actualiza el plan vinculado; por ejemplo, `mcm_activo` no se rellena allí de la misma manera. Para interpretar la corrida debe considerarse su configuración/snapshot, no asumir que cada columna explícita está completa.
- Varias métricas de Registro existen en el esquema, pero el guardado actual solo rellena una parte y conserva el reporte completo como JSON. La existencia del campo no garantiza que todas las rutas lo hayan calculado.
- Las columnas JSON tienen restricciones diferentes: Configuracion y MigracionDatos usan `json_valid`; no todos los snapshots de Ejecucion tienen ese CHECK. El código de guardado actual serializa JSON, pero el esquema no protege igualmente cada columna ante escrituras externas.

Esto describe una normalización parcial, no una segunda base paralela. La planificación propone primero un contrato de resultado versionado y luego, si se requieren consultas relacionales de mesas/asignaciones, una migración aditiva revisable.

## 8. Relaciones que deliberadamente no aparecen en el MER

- `Molde.fabric_id` y `Lienzo.fabric_id` son etiquetas de grupo/tela; **no son FK hacia Material**. No se ha dibujado una relación que SQLite no tiene.
- `ArchivoEjecucion.plantilla` es un índice de plantilla del resultado, **no una FK a Lienzo**.
- Los identificadores incluidos dentro de JSON no son FK SQL y no tienen integridad referencial automática.
- Las vistas son consultas, no nuevas entidades. Las preferencias y migraciones están aisladas porque no tienen FK.

La comprobación `PRAGMA foreign_key_check` no devolvió violaciones en la base instalada. Eso acredita las FK declaradas; no demuestra por sí mismo coherencia de cantidades, unidades, geometría, referencias dentro de JSON o rutas de archivos que pudieron moverse.

## 9. Seguimiento del rollo: estado actual

**Está parcialmente preparado, pero no implementa desgaste automático ni un historial de movimientos físicos.**

- La base guarda `Rollo.longRollo`, `restante` y `estado`, y relaciona `Lienzo.idRollo` con el rollo utilizado en un plan vinculado.
- El guardado de planes calcula el consumo lineal total, incluyendo medidas brutas y repeticiones, y comprueba que haya metraje. No descuenta ni reserva ese stock. El código y la interfaz lo indican expresamente.
- La ejecución geométrica y el historial automático tampoco descuentan el rollo. Un resultado COMPLETADO significa que terminó el cálculo; no demuestra que se haya realizado un corte físico.
- Hay una función `RolloService.descontarMetraje`, pero no se encontraron llamadas desde el flujo de ejecución/corte. Por sí sola actualiza el saldo sin registrar un movimiento por ejecución.
- Editar un rollo permite cambiar su restante manualmente. No conserva una secuencia de saldo anterior/posterior con motivo y referencia al corte.
- No hay tablas de movimiento, reserva ni inventario de retazos. Una ruta SVG y un balance de ejecución no sustituyen ese seguimiento.

Fuentes: [cut_plans.rs](../../src-tauri/src/cut_plans.rs), [db.js](../../src/services/db.js) y [nesting-plan-storage.js](../../src/scripts/nesting-plan-storage.js).

La ampliación propuesta consiste en confirmar el corte físico y registrar un movimiento ligado a Rollo/Ejecucion, descontando saldo una sola vez y dentro de la misma transacción. No se modifica esta lógica ni se dibuja esa entidad futura en el MER actual. La sección H y el apartado de seguimiento físico del [plan de reglas](../PLAN-REGLAS-NESTING-MCM-MULTILIENZO.md) detallan el contrato y las pruebas.

## 10. Qué revisar antes de otra migración

1. Definir si las asignaciones/mesas se consultarán como entidades propias o solo como parte del snapshot de cada corrida.
2. Unificar la semántica de cantidades exactas, MCM, P2 y variantes entre guardado automático y vinculado.
3. Documentar versión y unidades de snapshots; conservar resultados anteriores sin reinterpretarlos con reglas nuevas.
4. Comprobar el vínculo Registro–Lienzo–Ejecucion y qué balances deben rellenarse en cada ruta.
5. Mantener las medidas elegidas por el usuario y almacenar la geometría efectiva, sin bloquear por diferencias con el SVG original.

Las entidades futuras del [plan de reglas](../PLAN-REGLAS-NESTING-MCM-MULTILIENZO.md) no forman parte de este MER. Aquí se entrega únicamente el estado comprobado de la base instalada y su evolución frente a los SQL archivados.
