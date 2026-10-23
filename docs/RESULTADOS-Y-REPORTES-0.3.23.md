# DoliOp Studio 0.3.23

Esta versión reúne las mejoras de presentación de resultados en Nesting, Historial y reportes PDF.

## Resultados en la aplicación

- Resumen de prendas completas de rescate, área recuperada, peso estimado y valor del material en soles.
- Comparación del mismo acomodo principal sin y con rescate, cuando los datos guardados permiten verificarla. La mejora se muestra con «%»; la ayuda y la nota del PDF aclaran que es la diferencia entre ambos porcentajes sobre la misma área de corte, no un aumento relativo respecto al valor inicial. El cálculo y los resultados guardados se conservan.
- Balance por tela que distingue piezas principales, rescate, merma, franja conservada y metraje previsto con márgenes y repeticiones.
- Ayudas accesibles junto a las cifras e ilustración de la orientación elegida en Reglas.

El peso se estima con el gramaje guardado. El valor recuperado corresponde al material aprovechado; no representa ingresos ni utilidad. Los datos ausentes en registros antiguos se identifican como tales.

## Reportes PDF

- Resumen del pedido y comparación de aprovechamiento con notas para interpretar los resultados.
- Tablas de área, peso y valor por material, con franja conservada y consumo previsto o confirmado separados.
- Guía que relaciona cada plano con sus prendas, cantidad total de cortes y página.
- Una hoja A4 por plano distinto, conservando proporción, orientación, dimensiones y distinción de prioridades. Las repeticiones se indican sin duplicar páginas.
- Contenido centrado en los resultados, sin iteraciones, registros de consola ni parámetros internos del motor.

Generar un PDF reutiliza el resultado guardado: no ejecuta de nuevo el motor ni confirma un corte. Las hojas A4 son representaciones proporcionales, no patrones impresos a escala 1:1.

## Distribución y datos

Se entregan un instalador para Windows x64 y una versión portable. Ambas usan la base central del perfil de Windows: `%APPDATA%\com.doliop.studio\doliop.db`.

Las distribuciones anteriores se conservan. El paquete incluye la carpeta de moldes SVG para importar desde Productos en otro equipo; no incluye la base de datos ni el historial personal del equipo de desarrollo. Al usarlo en el mismo perfil de Windows, la aplicación conserva el catálogo y el inventario existentes.

La versión portable debe extraerse por completo antes de ejecutarla. Requiere Microsoft Edge WebView2 Runtime. La licencia de Plus Jakarta Sans acompaña a la distribución.
