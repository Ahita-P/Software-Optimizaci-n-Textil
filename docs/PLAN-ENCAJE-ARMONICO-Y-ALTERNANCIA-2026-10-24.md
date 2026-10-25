# Regla propuesta: optimización automática de giros y encaje

Fecha: 24 de octubre de 2026. Plan aprobado por el usuario mediante «Ejecuta la planificación» e implementado como R16, «Optimizar giros y encaje». El planteamiento original se conserva a continuación. La implementación, las verificaciones y sus límites se documentan en [Implementación de R16](IMPLEMENTACION-R16-GIROS-Y-ENCAJE-2026-10-24.md).

## 1. Objetivo y decisión recomendada

Ampliar la disposición armónica con una decisión geométrica general: elegir qué instancias conviene girar, cuáles conservar en su orientación y cómo acercarlas para reducir el consumo del pedido. La decisión debe funcionar con cualquier prenda y conservar el orden de corte y las uniones largas que el cliente ya aprobó.

**Aclaración del usuario:** los ejemplos manuales ilustran una posibilidad de ahorro; no son plantillas que el programa deba copiar. No se exige alternar todas las piezas ni seguir una secuencia fija. Tampoco se solicita una herramienta de comparación en la interfaz: la entrega sería únicamente la nueva regla.

Se propone una opción independiente y desactivada por defecto: **«Optimizar giros y encaje»**, provisionalmente R16. Dependería de R15, «Disposición armónica». Su numeración y etiqueta se confirmarían antes de incorporarla a la interfaz. Solo se añadiría su interruptor y una ayuda breve; no habría botón, pantalla ni modo de comparación.

- R15 apagada: búsqueda general vigente; la nueva opción no tiene efecto.
- R15 encendida y encaje apagado: comportamiento armónico actual, incluida la alternancia de 180° que ya existe.
- Ambas encendidas: se conserva el plano armónico actual como referencia y se buscan alternativas con encaje más elaborado.
- Si una alternativa no es válida o no aporta una mejora conforme al criterio definido, se conserva la referencia. No se obliga a invertir piezas por haber activado la opción.

La función nueva sería elegir y aprovechar mejor los giros legales según su efecto sobre el acomodo. Puede seleccionar una distribución uniforme, alternada o mixta, según cuál convenga a los contornos y al pedido. Activarla no añade permisos de giro ni obliga a usar 180°.

## 2. Qué muestran los ejemplos del cliente

La referencia de Jammer presenta bloques de piezas organizados por familias y alternancia de orientación. La de Enterizo T-10 muestra tirantes enfrentados y cuerpos colocados en sentidos opuestos. Las de Athletic T-4 y T-6 muestran secuencias ordenadas con piezas invertidas, aprovechando sus contornos complementarios.

La interpretación propuesta de «armónico» es un orden legible para marcar y cortar, compatible con la estructura vigente de filas o columnas y los supermoldes protegidos. Puede contener piezas en distintos giros autorizados sin exigir alternancia regular, que todas miren hacia arriba ni simetría bilateral perfecta.

Las fotografías permiten reconocer la estrategia, pero no medir un porcentaje de ahorro: hay perspectiva, trazos manuales y no se conocen todas las dimensiones, separaciones, cantidades y restricciones. Tampoco se debe deducir que una pieza está reflejada o que dos bordes comparten un corte solamente por su apariencia en la fotografía.

No se necesita reproducir ni importar esos planos manuales para desarrollar la regla. Las verificaciones de ahorro utilizarán entradas reales variadas y casos geométricos de prueba. Una comparación con un SVG manual a escala sería únicamente una evidencia opcional de desarrollo, no una dependencia ni una función nueva del producto.

## 3. Diagnóstico del código actual

La revisión distingue funciones existentes de oportunidades nuevas:

