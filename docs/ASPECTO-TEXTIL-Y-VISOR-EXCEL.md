# Color, estampado y consulta del Excel

Entrega del 18 de octubre de 2026. No se importó el catálogo comercial completo como productos de Nesting ni se modificaron las reglas geométricas del motor.

## Aspecto del material y del rollo

La migración 8 añade `color_textil`, `acabado` y `estampado` a Material y Rollo. El color de identificación hexadecimal existente conserva su función visual. El color textil es el nombre o referencia del color real; el acabado distingue **sin definir**, **liso** y **estampado**. El estampado admite nombre o referencia del diseño.

Los materiales anteriores quedan sin definir, sin atribuirles características no registradas. Cada rollo hereda los datos de su material cuando sus tres campos están a NULL. La opción **Usar el color y estampado del material** controla esa herencia; desactivarla permite registrar un aspecto propio del rollo. Un acabado liso conserva vacío el campo estampado. La ficha, la búsqueda de inventario y la selección del rollo en Nesting muestran los datos efectivos. Editarlos no modifica las existencias, las dimensiones ni los resultados históricos.

Esta entrega registra identidad visual de la tela. No infiere sentido único de un dibujo, coincidencia entre rayas, restricciones de corte nuevas ni equivalencias comerciales automáticas. Los permisos de rotación y el hilo siguen funcionando como hasta ahora.

## Excel

El visor es local y de solo lectura. Utiliza la lectura OOXML existente, sin instalar Excel ni subir documentos. Muestra celdas, formatos numéricos habituales, colores, estilos de tabla del catálogo, combinaciones de celdas, dimensiones y elementos ocultos. No ejecuta fórmulas, macros, consultas externas ni enlaces. Los objetos gráficos y funciones avanzadas de Excel no se reproducen como un editor completo; el alcance está orientado al catálogo tabular suministrado.

La operación de registro y el visor mantienen sesiones separadas para no perder las selecciones del lote. El visor libera su libro al cerrarse y rechaza respuestas antiguas si se cambia de hoja o archivo. La escritura de Corte conserva su control de conflictos, copia de recuperación y recibos SQLite.

La guía [Excel Corte en Historial](EXCEL-CORTE-EN-HISTORIAL.md) describe las acciones disponibles y cómo se diferencian producción cortada y stock comercial.

## Verificación de la entrega

Se verificaron el visor sobre las diez hojas de la copia del catálogo, la búsqueda en toda la hoja, los valores y fórmulas conservados, la navegación por celdas, la visualización de columnas ocultas y ocho combinaciones de tema y ancho de ventana. La escritura repetida de Corte conserva un único detalle y no descuenta inventario. La herencia del aspecto y su sustitución por datos propios del rollo se probaron en SQLite y desde los formularios, incluidos los límites de ventana de 1100 × 720.

Un resultado real con gorros encontró 222 filas relacionadas en el catálogo NAP, sin escoger una variante por el usuario. Las filas cuyo catálogo no conserva marca, modelo, color o talla siguen señaladas como incompletas. La vista del libro puede abrirse y cerrarse conservando el lote que se está preparando.
