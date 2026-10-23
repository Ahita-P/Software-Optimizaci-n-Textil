# Primera mejora general de la búsqueda

Fecha: 23 de octubre de 2026. Tauri 0.3.23; política interna de búsqueda `general-1`.

Esta etapa implementa la mejora común del motor. No incorpora los modos Simétrico y Optimización total ni sus botones. Se mantienen las reglas de R15, giros, hilo, separación, márgenes, prendas completas, capas, MCM, devolución al rollo y confirmación de inventario.

## Cambios implementados

1. **Exploración suficiente.** El ajuste de iteraciones se aplica a generaciones de búsqueda. Antes podía finalizar tras cuatro candidatos de una población de diez. Ahora se completa la población inicial; cada generación posterior conserva el mejor individuo y evalúa sus alternativas. Los sondeos de capacidad utilizan una generación y el refinamiento final utiliza el esfuerzo configurado. No se introduce un límite de tiempo de reloj.
2. **Más órdenes iniciales.** Se conserva una semilla por área con giros legales y se añaden órdenes por dimensión dominante, alto, ancho y espacio de envolvente. Los candidatos posteriores incluyen retirada y reinserción de piezas y giros permitidos. Se preservan las identidades y las posiciones fijas.
3. **Un criterio coherente.** La colocación, la población y el adaptador comparan primero completitud y lienzos utilizados, y después la política física de orientación. En rollos, Automático también prioriza reducir el largo ocupado; deja de favorecer un apilamiento vertical solo por ser estrecho. Los bordes explícitos y sus restricciones permanecen disponibles.
4. **Refinamiento de P1 sin depender de R15.** La capacidad confirmada se refina también con R15 desactivada. Se revisa la cantidad inmediatamente superior con mayor esfuerzo, dentro del presupuesto existente, para no aceptar un fallo heurístico breve como prueba de imposibilidad.
5. **Continuación desde un plano válido.** La caché distingue un sondeo de un refinamiento. Se conserva el candidato completo anterior y su secuencia de piezas como punto de partida; el refinamiento no lo sustituye por una solución incompleta o peor bajo el mismo objetivo.
6. **Esfuerzo selectivo de rescate.** Los sondeos P2 utilizan una población completa y se refina la cantidad finalmente confirmada. Se mantienen las comprobaciones de prendas completas, P1 fija cuando corresponde, largo retenido y materiales compatibles.
7. **Menos trabajo repetido.** Se reutiliza la evaluación de secuencias geométricamente equivalentes sin mezclar giros ni posiciones fijas. En cada lienzo se reutiliza la unión de obstáculos del prefijo ya colocado y la región interior del lienzo. La unión previa y los obstáculos nuevos usan conjuntos de relleno separados para impedir cancelaciones por orientación de los polígonos.
8. **Planificación de workers por finalización.** El siguiente candidato se programa cuando termina el anterior, cediendo el control al hilo de interfaz. Se elimina la espera periódica de 100 ms entre oportunidades de trabajo. Cancelar invalida la programación pendiente y libera los workers.

Las estadísticas internas incluyen candidatos evaluados, evaluaciones únicas, generaciones completas, mejoras y presupuesto. No se añaden campos de consola a la interfaz de resultados.

## Verificaciones

- 233 pruebas automáticas: búsqueda, cachés, cancelación, dimensiones, materiales, inventario, reportes y reglas existentes.
- 103 verificaciones geométricas en navegador: completitud, giros, ausencia de solapes, huecos reales, dos telas, R15, MCM, rescate, devolución y vistas.
- 43 módulos propios del motor con sintaxis válida y hasta 500 líneas por archivo. Las bibliotecas externas modificadas se verifican aparte.
- Prueba nativa en Tauri con geometría del catálogo de SQLite: sondeo, refinamiento, reutilización de caché, cancelación durante el cálculo y una ejecución posterior correcta.
- La prueba nativa mantuvo 7 productos, 57 registros, 92.247582 m disponibles y 1 movimiento de inventario antes y después. No inició un trabajo de producción ni confirmó un corte.
- Se comprobó contra la copia previa de esta tarea que los módulos del acoplador R15 y del calculador de devolución no cambiaron.

