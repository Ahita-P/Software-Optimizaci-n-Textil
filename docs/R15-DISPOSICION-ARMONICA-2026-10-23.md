# R15: disposición armónica y supermoldes

Actualización posterior: la revisión `armonica-2` corrige la unión por bordes largos, su alineación y la concentración de P1. La entrega vigente está documentada en [Bordes largos y prioridad de P1](R15-BORDES-LARGOS-Y-PRIORIDAD-P1-2026-10-23.md). Las cifras y la compilación siguientes corresponden a la primera implementación.

## Decisión implementada

Se sustituye el significado de R15, utilizando el mismo interruptor de Reglas. No se incorpora otra regla ni otro selector de modo.

- R15 desactivada mantiene la búsqueda general de aprovechamiento del motor.
- R15 activada organiza las piezas principales en filas de motivos repetibles y conserva agrupaciones de corte compartido válidas. El orden forma parte del acomodo físico, no de una transformación visual del SVG terminado.
- El rescate busca prendas completas en los huecos de cada plantilla, manteniendo las posiciones de P1. La opción de agrupar también el rescate continúa disponible.

«Armónico» significa orden práctico para marcar y cortar. No implica reflejar piezas, exigir simetría bilateral ni prometer un mínimo global de consumo.

## Cómo funciona

1. El detector existente identifica bordes rectos compatibles y valida los supermoldes: contacto real, giros permitidos, ausencia de solapamientos y envolventes que caben en el lienzo.
2. Se comparan parejas y agrupaciones en cascada. Las parejas neutras por área también se conservan cuando facilitan el corte. Un candidato de piezas libres más corto ya no sustituye silenciosamente a un candidato armónico con grupos válidos.
3. La búsqueda estructurada compara órdenes por geometría, dimensiones y cantidad de repeticiones. Conserva varias alternativas mediante una búsqueda en haz. La población y el esfuerzo configurados determinan cuántas alternativas se retienen durante las pruebas y el refinamiento.
4. Cada tipo se coloca con giros uniformes o motivos alternados de 180° cuando esos giros están autorizados. Las filas comparten una base; otros tipos compatibles pueden completar su ancho.
5. La distancia horizontal se calcula con las envolventes reales de los contornos. Se comprueban las alturas donde cambian sus pendientes, evitando construir repetidamente una unión NFP de gran tamaño. Se contrastan todas las piezas anteriores de la fila, no solo la vecina inmediata.
6. Las envolventes reservan la mitad de la separación a cada lado y una guarda de 0,15 mm para la aproximación de curvas y la limpieza geométrica. Los SVG de salida conservan sus contornos, dimensiones y giros originales.
7. En rollos, las filas avanzan desde el inicio y respetan la preferencia lateral. En lienzos fijos también se respeta el borde inferior; Izquierda y Derecha pueden organizar columnas mediante el intercambio de los ejes de cálculo, sin reflejar ni girar físicamente los moldes.
8. Se desempaquetan los supermoldes y se verifican de nuevo contornos, cantidades y área física. El mismo plano alimenta las tres vistas, los SVG y los PDF.

Si una cantidad de varias prendas no cabe manteniendo las agrupaciones, la búsqueda reduce la capacidad por capa. Para una sola prenda completa, una agrupación imposible puede liberarse como último recurso, conservando la disposición por filas. No se divide una prenda ni se acepta un resultado parcial.

Los huecos internos permanecen descontados del área y se conservan al fijar P1 para el rescate. Un molde que contenga varios sólidos separados se rechaza con un mensaje específico: no se descartan silenciosamente sus componentes. Los planos preacomodados importados conservan su distribución; únicamente un residual solicitado al motor utiliza las reglas de generación.

## Integración y conservación de datos

La solicitud y la copia de configuración del registro guardan `r15_version: "armonica-1"`. Historial distingue esta disposición del corte compartido de registros anteriores. No se migran ni recalculan reportes existentes.

La caché diferencia la disposición y el tipo de lienzo, además de sus dimensiones, contornos, cantidades y restricciones. Un resultado armónico no puede sustituir una ejecución libre por coincidencia de producto.

El rescate conserva el orden de P1 incluso con orientación Automática. Los indicadores de disposición sobreviven a la consolidación del resultado. Los controles dependientes de R15 se deshabilitan al apagarla, sin borrar sus valores, y se actualizan al recuperar la preparación guardada en SQLite.

Se mantienen márgenes interiores, redondeo/MCM, cantidades completas, capas, devolución transversal únicamente en una capa y descuento de inventario al confirmar el corte. El motor admite cancelación voluntaria y una ejecución posterior; no se añade un límite de tiempo.