1. `src/motor/filasArmonicas.js`, función `patterns`, ya genera orientaciones uniformes y secuencias opuestas cuando hay dos giros permitidos que difieren 180°. Prueba los dos sentidos de inicio. La prueba existente de motivos alternados confirma que esta posibilidad funciona.
2. `append` coloca las piezas sobre la base de su fila. Al crear otra fila usa el final de la caja de la anterior. No explora un desfase vertical individual dentro de un motivo ni el encaje de las concavidades de dos filas sucesivas.
3. La alternancia continúa según el índice de las instancias del grupo. La fase de cada fila resulta de esa secuencia; no se exploran libremente fases distintas por fila.
4. `src/engines/svgnest/harmonic.js`, `pitchCalculator`, calcula una distancia horizontal entre envolventes reales, incluyendo la separación. Ya puede acercar contornos con cajas parcialmente coincidentes; no es simplemente una cuadrícula de rectángulos. Sin embargo, esa distancia se calcula con las piezas sobre una misma base.
5. Cada grupo se identifica por su geometría y giros. La búsqueda puede completar una fila con otros tipos, pero no construye explícitamente motivos alternados entre dos familias diferentes.
6. Se comparan filas y columnas y varios órdenes mediante búsqueda en haz. Dentro de cada alternativa, la colocación sigue siendo principalmente constructiva: no prueba todas las distribuciones posibles.
7. Los supermoldes se forman antes. Una pareja válida de mangas mantiene posiciones relativas y un conjunto de giros compatibles. Esa unión no debe perderse por introducir la nueva búsqueda.
8. `src/core/validarPlano.js` verifica límites y solapamientos y recalcula el área. Por sí solo no demuestra que se haya respetado toda separación mínima entre piezas. Los nuevos desfases necesitarían también comprobar sus envolventes de separación.

Durante esta evaluación se ejecutaron las seis pruebas existentes de `tests/harmonic-layout.test.cjs`; todas pasaron, incluida la alternancia autorizada. No se implementó ni se midió un algoritmo nuevo.

Por tanto, el diagnóstico es **exploración limitada del encaje**, no ausencia total de búsqueda o de giros de 180°.

En los casos reales donde el resultado mantiene todas las piezas en un sentido se debe rastrear la causa: giros efectivos que llegaron al motor, restricciones de grupos, candidatos generados y criterio que descartó o dejó sin explorar las alternativas. Una prueba sintética que acepta 180° no demuestra que el pedido real esté aprovechando bien esa opción. Si se detecta un fallo de propagación o selección, se corregirá dentro del alcance sin ampliar permisos prohibidos.

## 4. Comportamiento propuesto

### 4.1 Elección de giro por instancia o conjunto protegido

Cada instancia libre podrá conservar su giro o adoptar otro de su conjunto efectivo autorizado. Dos copias del mismo molde no tienen que terminar con igual orientación. La evaluación considerará sus contornos, los vecinos ya colocados y los espacios que deja para las piezas restantes. Una pieza bloqueada a un solo giro se conserva así.

Son alternativas válidas, por ejemplo, una fila uniforme, una alternancia o una combinación mixta como `0°, 0°, 180°`. Ninguna secuencia se considera mejor por su apariencia de antemano: debe mejorar el objetivo físico y pasar las restricciones. Tener cuatro giros permitidos tampoco obliga a utilizar los cuatro.

Se evaluarán piezas iguales y diferentes mediante sus geometrías, cantidades y permisos. Los motivos cortos y las parejas serán candidatos y mecanismos para reducir el costo de búsqueda, no patrones obligatorios. No habrá tratamientos específicos por nombres como «manga», «Athletic» o «Jammer». Los supermoldes ya protegidos se evaluarán como conjuntos indivisibles.

### 4.2 Desplazamientos y encaje entre filas

Comparar una cantidad acotada de alternativas:

- Base alineada actual, siempre disponible como referencia.
- Giros elegidos por instancia y combinaciones uniformes, alternadas o mixtas.
- Desfases locales obtenidos de contactos y características de los contornos, manteniendo el orden armónico.
- Desplazamiento horizontal y acercamiento vertical de filas vecinas cuando sus huecos exteriores lo permitan.
- El equivalente en columnas, evaluado sobre los ejes físicos del lienzo.

