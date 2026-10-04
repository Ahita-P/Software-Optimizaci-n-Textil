# OptimizaciÃ³n del motor â€” versiÃ³n 0.3.3

Fecha: 3 de octubre de 2026. ImplementaciÃ³n autorizada por el usuario despuÃ©s de revisar los planes del motor y las reglas.

## Cambios realizados

- **Colisiones:** las copias de un mismo contorno comparten sus NFP, los polÃ­gonos que describen posiciones donde dos piezas se tocarÃ­an. Cada copia conserva su identidad y su cantidad fÃ­sica. La equivalencia exige coordenadas exactas, orden de vÃ©rtices, aberturas, lienzo, giros y parÃ¡metros geomÃ©tricos; no se redondean medidas para conseguir aciertos de cachÃ©.
- **ReutilizaciÃ³n durante una ejecuciÃ³n:** una cachÃ© acompaÃ±a bÃºsqueda de capacidad, MCM, estÃ¡ndar, residual y rescate. Cambiar contorno, cantidad, tela, tamaÃ±o, giro, separaciÃ³n o configuraciÃ³n invalida el resultado correspondiente. Los resultados se copian al recuperar para que el desempaquetado R15 no modifique lo almacenado.
- **BÃºsquedas fallidas:** no se guardan como una imposibilidad definitiva. Solo se reutilizan acomodos completos y capacidades respaldadas por un acomodo real de esa misma entrada.
- **R15:** detecciÃ³n de bordes y compatibilidad se calculan por tipo de geometrÃ­a. Se conservan las mismas parejas fÃ­sicas, prioridades, validaciÃ³n de colisiones y reglas de uniÃ³n.
- **Entrada y configuraciÃ³n:** poblaciÃ³n, mutaciÃ³n, iteraciones y uso de aberturas se transmiten al motor. Se retirÃ³ el mÃ­nimo oculto de ocho iteraciones del rescate; ahora utiliza la configuraciÃ³n solicitada. No se redujo la fidelidad geomÃ©trica para obtener velocidad.
- **MCM:** utiliza capacidades enteras positivas, divide antes de multiplicar y detecta desbordamientos. La cantidad de P1 se obtiene del pedido validado; se eliminÃ³ el respaldo de 100 prendas.
- **CancelaciÃ³n y estado:** se conserva cancelaciÃ³n manual, incluso al recuperar un resultado. Dos cÃ¡lculos simultÃ¡neos sobre el ejecutor global se rechazan para evitar mezclar sus SVG y configuraciones. No existe una parada por segundos transcurridos.

## Calidad y limpieza

Se retirÃ³ la segunda implementaciÃ³n del ejecutor y su construcciÃ³n alternativa de SVG, junto con dimensiones y Ã¡reas inventadas como respaldo. TambiÃ©n se quitaron comentarios decorativos en el cÃ³digo refactorizado. Las prendas, medidas y materiales siguen procediendo de SQLite; no se aÃ±adieron catÃ¡logos, ejecuciones ni existencias precargadas en cÃ³digo.

Las cachÃ©s contienen datos derivados en memoria, no un almacÃ©n paralelo de productos. Los presupuestos son opciones tÃ©cnicas configurables: 64 entradas para acomodos/capacidades y 2.048 entradas o aproximadamente 32 MiB serializados para NFP. Expulsar una entrada Ãºnicamente obliga a recalcular; no recorta el pedido ni detiene el motor. La estimaciÃ³n serializada no es una mediciÃ³n de toda la memoria del proceso.

`npm run check:engine` comprueba sintaxis y el mÃ¡ximo de 500 lÃ­neas en los 26 mÃ³dulos propios de `src/core`, `src/motor` y `src/engines`, y se ejecuta automÃ¡ticamente al compilar. No se atribuye ese lÃ­mite a todo el proyecto: HTML y bibliotecas externas aÃºn tienen archivos mayores. Se conservan licencias, pruebas geomÃ©tricas, referencias de la BD y distribuciones anteriores porque cumplen una funciÃ³n comprobable. La aplicaciÃ³n empaqueta solamente las cinco interfaces de producciÃ³n y los recursos que utiliza.

## Comprobaciones

