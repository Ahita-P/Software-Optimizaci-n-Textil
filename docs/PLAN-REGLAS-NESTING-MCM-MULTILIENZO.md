# Plan de revisión de reglas: acomodo, redondeo y varios lienzos

Fecha: 3 de octubre de 2026. Estado: **primera implementación de reglas en 0.3.5: rescate global, comparación de capacidades para MCM y asignaciones coherentes entre las dos telas**.

Este documento complementa [el plan de rendimiento del motor](PLAN-OPTIMIZACION-MOTOR.md). Aquí se revisan las decisiones de producción y la coherencia entre interfaz, cálculo y SQLite. La auditoría original se realizó sin modificar producción. Después se implementó la optimización autorizada descrita en [Resultados](RESULTADOS-OPTIMIZACION-MOTOR.md): MCM con enteros seguros, cantidad del ancla validada, cachés físicas y parámetros respetados. Las propuestas restantes no deben interpretarse como funcionalidades ya disponibles.

La implementación autorizada posteriormente está descrita en [Resultados de reglas 0.3.5](RESULTADOS-OPTIMIZACION-REGLAS.md). Los hallazgos de los apartados siguientes documentan la auditoría original. Continúan pendientes las N mesas configurables, variantes adicionales de plantilla, políticas nuevas para fijar P1 y la confirmación del corte físico con movimientos de inventario.

## 1. Qué debe conseguir el software

Entregar las prendas solicitadas con todos sus moldes, en las telas elegidas, con medidas reales y un plan de corte comprensible. Un acomodo más denso no es una mejora si fabrica piezas incompletas, produce extras sin explicarlos o no puede guardarse con las mismas cantidades en SQLite.

Orden de prioridad propuesto:

1. Geometría válida y materiales compatibles: medidas positivas, hilo, giros, separación, límites del lienzo y corte compartido cuando se autorice.
2. Prendas P1 completas y cantidad correcta según la política elegida.
3. Consumo de tela y excedentes de producción explicados antes de aceptar el plan.
4. P2 completo en los retazos disponibles, sin perder P1 ni contar paneles sueltos como prendas.
5. Reutilización de plantillas y menor número de dibujos distintos cuando los resultados sean equivalentes.

No se incorporará una parada automática por tiempo. Una diferencia entre las medidas guardadas y el SVG original seguirá siendo una advertencia; las medidas elegidas deberán reflejarse en la geometría exportada.

## 2. Separar conceptos que hoy se mezclan

- **Material/tela:** el material de SQLite, por ejemplo Lycra. Su identidad no es la palabra «principal».
- **Lienzo configurado:** una mesa de corte con material, dimensiones, márgenes y sentido del hilo. Hoy existen dos posiciones en la pantalla: principal y secundaria.
- **Plantilla:** un acomodo concreto que se representa una vez en SVG.
- **Repeticiones:** cuántas capas o cortes físicos usan esa plantilla. No son dibujos adicionales.
- **Tipo de molde:** una pieza del catálogo, por producto y talla.
- **Instancia:** una copia física de ese molde. Mover el tipo completo y mover una sola copia son operaciones diferentes.

La etiqueta `fabric_id` actual identifica principalmente el grupo principal/secundario. No es una clave foránea a Material ni un identificador independiente de mesa. El particionador agrupa por esa etiqueta; dos mesas distintas de una misma tela no tienen todavía un contrato propio en todo el flujo.

La regla base que se conservará es: para un pedido P1 sin redondeo, con una única configuración de corte por grupo, como máximo una plantilla estándar repetida y una residual. No habrá una página o tarjeta por cada repetición idéntica.

Si se admiten mesas de dimensiones distintas o variantes de rescate, pueden existir dibujos diferentes adicionales. Esa ampliación debe aprobarse expresamente y reflejarse en interfaz y persistencia; no se presentará como si fueran repeticiones idénticas.

## 3. Hallazgos comprobados en el código

