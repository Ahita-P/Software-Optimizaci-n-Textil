# Visor PDF del historial

El historial abre el reporte dentro de DoliOp mediante PDF.js. La vista previa usa los datos guardados de la ejecución y no vuelve a ejecutar el nesting ni modifica el inventario.

## Recorrido

1. Seleccionar una ejecución y pulsar **Ver reporte PDF**.
2. Revisar las páginas con miniaturas, anterior/siguiente, número de página y zoom. Las opciones Página completa y Ajustar al ancho conservan la proporción del documento.
3. Pulsar **Guardar como…** para elegir carpeta y nombre en el diálogo de Windows. Cancelar conserva la vista previa sin crear archivos ni registros.
4. Los archivos PDF guardados quedan vinculados en `ArchivoEjecucion`, en la misma base SQLite del historial. **Ver PDF**, en Registro y archivos, abre ese archivo concreto. Si se movió o eliminó, se informa al usuario y puede generarse el reporte nuevamente desde el botón principal.
5. **Imprimir** prepara las páginas A4 y abre el diálogo del sistema. La preparación de impresión usa imágenes a 200 ppp; la copia de Guardar como conserva íntegramente el PDF original y sus vectores.

## Integración

- `reportes.js` carga el visor y el generador bajo demanda.
- `pdf-viewer.js` gestiona el documento, cancelación, miniaturas visibles, foco y liberación de recursos.
- `pdf-viewer-layout.js` y `pdf-viewer.css` definen controles y presentación con los tokens existentes.
- `pdf-print.js` prepara la impresión y elimina sus recursos temporales.
- `report_files.rs` solo permite leer archivos PDF registrados y solicita la ubicación nativa antes de escribir. Completa primero un archivo temporal y luego reemplaza el destino para conservar el archivo anterior si la escritura falla. Usa los registros y adjuntos existentes; no requiere migraciones de SQLite.
- `pdf-runtime.mjs` empaqueta localmente fuentes y decodificadores de Mozilla con sus licencias. El visor no necesita servicios externos ni una conexión a Internet.

La vista previa transfiere una copia del documento al worker y conserva los bytes originales para guardar. Solo renderiza una página principal a la vez y miniaturas próximas a la zona visible. Cerrar libera el documento, tareas, observadores y recursos de impresión. Esc cierra y devuelve el foco al control que abrió el visor; Ctrl+S guarda y Ctrl+P imprime.

## Comprobaciones

- `npm run test:pdf:viewer`: límites de página, ajuste proporcional, memoria de renderizado y conservación del binario.
- `npm run test:desktop:pdf-viewer`: interfaz compilada en Tauri con un resultado real de SQLite; temas, zoom, páginas, miniaturas, reapertura, cancelación y datos de inventario e historial conservados.
- `cargo test --lib`: validación del formato PDF y vinculación de adjuntos sin duplicar una misma ruta por ejecución, además de las pruebas existentes del programa.

Para la comprobación de escritorio, iniciar `scripts/open-desktop.ps1 -Configuration release -Inspect -InspectPort 9225` y configurar `DOLIOP_PLAYWRIGHT_MODULE` si Playwright se encuentra en el runtime compartido. El guardado y la impresión se verifican también con los diálogos reales de Windows.