- **66 pruebas JavaScript:** cachÃ©s, invalidaciÃ³n, cancelaciÃ³n, cantidades, historial, unidades y regresiones existentes.
- **39 verificaciones en navegador con el motor real:** curvas, aberturas, dimensiones editadas, R15, giros, colisiones, lÃ­mites fÃ­sicos, MCM, rescate y estÃ¡ndar/residual. Sin errores de JavaScript.
- **19 pruebas Rust:** persistencia SQLite, transacciones, cantidades, compatibilidad de rollos e historial.
- **Tauri 0.3.3 con SQLite real:** siete productos y 203 moldes activos consultados en la base existente; pedidos de una y 100 prendas de TRAJE DE AGUA, talla T-10. El pedido de 100 conservÃ³ dos plantillas y 15 capas fÃ­sicas. En la comprobaciÃ³n final, antes y despuÃ©s quedaron los mismos siete productos, 203 moldes activos y doce registros de ejecuciÃ³n. Las pruebas no guardaron un pedido ficticio ni descontaron existencias.

La evidencia geomÃ©trica y las mediciones se conservan en `output/verification/historical/benchmark-baseline.json`, `benchmark-current.json`, `browser-engine-performance.txt` y `tauri-v033-engine.json`. Los contornos sencillos del benchmark son fixtures aislados de pruebas, no prendas o historial introducidos en la aplicaciÃ³n.

## Rendimiento medido

Se compara el ejecutor anterior con el optimizado, con los mismos contornos, semilla, lienzo, giros, separaciÃ³n, poblaciÃ³n y criterio de bÃºsqueda. Para 40 piezas de dos tipos se redujeron los NFP calculados de **975 a 16**. Las posiciones, cantidades y Ã¡reas coinciden exactamente con el ejecutor anterior. Una repeticiÃ³n idÃ©ntica puede recuperar el acomodo completo y no ejecutar nuevos NFP.

Los tiempos y su dispersiÃ³n se registran por corrida en los archivos del benchmark. La mejora depende de cuÃ¡nto se repite la geometrÃ­a; un pedido con muchos contornos distintos o curvas complejas sigue necesitando trabajo real. No se garantiza el mismo porcentaje de aceleraciÃ³n para todas las prendas.

Mediciones finales, con tres bÃºsquedas nuevas por caso y sin una compilaciÃ³n simultÃ¡nea:

- **16 piezas:** mediana de 619 a 518 ms; aproximadamente 16% menos tiempo. Intervalos observados: 610â€“626 ms antes y 510â€“521 ms despuÃ©s.
- **40 piezas:** mediana de 1.369 a 697 ms; aproximadamente 49% menos tiempo. Intervalos observados: 1.262â€“1.389 ms antes y 694â€“701 ms despuÃ©s.
- **RepeticiÃ³n idÃ©ntica ya confirmada:** 2â€“6 ms al recuperar el acomodo completo. Es reutilizaciÃ³n de un resultado, no una bÃºsqueda nueva. No se usa este tiempo para prometer velocidad en pedidos diferentes.

## Alcance pendiente

ActualizaciÃ³n 0.3.5: la cuota global de P2 fijo y la comparaciÃ³n de capacidades confirmadas para reducir demasÃ­a por MCM ya estÃ¡n implementadas. VÃ©ase [Resultados de reglas](RESULTADOS-OPTIMIZACION-REGLAS.md). La descripciÃ³n siguiente corresponde al alcance original de 0.3.3.

Esta entrega conserva las polÃ­ticas actuales de fabricaciÃ³n. No implementa aÃºn estrategias alternativas para reducir demasÃ­a por MCM, cuota global de P2 fijo, nuevos tipos de plantilla, N mesas configurables, un Deepnest nativo diferente o confirmaciÃ³n de cortes con descuento de inventario. Esas decisiones siguen descritas en el plan de reglas; no se resolvieron mediante atajos de rendimiento.

Guardar o exportar un cÃ¡lculo no descuenta automÃ¡ticamente el rollo. No hubo una migraciÃ³n del esquema SQLite en esta entrega. El PDF conserva una hoja A4 por plantilla distinta, con sus repeticiones indicadas.

## Entrega para probar

- Ejecutable actual: `src-tauri/target/release/app.exe`.
- DistribuciÃ³n nueva: `output/demo/v0.3.3`, con instalador y portÃ¡til.
- Base del usuario: `%APPDATA%/com.doliop.studio/doliop.db`.
- Las demos anteriores permanecen en sus carpetas. `version.json` registra versiÃ³n, fecha y SHA-256 del ejecutable entregado.

Para reconstruir: `npm test`, `npm run check:engine`, `cargo test --offline` dentro de `src-tauri`, `npm run tauri -- build --bundles nsis` y `npm run package:demo`.

