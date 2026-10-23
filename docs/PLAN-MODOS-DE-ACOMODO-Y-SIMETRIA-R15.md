# Plan original: corte ordenado y máximo aprovechamiento

**Resolución posterior, 23 de octubre de 2026:** el usuario decidió reemplazar R15 por «Disposición armónica», usando su interruptor existente. No se añaden otra regla ni botones de modos. La implementación y sus pruebas están en [R15: disposición armónica y supermoldes](R15-DISPOSICION-ARMONICA-2026-10-23.md). El resto de este documento conserva el diagnóstico y la propuesta histórica; las referencias a modos pendientes o controles adicionales describen esa etapa anterior.

Estado: los modos Simétrico y Optimización total siguen pendientes. El usuario autorizó después comenzar la mejora general, sin cambiar reglas ni añadir botones. La primera etapa implementada y sus verificaciones se describen en [Mejora general de la búsqueda](MEJORA-GENERAL-BUSQUEDA-2026-10-23.md). Este plan conserva el diagnóstico previo como referencia de las decisiones.

## Qué se busca resolver

El usuario necesita elegir entre dos objetivos válidos. En algunos pedidos conviene mantener mangas y otros pares juntos para cortar con menos recorridos y reconocer las prendas con facilidad. En otros pedidos interesa reducir el consumo y la merma, aunque el plano quede menos ordenado.

No basta con activar R15 para exigir el primer comportamiento. El flujo actual compara candidatos con agrupaciones y candidatos libres; un candidato libre puede resultar elegido por su aprovechamiento aunque separe un par que el operario preferiría cortar junto. Tampoco basta con que dos piezas parezcan encajar en la vista previa: el borde compartido debe comprobarse con sus contornos reales y sus rotaciones permitidas.

La propuesta consiste en dos configuraciones predefinidas sobre las mismas reglas y validaciones. No son dos motores nuevos. El usuario podrá revisar sus ajustes antes de ejecutar.

### Qué significa «simétrico» en este proyecto

La primera captura expresa la preferencia del usuario: moldes relacionados juntos, repetición reconocible de parejas, filas o bandas coherentes y un recorrido de corte fácil de interpretar. No se exige que las mitades del lienzo sean un reflejo exacto.

La segunda captura muestra que un plano puede parecer más irregular aunque los contornos quepan. Separar mangas, alternar grupos sin un patrón y dejar huecos dispersos afecta la legibilidad y el trabajo del cortador. Una envolvente compacta, por sí sola, no mide ese orden.

Las capturas son referencias de presentación y fabricación; no bastan para calcular cuánto material ahorra cada versión. La comparación numérica requiere la misma entrada, cantidades, dimensiones útiles, separaciones, giros, capas, reglas y geometría. Una merma correctamente medida tampoco demuestra que el acomodo sea el mejor que se puede obtener.

## Diagnóstico de referencia previo a la mejora general

Este diagnóstico corresponde al código anterior a la mejora general autorizada después. Distingue los problemas que motivaron el plan de las hipótesis que requieren medición; no describe como vigentes las limitaciones ya corregidas en la primera etapa.

### 1. Sí existe búsqueda, pero la colocación de cada candidato es secuencial

En `SVGnest-master/svgnest.js`, la población inicial parte de un orden por área decreciente. La búsqueda genética varía el orden de inserción y los giros. En `SVGnest-master/util/placementworker.js`, cada candidato coloca las piezas una por una en posiciones válidas obtenidas mediante NFP.

Por tanto, no se limita literalmente a colocar las piezas en el orden en que llegan de la base de datos. Sin embargo, cada pieza colocada condiciona a las siguientes dentro de ese candidato. Si se exploran pocas secuencias, el resultado puede parecer un acomodo inicial apenas corregido. La población inicial se obtiene mediante mutaciones de la misma secuencia; no parte de varias familias de ordenamiento deliberadamente diferentes.

### 2. Los intentos actuales pueden terminar antes de evaluar una población completa

El flujo de interfaz configura habitualmente una población de 10 individuos. En `src/engines/svgnest/adapter.js`, el valor `iteracionesMax` controla los intentos consecutivos sin mejora y un tope de evaluaciones, no generaciones genéticas completas.