Un desfase no significa permitir que se crucen los moldes. Significa que pueden coincidir parcialmente sus cajas rectangulares mientras los contornos reales, con su separación, continúan libres de colisiones.

La búsqueda conservará filas o columnas reconocibles y las uniones protegidas, sin exigir repetir una secuencia tomada de las fotos. Tampoco se reducirá a «girar una sí y otra no»; si otra combinación legal ofrece un resultado mejor, debe poder elegirse.

### 4.3 Uniones y cantidades

Las uniones largas ya aceptadas por R15 se moverían como unidades. Un supermolde solo puede girar si todos sus componentes conservan sus orientaciones permitidas. No se invertiría una manga individual dentro de una pareja protegida para conseguir un ahorro adicional.

Se conservaría la referencia interior de la unión que solicitó el usuario. Un encaje entre dos contornos próximos no crearía por sí solo un nuevo corte compartido ni anularía la separación.

Un número impar de copias puede dejar una pieza al final de una secuencia. No se agregan copias para cerrar la alternancia, no se omiten sobrantes de la secuencia y no se cambia la cantidad por prenda. El plano completo debe conservar exactamente el inventario de piezas solicitado para sus prendas.

## 5. Qué significa ahorrar en esta evaluación

La superficie de las mismas piezas no cambia al girarlas. Si permanecen iguales la cantidad de piezas, las dimensiones completas del lienzo y sus capas, el porcentaje de aprovechamiento sobre ese lienzo también permanece igual. Un dibujo más compacto no autoriza a inventar un porcentaje mayor.

Se distinguirían tres resultados:

1. **Ahorro físico previsto:** menos metros o superficie bruta que preparar para completar el mismo pedido bajo sus reglas. Puede proceder de una mejor capacidad por capa, menos capas o un residual más corto.
2. **Mejor compactación:** menor altura o envolvente de P1 sin que todavía cambie el consumo físico permitido. Se informa como compactación, no como tela ahorrada.
3. **Más rescate:** prendas P2 completas adicionales dentro de la tela que de todas formas se corta. Es recuperación de merma; no equivale necesariamente a devolver más metros al rollo.

La comparación se haría por material y rollo. El consumo lineal previsto de cada material es la suma del largo físico de cada plantilla multiplicado por sus capas. La superficie bruta incorpora también la anchura física correspondiente. El aprovechamiento útil usa su propio denominador útil, ponderado por capas; no mezcla márgenes, franja conservada ni superficies brutas con áreas de piezas.

En las pruebas de desarrollo, un ahorro porcentual frente a la referencia solo se calcularía si ambas alternativas se han evaluado realmente y la referencia tiene consumo positivo: `(consumo base − consumo con encaje) / consumo base × 100`. La reducción de altura ocupada se mantendría como otra magnitud. La interfaz de producción seguirá mostrando los resultados habituales del plan elegido; no se requiere un indicador comparativo nuevo.

## 6. Relación con las demás reglas

### Giros, hilo y aspecto de la tela

Usar la intersección de los permisos del molde, las reglas seleccionadas y las restricciones efectivas del lienzo. R16 nunca amplía ese conjunto. Giro de 180° significa rotación física, no espejo, ni cambio de escala, ni inversión visual mediante CSS.

El eje del hilo y el sentido único de un dibujo son restricciones distintas. El filtro actual del hilo puede admitir 0° y 180° sobre el mismo eje. Los campos actuales de color y estampado son descriptivos; no representan por sí solos una prohibición automática de invertir un dibujo. Para una tela con sentido único, los giros efectivos deben expresarlo antes de usar la función. No se debe bloquear toda tela estampada ni inferir permisos del nombre del estampado.

### R15 y borde preferido