Las pruebas con rectángulos repetidos incluyen posiciones fijas y ambos sentidos de los contornos para comprobar que reutilizar obstáculos no crea huecos falsos ni solapes. Las pruebas con prendas contrastan las cantidades físicas, ponderadas por capas, y el área de los SVG por un cálculo independiente, con diferencia inferior al 0.1 %.

## Comparación inicial con prendas reales

Se reprodujeron entradas exportadas de pedidos de 100 prendas de Athletic y Ropa de baño. Las comparaciones utilizan R15 desactivada, los mismos SVG, dimensiones, reglas, cantidades y semilla 71513. No son ejecuciones registradas en la base de producción.

- **Athletic:** mantuvo 8 prendas por capa estándar, con 12 capas y un residual de 4. El área útil cortada pasó de 47.2122 a 45.5967 m², aproximadamente 3.4 % menos. El rescate pasó de 24 a 48 prendas completas. El tiempo local pasó de 26.6 a 38.6 s.
- **Ropa de baño:** pasó de 13 prendas por capa en 7 capas y un residual de 9, a 14 prendas por capa en 7 capas y un residual de 2. El área útil cortada pasó de 28.7079 a 26.9986 m², aproximadamente 6.0 % menos. El rescate fue cero en ambas corridas. El tiempo local pasó de 24.6 a 28.4 s.

El área útil cortada no incluye los márgenes exteriores ni equivale por sí sola al metraje bruto del inventario. Las prendas P2 representan recuperación de retazos y se informan separadas de la reducción de tela necesaria.

Esta primera comparación demuestra mejoras en esas entradas, con más tiempo de búsqueda. No demuestra un óptimo global ni una reducción de tiempo general. Las primeras implementaciones de esta etapa tardaban más; separar sondeos y refinamiento y reutilizar obstáculos redujo trabajo sin suprimir las comprobaciones geométricas.

Se repitieron ambos pedidos con la semilla 88291:

- **Athletic:** pasó de 8 prendas por capa, 12 capas y residual de 4, a 9 prendas por capa, 11 capas y residual de 1. El área útil cortada bajó de 47.3060 a 40.8387 m², aproximadamente 13.7 %. El rescate pasó de 24 a 2 prendas completas; el tiempo, de 24.8 a 35.1 s.
- **Ropa de baño:** pasó de 13 prendas por capa y residual de 9 a 14 y residual de 2, manteniendo 7 capas estándar. El área útil cortada bajó de 28.9705 a 26.9986 m², aproximadamente 6.8 %. El rescate pasó de 9 a cero prendas completas; el tiempo, de 25.1 a 26.3 s.

En las cuatro comparaciones el área útil cortada disminuyó entre 3.4 % y 13.7 %. El rescate no mejoró en todas: al producir P1 con menos tela cortada y un residual menor también puede haber menos retazos disponibles para P2. Deben revisarse ambas cifras conjuntamente; se conserva la prioridad de completar P1. Dos semillas por producto son una comprobación inicial de variación, no un estudio estadístico ni una garantía para todos los pedidos.

## Alcance pendiente

Continúan pendientes los objetivos específicos de corte ordenado/simetría, la nueva selección de supermoldes y sus botones. También queda margen para ampliar la comparación global de planes de lote y ajustar el reparto de esfuerzo a partir de más mediciones. No se cambia silenciosamente una regla para presentar mayor aprovechamiento.

Los reportes históricos conservan sus planos y cifras. La nueva búsqueda se aplica al generar un plan nuevo.

## Reproducción técnica

- `npm test`
- `npm run check:engine`
- `node tests/browser-engine.cjs`, con el servidor local configurado en `DOLIOP_TEST_ORIGIN`.
- `node tests/solver-search-browser.cjs`, con entradas exportadas, identificadores y semillas configurados mediante las variables `DOLIOP_SOLVER_INPUT`, `DOLIOP_SOLVER_IDS` y `DOLIOP_SOLVER_SEEDS`.
- `node tests/desktop-general-search.cjs`, con Tauri abierto para inspección local.

La comparación anterior utiliza una copia de las fuentes previas a esta tarea para cargar el motor de referencia en un navegador aislado. Esa copia es un recurso temporal de QA; no se distribuye ni se usa como motor alternativo de la aplicación.
