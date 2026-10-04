# Auditoría y plan de optimización del motor de nesting

Fecha: 3 de octubre de 2026. Estado: **optimización autorizada e implementada en la versión 0.3.3; decisiones de producción pendientes identificadas por separado**.

Este documento conserva la auditoría y propuesta originales. Posteriormente el usuario autorizó acelerar el motor, conservar sus reglas y limpiar código innecesario. La implementación y sus comprobaciones se describen en [Resultados de optimización](RESULTADOS-OPTIMIZACION-MOTOR.md). Las observaciones de la auditoría describen el estado anterior, no todos los comportamientos actuales.

## 1. Objetivo y límites

Reducir el trabajo geométrico repetido y el tiempo de cálculo, manteniendo prendas completas, medidas físicas, reglas elegidas y resultados válidos. Primero mediremos el comportamiento real en Tauri; después cambiaremos una causa a la vez.

No prometeré un porcentaje de mejora sin comparar ejecuciones reales. La revisión actual es del código; los tiempos por etapa todavía no están medidos. Un conteo bajo de intentos no significa necesariamente poco tiempo: cada intento puede calcular miles de relaciones entre piezas.

Se mantienen estas condiciones:

- Sin redondeo, para una prenda principal y una tela: como máximo una plantilla estándar repetida y una residual. Ejemplo: pedido de 100, capacidad de 12: estándar × 8 y residual de 4. Se presentan dos dibujos, no nueve dibujos repetidos.
- Con varias telas, esta cuenta se aplica a cada tela. Las piezas de distintas telas forman las mismas prendas; sus cantidades no se suman como si fueran prendas distintas.
- El redondeo y la sincronización MCM solamente actúan cuando el usuario los activa. Sus prendas adicionales deben explicarse antes de interpretar el resultado.
- El rescate usa un producto distinto de P1 y solo cuenta conjuntos completos. No sacrifica piezas de P1 para aumentar P2.
- Cambiar las medidas registradas continúa permitido. Una diferencia respecto al SVG original es una advertencia, no un bloqueo; dimensiones no positivas, contornos ilegibles o solapamientos sí requieren una validación concreta.
- No se añadirá un tiempo máximo que detenga automáticamente el proceso. Se conserva la cancelación manual y se propondrá progreso comprensible.
- La base SQLite sigue siendo la fuente de prendas, moldes, medidas, reglas registradas y resultados. Las cachés propuestas serían datos derivados, invalidables y nunca un catálogo paralelo.

## 2. Flujo que se revisó

La pantalla recoge pedido, moldes, dimensiones, separación, hilo, rotaciones, R15 y rescate. El preflight prepara los contornos y sus medidas. El pipeline expande el pedido y lo divide por tela. La búsqueda confirma conjuntos que caben, construye plantilla estándar/residual o capas redondeadas, evalúa la franja sobrante y ejecuta P2 cuando corresponde. Finalmente consolida cantidades, áreas, SVG e historial.

Archivos centrales:

- `doliop-nesting.html`: preparación de entrada, configuración efectiva y creación del motor.
- `src/scripts/nesting-preflight.js`: medidas y geometría entregadas al cálculo.
- `src/core/orquestador.js`: reparto por tela y sincronización MCM.
- `src/core/orquestadorAncla.js`: capacidad, repeticiones y residual.
- `src/core/ancla/buscadorCapacidad.js`: candidatos de capacidad de P1.
- `src/core/ancla/orquestadorRelleno.js`: búsqueda de P2 y acomodo conjunto.
- `src/core/alineador/acopladorSuperMoldes.js`: pares R15 y cascada.
- `src/motor/cacheLayouts.js`, `src/motor/nestearUnaVez.js`: cachés y contrato de ejecución.
- `src/engines/svgnest/adapter.js`, `src/engines/deepnest/adapter.js`, `SVGnest-master/svgnest.js`: algoritmo y evaluación geométrica.

## 3. Hallazgos comprobados en el código

### A. El rescate repite cálculos grandes

`orquestadorRelleno.js` prueba 1, 2, 3… conjuntos hasta el primer fallo o el tope configurado. Cada prueba vuelve a acomodar **P1 y P2 juntos**. Además obliga a un mínimo de 8 iteraciones solicitadas con `Math.max(8, iteracionesMotor)`, incluso si el usuario eligió menos.

El valor `maxSearchIterationsRelleno` se compara con la cantidad candidata, no con un contador independiente de pruebas. En modo máximo termina limitando a 15 conjuntos por plantilla con la configuración actual. No es un límite de segundos, pero sí una restricción de búsqueda que debe explicarse y revisarse.

