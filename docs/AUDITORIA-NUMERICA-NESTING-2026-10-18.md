# Auditoría de áreas, porcentajes y consumo de nesting

Fecha: 18 de octubre de 2026. Fuente: lectura de la base central utilizada por la aplicación de escritorio y sus SVG guardados. Los ensayos se ejecutaron en un navegador aislado, sin guardar ejecuciones, confirmar cortes ni modificar inventario.

## Conclusión

El desperdicio superior al 30% existe en los acomodos revisados. No se encontró un error de cálculo que explique ese volumen: la integración independiente de las curvas coincide con los porcentajes guardados. Sí se encontró una pérdida de capacidad al imponer el agrupamiento R15 en el caso probado, además de diferencias de significado entre área útil, márgenes y metraje histórico.

El porcentaje correcto de una solución no demuestra que esa solución sea la mejor posible.

## Qué se comprobó

- Se inspeccionaron las 42 ejecuciones completadas existentes al iniciar la auditoría.
- Se midieron los 62 SVG presentes en 37 ejecuciones. En 35 ejecuciones, correspondientes a 59 planos, había dimensiones y capas suficientes para contrastar el porcentaje del pedido completo.
- La diferencia máxima entre el porcentaje guardado y la integración de las curvas originales fue **0.030594 sobre la escala porcentual de 0 a 100**. La aproximación poligonal utilizada por el motor explica estas pequeñas diferencias.
- En los 15 planos de las ocho ejecuciones más recientes se contrastó también la superficie cubierta por la imagen rasterizada. La diferencia máxima frente al área guardada fue 0.027512 sobre la misma escala.
- Se verificaron **180 cantidades de moldes**, ponderadas por capas, sin diferencias respecto a las prendas completas declaradas.
- Se verificaron **57 áreas de productos**, obtenidas sumando las áreas de sus moldes y multiplicando por las unidades. Coincidieron con las piezas de los planos, con diferencias inferiores a 0.000001 m².
- Se verificaron **630 valores** de balance, peso, valoración y metraje, respetando la precisión con que fueron guardados.
- Los registros #4 y #16 no conservan todos los datos necesarios para verificar el balance neto y sus capas. Los registros #5–#9 no conservan plantillas. No se dieron por verificados ni se reconstruyeron datos por suposición.

La medición de auditoría utiliza el teorema de Green sobre líneas, curvas Bézier y arcos del SVG original, incluyendo el determinante de sus transformaciones. No reutiliza los polígonos ni las áreas del motor. La rasterización contrasta además el área realmente dibujada y recortada al lienzo.

## Qué representa cada número

Para una plantilla:

`área útil cortada = ancho útil × largo útil de corte`

`área en piezas = área P1 + área P2`

`merma del corte = área útil cortada − área en piezas`

`aprovechamiento = área en piezas / área útil cortada × 100`

Para todo el pedido se multiplican primero las áreas de cada plantilla por sus capas y después se calcula la división. No se promedian los porcentajes de las plantillas.

La franja que regresa al rollo queda fuera del área útil cortada y de su merma. Los márgenes exteriores a esa área útil se consideran en el metraje bruto, pero no forman parte del denominador del aprovechamiento neto. El fondo del visor que queda fuera del rectángulo de tela tampoco se contabiliza.

El peso se calcula como `m² × densidad en kg/m²`. La valoración utiliza `m² × precio por m²` registrado. No se realiza una conversión de moneda a partir del antiguo nombre interno de los campos de costo.

Hacer 100 prendas no disminuye por sí mismo el porcentaje de desperdicio: repetir nueve veces un acomodo poco denso repite también nueve veces sus huecos.

## Ejemplo real: ejecución #62

Pedido: 100 prendas ROPA DE BAÑO, talla T-4, con GORROS T-L como rescate.

- Estándar: **11 prendas P1 × 9 capas = 99 prendas**, más 3 gorros por capa.
- Residual: **1 prenda P1 × 1 capa**, más 5 gorros.
- Total: **100 prendas P1 y 32 gorros completos**.
- Área útil cortada: **35.026350 m²**.
- Área P1 medida sobre las curvas originales: **17.622171 m²**, aproximadamente.
- Área P2 medida: **4.499664 m²**, aproximadamente.
- Área en piezas medida: **22.121835 m²**, aproximadamente.
- Merma útil medida: **12.904515 m²**, equivalente a **36.8423%**.
- Aprovechamiento guardado: **63.1675%**; aprovechamiento medido: **63.1577%**.
- Franja útil conservada en el rollo: **2.473650 m²**, excluida de esos 12.904515 m².
- Área del corte configurado con sus márgenes: **36.576386 m²**. Si el denominador incluye esos márgenes, la fracción que no se convierte en piezas es aproximadamente **39.52%**. Es una magnitud distinta del aprovechamiento neto.