Mantener la armonía, las parejas protegidas y el criterio de borde de R15. En rollos se mantiene la prioridad vigente de reducir el largo de P1 y después la preferencia lateral; elegir Izquierda o Derecha no debe convertir el ancho en el objetivo principal por intercambiar los ejes de cálculo. Inferior continúa limitado a lienzos fijos.

### Márgenes y separación

El tamaño definido por el usuario es total y los márgenes se reservan dentro. El encaje opera solo en el área útil, en milímetros, con los contornos ajustados a las medidas registradas. No se tocan los SVG originales de los moldes ni sus dimensiones para conseguir una colocación.

Conservar las tolerancias de aproximación y las guardas geométricas actuales. Reducirlas para aparentar un ahorro no forma parte de esta propuesta. Los contactos de supermoldes son excepciones explícitas y verificadas, no un permiso general para pegar cualquier pieza.

### Franja que vuelve al rollo

Conservar la regla vigente: devolución transversal únicamente en un plano de una capa de rollo y cuando se cumple el umbral configurado. Un estándar con dos o más capas sigue consumiendo el largo completo. El encaje no habilita devolución en esas capas ni devuelve franjas laterales.

Si un plano repetido queda más compacto pero conserva capacidad y capas, la banda libre no se convierte automáticamente en ahorro. En ese caso puede facilitar rescate. En un residual de una capa sí podría reducirse el largo de corte y aumentar la franja devuelta.

### Pedido exacto, redondeo y MCM

Sin redondeo se completa la cantidad exacta con las plantillas estándar y residual que correspondan. Cada plantilla distinta se muestra una vez e indica sus capas; no se genera un SVG duplicado por cada capa física.

Con redondeo se mantienen capas enteras y la sobreproducción autorizada. Si una prenda usa dos telas, una mayor capacidad local puede empeorar su MCM y aumentar la producción o el consumo global. Por eso se conservarían las capacidades y combinaciones de referencia dentro de los candidatos, no solamente el nuevo máximo de cada tela. Se respetaría la protección vigente: no aceptar una alternativa que supere el consumo de referencia o aumente su sobreproducción respecto de la combinación comparable bajo la política aplicable.

### Prioridad 1 y rescate

Primero se termina y verifica P1. Después se fijan sus posiciones para buscar P2 en todas las plantillas y materiales compatibles, incluyendo residuales. Se conserva la exigencia de productos P2 completos, sus cantidades por prenda y la meta global de rescate.

El primer alcance del nuevo encaje sería P1. El rescate seguiría utilizando su lógica vigente y su opción de agrupación. Aplicar el mismo optimizador armónico a P2 sería otra ampliación, no un cambio implícito de esta primera entrega.

Un P1 más compacto puede crear un hueco grande o fragmentar otros, aumentando o disminuyendo P2. Eso debe medirse. Si baja el consumo físico de P1 pero también el rescate, se muestran ambas variaciones; no se presenta como mejora de todos los indicadores.

### Huecos e importaciones

Conservar curvas y aberturas internas en área, colisiones y salida. El encaje de concavidades exteriores no habilita automáticamente colocar piezas dentro de huecos cerrados: esa posibilidad sigue su configuración vigente.

Un SVG preacomodado del cliente conserva sus posiciones. La nueva opción solo podría afectar un residual que el usuario haya solicitado generar al motor, no el plano importado que se está evaluando. Las portadas de Productos y la orientación de sus vistas previas tampoco se modifican.

## 7. Criterio para elegir una alternativa

Antes de comparar consumo, cada candidato debe ser completo y físicamente válido: cantidades, giros, separación, área útil, uniones y orden armónico. Ningún ahorro compensa incumplir esas condiciones.

Se proponen dos niveles de evaluación:

- **Dentro de una capacidad y composición dadas:** respetar el objetivo físico y el borde vigente, reducir la ocupación de P1 y conservar las uniones protegidas y el orden armónico. Los giros y secuencias se eligen por geometría. El candidato válido ya encontrado permanece disponible y los empates conservan el resultado estable anterior.
- **Al completar el pedido:** contrastar capacidad, capas, residual y sincronización de telas con sus consumos físicos reales. Un candidato local más compacto no sustituye al plan de referencia si finalmente hace consumir más tela o incumple la política de producción.

