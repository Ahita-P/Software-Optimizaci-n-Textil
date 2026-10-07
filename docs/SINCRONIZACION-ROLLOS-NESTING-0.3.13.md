# Rollos y Nesting — 0.3.13

La verificación nativa encontró una sola base central en `%APPDATA%/com.doliop.studio/doliop.db`: un material Lycra y el lote LOT-2026-247, de 150 cm de ancho y 80 m disponibles. Nesting sí consultaba esta base; su presentación confundía las medidas del borrador con las existencias del rollo.

## Correcciones

- Cada lienzo conserva el ID del material y del rollo seleccionado. Muestra lote, ancho físico, metraje disponible y estado de ese rollo.
- Los materiales, categorías, colores, densidades y precios se consultan en SQLite. No se muestran categorías o colores de un catálogo de muestra.
- Las medidas útiles del borrador se conservan al editar el inventario. Un aviso compara el ancho físico, incluidos los márgenes, con el rollo. «Usar ancho del rollo» ajusta explícitamente el ancho útil.
- El largo útil de una plantilla se distingue de los metros disponibles del rollo. Los márgenes se añaden por fuera del área útil.
- Los datos se actualizan al abrir Nesting, entrar en Telas, recuperar el borrador, recibir una actualización de inventario, volver a la ventana y antes de preparar una ejecución. Las respuestas antiguas de consultas concurrentes se descartan.
- Los rollos agotados o eliminados y los materiales inactivos no permanecen seleccionables. Un material sin existencias puede usarse para calcular un acomodo, con un aviso; confirmar un corte sigue exigiendo existencias reales.
- El motor recibe el ancho y el metraje real del rollo elegido. El cálculo de materiales respeta el rollo de cada lienzo, aunque ambos usen el mismo material. El metraje ya no se aumenta para cubrir artificialmente un lienzo o un pedido.
- Al guardar un plan se propone el mismo rollo seleccionado, si todavía cumple ancho y metraje. Se vuelve a consultar SQLite y se comprueba el consumo acumulado cuando dos lienzos comparten rollo.
- Se eliminó el formulario duplicado de creación de telas de Nesting: ignoraba el ancho introducido y confundía precio por metro con precio por m². El registro se abre en el módulo Rollos, con sus formularios únicos de material y rollo.

## Verificación

`tests/nesting-inventory.test.cjs` utiliza el esquema SQLite real en memoria para comprobar edición, reasignación, agotamiento, eliminación, materiales inactivos y dos rollos distintos del mismo material. Verifica el ancho y el metraje entregados al cálculo de materiales.

`tests/desktop-roll-sync.cjs` verifica la aplicación Tauri compilada con la base central. Cambia temporalmente nombre, costo, ancho y metraje mediante los formularios de Rollos, comprueba los cambios en Nesting y el estado agotado, y restaura los registros originales y el borrador en `finally`. No confirma cortes ni añade ejecuciones. Las evidencias se guardan en `output/verification/v0.3.13`.

Calcular, guardar y exportar no descuentan tela. El descuento sigue realizándose una sola vez mediante **Confirmar corte**, con la transacción SQLite existente.

Comprobación del 4 de octubre de 2026: 119 pruebas de JavaScript y 34 pruebas de Rust aprobadas. La prueba nativa de 0.3.13 pasó sin errores de página: material, precio, ancho y metraje se actualizaron en Nesting al volver desde Rollos; el rollo agotado dejó de estar disponible. Al terminar quedó el inventario original: Lycra, lote LOT-2026-247, 150 cm de ancho y 80 m disponibles; 34 ejecuciones y cero movimientos de consumo, sin añadir ni eliminar registros.