Propuesta: separar presupuesto de exploración y cantidad de gorros; calcular una cota por área disponible; reutilizar la geometría del ancla y buscar candidatos mayores con refinamiento. No considerar un fallo heurístico como prueba matemática de imposibilidad. Antes de adoptar P1 fijo, comparar calidad: inmovilizarlo puede acelerar el cálculo, pero también impedir mejores acomodos conjuntos. Esta decisión requiere tu revisión.

### B. «Deepnest» utiliza el adaptador SVGnest actual

`deepnest/adapter.js` delega en `SvgNestAdapter.nestOnce`. La descripción del motor habla de Minkowski y configuraciones de alta densidad, pero esta ruta no conecta un ejecutor nativo Deepnest independiente. Cambiar el selector no equivale a ejecutar otra implementación nativa.

Propuesta: documentar el ejecutor real y medir primero esa ruta. Evaluar un motor nativo distinto sería una fase separada, con sus pruebas y una decisión explícita; no se incluirá silenciosamente en las primeras optimizaciones.

### C. Los parámetros elegidos no llegan todos igual al ejecutor

La pantalla configura población 10, pero `svgnest/adapter.js` fija población 6 y mutación 10. La opción de iteraciones se usa como tolerancia de resultados estancados; el adaptador puede realizar hasta `max(4, límite × 4)` callbacks de evaluación, no exactamente el número indicado en la pantalla.

En P2 se fuerzan `useHoles:false` y `exploreConcave:false`. Esto merece una prueba específica de rescate en huecos internos y de geometría cóncava; no significa por sí solo que todos los huecos se desaprovechen.

Propuesta: registrar la configuración solicitada y la efectiva, fijar un contrato único entre interfaz, orquestadores y adaptadores y aclarar qué significa «iteración». No bajar calidad ni desactivar opciones únicamente para conseguir un tiempo menor.

### D. Las claves de caché están incompletas y las cachés están separadas

`generarClaveProducto` no incluye dimensiones del lienzo, contorno, separación ni giros. La clave de capacidad incluye producto y tamaño, pero no todas las reglas ni la tela. La búsqueda R15 puede consultar una capacidad sin sufijo R15 como alternativa.

Además, la pantalla crea una caché para el ejecutor y el pipeline crea otras para los grupos de tela. Compartir métodos con el mismo nombre no hace que esas instancias compartan sus resultados. Hay que medir sus aciertos reales antes de atribuirles una mejora.

Propuesta: una caché por ejecución, con claves de geometría normalizada, unidades, dimensiones útiles, separación, giros, hilo, motor, calidad y configuración R15. Guardar capacidad junto con el acomodo que la respalda. Invalidar al editar un molde o cambiar parámetros; no reutilizar capacidades de otra regla como si fueran equivalentes.

### E. Los NFP se recalculan entre intentos

El ejecutor vuelve a construir el SVG expandido y llamar a `engine.config` y `parsesvg` por candidato. En `SVGnest-master/svgnest.js`, `config` vacía `nfpCache`. La enumeración de pares trabaja con piezas del acomodo y usa identificadores y rotaciones como claves; las copias de una misma geometría no tienen una clave compartida por contorno.

Un NFP representa las posiciones en las que dos piezas chocarían. Su cálculo es uno de los candidatos principales para la medición, pero su porcentaje del tiempo total aún no está demostrado.

Propuesta: separar geometrías únicas de instancias de corte; reutilizar polígonos y NFP por contorno y rotación cuando sus parámetros coincidan. Establecer un límite de memoria para la caché, no un tiempo máximo de ejecución. Verificar también huecos, offset de separación y coordenadas del lienzo antes de reutilizar datos.

### F. R15 compara instancias y vuelve a extraer sus bordes

El acoplador expande cada repetición a una instancia, extrae bordes para cada una y recorre pares de piezas, pares de bordes y giros. Si hay N instancias, el número de pares de piezas puede crecer como N × (N − 1) / 2 antes de filtrar por bordes.

Propuesta: extraer bordes una vez por geometría, agrupar candidatos compatibles por longitud/dirección, reutilizar comprobaciones entre tipos iguales y aplicar multiplicidades después. Conservar validación de colisión, mínimo de borde y respeto de giros/hilo, incluida la cascada.

### G. La capacidad encontrada no siempre es una capacidad máxima demostrada

P1 combina estimación por área, crecimiento/reducción ×1.3 y búsqueda binaria, con un máximo de 10 pruebas por defecto. Cuando agota ese presupuesto devuelve el último candidato confirmado. Un intento de nesting que falla puede no haber encontrado una solución existente; la función de éxito observada no garantiza monotonía entre corridas heurísticas.

