# Redimensionado del catálogo de nesting — 0.3.18

Fecha: 7 de octubre de 2026.

El catálogo podía quedar reducido a una columna de unos 150 px al cambiar el tamaño de ventana. Se combinaba la regla que expandía los filtros a toda la fila con otra regla de mayor especificidad que mantenía tres columnas. La colocación automática situaba el catálogo en la columna destinada a los filtros y dejaba espacio vacío a la derecha.

Se definieron áreas explícitas para filtros, catálogo y detalle en `src/styles/nesting-usability.css`. En ventanas amplias mantienen tres columnas; hasta 1250 px los filtros ocupan una fila superior y el catálogo comparte la siguiente con el detalle. En tamaños menores los controles de filtros se redistribuyen y, hasta 780 px, catálogo y detalle se apilan. Las vistas P1/P2 conservan sus funciones y selecciones.

La versión release 0.3.18 se comprobó con SQLite central en 120 cambios de tamaño, incluyendo límites de 1250, 1050 y 780 px, la anchura de las capturas del usuario y volver a ampliar después de reducir. Se verificaron las dos prioridades y los cuatro temas: sin columnas estrechas, elementos fuera del área ni pérdida de selecciones. La prueba esperó a que terminase la animación de entrada antes de iniciar los cambios de tamaño.

La prueba bloqueó sus propias escrituras de configuración. Antes y después permanecieron 7 productos, 203 moldes, 80 m de stock, 0 movimientos y 45 ejecuciones. No se inició el motor ni se confirmó un corte físico. Los 47 archivos del motor y sus librerías siguen coincidiendo con la evidencia anterior.

Evidencias: `output/verification/v0.3.18/catalog-resize.json` y capturas `catalog-resize-p1.png` y `catalog-resize-p2.png`.

Ejecutable actualizado: `src-tauri/target/release/app.exe`.

SHA-256: `257906CF0BF37B0F345A64D1BD4C0FE9EA898116AA8ECA60481225663E58BEA8`.

Windows impedía sustituir el ejecutable 0.3.17 abierto. Se conservó como `app-0.3.17.previous` en la misma carpeta para mantener esa sesión, y se compiló el nuevo `app.exe`. La ventana anterior mantiene su versión hasta que se cierre; las nuevas aperturas de `app.exe` usan 0.3.18. Las distribuciones anteriores se conservaron.
