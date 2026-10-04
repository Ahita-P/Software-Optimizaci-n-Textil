# Prioridades y cÃ¡lculo independiente â€” versiÃ³n 0.3.6

Fecha: 3 de octubre de 2026.

## Un mismo acomodo para las tres vistas

El motor conserva la bÃºsqueda conjunta de la prenda principal (P1) y el rescate (P2). Puede mejorar las posiciones de P1 durante esa bÃºsqueda; no se inmoviliza el acomodo preliminar. Al terminar, la vista **Principal** toma exclusivamente las piezas P1 del mejor candidato final confirmado. La vista **Espacio libre** usa esas mismas posiciones y una mÃ¡scara geomÃ©trica: resalta Ãºnicamente los huecos, incluidos los interiores de los moldes, y la franja que vuelve al rollo. La vista **Plan final** aÃ±ade P2 sobre el mismo plano.

Esta coherencia permite marcar P1 y despuÃ©s identificar P2 sin cambiar las posiciones de corte. El lÃ­mite horizontal mostrado corresponde al plan final, pues el rescate puede ocupar una zona por debajo de la Ãºltima pieza P1. Se conservan las medidas fÃ­sicas en milÃ­metros, los giros permitidos, la separaciÃ³n, las cantidades completas, R15 y el umbral de devoluciÃ³n configurado.

P1 tiene un relleno neutro y un contorno continuo. P2 tiene un relleno verde y un contorno discontinuo, tanto en pantalla como en PDF. El color y el patrÃ³n permiten distinguir las prioridades sin depender Ãºnicamente del tema. Los bordes compartidos se identifican con una lÃ­nea verde continua. Cada plantilla distinta sigue ocupando su propia pÃ¡gina A4; sus repeticiones se indican sin duplicar pÃ¡ginas.

Los registros anteriores se conservan intactos. Pueden contener un acomodo preliminar distinto del final; la interfaz lo explica al recuperar esos planes. Para obtener las tres vistas coherentes hay que ejecutar un nuevo cÃ¡lculo.

## QuÃ© significa el aprovechamiento neto

Se calcula **Î£(Ã¡rea real de P1 y P2 Ã— repeticiones) / Î£(ancho Ãºtil Ã— largo Ãºtil de corte Ã— repeticiones)**. El Ã¡rea se obtiene de los contornos verificados; las aberturas no cuentan como tela ocupada. Los mÃ¡rgenes y la franja devuelta al rollo no entran en el denominador neto.

La interfaz muestra tambiÃ©n el porcentaje sobre el lienzo Ãºtil completo y cuÃ¡nto aporta cada prioridad. La instantÃ¡nea de SQLite conserva estas Ã¡reas y porcentajes junto a los SVG, para recuperar el mismo resultado.

La ejecuciÃ³n real #14 se comprobÃ³ por separado, volviendo a leer sus SVG con la tolerancia geomÃ©trica del motor: **69,1476649%** frente al **69,1476656%** registrado. Son **34,202 mÂ²** de piezas sobre **49,462 mÂ²** de corte Ãºtil, ponderados por 17 repeticiones. Sobre todo el lienzo Ãºtil es **57,260%**; **10,269 mÂ²** permanecen en el rollo. Esta comprobaciÃ³n no modifica el registro histÃ³rico.

## CÃ¡lculo al cambiar de mÃ³dulo

Tauri mantiene una ventana interna invisible que ejecuta los mismos recursos de Nesting. Cambiar entre Inicio, Productos, Rollos, Nesting e Historial no destruye el motor ni sus trabajadores. No hay otra interfaz de producciÃ³n ni un catÃ¡logo alternativo.

La campana compartida muestra actividad durante el cÃ¡lculo, la etapa actual y el tiempo transcurrido. Al terminar presenta una notificaciÃ³n y permite abrir el plan o su reporte. El seguimiento usa actividad indeterminada; no inventa un porcentaje ni un tiempo restante. Se mantiene la cancelaciÃ³n manual y no hay parada automÃ¡tica por duraciÃ³n.

Antes del cÃ¡lculo se registra `EN_CURSO` en SQLite. El motor guarda el resultado completo antes de anunciar que estÃ¡ listo. Si falla el guardado, conserva temporalmente el resultado en la ventana interna y permite reintentarlo desde la campana sin recalcular. Solo se admite un cÃ¡lculo activo. La peticiÃ³n y las cachÃ©s en memoria son temporales; los productos, moldes, materiales, rollos y resultados guardados siguen procediendo de SQLite.

La continuidad cubre la navegaciÃ³n entre mÃ³dulos mientras la aplicaciÃ³n estÃ¡ abierta. Cerrar el programa termina el proceso; no se implementa reanudaciÃ³n despuÃ©s de cerrar. Guardar o exportar sigue sin confirmar un corte fÃ­sico ni descontar rollos.

## Comprobaciones

- 85 pruebas JavaScript y 59 verificaciones geomÃ©tricas del motor en navegador.
- 24 pruebas Rust, incluidos historial/SQLite, cantidades, inventario y estados del cÃ¡lculo.
- Control de sintaxis y hasta 500 lÃ­neas en los 31 mÃ³dulos propios del motor.
- La comprobaciÃ³n nativa de navegaciÃ³n, campana, cancelaciÃ³n, vistas y PDF se registra en `output/verification/historical/v036-background-qa.json`.

En release se verificÃ³ la continuidad de un pedido de 100 ATHLETIC T-4 con redondeo y Deepnest mientras se recorrÃ­an los cuatro mÃ³dulos restantes. Esa corrida confirmÃ³ 105 prendas en 15 repeticiones, sin rescate completo; el motor no inventa P2 cuando la bÃºsqueda no confirma todos sus paneles. Una segunda corrida con ATHLETIC T-M, sin redondeo ni R15 y con SVGnest, confirmÃ³ **100 prendas exactas y 74 gorros completos**: estÃ¡ndar de **3 Ã— 33** con 2 gorros por repeticiÃ³n y residual de **1 Ã— 1** con 8 gorros. TardÃ³ 36.714 ms en esa configuraciÃ³n; no es una comparaciÃ³n de rendimiento entre motores.

Se comprobaron las posiciones P1 de ambos planos, sus mÃ¡scaras de tela libre y la cancelaciÃ³n desde el seguimiento nativo. El PDF generado tiene siete pÃ¡ginas, con los dos lienzos en hojas A4 independientes: sus ocho y 32 paneles de rescate mantienen el relleno verde y el contorno discontinuo. Se renderizaron y revisaron ambas hojas. Antes y despuÃ©s se conservaron **7 productos, 203 moldes activos, 14 ejecuciones y 80 m de existencias**. El transporte de guardado de QA se sustituyÃ³ Ãºnicamente en memoria para no crear registros ficticios en la BD real; la persistencia se verifica adicionalmente con las pruebas Rust/SQLite.

La bÃºsqueda continÃºa siendo heurÃ­stica: conserva candidatos completos y vÃ¡lidos, pero no certifica el Ã³ptimo global. Un mayor porcentaje en una corrida no garantiza que todas las configuraciones alcancen ese mismo valor.

