# Márgenes interiores y capas

## Reglas de las nuevas ejecuciones

El ancho y el largo introducidos en Telas representan el tamaño **total** del lienzo. Los márgenes se reservan dentro de ese tamaño:

- Ancho útil = ancho total − margen izquierdo − margen derecho. El campo «Cada lateral» aplica el mismo valor a ambos bordes.
- Largo útil = largo total − margen superior − margen inferior.
- Un lienzo de 150 × 150 cm con 2 cm en cada borde proporciona 146 × 146 cm útiles.
- Al desactivar los orillos se omiten únicamente los márgenes laterales. La separación entre moldes se configura aparte.

El motor recibe el área útil en milímetros. El SVG la sitúa dentro del marco total sin escalar los moldes. Usar el ancho del rollo asigna ese ancho al tamaño total del lienzo.

## Devolución al rollo

La franja horizontal solo puede devolverse cuando el plano utiliza **una capa de un rollo**. Esto incluye un plano residual o un plano estándar de una sola capa. También debe cumplir el porcentaje mínimo configurado; 0 % permite devolver cualquier franja horizontal libre.

Con dos o más capas se usa el largo completo: no se dibuja una línea de devolución ni se descuenta una franja del consumo. El rescate puede ocupar el largo útil completo, conservando las posiciones principales en los modos de orientación que las fijan. Se siguen aceptando exclusivamente prendas de rescate completas.

Los lienzos fijos conservan su tamaño completo y no generan devolución al rollo.

## Consumo y sincronización

El consumo previsto suma el largo físico de cada plano multiplicado por sus capas. Para varias capas se utiliza el largo total configurado. Para una capa que admite devolución se utiliza el largo ocupado más los márgenes superior e inferior, ya incluidos en el tamaño total original.

Por ejemplo, tres capas completas de 150 cm más una residual con 80 cm útiles y márgenes superior e inferior de 2 cm requieren 3 × 150 + 84 = 534 cm. Guardar o exportar el resultado mantiene el inventario; confirmar el corte registra el consumo una sola vez.

La comparación de alternativas MCM y los avisos de metraje usan el consumo físico: las alternativas repetidas no reciben un ahorro de franja que no les corresponde. Los balances de área y peso útil mantienen separados los márgenes y la franja conservada.

## Presentación y compatibilidad

Interfaz, notas, tablas y PDF utilizan «capas» para las repeticiones físicas. Cada plano distinto sigue ocupando una sola hoja A4, con su cantidad total de capas indicada. La palabra «corte» sigue describiendo la operación física, sus dimensiones o su confirmación en inventario.

Los registros históricos conservan sus medidas, reglas y SVG originales. Los borradores que indicaban dimensiones útiles se convierten al editar: se conserva el tamaño físico anterior y se convierte el margen lateral total en margen por borde. No se migra ni se recalcula el historial.

La BD mantiene sus claves y columnas compatibles. Las nuevas ejecuciones guardan el criterio de márgenes y la restricción de devolución a una sola capa en sus datos existentes.

## Comprobaciones

- Pruebas de márgenes interiores, precisión, orillos, dos lienzos independientes y conversión de borradores anteriores.
- Pruebas de devolución por capas, MCM, consumo de rollos y conservación de prendas completas.
- Verificación con el motor real: varias telas, estándar/residual, rescate bajo P1 en varias capas, orientaciones, bordes compartidos y SVG en milímetros.
- Prueba nativa con una prenda de SQLite: 150 × 150 cm totales, 146 × 146 cm útiles, varias capas completas y una residual, PDF generado en memoria y datos de inventario e historial conservados.
- Revisión de A4, tablas, terminología, referencias de página y composición visual en casos actuales e históricos.

Resultados: 177 pruebas de Node, 36 pruebas de Rust, 102 verificaciones con el motor real y 24 vistas nativas de ambos lienzos. Se revisaron 46 páginas de PDF en 13 escenarios. La compilación de producción de Tauri se actualizó en la ruta habitual de release.
