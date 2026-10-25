# Moldes físicos y portadas de productos

## Problema encontrado

La importación anterior guardaba el primer atributo `d` del archivo SVG. En archivos CAD, ese trazo puede ser una marca abierta, un cuerpo completo fuera de la página o una pieza distinta. Además, no se aplicaban todas las transformaciones de los grupos. Esto afectaba tanto las vistas como la geometría entregada al motor. La cabecera de Productos intentaba mostrar un campo de imagen inexistente.

## Corrección

- Un lector compartido aplica transformaciones, unidades y la página física del SVG, extrae el contorno cerrado de la pieza y conserva sus aberturas internas. Omite trazos abiertos, geometría exterior y etiquetas vectorizadas interiores. Conserva curvas y orientación sin añadir otro reflejo vertical.
- Los archivos antiguos que solo tienen `viewBox` pueden usar las medidas registradas sin descartarse por un encuadre incorrecto.
- La importación explícita y el editor usan ese lector. Los archivos ambiguos con varias piezas importantes separadas se rechazan con una explicación; no se escoge silenciosamente una pieza arbitraria.
- Las vistas de Inicio, Productos y las tarjetas de Nesting comparten una portada: delantero por defecto, otro molde del mismo producto o una imagen propia.
- La elección y la imagen se almacenan en SQLite, mediante `ProductoImagen`. Una imagen de portada no sustituye moldes ni modifica sus medidas. El carrusel de piezas de Nesting sigue mostrando geometrías físicas.
- Las dimensiones visibles se redondean a dos decimales; los valores almacenados mantienen su precisión.

## Reparación de datos existentes

La migración 10 añade una versión de geometría y el historial `MoldeGeometriaRevision`. La reparación compara el contorno antiguo con su fuente y vuelve a comprobarlo dentro de una transacción antes de escribir. Los contornos editados que difieren de su archivo no se sustituyen automáticamente. También se contempla un contorno vacío si existe un archivo fuente utilizable.

Cada corrección archiva el valor anterior. No cambia medidas, cantidades, giros, espejo, asignación de tela, productos, tallas, inventario ni reportes. Después de normalizar, las vistas y ejecuciones usan el SVG almacenado en SQLite y no necesitan releer el original.

## Verificación realizada

- Catálogo real: 7 productos y 203 moldes activos. Se revisaron los 203 archivos; todos produjeron contornos de dimensiones positivas.
- Se aplicaron 203 reparaciones con registro de sus valores anteriores y sin advertencias pendientes.
- Se comprobaron visualmente y en Tauri las 13 tallas del enterizo, incluidos delantero, espaldar y tirante de T-4 y T-14.
- Un acomodo de prueba en memoria colocó las tres piezas del enterizo T-4 y pasó la validación geométrica. No guardó una ejecución ni descontó inventario.
- Cambio de portada por otro molde e imagen SVG convertida a WebP, persistencia en SQLite y visualización en Inicio y Nesting. Las preferencias usadas por las pruebas se restauraron.
- Cuatro temas comprobados: oscuro, claro, cálido y frío.
- 250 pruebas generales, 3 pruebas transaccionales de reparación, 14 comprobaciones del lector de moldes y 63 comprobaciones de planos SVG preacomodados.
- La comparación de la base anterior y posterior confirmó medidas y reglas de moldes intactas, integridad SQLite correcta y tablas de ejecuciones, lienzos, rollos y movimientos sin cambios.
- La compilación comprueba también la sintaxis de los scripts de las cinco interfaces empaquetadas, para detectar fallos de transformación de importaciones en HTML.

## Alcance

Las nuevas ejecuciones utilizan los contornos corregidos; sus resultados pueden diferir de los calculados con piezas incorrectas. Los planos históricos conservan la evidencia original de cada ejecución. No se modificó la lógica de acomodo, la regla 15 ni las fórmulas de consumo.

## Reemplazo de una pieza desde el editor

Se corrigió la zona de carga: ahora recibe archivos arrastrados, permite seleccionar el mismo archivo repetidamente y descarta lecturas anteriores cuando se cambia o se cierra la pieza. En Windows se configuró la ventana principal de Tauri para entregar los arrastres a las zonas HTML, en vez de interceptarlos nativamente. Los archivos soltados fuera de una zona de carga no cambian la página.

El editor indica qué archivo se ha leído, conserva cantidad y permisos de giro al sustituir el contorno y muestra los errores de lectura y guardado. Mientras lee o guarda, evita guardar datos incompletos o aplicar otro archivo. La pieza mantiene su identificador, producto, talla y asignación de tela. La portada y el catálogo se actualizan después de guardar.

Se aprobaron 11 comprobaciones de selección, arrastre y lecturas concurrentes en navegador. En Tauri se verificaron dos selecciones consecutivas del mismo archivo, un arrastre con archivo local, el reemplazo persistente al reabrir la ficha, el bloqueo de un SVG inválido y la recuperación tras un error de guardado. Se utilizó un producto temporal y se retiraron sus filas y archivos al finalizar. El catálogo real y el inventario se conservaron.