### A. La asignación visible de P2 no se aplica igual que la de P1

Las acciones de asignación de Fase 2 modifican `_moldesSecundariosIds` para el producto mostrado, tanto P1 como P2. Al construir la entrada, esa lista solo se aplica a los moldes de P1. P2 conserva el `fabric_id` del catálogo. Por tanto, una reasignación de P2 que aparece en pantalla puede no llegar al motor.

Además, la inclusión del segundo lienzo usa el tamaño de esa lista, no un inventario completo de asignaciones efectivas. Los grupos que se procesan se construyen desde la orden P1. Una tela usada exclusivamente por P2 no crea automáticamente un grupo de retazos; añadir un lienzo vacío para P2 tampoco sería rescate de sobrantes de P1.

**Propuesta:** un único estado de asignaciones para P1 y P2, con clave producto + talla + idMolde y destino explícito. La entrada, la vista previa y el snapshot de SQLite se derivarán de ese mismo estado. P2 solamente podrá usar retazos de grupos activos compatibles o retazos de inventario expresamente seleccionados si esa función se añade más adelante.

Fuentes: `doliop-nesting.html`, funciones `asignarMoldeATelaUI`, `asignarTodosATela`, preparación de `defsUsadas` y `DoliopCanvases.buildInput`; `src/core/orquestador.js`.

### B. La regla «Anti-N» impone una ubicación específica

La interfaz bloquea ejecutar si todos los moldes P1 pasan a secundaria. La acción de mover todos también conserva el primer molde en principal. Esto depende de la posición del molde en la lista, no de una necesidad geométrica demostrada. Cambiar producto o talla también puede limpiar la selección secundaria.

El reparto automático de mangas usa palabras en el nombre y, si no encuentra coincidencias, manda todos los moldes salvo el primero a secundaria. Ese último comportamiento no demuestra compatibilidad de tejido ni intención del usuario.

**Propuesta:** sustituir la obligación de usar la posición «principal» por «cada molde necesario tiene un destino activo y compatible». Permitir una sola tela activa aunque esté en la segunda posición, tras adaptar la preparación de entrada. Conservar asignaciones independientes por producto/talla. El reparto sugerido debe mostrar lo que propone y nunca mover piezas arbitrariamente por falta de coincidencias.

No se eliminará esta restricción aisladamente: ahora la preparación valida también el lienzo principal y hay que corregir ese contrato completo antes de habilitarlo.

### C. Redondeo local y MCM son decisiones distintas

Sin redondeo, el orquestador usa `floor(Q/C)` repeticiones y `Q mod C` para el residual. Con una tela y redondeo, usa `ceil(Q/C) × C`. Con varias telas y redondeo, descubre sus capacidades y calcula `ceil(Q/MCM) × MCM` como objetivo común.

La fórmula de MCM coordina conjuntos, pero no garantiza el menor consumo ni un excedente razonable. Capacidades máximas relativamente primas pueden producir un salto grande. Por ejemplo, capacidades 11 y 13, pedido 100: MCM 143 y objetivo 143, es decir, 43 prendas adicionales.

El MCM se calcula sobre las capacidades encontradas, que son capacidades confirmadas por una búsqueda heurística, no óptimos geométricos demostrados. La cantidad se toma de `orden[0]` y hay un valor alternativo 100: debe obtenerse de la solicitud P1 validada, sin depender de su posición ni sustituir datos ausentes.

**Propuesta:** identificar tres políticas claramente: pedido exacto con residual; completar capas en una sola tela; sincronizar capas completas entre telas. Antes de ejecutar el plan final, mostrar cantidad resultante, extras, repeticiones y consumo por tela.

Para optimizar MCM, comparar varias capacidades geométricamente confirmadas, incluyendo algunas inferiores al máximo. Una capacidad menor puede reducir el excedente y el consumo global. No se asumirán válidos esos candidatos sin verificar sus acomodos. No se cambiará automáticamente a otro modo si el usuario eligió MCM.