Si el consumo queda igual, una reducción válida de la ocupación puede aceptarse como compactación; se mediría su efecto sobre el rescate. Para los pocos finalistas que lo justifiquen se puede comparar también el P2 completo, siempre con P1 fijado. No se antepone obtener más P2 a cumplir P1 ni se alarga su corte recuperable por ello.

El objetivo es una mejora heurística comprobada. No se promete un óptimo global ni eliminar toda la merma.

Estas decisiones son internas al motor. No implican pedir al usuario que compare dos resultados ni ejecutar obligatoriamente dos procesos completos de producción. Las mediciones entre la regla apagada y encendida pertenecen a QA; la aplicación entrega el plan válido que seleccionó durante su búsqueda.

## 8. Diseño técnico propuesto

El flujo de generación conservaría las etapas existentes, añadiendo la exploración antes de fijar P1:

```mermaid
flowchart TD
  A["Entrada de SQLite y restricciones efectivas"] --> B["Agrupaciones R15 y referencia armónica actual"]
  B --> C{"¿Encaje activado con R15?"}
  C -- No --> F["P1 completo y validado"]
  C -- Sí --> D["Giros por instancia y encajes candidatos"]
  D --> E["Validar y conservar internamente el mejor candidato"]
  E --> F
  F --> G["Confirmar capacidad, capas, residual y MCM"]
  G --> H["Fijar P1 y buscar prendas P2 completas"]
  H --> I["Calcular consumo, franja, kg, costos y reportes"]
```

La geometría de contacto podría ampliar el cálculo actual de distancia entre perfiles incorporando el desfase relativo. Los cambios de pendiente de los contornos darían candidatos geométricos en vez de barrer todos los milímetros. Si ese método fuera demasiado conservador para algunos finalistas, se evaluaría una comprobación más precisa reutilizando las herramientas geométricas existentes.

Cada pieza, conjunto y fila candidata se validaría frente a todos los vecinos que puedan intersectar sus envolventes, incluidas filas anteriores. No basta con comprobar la pareja inmediata. La posición y el giro deben evaluarse juntos: rotar una pieza en un lugar donde ya no cabe no demuestra que ese giro sea inútil en otra posición.

Responsabilidades propuestas, manteniendo módulos propios de hasta 500 líneas:

- Generación de alternativas: geometrías, giros por instancia, secuencias candidatas y consumo exacto de instancias.
- Contactos y desfases: perfiles y envolventes, sin conocimiento de productos concretos.
- Búsqueda armónica: composición y comparación de estados y conservación del candidato previo.
- Adaptador SVG: coordenadas físicas, giros, huecos, grupos y metadatos de salida.
- Orquestación: capacidad, residual, varias telas y selección final del pedido.

Se reutilizarían `filasArmonicas.js`, `harmonic.js`, los validadores y la orquestación actuales, extrayendo módulos pequeños donde haga falta. No se sustituye SVGnest ni se introduce una dependencia de Deepnest nativo.

## 9. Tiempo de cálculo, caché y ejecución

Evitar el producto cartesiano de todos los giros, desplazamientos y cantidades. Se generarían motivos cortos, se eliminarían equivalencias, se descartarían colisiones por cajas antes de comprobar contornos y se conservarían solo las alternativas que permita el presupuesto de búsqueda existente.

La geometría se reutilizaría por contorno, giro efectivo, eje, separación, tolerancia, desfase y versión de estrategia. La caché actual ya incluye las propiedades serializables de configuración que recibe; habría que asegurar que la nueva configuración efectiva llegue a todas las llamadas, firmas de fallos, capacidades y resultados previos reutilizables.

