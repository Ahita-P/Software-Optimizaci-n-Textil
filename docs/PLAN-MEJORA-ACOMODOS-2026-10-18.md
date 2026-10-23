# Mejora de acomodos conservando reglas y cantidades

La auditoría del 18 de octubre confirmó que la merma mostrada corresponde a los planos, pero que los grupos rígidos R15 pueden reducir la capacidad. El usuario autoriza optimizar la calidad y reducir esa merma conservando tiempo y reglas.

## Cambios previstos

1. Comparar de forma selectiva candidatos con agrupaciones R15 y piezas libres. Activar R15 permite compartir bordes; no exige unir todos los pares posibles. Se conserva el candidato válido anterior cuando la alternativa falla. En la búsqueda de capacidad, probar la alternativa si el grupo rígido no cabe; en planos de una sola capa, comparar también el largo ocupado de las soluciones completas.
2. Validar contornos y cantidades antes de aceptar una capacidad. La alternativa debe contener exactamente los mismos moldes y giros permitidos. Las uniones R15 elegidas conservan sus grupos y métricas.
3. Mejorar el desempate de las posiciones de rescate cuando P1 está fija. Si las posiciones producen la misma envolvente global, considerar la envolvente de las piezas móviles para evitar dispersarlas sin necesidad. Mantener la colocación anterior como primera opción y usar el desempate alternativo en el reintento ya previsto para ese número de prendas. Cada prueba de rescate sigue representando una sola llamada al solver.
4. Mantener la caché de geometría y distinguir las estrategias en la caché de layouts. Evitar volver a intentar un agrupamiento que ya resultó menos flexible en la misma búsqueda cuando una alternativa libre confirmó más capacidad.

## Reglas que se conservan

- Dimensiones físicas y márgenes definidos por el usuario.
- Rotaciones, hilo, ausencia de superposiciones y separación de corte.
- Cantidad exacta de P1 cuando no se solicita redondeo.
- MCM, capas completas y límites de estándar y residual por tela.
- Devolución de franja únicamente según la configuración vigente.
- P2 completa: se aceptan sus N moldes o se descarta el conjunto.
- Ninguna extensión del lienzo o del largo de P1 para introducir rescate cuando está bloqueado.
- Geometría P1 coherente entre las tres vistas y el PDF.
- Consumo de inventario solamente al confirmar el corte.

## Control del esfuerzo

La alternativa se prueba sobre fallos o sobre los pocos planos de una capa en que puede mejorar el consumo. Se reutilizan NFP y layouts compatibles. No se añade un límite obligatorio de tiempo. Los presupuestos existentes siguen delimitando el esfuerzo de búsqueda; la cancelación continúa disponible.

## Verificación y entrega

- Pruebas unitarias de selección, fallback, cancelación y separación de cachés.
- Regresiones geométricas del navegador: cantidades, R15, giros, rescate, MCM, devolución y escenarios.
- Repetición aislada del pedido real #62 de 100 prendas y comparación de consumo, merma, P2 y duración con la auditoría base. Medición independiente de los SVG.
- Al menos otro producto real para comprobar que la mejora no depende de una sola prenda.
- Compilar frontend y Tauri release; comprobar el ejecutable y la base central sin modificar reportes históricos ni inventario.

Las pruebas no se usarán para prometer un óptimo global ni una reducción fija de tiempo o merma. Se documentarán los resultados observados y cualquier intercambio entre consumo, rescate y recorrido compartido.

## Implementación y resultados observados

Se incorporó un selector de candidatos independiente. Durante la búsqueda de capacidad, prueba piezas libres si las uniones R15 no permiten completar el candidato; para una única capa también compara el largo ocupado de las soluciones completas. Verifica la geometría y la cantidad de cada molde antes de aceptar el resultado. El desempaquetado R15 es idempotente para conservar las métricas de los grupos elegidos al reutilizar el plano.

El rescate mantiene su primera estrategia y usa el desempate compacto al reintentar una cantidad fallida. Cada prueba de rescate hace una sola llamada al solver. El layout alternativo tiene su propia clave de caché y reutiliza los NFP compatibles. Se mantienen las posiciones de P1 cuando están fijadas.

