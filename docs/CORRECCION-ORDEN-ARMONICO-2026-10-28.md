# Conservación del orden armónico durante el encaje

## Problema comprobado

R15 generaba filas de motivos repetibles, pero la búsqueda R16 y su reparación de huecos podían desplazar las instancias por separado. La selección valoraba el consumo y la compactación sin verificar que conservara la alineación y la secuencia de giros. Un resultado geométricamente válido podía presentarse como armónico aunque hubiera perdido ese orden.

## Comportamiento de la versión 0.3.28

- La búsqueda conserva un tramo continuo por tipo de elemento dentro de cada fila. Las repeticiones comparten una misma alineación y una secuencia uniforme o alternada de giros permitidos.
- Una fila que todavía admite una repetición se completa antes de abrir otra para ese tipo. No se permite convertir cada instancia en una fila independiente para eludir la comprobación de alineación.
- El encaje puede acercar filas completas mediante sus contornos reales. Se exploran filas provisionales más largas antes de compactarlas; solo se aceptan dentro del lienzo configurado. El área física del lienzo no se amplía.
- La reparación de huecos traslada los motivos como conjuntos rígidos. Conserva sus distancias, orientaciones y posiciones relativas. No divide una repetición para aprovechar un hueco que solo admite una de sus piezas.
- Los supermoldes continúan siendo elementos rígidos; sus componentes conservan el acoplamiento existente, la separación solicitada y sus referencias interiores.
- La estructura se comprueba antes de materializar el SVG. La verificación geométrica posterior sigue comprobando contornos, límites y separación entre todas las piezas físicas.
- La concentración hacia el borde elegido, la producción completa, las capas, el residual, la devolución al rollo y la fijación de P1 antes de P2 conservan su flujo existente.
- R16 se identifica como `encaje-4`. Una solución anterior sin estructura verificada no puede imponerse como resultado incumbente. Las ejecuciones históricas conservan sus SVG y datos originales.

La armonía es orden de marcado y corte, no una promesa de simetría bilateral perfecta. Los tipos de diferente tamaño pueden completar espacios disponibles; las filas y sus motivos conservan su estructura. La comparación sigue buscando reducir el consumo dentro de esas condiciones. Frente al acomodo libre, un resultado ordenado puede necesitar más tela.

No se añadieron botones, plantillas por producto ni restricciones temporales. Los nombres y las geometrías utilizados en las pruebas proceden de muestras aisladas del catálogo, no de condiciones especiales en el motor.

## Validación

- 287 pruebas automáticas, incluidas nuevas regresiones para escalonamientos, alternancias rotas, fragmentación de motivos, llenado de las filas y conservación de las posiciones relativas durante la reparación.
- 270 comprobaciones en navegador con los adaptadores reales: estructura de las filas, giros legales, dimensiones, separación, límites, cancelación, siguiente ejecución, supermoldes, capas, residual y P1 fijada antes del rescate. El recuento incluye comprobaciones de los candidatos explorados; no es una cantidad de casos de producción distintos.
- Comparación aislada con doce moldes del catálogo de Traje de Agua: conserva todas las piezas y el largo útil resulta de aproximadamente 1150,279 mm con el encaje corregido. Es un caso concreto, no un rendimiento general del software.
- Reproducción de un pedido guardado de cien prendas con 1,5 cm de separación: 270 comprobaciones independientes, incluidas curvas muestreadas con mayor detalle. El pedido se completa con un estándar de ocho prendas por capa durante doce capas y un residual de cuatro prendas. El consumo útil calculado de esa prueba es 18,634369 m, sin márgenes exteriores. El estándar utiliza 1479,571 mm por capa y el residual 879,517 mm.
- Tauri release 0.3.28 compilado y abierto. Se comprobó que los seis módulos afectados incorporados en el ejecutable coinciden con sus fuentes y que ejecuta `encaje-4` con estructura verificada.
- La comprobación nativa mantiene ocho productos, 247 moldes, 102 registros, 92,247582 m de rollo y un movimiento de inventario, antes y después del ensayo. La conexión corresponde a la base central `AppData/Roaming/com.doliop.studio/doliop.db`.
- Los cincuenta módulos propios del motor conservan sintaxis válida y hasta quinientas líneas. Se preservó una copia del ejecutable anterior en las evidencias de desarrollo.
- A solicitud del usuario, se generaron el portable ZIP y los instaladores EXE y MSI de 0.3.28. Se verificaron el arranque del portable, su conexión con SQLite y sus 247 SVG, y se inspeccionó el contenido del MSI sin ejecutar el instalador. Las 49 copias anteriores de ejecutables de distribución se conservaron.

Las verificaciones no guardan ejecuciones de producción ni confirman consumos de inventario. Las evidencias de desarrollo se encuentran en `output/verification/harmonic-order-2026-10-28/`.
