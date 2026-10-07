# Revisión de interfaces · DoliOp Studio 0.3.14

## Pedido en Nesting

La barra inferior permite volver a la prenda, cambiar talla y cantidad, inspeccionar moldes y revisar telas. El resumen muestra tanto P1 como P2, sus cantidades y las medidas útiles y físicas de cada lienzo.

Antes de optimizar se muestran las existencias de los rollos seleccionados, sin sumar dos veces un rollo compartido por dos lienzos. Durante la ejecución, el acceso permite consultar el progreso. Después se muestra el metraje calculado con los márgenes y las repeticiones del resultado. Las existencias solo se descuentan al confirmar el corte.

## Prendas, moldes y telas

- La talla se elige en un selector compacto con las tallas reales del producto.
- El borrador SQLite conserva por separado las tallas de P1 y P2 al cambiar de módulo; se restauran antes de validar las asignaciones de tela de sus moldes.
- La vista previa separa el nombre del molde y sus dimensiones.
- Las tarjetas de moldes separan la geometría, las medidas, la tela de destino y las piezas por prenda. Se conservan el editor y los controles de cantidad y asignación.
- Las medidas de lectura usan hasta dos decimales. El valor completo permanece en el editor, en el catálogo SQLite y en los datos del motor; no se redimensiona ni redondea la geometría.
- “Envolvente” representa ancho × largo; no se presenta como área real de la pieza.
- El simulador de tela conserva la proporción real y centra el lienzo con sus márgenes.
- Los controles seleccionados usan pares de color semánticos para los cuatro temas. La corrección compartida también se aplica al catálogo y al historial.

## Historial

La lista de ejecuciones y el detalle tienen desplazamiento independiente en escritorio. Los filtros y la paginación siguen accesibles al consultar un reporte largo.

Se elimina la descarga JSON “Datos de la ejecución”. Los PDF y SVG siguen disponibles. En Nesting, “Ver reporte” abre el registro correspondiente guardado en SQLite.

## Verificación

Las pruebas automatizadas cubren formato sin pérdida de precisión y la distinción entre existencias, cálculo en curso y consumo del resultado. La prueba `tests/desktop-ui-quality.cjs` comprueba el ejecutable nativo, los datos SQLite, los cuatro temas, tres anchos de ventana, la selección de talla y tela, el resumen del pedido y el acceso al reporte. Restaura las preferencias y comprueba que no cambien las existencias ni el número de ejecuciones.

Los resultados de la comprobación nativa quedan en `output/verification/v0.3.14/desktop-ui-quality.json`, con capturas de las pantallas revisadas. La compilación y los resultados de pruebas quedan en `output`.

Ejecutable del proyecto: `src-tauri/target/release/app.exe`. La distribución se prepara en `output/demo/v0.3.14`, conservando las versiones anteriores. SQLite sigue en `%APPDATA%/com.doliop.studio/doliop.db`.