Con el valor 3, un primer candidato aceptado seguido de tres evaluaciones sin mejora puede finalizar tras cuatro evaluaciones. Eso es anterior a completar la población habitual de 10. El tope adicional es `max(4, iteracionesMax × 4)`: con 3 serían 12 evaluaciones como máximo, aunque hubiera mejoras intermedias.

Este comportamiento existe también con R15 desactivada. Es una causa comprobable de exploración limitada; todavía no cuantifica por sí sola cuánta tela se podría recuperar. La etiqueta de iteraciones también debe corresponder a lo que realmente se evalúa.

### 3. Los criterios de búsqueda no son completamente coherentes entre etapas

En `src/motor/orientacion.js`, Automático selecciona el objetivo heredado `legacy`. Durante la colocación, este usa una combinación de ancho y alto de la envolvente; la evaluación genética heredada favorece el ancho y el número de lienzos. El adaptador compara sus resultados por largo ocupado, y el selector R15 también antepone el largo en rollos.

Con una orientación explícita se utiliza otra política, que prioriza el largo en rollos. Por ello, cambiar el borde preferido puede cambiar el objetivo de optimización y no solo la preferencia visual. Además, SVGnest comunica el plano cuando mejora su evaluación interna: una comparación posterior no puede recuperar candidatos que no llegaron a exponerse con su geometría.

Se debe unificar la noción de «mejor» desde la elección de posiciones hasta la selección del lote. Favorecer una caja envolvente no equivale a minimizar la merma del pedido completo.

### 4. La capacidad P1 todavía puede quedar subestimada por fallos heurísticos

En `src/core/ancla/buscadorCapacidad.js`, un intento fallido reduce el rango de búsqueda. Si el solver no encontró un acomodo para cierta cantidad, eso no demuestra que no exista. El límite de pruebas también puede cerrar la búsqueda antes de explorar capacidades próximas.

El rescate ya dispone de reintentos y exploración más allá de un fallo en `busquedaConfirmada.js`. No se debe copiar esa lógica sin evaluar su coste, pero sí aplicar a P1 la misma distinción entre «capacidad confirmada» e «imposibilidad demostrada».

### 5. Confirmar que cabe no implica refinar el plano final

Con R15 desactivada, la finalización de la búsqueda de capacidad conserva el último layout confirmado; no realiza la comparación de agrupaciones prevista para R15. Incluso con R15 activa, esa comparación prueba variantes de agrupación, no una mejora general de todos los órdenes posibles.

Además, `src/motor/nestearUnaVez.js` devuelve directamente un layout completo de caché si la entrada y la configuración coinciden. Eso es correcto para reutilizar resultados, pero solicitar de nuevo lo mismo no constituye una nueva optimización. Un refinamiento futuro tendrá que distinguir reutilización, continuación de búsqueda y reinicio con otra semilla.

### 6. Actualmente no se mide el orden visual solicitado

El selector compara envolventes, orientación y longitud de corte compartido. No tiene una medida específica de regularidad de filas, repetición de parejas, dispersión de familias de moldes o continuidad del recorrido del cortador.

R15 genera contactos candidatos ordenados por longitud compartida y construye grupos mediante decisiones locales. Sus comprobaciones geométricas protegen las uniones, pero no equivalen a elegir globalmente la mejor combinación de parejas para todo el plano. La lógica actual puede preferir piezas libres por una mejora de largo aunque el operario prefiera conservar un par.

### 7. Alternar el perfil de motor no sustituye esta revisión

El identificador de compatibilidad `deepnest` ejecuta actualmente un perfil de SVGnest con huecos, mediante `src/engines/deepnest/adapter.js`; no ejecuta el Deepnest nativo original. Ambos perfiles comparten el núcleo de búsqueda. Cambiar entre ellos no elimina los problemas comunes de presupuesto, evaluación y selección señalados aquí.

### Prioridad que resulta del diagnóstico

Primero se debe mejorar y medir la búsqueda común, **con R15 desactivada**. Después se añaden la elección de parejas y el criterio de corte ordenado. Dos botones sobre la búsqueda actual no serían una solución suficiente.

## Configuración simétrica / corte ordenado

Objetivo: conservar los mejores pares y supermoldes, facilitar el recorrido de corte y ordenar el plano visualmente. Después se optimizará el consumo dentro de esas preferencias. Se puede presentar al usuario como «Simétrico · corte ordenado», explicando el sentido práctico del término.

Orden propuesto de selección:

