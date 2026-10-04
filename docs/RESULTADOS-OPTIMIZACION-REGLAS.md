# Reglas de nesting â€” actualizaciÃ³n 0.3.5

Fecha: 3 de octubre de 2026. ImplementaciÃ³n autorizada despuÃ©s de los planes de optimizaciÃ³n del motor y de reglas.

## Comportamiento implementado

- **Rescate fijo global:** la cantidad solicitada es para todo el pedido. Se suman repeticiones y se coordinan los paneles de todas las telas necesarias. Ya no se multiplica la solicitud por cada capa. Si no puede completarse con un estÃ¡ndar y un residual por tela, se entrega la cantidad completa confirmada y se explica lo pendiente; no se crean variantes o prendas extra silenciosamente.
- **Rescate mÃ¡ximo:** el presupuesto de exploraciÃ³n cuenta llamadas al solver, no prendas. Se usan crecimiento y refinamiento del rango; se reintenta el fallo cercano y se prueba mÃ¡s allÃ¡ de Ã©l antes de concluir. Un fallo heurÃ­stico no demuestra imposibilidad fÃ­sica. Para la cantidad fija se prueba primero la meta alcanzable estimada, evitando descender prenda por prenda desde una solicitud muy grande.
- **Mejor candidato:** entre resultados completos con las mismas piezas y lienzos, el adaptador conserva el de menor largo ocupado. Antes ignoraba mejoras posteriores con el mismo conteo. Se mantienen medidas, contornos, giros y separaciÃ³n.
- **MCM con comparaciÃ³n de consumo:** se descubren capacidades con el motor y se comparan subconjuntos completos de sus SVG confirmados. La selecciÃ³n no supera los excedentes ni el consumo bruto previsto de la combinaciÃ³n de mÃ¡ximas capacidades confirmadas. Se contabilizan ancho bruto y mÃ¡rgenes cuando los proporciona la interfaz. No hace nuevas bÃºsquedas del solver para estas alternativas. El resultado conserva las capacidades mÃ¡ximas, elegidas y producciÃ³n comparada.
- **AsignaciÃ³n de moldes:** los destinos de P1 y P2 se transmiten al motor. Cambiar de producto ya no borra las asignaciones del otro. Todos los moldes pueden ir a Tela 2 sin obligar a colocar el primero en Tela 1. Una sugerencia sin coincidencias conserva los destinos existentes. Solo se exigen dimensiones/materiales de las telas utilizadas por P1; una tela sin corte principal no genera retazos ficticios para P2.
- **Permisos textiles:** los giros elegidos se intersectan con los guardados para cada molde y con el hilo de la tela de destino. No se habilitan espejos por ausencia de un valor.
- **Residual recuperable:** si el intento de acomodar el residual falla, se conservan conjuntos completos del estÃ¡ndar ya confirmado. Se verifica nuevamente su geometrÃ­a y conteo; no se inventa un acomodo mediante un porcentaje de Ã¡rea.
- **Corte compartido:** al retirar conjuntos se eliminan las lÃ­neas R15 que pierden componentes. Se recalculan posiciones absolutas con la transformaciÃ³n SVG completa y se evita dibujar dos veces una lÃ­nea compartida.

## Franja devuelta y controles de salida

Se conserva el umbral configurable, por defecto **0%**, incorporado en 0.3.4. El rescate utiliza Ãºnicamente la zona que queda antes del corte principal. Para evitar regiones de posiciones degeneradas junto al lÃ­mite exacto, el solver puede explorar su margen de separaciÃ³n, pero un candidato se descarta si sus contornos mÃ¡s la reserva de separaciÃ³n invaden la franja devuelta. La geometrÃ­a aceptada vuelve a tener las medidas del Ã¡rea retenida. No se escala ninguna pieza para conseguir que quepa.

Antes de presentar el plan se vuelven a verificar contornos, superposiciones, lÃ­mites y cantidades de **cada molde**, multiplicadas por las repeticiones. Todas las telas deben aportar el mismo nÃºmero de prendas completas. P1 sin redondeo debe coincidir exactamente con lo solicitado.

SQLite aplica controles adicionales al registrar y vincular el resultado: conteos seguros, suma sin desbordamientos, cantidad exacta sin redondeo, paneles de rescate coordinados entre telas y respeto de la cuota global. Las explicaciones de MCM y rescate se incluyen en la instantÃ¡nea almacenada, para recuperarlas al abrir el plan. La configuraciÃ³n de ejecuciones nuevas identifica estas reglas como `0.3.5`. No se cambian retrospectivamente los cÃ¡lculos del historial.

## Calidad y comprobaciones

- 83 pruebas JavaScript: configuraciÃ³n, cachÃ©s, asignaciones, aritmÃ©tica, cuotas, unidades, cancelaciÃ³n, persistencia e historial.
- 54 verificaciones con el motor en navegador: SVG reales de fixtures geomÃ©tricos aislados, curvas, aberturas, R15, dimensiones editadas, giros, lÃ­mites, rescate global entre telas, devoluciÃ³n, MCM, paneles P1 en el SVG final y residual recuperable. Sin errores de JavaScript.
- 23 pruebas Rust con SQLite de pruebas: transacciones, historial, inventario conservado, cantidades exactas, rescate coordinado y desbordamientos.
- `npm run check:engine`: los 31 mÃ³dulos propios de `src/core`, `src/motor` y `src/engines` tienen sintaxis vÃ¡lida y hasta 500 lÃ­neas. Este lÃ­mite no se atribuye a HTML ni a las bibliotecas externas.