Fuentes: `src/core/orquestador.js`, `src/core/orquestadorAncla.js`, `src/core/ancla/geometriaMatematica.js` y `src/core/ancla/buscadorCapacidad.js`.

### D. Las reglas de validación no son iguales en todas las rutas

El guardado de planes vinculados exige pedido exacto cuando no hay redondeo. El registro automático de historial valida producción igual o superior al pedido, pero no exige esa igualdad según el mismo indicador de redondeo. Ambas rutas restringen las plantillas a estándar/residual y como máximo dos por grupo. El guardado vinculado permite como máximo dos vinculaciones de tela.

También hay diferencias de rango: la pantalla admite una cantidad P1 entera positiva segura para JavaScript, mientras el guardado de planes impone varios límites de 1.000.000. Un plan puede calcularse y fallar después al persistir. Es un desacuerdo de contrato; no propongo otro tope arbitrario para ocultarlo.

**Propuesta:** una especificación compartida para cantidades, grupos, variantes y versiones del resultado. Las comprobaciones imprescindibles se repetirán en Rust, pero con la misma semántica. Validar compatibilidad antes del cálculo y utilizar operaciones seguras para sumas, productos y MCM. La restricción de dos plantillas se mantiene para el caso base; cualquier ampliación debe actualizar cálculo, historial y guardado juntos.

Fuentes: `src-tauri/src/cut_plans.rs`, `Plan::validate`; `src-tauri/src/execution_history.rs`, `persist`; preparación de cantidad en `doliop-nesting.html`.

### E. La meta fija de P2 se aplica por plantilla

El rescate toma `cantidadFijaRelleno` como cantidad por cada plantilla y después la multiplica por sus repeticiones. Si el usuario pide 5 gorros y la plantilla estándar se repite 8 veces, colocar 5 en ese dibujo produce 40 gorros, antes de sumar el residual.

Hay una tensión real que no debe esconderse: para P1 de 100, capacidad 12, existen estándar × 8 y residual de 4. Si se quieren exactamente 5 gorros, una solución posible es estándar con 1 gorro × 5, estándar sin gorro × 3 y residual × 1. Son tres dibujos finales diferentes, aunque P1 mantiene dos acomodos base y los mismos nueve cortes físicos.

**Propuesta pendiente de decisión:** la cantidad fija será una meta global de prendas P2 completas, no una meta repetida en cada capa. Si se acepta permitir variantes de rescate, registrar su plantilla base y motivo, y agrupar únicamente variantes con SVG y cantidades realmente iguales. Si se exige siempre un máximo de dos SVG finales, explicar cuándo esa condición impide cumplir exactamente P2 y presentar alternativas; no fabricar extras silenciosamente.

En P2 de varias telas, la completitud se calcula sobre todos los moldes requeridos. Si una tela produce partes para 10 gorros y otra para 8, hay 8 gorros completos, no 18. Los gorros de prueba requieren sus cuatro paneles.

Fuente: `src/core/ancla/orquestadorRelleno.js`, `targetFijo`, `probarK` y `finalizarPlantilla`; `src/core/constructorReporte.js`, `calcularCompletitud`.

### F. El acomodo y las restricciones necesitan una única precedencia

La preparación reemplaza los giros de cada molde por la selección global de P1/P2, intersectada con el hilo del lienzo. El adaptador sí transporta giros por pieza al solver mediante `data-rotations`; el punto a revisar es cómo se construye esa lista frente a los giros guardados en SQLite.

La validación final comprueba contornos, límites y superposición. No constituye por sí sola una comprobación independiente de toda la separación mínima ni de todos los giros/hilo elegidos. Con R15, un borde compartido autorizado requiere una excepción explícita a la separación normal, no permitir cualquier contacto.

**Propuesta:** documentar la precedencia de giros guardados, opciones de ejecución e hilo del destino; cualquier ampliación de permisos debe ser explícita. Al reasignar un molde, recalcular giros y validez en el destino. Rehacer los acoplamientos R15 afectados: no trasladar parte de un supermolde conservando un borde compartido que ya no existe.