1. Cumplir cantidades, prendas completas, compatibilidad de materiales y restricciones físicas.
2. Conservar los pares preferidos que tengan un borde compartido válido.
3. Reducir recorridos independientes mediante uniones comprobadas y agrupaciones pequeñas.
4. Buscar filas, parejas y orientación visual coherente, sin añadir material ni cambiar moldes.
5. Reducir consumo y merma entre los candidatos que mantengan esas prioridades.

La simetría será una preferencia medible, no una promesa de simetría perfecta. Piezas asimétricas, cantidades impares, pedidos residuales y restricciones del dibujo pueden impedirla. El sistema debe explicar las excepciones, sin omitir piezas ni sobreproducir silenciosamente.

**No se reflejarán moldes para fabricar simetría.** Una reflexión cambia la pieza física y requiere una autorización independiente; las rotaciones permitidas tampoco deben ampliarse por elegir este modo.

Como propuesta inicial, un par preferido será una preferencia fuerte con alternativa si impide completar el pedido. Bloquear un par de forma obligatoria sería una opción distinta, explícita y posterior; no debe introducirse como una restricción oculta.

El orden tendrá criterios observables: parejas útiles conservadas, filas o bandas repetibles, menor dispersión de piezas equivalentes, alineaciones compatibles y continuidad de corte. No se premiará dejar huecos grandes solo para obtener una cuadrícula bonita. Tampoco se agruparán curvas como si fueran un corte recto compartido.

Se comparará este resultado con una alternativa orientada al ahorro para mostrar el coste de la preferencia, si lo hay. Falta medir cuánto puede costar conservar el orden antes de recomendar un límite de consumo adicional: no se fijará un porcentaje arbitrario ni se aceptará un deterioro ilimitado de tela de manera silenciosa.

## Optimización total / máximo aprovechamiento

Objetivo: reducir la tela realmente necesaria y la merma que queda dentro de lo que se corta.

Orden propuesto de selección:

1. Cumplir las mismas restricciones físicas y de producción.
2. Reducir el consumo total previsto, ponderando cada plantilla por sus capas y respetando los márgenes.
3. Reducir la merma dentro del área cortada y aprovechar los retazos con prendas P2 completas.
4. Entre soluciones equivalentes, preferir bordes compartidos, menos grupos y un plano más ordenado.

R15 seguirá disponible: se conservarán los supermoldes que ayuden al objetivo y se podrán desagrupar los que lo perjudiquen. No se debe desactivar la regla entera porque un grupo particular falle.

No se perseguirá solo un porcentaje visualmente alto. Un aumento de aprovechamiento causado por recortar el denominador no prueba, por sí mismo, un ahorro de tela. Se compararán metros consumidos, área de merma, unidades completas, capas y rescate obtenido. Los tiempos de proceso también se medirán.

«Puro» significa que manda la eficiencia del acomodo, sin obligar a mantener filas ni parejas por estética. No significa insertar cada molde una sola vez y aceptar lo que resulte. El nombre «Optimización total» tampoco debe presentarse como garantía de un óptimo matemático global.

## Mejora común de la búsqueda, antes de los modos

### A. Medir el trabajo real del solver

Registrar internamente individuos evaluados, generaciones completas, candidatos válidos, mejoras, fallos, capacidades confirmadas, aciertos de caché y tiempo por etapa. Esto permitirá distinguir una búsqueda agotada de una búsqueda que apenas empezó.

Exportar una entrada de prueba reproducible con los SVG físicos, cantidades, reglas y una semilla controlable. Mantener el mejor candidato actual como referencia. No alterar reportes antiguos para construir esta referencia ni llenar el historial de pruebas.

### B. Hacer coherente la evaluación

Separar tres conceptos: restricciones obligatorias, objetivo de ahorro u orden y borde preferido. El borde no debe cambiar silenciosamente entre un objetivo heredado y otro de consumo.

Aplicar criterios compatibles al posicionamiento, la evaluación genética, los adaptadores y el selector del lote. Una preferencia de orientación nunca puede hacer que se acepten menos piezas, giros inválidos o solapes.

Para comparar lotes, calcular el consumo físico de cada plantilla multiplicado por sus capas. Restar únicamente la franja que realmente se devuelve según la regla vigente. Comparar la merma dentro del área cortada y separar el rescate P2 del material devuelto. No usar la envolvente ocupada como si todas las plantillas repetidas pudieran recortarse a ese alto.