Se mantendrían la referencia válida, la cancelación voluntaria, los puntos de cesión y el seguimiento de progreso. Agotar alternativas no destruye un resultado completo ya encontrado. No se añade un límite de segundos que cancele la ejecución.

El trabajo debe continuar al cambiar de módulo y una segunda ejecución de la misma sesión no debe heredar motivos, posiciones ni permisos de la primera. Los detalles técnicos permanecen en el botón de detalle del proceso; el progreso visible usa mensajes breves como «Comparando el encaje entre filas».

## 10. Configuración, SQLite, interfaz y PDF

Se proponen campos efectivos versionados, por ejemplo `r16_encaje_armonico` y `r16_version`. La versión base de R15 se mantendría identificable y la estrategia adicional tendría su propia identidad para caché, restauración y comparación. No se decide el esquema de versiones únicamente por la etiqueta mostrada al usuario.

La configuración de ejecución, el borrador, el plan guardado y el historial registrarían si la opción se aplicó realmente. Apagar R15 deshabilitaría su efecto, conservando la preferencia del usuario para una activación posterior. Cambiar la opción invalidaría un resultado anterior de la preparación igual que los demás cambios de reglas.

La estructura actual de SQLite permite guardar parámetros en JSON; no se prevé una tabla de productos especial ni datos de negocio en código. Se comprobaría la serialización real antes de decidir si hace falta alguna migración. Los registros antiguos interpretan la nueva opción ausente como desactivada y conservan sus SVG y cálculos.

La interfaz propuesta sería exclusivamente un ajuste dependiente junto a R15, con una nota breve o ayuda al pasar el mouse. No se añadirá botón «Comparar», visor de alternativas, selector de planos manuales ni una página de análisis. Desactivarlo conserva la alternancia limitada que ya tiene R15; no significa prohibir los giros de 180°.

Las tres vistas del resultado, la descarga SVG y el PDF usarían las mismas posiciones físicas y los mismos indicadores recalculados. Se conserva una hoja A4 por plano distinto, la indicación de capas, la distinción P1/P2 y las referencias de uniones. El PDF no ganaría un registro técnico del motor.

Interfaz y PDF mostrarán el resultado elegido y sus indicadores existentes, recalculados con la geometría final. No se añadirá un porcentaje «ahorrado gracias al encaje» ni un reporte comparativo de esta regla. Kg y soles se derivarán de las áreas y datos registrados del material; no se inventarán densidad, precio ni una equivalencia entre longitud de corte compartido y metros de tela.

## 11. Plan de implementación por entregas

1. **Fijar la referencia.** Exportar entradas reales normalizadas de SQLite, con sus medidas y restricciones vigentes. Conservar huella de la entrada, versión y resultados del armónico actual. No usar como referencia geometrías anteriores a la corrección de importación de moldes.
2. **Probar decisiones geométricas en aislamiento.** Desarrollar giros por instancia y encaje de piezas iguales y diferentes, con contornos sencillos, curvos, con huecos y con permisos bloqueados. Incluir casos donde girar mejora, no cambia o empeora el resultado. Verificar separación y determinismo.
3. **Primer piloto general.** Integrar la selección de giros, posiciones y secuencias uniformes, alternadas o mixtas dentro de filas o columnas. Mantener las parejas largas intactas y el mejor candidato válido como alternativa permanente. No crear un piloto que reconozca exclusivamente los productos de las fotos.
4. **Pedido completo.** Integrar capacidad, capas, residual y MCM. Conservar capacidades anteriores como opciones. Evaluar rescate, consumo y cantidades sobre el pedido completo, no solo sobre un plano atractivo.
5. **Exposición opcional.** Incorporar el ajuste, ayuda, progreso, caché, borrador e historial una vez demostrada la corrección. El comportamiento desactivado debe coincidir con el actual.
6. **Validación y entrega.** Probar el ejecutable Tauri compilado, exportaciones, PDF, cancelación y continuidad entre módulos. Documentar tanto los casos favorables como aquellos sin mejora. Recién entonces decidir con el cliente si merece permanecer y cómo nombrarla definitivamente.