La etapa P2 actualmente vuelve a acomodar P1 y P2 juntos. No se afirmará que rellena un P1 inmóvil. Si se ofrece «conservar acomodo P1», será una política distinta, con resultados y tiempos comparados antes de elegir su valor predeterminado.

Fuentes: `src/scripts/nesting-preflight.js`, `src/engines/svgnest/adapter.js`, `src/core/validarPlano.js`, `src/core/ancla/orquestadorRelleno.js`.

### G. Separación, márgenes y franja devuelta deben distinguirse

`DoliopCanvases.geometry` descuenta márgenes y también `padding` del ancho y largo útiles. El motor recibe por separado `spacing` en milímetros entre piezas. Conviene aclarar si ese padding es reserva del contorno del lienzo o separación entre moldes, para evitar interpretar dos controles como la misma distancia.

La regla de franja aplica actualmente un umbral del 30 % y un mínimo de 15 mm. Cuando se devuelve esa franja, P2 se limita al espacio restante. Es una política de consumo, no una propiedad del algoritmo: debe conservarse o hacerse configurable con nombre, unidad y versión, no sustituirse silenciosamente.

Fuentes: `src/scripts/nesting-canvases.js`; `src/core/calculador/evaluadorFranja.js`; `src/scripts/nesting-plan-storage.js`.

### H. El consumo del rollo se calcula, pero todavía no se confirma como movimiento

El guardado vinculado suma `largo_bruto_corte_cm / 100 × repeticiones` para cada rollo y comprueba su metraje disponible. Guarda el vínculo de las plantillas al rollo, pero deliberadamente no descuenta `Rollo.restante`. El historial automático puede guardarse incluso sin vinculación a inventario.

Existe `RolloService.descontarMetraje`, pero la búsqueda de referencias no encuentra una llamada desde el flujo de ejecución/corte. Esa función aislada resta y limita el saldo a cero; no incorpora un movimiento trazable, una clave que impida descontar dos veces ni una transacción conjunta de movimiento y saldo. No basta conectarla tal cual para tener seguimiento fiable.

La edición manual del metraje sí modifica la fila Rollo, pero no registra el motivo ni el saldo anterior por ejecución. El esquema instalado no contiene una entidad de movimientos, reservas o consumos físicos confirmados.

**Propuesta:** distinguir cálculo, plan guardado, reserva opcional y corte físico confirmado. Solo la confirmación del corte descontará existencias. Esa operación registrará rollo, ejecución, plantillas/repeticiones realmente cortadas, metros, fecha, motivo y saldos antes/después, en una única transacción. Una identidad estable impedirá repetir el descuento al reintentar, reabrir o exportar. Las correcciones serán movimientos compensatorios trazables.

La incorporación de movimientos/reservas requiere una migración revisable. No existe hoy esa tabla y no se añade con este documento. Primero se implementará confirmación total por plan; cortes parciales o varias tandas requieren identificar también la tanda y limitar las repeticiones pendientes.

Fuentes: `src-tauri/src/cut_plans.rs`, encabezado y validación `consumption`; `src/services/db.js`, `RolloService.update` y `descontarMetraje`; `src/scripts/nesting-plan-storage.js`, estado «inventario sin descontar»; esquema real de SQLite.

## 4. Contrato propuesto para una ejecución

Se preparará una fotografía inmutable de los datos leídos de SQLite y de la configuración elegida para esa corrida:

- Pedido P1, talla, cantidad y P2 opcional distinto de P1.
- Moldes con identidad estable, geometría escalada a mm, cantidad por prenda y permisos efectivos.
- Grupos/mesas activos con identidad independiente, material SQL, dimensiones útiles y brutas, márgenes e hilo.
- Asignaciones por molde para esa ejecución; no cambiarán el catálogo por el simple hecho de mover una tarjeta.
- Política exacta/redondeo/MCM, meta global P2, R15 y tratamiento de franja.
- Resultado con plantillas distintas, repeticiones, conteos físicos por molde, completitud y consumo.