### C. Dar oportunidad real a distintas distribuciones

Sembrar familias de candidatos: área, dimensión dominante, dificultad de inserción, complementariedad de contornos y grupos compatibles. Las cajas y áreas sirven para proponer órdenes; la aceptación siempre utiliza la geometría real.

Evaluar una población inicial completa antes de declarar estancamiento. Medir el estancamiento sobre generaciones completas o sobre un presupuesto inequívoco de candidatos, con una etiqueta comprensible. Distribuir el esfuerzo según piezas, giros y dificultad comprobada, en lugar de multiplicar indiscriminadamente los intentos de todas las capacidades.

No incorporar un límite obligatorio de tiempo de reloj. La búsqueda puede finalizar por su presupuesto de exploración o por estancamiento, entregando el mejor plano válido encontrado. El usuario conserva la cancelación y el progreso entre módulos. Cambiar la semántica del ajuste actual requiere una migración explícita, sin reinterpretar resultados históricos.

### D. Mejorar un candidato ya válido

Después de encontrar una solución completa, reservar una etapa de mejora para los pocos candidatos finalistas, incluida R15 desactivada. Evaluar movimientos de compactación, retirada y reinserción de piezas o grupos, e intercambios de orden y giros legales. Aceptar únicamente mejoras verificadas bajo el objetivo elegido.

Primero se refina P1. Después se fija su disposición y se busca P2 completa en los retazos de todos los planos compatibles. Las tres vistas usan el mismo P1 final. El rescate no se usa para disimular que la búsqueda principal quedó sin refinar.

No aumentar el lienzo, escalar SVG ni reducir separaciones para producir una mejora aparente. Tampoco cambiar el acomodo solo mediante transformaciones visuales del visor.

### E. Revisar capacidad, capas, MCM y residual conjuntamente

Reintentar de forma selectiva los fallos cercanos a la mejor capacidad conocida y conservar la evidencia de cada éxito. No marcar una cantidad como imposible por un intento fallido.

Comparar los pocos planes finalistas por el pedido completo: capacidad, capas estándar, residual, redondeo autorizado, telas sincronizadas y consumo. Una mejora local de caja o un candidato de mayor capacidad no debe sustituir a una mejor solución de lote sin calcular ese balance.

Un residual obtenido conservando un subconjunto del estándar sigue siendo un respaldo válido si falla su búsqueda específica, pero deberá identificarse como respaldo y podrá refinarse. No presentarlo como prueba de que el residual quedó optimizado.

### F. Reutilizar geometría sin congelar la calidad

Mantener las cachés de contornos, giros y NFP compatibles. Diferenciar en la caché de soluciones el modo, la versión del objetivo, las restricciones, la semilla y el esfuerzo efectivamente explorado. Conservar el mejor candidato al ampliar el esfuerzo.

Evitar reconstruir NFP que no cambiaron. Una entrada completa de caché permite reutilizar un plano; no debe impedir solicitar una mejora explícita. Acotar memoria y liberar workers al terminar o cancelar.

## Selección de supermoldes para el modo ordenado

La siguiente revisión de R15 debe comparar combinaciones de parejas compatibles, no solo tomar primero el contacto más largo. El coste de un grupo incluye su envolvente, los giros que conserva, la facilidad de repetirlo en filas, el borde realmente compartido y el espacio que impide aprovechar alrededor.

Construir un conjunto acotado de emparejamientos alternativos. Cada instancia física participa en un solo grupo a la vez. Probar pares antes de ampliar cascadas y conservar alternativas sin ciertos grupos cuando una unión rigidiza demasiado el plano. No hacer una búsqueda combinatoria exhaustiva de todas las parejas posibles.

En Corte ordenado, las mangas u otros pares útiles se conservarán cuando su geometría y reglas lo permitan. En Máximo aprovechamiento, esas mismas uniones compiten con la alternativa libre por el consumo real. Los dos modos reutilizan el mismo detector y las mismas validaciones; cambia la prioridad de selección.

## Cómo reconocer los pares adecuados