Las pruebas usan fixtures explÃ­citos fuera del catÃ¡logo de producciÃ³n. Los productos, moldes, materiales, rollos e historial de la aplicaciÃ³n siguen procediendo de SQLite. Las cachÃ©s son datos geomÃ©tricos derivados y temporales.

### ComprobaciÃ³n final en Tauri con la BD existente

Se ejecutÃ³ el binario release 0.3.5, no la interfaz de navegador. Las siete prendas registradas, talla T-M, produjeron un corte geomÃ©tricamente vÃ¡lido con sus moldes reales. Se verificÃ³ tambiÃ©n que los destinos de P1 y P2 permanecen al cambiar de producto.

- ATHLETIC T-M, 100 unidades con GORROS T-S en rescate mÃ¡ximo: estÃ¡ndar de **3 Ã— 33**, residual de **1 Ã— 1**, 100 prendas P1 y 108 de rescate completas; 37.797 ms en esta corrida, con una iteraciÃ³n configurada. Los cortes finales de 2.105,405 y 1.536,592 mm quedaron dentro de las zonas retenidas del corte principal. Esta prueba usa las medidas y permisos actuales de SQLite; no se compara su tiempo con una ejecuciÃ³n histÃ³rica de otros parÃ¡metros.
- ATHLETIC, 17 unidades y meta fija global de rescate 5: **5 de 5** prendas de rescate completas, dos plantillas, 15.304 ms en esta corrida.
- ATHLETIC con sus moldes repartidos entre dos telas, pedido de 17 y redondeo: mÃ¡ximas capacidades confirmadas **4 y 17**, cuya combinaciÃ³n producirÃ­a 68. La selecciÃ³n de capacidades **4 y 10** produce **20** prendas completas en cinco y dos capas. El consumo bruto previsto antes del rescate baja de **66,846 a 20,144 mÂ²**, conservando un plano por tela. Tiempo observado: 23.833 ms.

Antes y despuÃ©s permanecieron **7 productos, 203 moldes activos, 13 ejecuciones y 80 m de existencia total**. Estos cÃ¡lculos de QA se verificaron en memoria; no se aÃ±adieron ejecuciones de prueba ni se descontaron rollos en la base del usuario. Sin errores de JavaScript. Evidencia: `output/verification/historical/tauri-v035-qa.json`.

## MediciÃ³n controlada del rescate

ComparaciÃ³n de la implementaciÃ³n anterior y la nueva con el mismo adaptador actual, semilla 314159, separaciÃ³n 2 mm, un contorno P1 de 400 Ã— 600 mm, P2 de 150 Ã— 100 mm, lienzo de 1000 Ã— 1000 mm, poblaciÃ³n 10 y una iteraciÃ³n configurada. Umbral de devoluciÃ³n 100% para aislar la bÃºsqueda de capacidad del rescate. Evidencia: `output/verification/historical/benchmark-rules.json`.

- **Meta fija de 50:** ambas versiones confirman 33 prendas de rescate, 735.000 mmÂ² de piezas y largo ocupado de 910 mm. Las llamadas reales bajan de 18 a 9; en esta corrida, de 7.359 a 3.350 ms, aproximadamente 54% menos tiempo.
- **MÃ¡ximo automÃ¡tico:** la implementaciÃ³n anterior termina en 15 prendas por su lÃ­mite de cantidad. La nueva confirma 33 con 13 llamadas frente a 15; el Ã¡rea en prendas pasa de 465.000 a 735.000 mmÂ² y el largo permanece en 910 mm. En esta corrida tarda 4.832 frente a 4.364 ms, alrededor de 11% mÃ¡s, porque evalÃºa y valida mÃ¡s piezas.

Son mediciones de un caso controlado, no una promesa de velocidad universal. La mejora del modo fijo conserva la cantidad confirmada. En automÃ¡tico se mejora el rescate, pero el trabajo adicional puede aumentar el tiempo. No se introduce una parada automÃ¡tica por duraciÃ³n ni se reduce la fidelidad de los contornos.

## LÃ­mites que siguen vigentes

La bÃºsqueda es heurÃ­stica y no certifica el Ã³ptimo global. Las alternativas de MCM son subconjuntos de posiciones ya confirmadas, no nuevos acomodos compactados; se compara consumo **antes** de aÃ±adir P2. La regla conserva como mÃ¡ximo un estÃ¡ndar y un residual por configuraciÃ³n de tela. Algunas metas de P2 no se pueden representar con esas repeticiones y la capacidad disponible.

La interfaz continÃºa con dos posiciones de tela. N mesas, variantes adicionales, polÃ­ticas nuevas para inmovilizar P1 y confirmaciÃ³n de cortes fÃ­sicos con movimientos de stock permanecen fuera de esta entrega. Guardar y exportar no descuentan rollos. Se conservan el PDF con una hoja A4 por plantilla y las distribuciones anteriores.

## Entrega

Ejecutable del proyecto: `src-tauri/target/release/app.exe`. DistribuciÃ³n 0.3.5: `output/demo/v0.3.5`. Base existente: `%APPDATA%/com.doliop.studio/doliop.db`.

El ejecutable release y el portÃ¡til tienen SHA-256 `440E942FACB0C94A28A07C40A1CFAA03783C2C781E7D47D3706CB55A121DCE1A`. Se comprobaron sin cambios los 16 ejecutables de las distribuciones anteriores, incluidas 0.3.3 y 0.3.4. La compilaciÃ³n contiene las cinco interfaces de producciÃ³n, sin las pÃ¡ginas de pruebas.

