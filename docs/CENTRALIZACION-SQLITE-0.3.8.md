# Base central y limpieza · 0.3.8

La aplicación utiliza una sola base activa: `%APPDATA%\com.doliop.studio\doliop.db`. En este equipo corresponde a `C:\Users\tomin\AppData\Roaming\com.doliop.studio\doliop.db`. Debug y release se recompilaron como 0.3.8, conservan el identificador `com.doliop.studio` y consultan la misma ubicación; no llevan un catálogo propio junto al ejecutable. El antiguo debug 0.2.0 ya fue actualizado.

## Datos recuperados

La apertura anterior desde el editor había consultado una copia aislada por Windows en el perfil del editor. La apertura del usuario consultaba la base normal, con dos registros y sin productos. Se reunieron los datos mediante una transacción SQLite autorizada, sin sustituir la base central ni perder sus registros originales.

- 7 productos activos y 203 moldes activos; se conservan 212 moldes incluyendo los desactivados.
- 16 ejecuciones almacenadas, de las que 15 son visibles en Historial. Se conserva un registro histórico desactivado.
- Materiales, rollos, vínculos entre tablas, resultados y SVG guardados se trasladaron con sus datos originales.
- Los dos registros que ya existían en la base central conservaron sus identificadores. Los identificadores de dos ejecuciones importadas se reasignaron para evitar colisiones.
- El inventario permanece en 80 m. La recuperación no confirma cortes ni consume tela.
- `integrity_check` devuelve `ok` y `foreign_key_check` no devuelve incidencias.

Los respaldos consistentes mediante la API de SQLite están en `_backups/sqlite-centralizacion-2026-10-03`: `central-antes.sqlite`, `perfil-aislado-antes.sqlite` y `central-unificada.sqlite`. Son copias de seguridad, no fuentes de datos de la aplicación. Tras cotejar el respaldo, se retiró la base aislada y sus archivos WAL/SHM.

## Apertura y fuente de datos

`src/services/db.js` verifica el contexto nativo antes de cargar el complemento SQL y coteja `PRAGMA database_list` con la ruta central esperada. Una conexión a otra ubicación se cierra y produce un mensaje visible. `src-tauri/src/storage_location.rs` comprueba la identidad de paquete de Windows para detectar una apertura que herede el aislamiento de otro programa.

El lanzador de desarrollo `npm run tauri:open` inicia el ejecutable fuera del contexto de aislamiento del editor. Para inspección nativa puede usarse `scripts/open-desktop.ps1 -Inspect`. El usuario puede abrir directamente `src-tauri/target/release/app.exe` desde el Explorador.

El catálogo, la geometría y dimensiones de los moldes, el inventario, el historial y las preferencias se consultan en SQLite. Los archivos SVG de `Moldes` son recursos para una importación explícita; no sustituyen las consultas a la base. El cálculo trabaja en memoria mientras se ejecuta y guarda sus resultados en SQLite.

Se conserva la migración de almacenamiento antiguo para no perder datos al actualizar instalaciones anteriores. Lee las claves antiguas una sola vez, archiva su contenido en `MigracionDatos` y retira las copias superadas tras la transacción. No funciona como almacenamiento paralelo ni como respaldo silencioso cuando falla SQLite.

La compilación contiene exactamente las cinco interfaces del programa: Inicio, Productos, Rollos, Nesting y Reportes. `index.html`, las interfaces de pruebas y los scripts auxiliares no se empaquetan.

## Limpieza

Se retiraron 722 archivos auxiliares: scripts de recuperación de una sola ejecución, comprobaciones ligadas a prendas concretas, directorios temporales de comparaciones, staging duplicado y registros de compilaciones antiguas. El inventario exacto se guarda en `output/verification/v0.3.8/cleanup.json`. Los resultados de comprobaciones anteriores citados en la documentación se conservaron en `output/verification/historical`; los respaldos de datos antiguos, en `_backups/historicos-no-activos`.

Se eliminaron una clave de almacenamiento ya no usada y una preparación muerta del adaptador que inventaba dimensiones de ejemplo sin entregarlas al solucionador. Las pruebas Rust usan geometría aislada y no dependen de la presencia de una prenda concreta en el catálogo. Se conservaron los tests geométricos, de reglas, de persistencia y de interfaz. Los fixtures pertenecen a las pruebas y no se insertan en la base del usuario.

Las demos anteriores, los moldes del usuario y el script de documentación MER que estaba modificado se conservaron.

## Comprobaciones

- 91 pruebas JavaScript y 26 pruebas Rust correctas.
- 59 verificaciones geométricas en el navegador; las pruebas no escriben datos en SQLite.
- 31 módulos propios del motor comprobados sintácticamente y dentro del límite de 500 líneas.
- Ejecutable nativo 0.3.8: los cinco módulos consultan la misma ruta física central. Colección, actividad reciente y mejor SVG cotejados con los registros guardados, incluyendo los cuatro temas.
- Iguales cantidades de productos, moldes, historial y existencias antes y después de la comprobación nativa; sin errores de JavaScript.
- La compilación debug 0.3.8 también pasó la navegación por los cinco módulos y la comprobación de su ruta SQLite; evidencia en `output/verification/v0.3.8/debug/desktop-smoke.json`.
- Los ocho archivos PDF registrados en `ArchivoEjecucion` siguen disponibles; evidencia en `output/verification/v0.3.8/export-files.json`.
- Pruebas automatizadas de rechazo previo a SQL, cierre de una ubicación distinta y normalización de la misma ruta Windows.

Evidencia actual: `output/verification/v0.3.8/desktop-smoke.json`, `recovery.json`, `central-after.jsonl` y capturas nativas. Los runners reutilizables son `npm run test:browser` y `npm run test:desktop`; aceptan las rutas y direcciones de inspección mediante variables de entorno, sin fijar datos de negocio.

La nueva distribución está en `output/demo/v0.3.8`. El empaquetador comprueba que el portátil corresponde al ejecutable release y que los ejecutables anteriores conservan su SHA-256. Las reglas del motor siguen identificadas como 0.3.6: esta actualización centraliza datos y limpia código auxiliar.