- Usar geometría, compatibilidad del borde, rotaciones legales y compactación del grupo.
- Evitar condiciones por nombres como «MANGA», identificadores de un producto o medidas de un caso concreto.
- Permitir, en una etapa posterior, marcar pares preferidos desde Moldes cuando la intención de fabricación no pueda inferirse de la geometría.
- Guardar esas preferencias por producto, talla y moldes en SQLite; conservar una copia en el registro de la ejecución.
- Validar que el tramo compartido sea real, que no haya superposición y que el grupo no encierre un espacio excesivo.
- Contar corte compartido únicamente en grupos finalmente colocados. Restaurar los contornos y cantidades originales al presentar y exportar el resultado.

## Reglas que ambos modos deben conservar

- Dimensiones reales: los márgenes se restan del tamaño total definido para obtener el área útil.
- Rotaciones y sentido del hilo definidos por el usuario, junto con las restricciones aplicables al estampado.
- Piezas dentro del área útil, sin solapes y con la separación correspondiente; una unión R15 válida se valida como corte compartido, no como un solape tolerado.
- Cantidades exactas cuando no hay redondeo; sobreproducción explícita cuando se autoriza redondeo/MCM.
- Plantillas estándar con su número de capas, y plantillas residuales cuando correspondan. No mostrar copias idénticas como planos distintos.
- La franja que regresa al rollo solo se aplica a una plantilla de una capa, según la regla vigente. Las plantillas repetidas conservan su largo de corte.
- Primero asegurar P1; luego rescatar prendas P2 completas en todos los planos de materiales compatibles. El rescate no debe alargar el corte fijado por P1.
- Mantener el mismo acomodo P1 en las vistas Principal, Espacio libre y Plan final.
- El inventario se descuenta al confirmar el corte, no al comparar candidatos ni al generar un resultado.
- Los planos preacomodados importados para evaluación no se reorganizan por seleccionar una configuración del motor.

## Implementación por etapas, después de revisar este plan

1. **Instrumentar y reproducir la situación actual.** Crear la referencia con R15 desactivada y activada, varias semillas y entradas iguales. Registrar las métricas anteriores. Separar el efecto de la búsqueda del efecto de las agrupaciones.
2. **Corregir la búsqueda común.** Unificar evaluación, presupuesto y semántica de iteraciones. Introducir diversidad inicial, reintentos selectivos y refinamiento del finalista. Verificar mejoras sin R15 antes de continuar.
3. **Evaluar parejas y orden.** Comparar emparejamientos, grupos pequeños y alternativas libres. Añadir las medidas de continuidad y regularidad; evitar pesos arbitrarios mezclando milímetros, porcentajes y cantidades. Conservar una solución válida si una estrategia no mejora.
4. **Comparar planes de producción completos.** Comprobar capas, residual, MCM, devolución y P2 en todas las telas. Aceptar la alternativa por su resultado total y el modo elegido.
5. **Integrar y persistir los ajustes.** Añadir los dos botones con el mismo sistema visual de Reglas, objetivo y ayuda breve. Elegir un modo no inicia el cálculo ni altera resultados guardados. Los ajustes manuales posteriores se identificarán como personalizados. Guardar en SQLite modo, versión y preferencias; el historial y el PDF usan la copia de la ejecución.
6. **Validar y entregar en Tauri.** Revisar el catálogo real, la interfaz, la geometría y las métricas. Mostrar consumo, merma y corte compartido, con las excepciones relevantes. Preparar la compilación solo después de autorizar e implementar este plan.

## Pruebas y criterios de aceptación

