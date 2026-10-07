# Logo de DoliOp Studio — versión 0.3.10

Se integró el logo entregado en `logo-doliop-studio` en los cinco módulos y en la cabecera de cada página de los reportes PDF.

## Interfaz

- La cabecera compartida utiliza el logo horizontal original, con las letras convertidas a trazados.
- Claro usa negro; oscuro usa blanco; cálido y frío utilizan las variantes correspondientes del diseñador.
- El símbolo de la barra lateral conserva su geometría y adopta el color de los controles para mantener el contraste con la superficie de cada tema.
- Los cinco módulos reciben el mismo marcado desde `src/components/desktop-topbar.html` y `scripts/sync-desktop-shell.mjs`.
- El icono del ejecutable utiliza el símbolo sobre una superficie neutra de esquinas redondeadas para que se distinga también en la barra de tareas.

## PDF

- El logo negro se incorpora como trazados vectoriales en cada página, sin fuentes externas ni imagen rasterizada.
- Se reserva espacio para la cabecera y se mantiene la numeración de ejecución y de página.
- Cada plantilla distinta conserva su propia hoja A4, con orientación proporcional y repeticiones indicadas como cantidad.
- Las medidas físicas del SVG de corte no cambian: la vista en PDF sigue siendo una representación proporcional.
- Los nuevos PDF exportados reciben la identidad actual. Los PDF ya guardados permanecen como fueron exportados.

## Archivos y distribución

Los originales de producción, la guía de uso y la referencia de licencia tipográfica se conservan en `assets/brand`. La integración no requiere acceso a la carpeta de entrega externa.

Los recursos del logo se incluyen en el compilado de Vite y Tauri. La distribución 0.3.10 se crea aparte de las versiones anteriores y utiliza la misma base SQLite central.

## Verificación

- Las 100 pruebas JavaScript existentes pasan.
- Se comprobaron las cabeceras de los cinco módulos en los cuatro temas dentro del ejecutable Tauri 0.3.10: una variante visible, proporciones correctas y controles sin superposición.
- Se generó un PDF desde una ejecución real conservada en SQLite. Sus ocho páginas contienen el mismo logo vectorial y sus dos plantillas tienen una hoja A4 individual.
- Se revisaron las páginas renderizadas, incluidas las dos hojas de corte, sin recortes ni cruces con la cabecera.
- La verificación utiliza la ubicación física de la base central y no modifica catálogo, stock ni ejecuciones.
- Se actualizaron los ejecutables debug y release. La distribución conserva los 26 ejecutables de versiones anteriores comprobados mediante SHA-256.