Para cada molde `m`, su cantidad física es la suma de sus instancias en cada plantilla multiplicada por las repeticiones correspondientes. Las prendas completas son el mínimo de `floor(cantidad_física(m) / piezas_por_prenda(m))` entre todos los moldes de ese producto y talla.

Sin redondeo se comprobará la cantidad exacta por cada molde P1, no solo el mínimo de prendas completas. Con redondeo se exigirá un objetivo común, sin dejar piezas sobrantes desparejadas entre telas. Las piezas P2 tendrán el mismo control independiente.

El tipo de tela seguirá siendo una restricción de producción: no mover piezas entre materiales diferentes solo para mejorar el porcentaje de uso. Cambiar el destino debe confirmar esa elección del usuario y revisar compatibilidad, no convertir la tela automáticamente.

### Seguimiento físico de rollos propuesto

- Consumo lineal por rollo: suma del largo bruto realmente cortado de cada plantilla en metros, multiplicado por sus repeticiones. Si dos grupos usan el mismo rollo, se agregan antes de comprobar y descontar.
- Ejemplo: rollo con 25 m, plantilla de 2 m × 8 y residual de 0,5 m × 1: consumo 16,5 m, saldo final 8,5 m. Guardar dos veces el plan no altera ese saldo; confirmar el mismo corte dos veces tampoco debe duplicar el consumo.
- El área de moldes útiles, la merma y P2 describen el aprovechamiento del segmento cortado; no son tres descuentos diferentes de metraje.
- Una franja que sigue físicamente en el rollo se excluye una sola vez del largo cortado. Los huecos y retazos ya separados no se devuelven como metros lineales del rollo; un inventario de retazos requiere dimensiones/contornos y origen propios.
- Un saldo insuficiente se rechaza antes de confirmar el movimiento; no se oculta recortando el saldo a cero. El rollo pasa a en uso o agotado de acuerdo con el saldo confirmado.
- Si hay reservas, varias propuestas podrán existir, pero la disponibilidad comprometida se consultará explícitamente. No se afirmará que guardar un plan ya protege ese metraje: hoy no lo reserva.

## 5. Ejemplos que servirán como aceptación

Estos son ejemplos matemáticos del contrato, no ejecuciones medidas ni resultados inventados para el historial.

| Pedido y capacidades | Política | Resultado esperado |
|---|---|---|
| 100 prendas; capacidad 12 | Exacto | Estándar 12 × 8 + residual 4 × 1 = 100; dos dibujos |
| 96 prendas; capacidad 12 | Exacto | Estándar 12 × 8 = 96; un dibujo |
| 7 prendas que caben juntas | Exacto | Una plantilla de 7; sin búsqueda de una capacidad mayor innecesaria |
| 100 prendas; capacidad 12 | Completar capas | 12 × 9 = 108; informar 8 extras |
| 100 prendas; capacidades 12 y 8 | Exacto en dos telas | Cada tela aporta partes de 100 prendas; no sumar 200 |
| 100 prendas; capacidades 12 y 8 | MCM | MCM 24; objetivo 120; 10 y 15 capas; 20 extras |
| 100 prendas; capacidades 11 y 13 | MCM actual | MCM 143; objetivo 143; advertir 43 extras antes de cerrar el plan |
| Capacidad confirmada 10 en ambas telas | Candidato alternativo para 100 | Objetivo 100 y 10 capas por tela, si ambos acomodos de 10 se verifican; comparar consumo |
| P1 estándar × 8; P2 fijo 5 | Rescate global | No convertir la meta 5 en 40; evaluar residual/variantes y explicar el conflicto con dos SVG |

## 6. Secuencia de implementación propuesta

### Fase 1. Especificación y casos reproducibles

