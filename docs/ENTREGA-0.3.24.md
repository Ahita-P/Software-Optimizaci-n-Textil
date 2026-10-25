# DoliOp Studio 0.3.24

Distribución Windows x64 del 25 de octubre de 2026. Reúne los cambios actuales del proyecto en un nuevo instalador y un paquete para ejecutar sin instalación. Las distribuciones anteriores se conservan.

## Cambios incluidos

- Mejoras generales en la búsqueda de acomodos y la disposición armónica de R15.
- Regla opcional R16 para evaluar giros permitidos y encaje de piezas dentro de la disposición armónica.
- Restauración de la línea de corte optimizada en planos repetidos, con consumo y franja multiplicados por sus capas. Los resultados antiguos conservan su configuración y sus datos.
- Correcciones en la lectura de SVG, la geometría de moldes, las portadas de productos y el reemplazo de archivos desde el editor.
- Evaluación de SVG preacomodados; mejoras de presentación y acceso a las herramientas de Inicio.
- Visor PDF del historial, resultados explicados mediante ayudas y registro en la hoja Corte de un Excel local.
- Inclusión de los SVG disponibles en la carpeta Moldes al preparar esta distribución, entre ellos JAMMERS. En un equipo nuevo se importan desde Productos; las cantidades por prenda se revisan antes de ejecutar Nesting.

Esta entrega empaqueta el código actual; no modifica las reglas de producción ni traslada la base personal del desarrollador al equipo del cliente.

## Ubicación de los datos

El instalador y el ejecutable sin instalación utilizan la base central del usuario de Windows:

`%APPDATA%\com.doliop.studio\doliop.db`

La base se guarda en el perfil del usuario, no en Archivos de programa. Esto permite escribir sin permisos de administrador y conservar los registros al reemplazar o actualizar el ejecutable. Ambas modalidades comparten los datos cuando se utilizan con el mismo usuario.

El paquete llamado portable permite abrir el programa sin instalarlo, pero todavía no guarda todos sus datos dentro de su propia carpeta. Copiarlo a otro equipo no transporta el catálogo, el inventario o el historial. En ese equipo se crea una base para su usuario; los SVG incluidos pueden importarse desde Productos.

## Uso

1. Extraer el ZIP completo antes de abrir el portable y conservar Moldes junto al ejecutable. Como alternativa, ejecutar el instalador.
2. Abrir DoliOp desde el Explorador de archivos o un acceso directo. Windows x64 necesita Microsoft Edge WebView2 Runtime.
3. En un equipo nuevo, importar los moldes y registrar materiales y rollos. Comprobar tallas, cantidades por prenda, medidas y giros permitidos.
4. Revisar el resultado antes de confirmar el corte. Calcular, guardar y exportar no descuentan inventario.

El manifiesto y los archivos SHA256 permiten comprobar el contenido y la identidad de los ejecutables entregados.
