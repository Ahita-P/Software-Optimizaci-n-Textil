# Limpieza del proyecto

Revisión del 25 de octubre de 2026 sobre la versión 0.3.24.

## Retirado

- Temporales de preparación de documentos y pruebas, perfiles de WebView de pruebas y cachés de compilación de Rust. Se conservó `src-tauri/target/release/app.exe`, sus recursos y los instaladores existentes.
- La interfaz de demostración de SVGnest y su utilidad FileSaver, que no pertenecían a las cinco pantallas de DoliOp.
- Tres hojas de estilo sin referencias: `dashboard.css`, `productos.css` y `rollos.css`. Las pantallas usan sus estilos vigentes.
- La página de pruebas antigua `tests/tests.html`, que dependía de un archivo inexistente, su catálogo fijo retirado y un alias redundante de pruebas PDF.
- Cuatro SVG de prueba sin referencias.

La limpieza de archivos generados retiró 54.248 archivos, que sumaban aproximadamente 46,6 GiB de tamaño lógico. La recuperación de espacio observada en el disco fue aproximadamente 36,5 GiB; los enlaces físicos de compilación explican parte de la diferencia.

## Conservado

Se verificaron sin cambios 6.668 archivos protegidos: moldes originales, documentos académicos, demos, distribuciones anteriores y el ejecutable release. Los respaldos y la base de datos del usuario quedaron fuera de los destinos de limpieza.

Las copias históricas utilizadas en comparaciones del motor se trasladaron de `tmp` a `output/verification/historical/baselines/`. Se actualizaron sus dos verificadores. Los resultados de auditorías anteriores se conservaron.

## Mantenimiento

`npm run clean` muestra los destinos generados; `npm run clean:apply` los elimina. El comando comprueba que los destinos permanezcan dentro del proyecto, no recorre enlaces hacia dependencias externas y conserva las distribuciones y los datos. La reconstrucción posterior de las cachés puede aumentar el tiempo de compilación.

Se eliminó la referencia de `package.json` a un `index.js` inexistente y se añadieron instrucciones de organización y uso en el README. El servidor de desarrollo deja de observar carpetas de resultados, temporales y moldes originales.

## Comprobaciones

- 267 pruebas automatizadas aprobadas después de retirar los archivos obsoletos.
- 60 pruebas de Rust aprobadas antes de retirar sus cachés; una prueba de Excel que necesita una entrada externa permaneció ignorada.
- Compilación web correcta: cinco interfaces y seis scripts clásicos comprobados.
- 49 módulos propios del motor con sintaxis válida y hasta 500 líneas.
- 103 verificaciones del motor en navegador aprobadas, sin errores de página.
- Los 341 archivos de la aplicación compilada resultaron idénticos a los anteriores a la limpieza. El ejecutable y los paquetes 0.3.24 siguen correspondiendo a ese contenido.

Las evidencias de esta revisión se encuentran en `output/verification/cleanup-2026-10-25/`.

## Pendiente

El borrado de la copia no integrada `vendor/deepnest` y de las fuentes, imágenes y favicons antiguos de SVGnest fue rechazado por la política de ejecución de la herramienta. Se conservaron esos archivos. No forman parte de los recursos de la aplicación compilada.