Definir los contratos anteriores y registrar configuraciones de los productos reales de SQLite. Separar casos matemáticos deterministas de pruebas geométricas del solver. Comparar cantidades, consumo, piezas desparejadas y tiempos; no medir solo el porcentaje de aprovechamiento.

### Fase 2. Asignaciones consistentes

Extraer del HTML el estado y las decisiones de asignación. Aplicar el mismo flujo a P1 y P2, conservar cambios por talla y validar destinos activos. Reemplazar Anti-N después de adaptar todas las rutas de preparación. Separar «usar para esta ejecución» de «guardar como valor predeterminado del molde».

Primero se corregirá el uso de las dos posiciones actuales. La extensión a N mesas, especialmente varias de una misma tela, será una segunda ampliación con identificadores explícitos; no basta añadir otra tarjeta o quitar el límite del backend.

### Fase 3. Política de producción y MCM

Separar cálculo de capacidad y selección de objetivo productivo. La capacidad tendrá su acomodo confirmado. Construir escenarios exacto/capas/MCM y comparar consumo bruto, extras, número de capas y dibujos. Seleccionar según la política elegida; si existe tolerancia a extras, será una decisión del usuario, no una constante oculta.

Calcular MCM con enteros positivos validados y aritmética segura. Un intento geométrico fallido no demostrará que la cantidad es imposible; se conservará el mejor candidato válido y se identificarán límites de exploración.

### Fase 4. Rescate global y variantes, después de resolver su alcance

Distribuir la meta P2 entre los cortes físicos sin multiplicarla accidentalmente. Mantener conjuntos completos entre telas. Evaluar variantes únicamente si se aprueba esa ampliación; el backend actual todavía las rechaza cuando exceden estándar/residual por grupo.

Recalcular la comparación sin/con rescate sobre el acomodo final correspondiente. No reservar una franja para devolverla y después cobrarla o llenarla a la vez.

### Fase 5. Validación y SQLite

Unificar criterios entre el modelo de resultados, historial automático y planes vinculados. Guardar políticas efectivas, asignaciones, objetivo, variantes y razones de elección en un snapshot versionado dentro de SQLite.

El modelo actual contiene JSON de ejecución y del plan; esto es almacenamiento SQLite, no un catálogo en código. Si necesitamos consultar asignaciones o mesas sin leer snapshots completos, proponer una migración aditiva con entidades de configuración de lienzo y asignación de molde por ejecución. Sus nombres y relaciones se aprobarán antes de implementarla.

No se confundirá una configuración de mesa con la tabla `Lienzo`, que actualmente guarda una plantilla de resultado vinculada a un rollo. Los planes anteriores seguirán interpretándose con su versión original. Guardar o exportar no descontará stock.

### Fase 6. Comprobación y entrega en Tauri

Comprobar cálculo, guardado, reapertura, historial, SVG y PDF de la misma ejecución. Cada dibujo distinto tendrá su A4; las repeticiones seguirán siendo cantidades. Comparar contra los casos originales antes de empaquetar una versión nueva, conservando la anterior.

Las mejoras de caché, geometría y rendimiento se coordinarán con el primer plan; no se introducirán simultáneamente con una redefinición de cantidades sin poder atribuir la diferencia.

### Fase adicional. Movimientos de inventario, tras revisar su contrato

Proponer el esquema de movimientos ligado a Rollo/Ejecucion y la acción de confirmar corte. Implementar una operación nativa transaccional que registre el movimiento y actualice saldo/estado, con control de reintentos y disponibilidad. Separar el saldo del rollo del inventario futuro de retazos. Mostrar consumo previsto frente a confirmado en Rollos y Reportes, derivado de SQLite.

Esta fase es independiente de optimizar el solver: no se descontará tela por cada intento geométrico ni por exportar el mismo resultado.

## 7. Pruebas obligatorias antes de aceptar cambios