Las comparaciones siguientes reproducen entradas almacenadas, con las mismas medidas, reglas, productos y cantidades en cada par. La referencia desactiva únicamente el selector nuevo y el desempate compacto, mediante el runner de pruebas; no existe un modo de demostración añadido al motor. Los ensayos no registran ejecuciones ni confirman consumo.

### Ropa de baño: 100 prendas principales

- Antes: 11 prendas por capa en 9 capas y residual de 1. Tela útil cortada: 35,026352 m²; merma: 12,901085 m² (36,8325 %); 32 gorros adicionales. Tiempo observado: 42,81 s.
- Después: 14 prendas por capa en 7 capas y residual de 2. Tela útil cortada: 26,998611 m²; merma: 9,371259 m² (34,7102 %); ningún gorro completo confirmado. Tiempo observado: 47,92 s.
- Para completar las mismas 100 prendas se utilizaron 8,027740 m² útiles menos (22,92 %) y se generaron 3,529826 m² menos de merma (27,36 %). El metraje físico configurado con márgenes bajó de 23,750901 a 18,319074 m.

La producción adicional cambió. La segunda solución prioriza consumir menos tela para P1; no equivale a producir las mismas 100 prendas y los mismos 32 gorros con menos tela. La densidad de las piezas y las dimensiones de los huecos pueden impedir que quepan los cuatro paneles de un gorro, aunque su suma de áreas parezca suficiente. El rescate no puede ampliar la franja retenida para P1 en la capa única.

### Athletic: 123 prendas principales

- Antes: estándar de 4 prendas en 30 capas y residual de 3. Tela útil cortada: 112,935827 m²; merma: 35,428479 m² (31,3705 %); 126 gorros adicionales. Tiempo observado: 56,87 s.
- Después: se mantienen las cantidades y capas de P1; el residual es más corto. Tela útil cortada: 111,934537 m²; merma: 34,989443 m² (31,2588 %); 122 gorros adicionales. Tiempo observado: 64,20 s.
- Se utilizaron 1,001290 m² útiles menos y la merma bajó 0,439036 m². El metraje físico configurado con márgenes bajó de 78,593306 a 77,907491 m.

En estas dos corridas la búsqueda costó aproximadamente entre 5 y 7 segundos adicionales. El cambio mejora la calidad encontrada, sin prometer menor duración. La heurística puede encontrar soluciones diferentes entre ejecuciones. No se ha demostrado un óptimo global ni que toda combinación de reglas mejore el mismo porcentaje.

### Comprobaciones completadas

- 197 pruebas unitarias aprobadas, incluidas selección de candidatos, cancelación, cantidades de P2, idempotencia R15 y claves de caché.
- 103 verificaciones geométricas en navegador, sin errores de página: MCM, dos telas, cantidades exactas, capas, franjas, giros, dimensiones físicas, tres vistas y P1 fija durante el rescate.
- Integración independiente de los contornos SVG de ambos pedidos; conteo físico de todos los moldes ponderado por capas y comparación de áreas con los cálculos del motor.
- 35 módulos propios del motor con sintaxis válida y hasta 500 líneas por archivo.

Las salidas de estos ensayos son archivos locales de verificación, excluidos de los recursos de producción. Los reportes históricos conservan sus resultados: la mejora se aplica al calcular nuevos planos.

### Entrega en Tauri

Frontend compilado y recursos del selector incluidos en el ejecutable `src-tauri/target/release/app.exe`, versión 0.3.23. Compilación de Rust release offline completada. Se comprobó desde la aplicación nativa que carga exactamente el nuevo selector y puede ejecutar las estrategias con moldes reales de SQLite, conservando las posiciones de cada copia de P1 y dos unidades completas de cada molde de la prueba.

La base comprobada fue la central de DoliOp en AppData/Roaming. Antes y después: 7 productos activos, 52 registros de ejecución, 92,247582 m de existencias y 1 movimiento de rollo. La comparación de los registros guardados no encontró ninguna modificación de sus snapshots. El test nativo reproducible es `tests/desktop-layout-optimization.cjs`; exige una sesión local de inspección, rechaza trabajos activos y no guarda reportes ni confirma cortes.