El filtro del intento directo usa un factor 0.80. El comentario lo describe como una imposibilidad matemática, pero ese porcentaje es una heurística; la cota física por área es 100%. El filtro no cancela el pedido: deriva a la búsqueda de capacidad.

Propuesta: distinguir capacidad confirmada de óptimo demostrado, mantener siempre el mejor resultado válido y permitir refinamiento explícito. Usar el área para descartar solo cantidades físicamente imposibles, con tratamiento conservador de aproximaciones y huecos. No convertir un umbral de eficiencia en una restricción del pedido.

### H. Estimación de área y estado global requieren protección

`calcularAreaMolde` cachea `areaCalculada` sobre el molde y, si no consigue leer el contorno, aproxima con ancho/alto predeterminados de 350 × 450 y factor 0.75. Hay que comprobar si esa alternativa se utiliza con los SVG reales y cómo se invalida al editar dimensiones. No usarla como una medida física real.

El motor y el parser activos son objetos globales. Ejecutar telas simultáneamente con `Promise.all` sin aislar esos objetos puede mezclar configuraciones o resultados. No propongo ese cambio como atajo.

Propuesta: medidas derivadas del SVG escalado, trazabilidad de cualquier aproximación y aislamiento de estado antes de introducir concurrencia. Los cálculos geométricos podrían ir a workers reutilizables; SQLite y la consolidación permanecerían coordinados desde la aplicación.

## 4. Orden de implementación propuesto, después de tu aprobación

1. **Medir sin cambiar resultados.** Instrumentar preparación de SVG, R15, NFP, colocación, capacidad P1, P2, validación y guardado. Contar geometrías únicas, instancias, candidatos, callbacks y aciertos de caché. Medir memoria y capacidad de cancelar, además del tiempo total. No poner este registro técnico en el PDF del usuario.
2. **Corregir el contrato de entrada y la caché.** Confirmar parámetros efectivos, crear una sola caché por ejecución y proteger su invalidación. El objetivo es eliminar trabajo duplicado sin alterar reglas.
3. **Reutilizar geometría y NFP.** Separar tipos de molde de sus copias, evitar parseos/offsets repetidos y comprobar equivalencia contra el resultado original. Empezar con R15 desactivado; ampliar después a supermoldes y huecos.
4. **Optimizar R15.** Reducir comparaciones repetidas por tipo de borde; conservar las mismas reglas de unión y comprobar cada transformación al desempaquetar.
5. **Revisar P2 con los gorros.** Comparar búsqueda lineal actual, búsqueda acotada y ancla fija/opcional. El modo de cantidad fija debe contabilizar el total del pedido sobre todas las repeticiones y telas; no tratar automáticamente esa cantidad como una meta independiente por plantilla. Revisar el efecto de los 15 conjuntos y las 8 iteraciones forzadas.
6. **Mejorar la estrategia de capacidad.** Mantener un mejor candidato válido, evitar pruebas imposibles por área y gestionar fallos heurísticos con reintentos/refinamiento. No repetir un SVG por cada capa física.
7. **Aislar el ejecutor y mejorar el progreso.** Solo después de medir, decidir si compensa un pool de workers, ejecución por etapas o un motor nativo. Mantener cancelación manual, sin parada por tiempo transcurrido.
8. **Comparar y empaquetar.** Validar cambios por separado en Tauri y SQLite, conservar una versión anterior reproducible y documentar tiempos, calidad, cantidades y memoria antes/después.

Si una etapa reduce velocidad a costa de perder prendas, cambiar una regla o generar un plano inválido, no se acepta como mejora.

## 5. Pruebas de aceptación

Usar los productos y moldes reales de SQLite, además de los gorros incorporados como datos de prueba. Guardar la configuración de cada caso para poder repetirlo. Realizar varias corridas por caso y comparar mediana y dispersión; la búsqueda puede producir resultados distintos entre ejecuciones.