Si el primer piloto no mejora el encaje bajo las mismas restricciones, se conserva el motor actual. No se añade un interruptor que solo cambie la apariencia o empeore el resultado para aparentar una función nueva.

## 12. Pruebas internas y criterios de aceptación

La matriz debe cubrir todas las familias disponibles en el catálogo y varias tallas, con cantidades pequeñas, impares y de producción. Athletic T-4/T-6 y Enterizo T-10 serán casos de referencia entre muchos, no la definición de la regla. Jammer se podrá incluir si se dispone de sus moldes reales. Se añadirán casos sintéticos para provocar situaciones geométricas específicas, siempre separados del catálogo y excluidos del producto distribuido.

La matriz abarcaría: R15 y encaje apagados/encendidos; rescate apagado/encendido; estándar repetido y residual de una capa; rollo y lienzo fijo; todos los bordes válidos; márgenes y separaciones distintas; un giro, giros opuestos y más giros permitidos; parejas de mangas, curvas y huecos; una y dos telas; redondeo y MCM; cancelación y siguiente ejecución.

Con idéntica entrada y presupuesto comparable se registrarían consumo bruto, área útil cortada, capacidad, capas, residual, altura ocupada por P1, franja devuelta, área P1/P2, merma y prendas P2 completas. También tiempo total, evaluaciones y memoria; varias repeticiones permiten informar mediana y dispersión cuando intervenga búsqueda no determinista. Debe distinguirse el costo de la exploración nueva del de la referencia y del pedido completo.

Condiciones para aceptar la entrega:

- Ninguna pieza perdida, duplicada, deformada, reflejada o girada fuera de sus permisos.
- Ningún solapamiento ni separación incumplida; verificación independiente de envolventes y de contornos desempaquetados.
- Supermoldes largos protegidos y su referencia interior conservados.
- P1 idéntico entre las tres vistas y sin cambios después de fijarlo para el rescate.
- Pedido y producción sincronizados correctamente; P2 siempre completo y sin duplicarse entre materiales.
- Consumo físico no peor que el plan de referencia comparable bajo la política de producción; si la búsqueda nueva no mejora, se devuelve la referencia.
- Casos en que conservar un solo sentido es la mejor decisión, casos de alternancia y casos mixtos; ninguna orientación se impone por copiar las fotografías.
- Cualquier compactación sin ahorro de consumo se identifica como tal. Los cambios de P2 se informan aunque sean desfavorables.
- Algún beneficio reproducible en los casos objetivo antes de anunciar ahorro al cliente; sin porcentajes ni tiempos objetivo inventados a partir de las fotos.
- Historial, visor, SVG y PDF coincidentes en posiciones, áreas, capas, unidades, kg y costos.
- Ejecución en segundo plano, cancelación y repetición de una ejecución sin estados anteriores contaminando la nueva.
- Catálogo, moldes, reportes anteriores y existencias intactos durante las pruebas. El consumo sigue descontándose únicamente al confirmar el corte.

## 13. Puntos para revisar con el cliente

El alcance aclarado es una regla general que seleccione giros y encajes útiles dentro de R15. Las imágenes son ejemplos de una oportunidad de ahorro; el software decide automáticamente dónde conviene aplicarla y dónde conviene conservar el sentido. Se mantiene el orden armónico y las uniones de mangas sin exigir una alternancia fija. Las pruebas comparativas se realizan durante el desarrollo y no añaden una función de comparación al software.

También debe acordarse que «más compacto», «más prendas de rescate» y «menos tela consumida» no son promesas equivalentes. Con las reglas actuales, el ahorro más claro puede aparecer en capacidad por capa o en el residual; un estándar repetido no devuelve su banda libre al rollo.

No se requiere cambiar las reglas vigentes de márgenes, franja, redondeo ni inventario para probar la idea. Cualquier cambio de esos criterios sería otra decisión, independiente de este plan.