- Cambiar un molde P1 y uno P2 de destino: misma asignación en tarjeta, entrada y snapshot.
- Cambiar talla/producto y volver: recuperar su propio borrador, sin mezclar idMolde de tallas distintas.
- Todos los moldes P1 en una única posición activa, incluida la segunda; sin validar una tela vacía no usada.
- P2 asignado a una tela sin corte P1: explicar por qué no hay retazos disponibles y no lanzar un corte adicional oculto.
- Cantidad por prenda mayor que uno, varias telas y varias repeticiones: verificar cada molde y la completitud global.
- MCM con capacidades iguales, divisibles, relativamente primas y valores próximos al rango seguro; ningún desbordamiento ni objetivo sustituto 100.
- Pedido exacto, divisible, pequeño y residual; nunca duplicar plantillas idénticas.
- P2 fijo menor que el número de repeticiones y P2 en máximo; cuatro paneles completos por gorro y comparación de variantes si se autorizan.
- Transferir un molde ligado por R15: rehacer unión, comprobar giros/hilo/separación y conservar cantidades.
- Dimensiones editadas: advertencia y escala real; no bloquear por diferir del SVG original.
- Cancelar y volver a ejecutar: no alterar el snapshot anterior ni mezclar resultados.
- Fallo al guardar: conservar el resultado y explicar la causa, sin cambiar el pedido ni crear una base paralela.
- Reabrir y exportar: coincidencia de SVG, repeticiones, materiales, cantidades y consumo con SQLite.
- Confirmar un corte con plantilla repetida y residual: descontar el total una vez, conservar saldos antes/después y actualizar el estado del rollo.
- Reintento/doble clic, dos grupos en el mismo rollo y saldo insuficiente: ningún descuento duplicado ni saldo negativo; una operación fallida no deja medio movimiento guardado.
- Reservas/cortes parciales, si se autorizan: liberar o compensar con trazabilidad; nunca reponer huecos internos como longitud del rollo.

## 8. Reglas de calidad para implementar este plan

- Objetivo de módulos propios de hasta 500 líneas, excluyendo librerías externas y archivos generados. La extracción de lógica del HTML será gradual y comprobada; no se dividirán archivos artificialmente solo para cumplir un contador.
- Funciones pequeñas con una responsabilidad y decisiones de producción separadas de renderizado, solver y acceso SQL.
- Comprobación automática de formato, análisis estático y tamaño de archivos; documentar cualquier excepción necesaria.
- Datos del catálogo y ejecuciones únicamente en SQLite. Parámetros editables de reglas y preferencias pueden usar `Configuracion`; el algoritmo permanece en código y se guarda su configuración efectiva/versionada.
- Pruebas de conservación de cantidades, geometría e integración, no pruebas que solo repitan la implementación.

## 9. Decisiones que deben revisarse antes de modificar reglas

1. **MCM:** conservar «capas completas» como política explícita y presentar escenarios con capacidades alternativas confirmadas; definir si el usuario fija una tolerancia a extras.
2. **P2 fijo:** interpretar la meta como total del pedido; decidir si se permiten variantes de rescate cuando dos SVG finales no bastan para cumplirla exactamente.
3. **Asignación:** corregir primero P1/P2 con dos posiciones; luego, si se requiere, ampliar a N mesas compatibles y transferencias de instancias.
4. **Acomodo P1 durante P2:** decidir si puede reoptimizarse, como hoy, o si se ofrece un modo que conserve posiciones.
5. **Persistencia:** preferir snapshot versionado para reproducibilidad y añadir relaciones SQL de mesas/asignaciones solo cuando la necesidad de consulta lo justifique.
6. **Rollos:** descontar al confirmar corte físico; decidir si se necesitan reservas y tandas parciales en la primera implementación o como ampliación posterior.

El [MER actual y su comparación histórica](base-de-datos/MER-Y-CAMBIOS.md) describe lo que existe hoy. Las posibles entidades de asignación/mesa de este plan todavía no existen y no se dibujarán como si ya estuvieran implementadas.