- P1 pequeño que cabe en una plantilla; P1 de 100 unidades con y sin residual; pedido grande que requiere muchas repeticiones físicas, sin duplicar los dibujos.
- Una y dos telas, con capacidades diferentes, con y sin MCM/redondeo. Comparar prendas completas y demasía, no la suma de piezas de cada tela.
- R15 apagado, encendido y en cascada; mismo pedido con separaciones y mínimos de borde diferentes.
- Gorros P2 en máximo y cantidad fija; en estándar y residual; con cero retazos aprovechables; con franja devuelta al rollo. Verificar conjuntos de cuatro paneles, sin contarlos como cuatro gorros.
- Rotaciones de P1/P2, hilo estricto, giros desactivados y espejos cuando estén permitidos. Nada de aplicar espejos implícitos.
- Medidas editadas distintas del SVG original: advertencia, escala física correcta y ausencia de bloqueo por esa diferencia.
- Cambiar una talla, contorno, separación o lienzo después de una corrida: no obtener un resultado de caché de la configuración anterior.
- Repetir pedidos grandes, cancelar manualmente y volver a ejecutar. Sin mezclar estado de dos corridas, perder capacidad de responder ni detener por tiempo.
- Tras desempaquetar R15: geometría real dentro del lienzo y sin colisiones incompatibles con la separación elegida. Los bordes compartidos se validan con su regla específica.
- Verificar sumas de cantidades, áreas, repeticiones, unidades de milímetros/centímetros y equivalencia del SVG guardado/exportado. Guardar un resultado no descuenta existencias automáticamente.
- Historial y PDF: un A4 por plantilla distinta; sus repeticiones se indican, no se duplican páginas por cada capa física.

Las primeras métricas orientarán el objetivo de mejora. No se fija todavía un porcentaje de reducción ni un tiempo obligatorio para todos los productos.

## 6. Entrega y siguiente decisión

En esta entrega se completa este plan, se incorporan los archivos SVG de gorros al catálogo SQLite mediante el flujo de importación existente y se cambia la composición del PDF. No se ejecutan las optimizaciones descritas arriba.

Después de que revises el documento, la primera etapa propuesta es medir el motor actual. Cualquier decisión que cambie calidad de búsqueda, colocación fija de P1, política de P2, redondeo, hilo o motor real se presentará con sus efectos y pruebas antes de incorporarla.

## 7. Trabajo independiente completado antes de la optimización (0.3.2)

- **Gorros:** doce SVG físicos en `Moldes/GORROS`, con tallas S, M y L; cuatro paneles por gorro. Se importaron mediante el importador genérico y quedaron almacenados en la base SQLite actual como producto de Accesorios para rescate. No se añadió un catálogo en código ni una carga automática al iniciar.
- **Medidas:** se comprobó en Tauri que los contornos tienen los anchos y altos declarados: 13 × 22, 14 × 24 y 15 × 26 cm. Cada panel aporta una pieza; cuatro paneles forman un gorro. Son moldes de prueba, sin márgenes de costura.
- **PDF:** cada plantilla distinta comienza en una hoja A4 dedicada. Se muestra una sola vez aunque requiera varias repeticiones. Se conserva la proporción y orientación del dibujo, ajustando la orientación del papel cuando corresponde. La escala real permanece en el SVG, porque un lienzo de varios metros no puede imprimirse a tamaño real en un único A4.
- **Comprobación del PDF:** exportación real de la ejecución 11 desde SQLite, revisión visual y prueba independiente de varias plantillas, repetición × 8, tela secundaria y registros sin SVG. No se guardaron ejecuciones ficticias en el historial para estas pruebas.
- **Pruebas existentes:** 59 verificaciones de JavaScript y 19 de Rust aprobadas. La prueba del importador dejó de exigir seis productos en el catálogo del usuario y ahora comprueba una carpeta aislada, incluidas subcarpetas y carpetas sin SVG.
- **Límite de esta auditoría:** comparación SHA-256 de los 37 archivos JavaScript del motor, reglas geométricas y adaptadores auditados: ninguno cambió durante esta entrega. No se han implementado optimizaciones ni medido todavía los tiempos internos por fase.
- **Tauri:** versión 0.3.2 compilada en `src-tauri/target/release/app.exe`, con instalador y portátil en `output/demo/v0.3.2`. Las demos anteriores se conservan. En el equipo actual se confirmaron siete productos, 204 moldes activos y los diez registros previos del historial.

## 8. Implementación posterior autorizada (0.3.3)

Se implementaron la caché compartida, invalidación por entrada física y parámetros efectivos, reutilización de NFP por geometría exacta, memoización de bordes R15 y áreas, protección contra ejecuciones simultáneas sobre el motor global y medición de las etapas geométricas. Se eliminaron el ejecutor duplicado y geometrías/áreas inventadas como respaldo. No se introdujo un límite por segundos.

La revisión de estrategias alternativas de MCM, cuota global de P2, variantes y número arbitrario de mesas sigue diferenciada en [el plan de reglas](PLAN-REGLAS-NESTING-MCM-MULTILIENZO.md). No se considera implementada por haber acelerado los cálculos actuales.