## Comparación reproducible

Se reutilizaron dos pedidos exportados de SQLite, con sus contornos, materiales, dimensiones, giros y reglas, sin escribir registros ni descontar stock. Cada pedido tiene 100 prendas principales. Se empleó la misma semilla de prueba, 71513, y se verificaron los conteos físicos multiplicados por sus capas y el área SVG mediante una integración independiente.

- **Athletic:** la búsqueda libre probada cortó 45,596692 m² útiles; la armónica, 45,835852 m²: **0,52 % adicional**. Ambas produjeron 8 prendas por capa en 12 capas y un residual de 4 prendas. El rescate fue de 48 y 39 prendas, respectivamente. Los tiempos fueron 36,4 s y 22,5 s.
- **Ropa de baño:** la búsqueda libre probada cortó 26,998611 m² útiles; la armónica, 34,498094 m²: **27,78 % adicional**. La libre produjo 14 × 7 capas más 2 residuales; la armónica, 11 × 9 capas más 1 residual. El rescate fue de 0 y 29 prendas, respectivamente. Los tiempos fueron 26,3 s y 25,3 s.

Estos valores corresponden al área útil cortada ponderada por capas; no son los metros brutos descontados del rollo. Las prendas de rescate no convierten el consumo adicional de la disposición armónica en un ahorro de metraje. Son dos comparaciones concretas, no una garantía universal de calidad o velocidad. La alternativa libre es una referencia heurística, no el óptimo matemático demostrado.

La comparación de ambos modos se realizó en las pruebas. La aplicación no ejecuta silenciosamente un segundo pedido completo para atribuir un porcentaje de ahorro frente a un plan que no haya calculado.

## Compilación entregada

Ejecutable Tauri actualizado: `src-tauri/target/release/app.exe`, versión 0.3.23, compilado el 23 de octubre de 2026 a las 09:53:35 (hora local). SHA-256: `7486A55B75B0E764385D892B3CB1F38D4217FBA9936A642F7D7AFBA06D98654E`.

La revisión final comprobó en ese ejecutable los módulos incorporados, los dos modos, la conexión a la base central, la cancelación y las ocho vistas de la tarjeta de Reglas. Se conserva el historial existente; la nueva disposición se aplica a las ejecuciones nuevas.

## Verificación

- 242 pruebas automáticas: reglas, cachés, geometría, cantidades, persistencia y reportes.
- 103 verificaciones de regresión en navegador con el motor real, sin errores de página.
- 29 verificaciones adicionales de R15: motivos alternados, giros bloqueados, nueve combinaciones de tipo/borde, separación física independiente, huecos internos, rescate conservando huecos, cancelación y siguiente ejecución, capas y residual, meta global P2 y fijación de P1 en Automático.
- Auditoría independiente de las áreas de los cuatro planos comparados y sus cantidades ponderadas; diferencia respecto de los contornos SVG inferior al 0,1 %.
- 45 módulos propios del motor con sintaxis válida y hasta 500 líneas por archivo.
- Verificación nativa en Tauri con geometría del catálogo central: ambos modos completos, corte compartido válido, cancelación y siguiente ejecución. Antes y después: 7 productos, 59 reportes, 92,247582 m de stock y un movimiento de rollo; no se modificaron esos datos.
- Ocho vistas nativas de Reglas, con cuatro temas y dos anchos de ventana, sin desbordamientos. El interruptor habilita y deshabilita sus ajustes dependientes y el ejemplo gráfico refleja el orden del plano completo.

Evidencias locales de QA, excluidas del producto: `output/verification/r15-harmony/optimized`, `final`, `geometry` y `native`. La imagen `comparison.png` permite contrastar visualmente los planos estándar de ambas configuraciones. La comprobación nativa verifica los archivos realmente incorporados en Tauri y la conservación del catálogo, historial, stock y movimientos.

## Archivos principales

- `src/motor/filasArmonicas.js`: búsqueda de filas y motivos repetibles.
- `src/engines/svgnest/harmonic.js`: geometría, separación y materialización física del SVG.
- `src/core/ancla/candidatosAcomodo.js`: conservación de agrupaciones y selección armónica.
- `src/core/ancla/orquestadorRelleno.js`, `anclaFija.js` y `salidaGrupo.js`: P1 fijo, huecos y consolidación.
- `src/core/alineador/acopladorSuperMoldes.js`: alternativa por parejas, reutilizando las validaciones existentes.
- Interfaz de Reglas, configuración de ejecución, recuperación de la preparación y descripción versionada en Historial.