- Con R15 desactivada, comprobar que la búsqueda evalúa la población inicial completa antes de finalizar por estancamiento y que el ajuste de esfuerzo corresponde a su significado documentado.
- Incluir un caso en que el primer candidato es válido pero otro orden consume menos; la mejora no puede quedar bloqueada por aceptar el primero ni por reutilizar su caché.
- Incluir candidatos que mejoran el objetivo físico pero no la antigua evaluación interna. El adaptador y el selector deben poder recibirlos y compararlos; no basta con cambiar el desempate final.
- Comprobar que un fallo de capacidad seguido de un éxito con otra semilla no deja esa cantidad permanentemente excluida. Registrar capacidad confirmada sin afirmar optimalidad.
- En Automático y en orientaciones explícitas, verificar coherencia del objetivo de consumo y de las prioridades del modo. Conservar la preferencia del borde sin cambiar silenciosamente la definición de ahorro.
- Dos mangas compatibles deben mantenerse juntas en Corte ordenado si la unión es legal y permite completar la producción.
- Si un par no puede unirse por sus contornos, hilo o giros permitidos, no se fuerza ni se refleja: la excepción queda explicada.
- Probar cantidades pares e impares, una prenda, pedido grande con capas y residual, dos telas, todo P1 en Tela 2 y P2 repartido en varios planos.
- Probar R15 desactivada, pares, cascada y grupos que perjudican el acomodo. R15 desactivada debe seguir desactivada; el modo no puede ignorar ese ajuste.
- Verificar conservación de áreas, unidades completas, márgenes, largo de corte y franja devuelta. Contrastar los números con los contornos mostrados.
- Comparar ambos modos sobre la misma entrada: consumo ponderado por capas, merma cortada, producción P1/P2, longitud de borde compartido y duración.
- En Máximo aprovechamiento, conservar como candidato la solución vigente para evitar escoger una solución peor bajo la misma entrada y presupuesto de búsqueda. No prometer el óptimo matemático global ni desperdicio cero.
- En Corte ordenado, presentar el coste adicional de tela si existe frente a una alternativa más eficiente; no presentarlo como ahorro.
- No añadir una detención automática por tiempo de ejecución. Reutilizar cálculos y reducir candidatos redundantes; conservar cancelación voluntaria y progreso entre módulos.
- Mantener módulos propios acotados, funciones con responsabilidades concretas y pruebas de comportamiento. Evitar archivos nuevos de más de 500 líneas y datos de negocio incrustados en el código.

### Comparación reproducible de calidad y tiempo

Usar varios productos reales y casos geométricos controlados: pares complementarios, piezas cóncavas, contornos similares, mezcla de tamaños, giros limitados, pedidos pequeños y pedidos con estándar y residual. Mantener las mismas reglas y el mismo perfil de solver para comparar cada entrada.

Contrastar la versión actual sin R15, la actual con R15 y las propuestas de búsqueda mejorada, corte ordenado y máximo aprovechamiento. Repetir con varias semillas, documentando mediana y dispersión del consumo y del tiempo, además del mejor y peor resultado. Una sola corrida favorable no es evidencia suficiente.

Medir metros brutos a preparar, área útil realmente cortada, merma, devolución, prendas P1/P2 completas, capas, longitud compartida y orden del plano. Incluir kg y coste únicamente cuando existan gramaje y precio válidos del material. La tela convertida en P2 debe distinguirse de una reducción efectiva del metraje necesario; no atribuirle un ahorro monetario ficticio.

Contrastar las áreas con los SVG físicos y utilizar cotas optimistas por área y dimensiones como referencia, sin afirmar que sean alcanzables ni que toda la diferencia sea merma inevitable. El ahorro frente a un acomodo de referencia se calcula sobre entradas iguales, no frente a un porcentaje supuesto.

La búsqueda de mayor calidad puede requerir más tiempo. Evaluar una población completa cuesta más que detenerse tras pocos candidatos. Las cachés y la asignación selectiva de esfuerzo deben compensar trabajo redundante; las mediciones decidirán el presupuesto recomendado. No prometer simultáneamente menor duración y menor merma sin comprobarlo.

Revisar ambos modos también con el usuario que corta: las métricas de regularidad ayudan, pero su utilidad práctica debe corresponder al orden que muestran las capturas. La validación visual no sustituye la validación física.

## Alcance de esta revisión y antecedente entregado

La revisión inicial amplió únicamente la planificación. Después se autorizó e implementó la primera mejora general del motor, documentada por separado. Los modos y la nueva lógica de selección de supermoldes siguen sin implementarse. Los resultados medidos de la primera etapa no se presentan como prueba de optimalidad ni como validación de esos modos pendientes.

En la entrega anterior se corrigieron la interfaz de Telas, la activación de lienzos según moldes asignados, la acción de generar el plan y la recuperación del estado entre sesiones. En ella no se cambiaron el acoplador R15 ni los objetivos de búsqueda.

Esas correcciones de interfaz se compilaron en Tauri 0.3.23. Pasaron 226 pruebas automáticas y la comprobación nativa del reinicio, las asignaciones, el acceso explícito a resultados de Historial y doce vistas combinando cuatro temas y tres anchos. La comprobación conservó los 7 productos, 55 registros, 92.247582 m disponibles y el movimiento de inventario existente. Esas verificaciones son antecedentes de la interfaz, no validaciones de los nuevos modos propuestos.