Los valores impresos tienen redondeos de presentación. La auditoría conserva más decimales en su salida de verificación.

La regla actual solo permite devolver la franja en un plano de una capa. Por eso, el estándar de nueve capas conserva su largo completo como área cortada, aunque quede una banda horizontal libre al final. Esta decisión incrementa la merma respecto de las ejecuciones antiguas que permitían devolver franjas en planos repetidos.

La superficie libre tampoco equivale a una superficie aprovechable por cualquier prenda: los cuatro paneles de cada gorro deben caber respetando sus giros, hilo y separación. La suma de huecos pequeños no garantiza que entre otro gorro completo.

## Ensayo controlado con los mismos moldes y 100 prendas

Se reconstruyó el pedido #62 con sus contornos, medidas, hilo, márgenes, separaciones, orientaciones y cantidad. Se usaron tres iteraciones como en el registro original. Solo se cambió R15 entre los dos ensayos.

**Con R15, mismas reglas:**

- Estándar de 11 prendas, repetido en 9 capas, y residual de 1 prenda.
- 100 prendas principales y 32 gorros completos.
- 35.026350 m² útiles cortados.
- 63.1675% de aprovechamiento y 36.8325% de merma calculados por el motor.
- Tiempo observado: 37.95 segundos.

**Sin R15:**

- Estándar de 13 prendas, repetido en 7 capas, y residual de 9 prendas.
- 100 prendas principales y 8 gorros completos.
- 28.830533 m² útiles cortados.
- 65.0416% de aprovechamiento y 34.9584% de merma calculados por el motor.
- Tiempo observado: 28.23 segundos.

La segunda solución consume **6.195818 m² útiles menos: una reducción de 17.689% para completar las mismas 100 prendas principales**. También produce 24 gorros menos. Por tanto, no se presenta como si ambas soluciones entregaran la misma producción adicional.

R15 reduce recorrido de corte compartiendo bordes, pero sus grupos rígidos pueden encajar peor que las piezas libres. El motor debe comparar el beneficio en recorrido con el consumo de tela. Estos dos ensayos no demuestran un óptimo global ni que R15 siempre sea peor; muestran una diferencia real para este pedido. Los tiempos corresponden a este equipo y a estas corridas, no a una garantía de rendimiento.

## Datos históricos y límites de interpretación

Varios reportes anteriores guardaron `longitud_consumida_m` como longitud útil, sin márgenes. Por ejemplo, el #61 conserva 22.35 m en ese campo, mientras que sus planos con márgenes requieren 22.747439 m. El modelo actual de presentación obtiene el metraje bruto de las dimensiones y capas de los planos, y el cálculo actual incorpora `longitud_fisica_mm`; en #62, ambos concuerdan en 23.7509 m.

Estos datos históricos se conservaron. La auditoría los identifica como una diferencia de significado, no como si fueran descuentos reales de inventario ni una regla vigente del motor.

La merma del cálculo significa material del corte que no se asignó a P1 o P2. No demuestra que cada retazo sea físicamente irrecuperable para cualquier otro producto. Tampoco el porcentaje incluye el material que sigue intacto en el rollo.

## Siguiente mejora recomendada

Antes de modificar reglas, conviene definir el criterio de elección de una solución: completar P1, minimizar su consumo bruto de tela, aprovechar los huecos con prendas P2 completas y valorar por separado el ahorro de recorrido R15. Comparar candidatos con y sin acoplamiento permitiría evitar que una agrupación rígida aumente innecesariamente la tela requerida.

También conviene hacer más explícito en la interfaz el denominador de cada porcentaje: área útil del corte, lienzo completo configurado o tela con márgenes. Son tres comparaciones diferentes.

## Cómo repetir las verificaciones

- `npm test`: incluye pruebas analíticas del medidor independiente con rectángulos, curvas, arcos, coordenadas relativas y cambios de sentido.
- `npm run test:audit:numbers`: lee una exportación de auditoría de la base central y verifica porcentajes, cantidades, áreas, kg, valoración y metraje. El archivo se proporciona con `DOLIOP_AUDIT_INPUT`; por defecto utiliza la salida local de esta auditoría.
- `npm run test:audit:density`: reproduce el pedido seleccionado con y sin R15 sobre una página local de pruebas. `DOLIOP_AUDIT_EXECUTION` permite elegir otra ejecución del archivo de entrada.

Las salidas detalladas de verificación permanecen fuera de los recursos de producción. No se añadieron prendas, resultados ni valores de demostración al software.
