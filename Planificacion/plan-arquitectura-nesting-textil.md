# Plan de arquitectura: Sistema de nesting textil por producto sobre SVGnest (desde cero)

## Punto de partida

- Base: **SVGnest sin modificar** (el algoritmo NFP/genético de nesting tal como está). No se debe tocar ni reescribir el core de SVGnest.
- Todo lo nuevo se construye como una **capa de orquestación externa** que usa a SVGnest como una función/servicio: "dado un conjunto de piezas y un lienzo, dame el mejor acomodo posible". SVGnest resuelve el problema geométrico; la capa de orquestación resuelve el problema logístico (cuántos lienzos, con qué piezas, cuántas veces se repite cada uno, qué se hace con el sobrante).
- **Regla de oro (doble):**
  1. Se llama a SVGnest **una vez por cada layout distinto que necesita calcular**, nunca una vez por cada lienzo físico repetido (repetir = marcar un contador, no re-ejecutar).
  2. Toda composición de piezas **distinta** a una ya calculada (y no encontrada en caché) **sí requiere su propia llamada real** — nunca se deriva copiando y recortando el layout de otra plantilla.
  Ver sección "Errores a NO repetir" — ambos son bugs reales ya detectados en el intento anterior, y son opuestos entre sí.
- **Regla de ancla única:** en cada ejecución solo puede existir **1 producto de prioridad 1** (el ancla). Nunca 2 productos ancla combinándose en la misma plantilla. Esto simplifica todo el diseño: no hace falta buscar combinaciones óptimas entre múltiples anclas, solo calcular la capacidad del lienzo en función de un único producto.
- El sistema nestea **por producto completo** siempre que sea posible (unidades de producto, no moldes sueltos tratados de forma independiente), salvo cuando distintos moldes de un mismo producto pertenecen a telas distintas (ver Fase 5 / R10).

---

## Arquitectura en capas

```
┌─────────────────────────────────────────────┐
│  Capa 5: Reporte / Salida                     │  → product_completion, unplaced_pieces (R8)
├─────────────────────────────────────────────┤
│  Capa 4: Orquestador de remanentes            │  → consolidación, pool, recursividad (R3, R6, R7)
├─────────────────────────────────────────────┤
│  Capa 3: Orquestador de plantillas por ancla  │  → ancla única + relleno por prioridad (R1, R2)
├─────────────────────────────────────────────┤
│  Capa 2: Partición por tela                   │  → agrupar por fabric_id, 1 sub-orden por tela (R10)
├─────────────────────────────────────────────┤
│  Capa 1: Expansión de input                   │  → producto → molde (R8)
├─────────────────────────────────────────────┤
│  Capa 0: SVGnest (motor NFP, sin modificar)   │  → "¿cómo encajan estas piezas en este lienzo?" + caché
└─────────────────────────────────────────────┘
```

Cada capa solo debe conocer la interfaz de la capa inmediatamente inferior, no sus detalles internos. Esto permite testear cada capa por separado. Nótese que la **partición por tela (Capa 2) envuelve** a las capas 3-5: cada grupo de tela corre su propia instancia de las capas 3-5 de forma independiente.

---

## Fases de construcción (orden recomendado)

### Fase 0 — Wrapper mínimo sobre SVGnest + caché
**Objetivo:** tener una función `nestOnce(pieces[], canvas) → { placements[], waste_percent, unplaced[] }` que sea el único punto de contacto con SVGnest en todo el sistema.
- Requisito: debe ser **determinística en su interfaz** (misma entrada de piezas y lienzo → se trata como una sola ejecución, no se re-invoca "por las dudas").
- Requisito: debe soportar los flags de **R4** (ángulos de rotación permitidos por pieza, `allow_mirror` por pieza) como parámetros de entrada — si SVGnest no los soporta nativamente, este wrapper debe filtrar/restringir las orientaciones antes de pasarlas al motor.
- Requisito: debe incluir una **capa de caché** con clave `(product_id, cantidad_de_unidades, fabric_id)` (o `(composición_de_piezas, canvas)` para el caso genérico del pool de remanentes). Antes de invocar al motor real, `nestOnce` consulta el caché; si hay resultado guardado, lo reutiliza sin recalcular.
- Entregable de la fase: tests que confirmen que `nestOnce` da un resultado estable, respeta rotación/espejo restringidos, y que una segunda llamada con la misma clave devuelve el resultado cacheado (verificable con un contador de invocaciones reales al motor).

### Fase 1 — Expansión de producto a molde (R8)
**Objetivo:** aceptar input en formato `order: [{product, quantity}]` + `product_definitions`, y expandirlo a una lista plana de moldes con cantidad individual.
- Requisito: el código de expansión debe ser genérico para **N productos con M moldes cada uno** (sin límites ni nombres hardcodeados).
- Requisito: cada molde expandido conserva referencia a: producto de origen, `qty_per_unit`, prioridad heredada del producto, y `fabric_id`.
- Entregable: test con al menos 3 productos heterogéneos (Polo, Short, Gorro — ver datos semilla).

### Fase 2 — Partición por tela (R10)
**Objetivo:** agrupar los moldes ya expandidos (Fase 1) según su `fabric_id`, y preparar una sub-orden independiente por cada grupo.
- Algoritmo: particionar la lista de moldes por `fabric_id`; cada grupo lleva su propio `canvas` (dimensiones de esa tela).
- Requisito: esta fase **no decide nada de nesting** — solo separa el problema en sub-problemas independientes. Las Fases 3-6 se ejecutan **una vez por grupo de tela**, sin saber que existen otros grupos.
- Entregable: test con un producto que tenga al menos 1 molde en una tela distinta a la principal (ver ejemplo de Short con pieza estampada); verificar que se generan sub-órdenes separadas con sus canvases correctos.

### Fase 3 — Ancla única, multi-lienzo por producto (R1)
**Objetivo:** dado el producto ancla (único, prioridad 1) de un grupo de tela, con cantidad `Q`, generar la salida correcta de plantilla(s), nesteando por unidad de producto completo.
- Algoritmo:
  1. **Intento directo:** nestear la cantidad completa `Q` de una sola vez. Si cabe entera en un lienzo con espacio de sobra → 1 sola plantilla, fin.
  2. **Si no cabe:** calcular la **capacidad máxima real `C`** (unidades completas de producto que caben en un lienzo).
  3. Calcular `repeticiones = floor(Q / C)`, `sobrante = Q % C`.
  4. **Plantilla estándar:** layout de `C` unidades, calculado una sola vez, repetida `repeticiones` veces como dato.
  5. **Plantilla residual (si `sobrante > 0`):** nesteo independiente y real con `sobrante` unidades — nunca derivado copiando/recortando la plantilla estándar (ver advertencia crítica).
- **Criterio de aceptación:** con cualquier `Q`, el resultado nunca debe tener más de 2 plantillas cuando solo hay un producto ancla en el grupo de tela (sin relleno todavía).
- **⚠️ Advertencia crítica (bug real detectado):** el layout del lienzo residual **NO se obtiene copiando el layout de la plantilla estándar y eliminando unidades sobrantes** (ni por molde individual, ni por "unidades de producto completas borradas de derecha a izquierda"). Esto fue observado en producción: un lienzo residual resultó ser una copia recortada de otro lienzo, con huecos enormes y solo 41.8% de aprovechamiento — el nesting irregular (NFP) entrelaza piezas de distintas unidades para ahorrar espacio, no las coloca en bloques limpios y removibles. **Regla general: toda composición de piezas distinta a una ya calculada (y no encontrada en caché, ver Fase 0) requiere su propia llamada real a `nestOnce`.**

### Fase 4 — Relleno de espacio libre con prioridades 2+ (R2)
**Objetivo:** una vez definidas las plantillas del ancla (Fase 3) y sus repeticiones, evaluar el espacio libre de cada una y rellenar con productos de prioridad 2, luego 3, etc.
- Requisito: el relleno debe re-nestear la plantilla completa (no solo insertar en el hueco más obvio) cada vez que cambia su composición.
- Requisito: un producto de relleno puede distribuirse entre múltiples lienzos distintos del ancla (no se limita a un solo tipo de plantilla).
- Requisito: el relleno también puede ser por producto completo (ej. rellenar con Shorts) o por molde individual si el producto de relleno no cabe completo — evaluar ambas posibilidades y usar la que mejor aproveche el espacio.

### Fase 5 — Reflujo y consolidación de remanentes (R3 + R6)
**Objetivo:** cuando un producto de relleno no cabe (ni una unidad) en el espacio libre del ancla, y su cantidad justifica una plantilla propia (aplicando Fase 3 sobre ese producto de relleno), el remanente de esa plantilla propia se consolida junto con el remanente del ancla (que ya no puede "estirarse", pues el ancla se agotó) en un **pool común**.
- Requisito: el pool de remanentes se re-nestea reutilizando la Fase 3 sobre el pool (recursión, no lógica separada) — si el pool no cabe en un lienzo, se generan más lienzos de remanentes (R6).
- Requisito: esta consolidación debe poder repetirse recursivamente si el pool en sí genera nuevos remanentes.
- **Nota de diseño:** el disparador de esta fase ya NO es "dos productos ancla creciendo por separado" (eso no puede ocurrir bajo la regla de ancla única) — es siempre "remanente del ancla + remanente/sobrante de un producto de relleno".

### Fase 6 — Umbral de tolerancia (R7)
**Objetivo:** antes de generar un lienzo nuevo solo por un remanente pequeño, comparar el área que ocuparía contra `waste_threshold_percent`. Si está por debajo, no generar el lienzo y reportar esas piezas en `unplaced_pieces`.
- Este es el **último filtro** dentro de cada grupo de tela, aplicado después de que las fases anteriores ya intentaron ubicar todo.

### Fase 7 — Consolidación entre grupos de tela + Reporte final (R10 + R8)
**Objetivo:** combinar los `sheets` de todos los grupos de tela (Fase 2) en un solo resultado final, etiquetados con su `fabric_id`, y calcular `product_completion` mirando todos los grupos en conjunto (un producto completo necesita piezas suficientes de TODOS sus moldes, sin importar de qué tela provengan).
- Requisito: el `limiting_mold` de un producto puede provenir de cualquier grupo de tela.

### Fase 8 — Panel de administración (R9)
**Objetivo:** interfaz para gestionar `product_definitions` (moldes, productos, relaciones, `qty_per_unit`, `fabric_id`, restricciones geométricas) sin tocar código, con persistencia, cargada inicialmente con los 3 productos semilla (Polo, Short, Gorro).
- Esta fase es independiente del resto (es solo la capa de captura de datos) y puede desarrollarse en paralelo a las Fases 3-7.

---

## Requisitos transversales (aplican a TODAS las fases)

1. **Nada de casos hardcodeados.** Ninguna fase debe tener lógica condicional basada en nombres de producto, cantidad fija de moldes, cantidad fija de productos, o nombres de tela. Todo se lee de la estructura de datos de entrada.
2. **SVGnest se invoca por composición distinta, no por lienzo físico ni por producto en abstracto.** Si un layout se repite N veces, se llama a `nestOnce` una vez y se marca `repetitions: N`. Si una composición es nueva (no está en caché), sí se invoca una vez, real.
3. **Cada fase debe ser testeable de forma aislada**, con inputs sintéticos, sin depender de que las fases anteriores/posteriores estén implementadas (usar mocks de `nestOnce` donde haga falta).
4. **La salida siempre usa la misma estructura** (`sheets[]` con `fabric_id`, `unplaced_pieces[]`, `product_completion[]`) sin importar cuán simple o compleja sea la orden de entrada.
5. **Los tests de validación construidos durante el diseño (ver documento de restricciones) deben pasar en cada fase relevante**, no solo al final.
6. **Regla de ancla única:** ninguna fase debe contener lógica para "combinar 2+ productos de prioridad 1" — si aparece esa necesidad en el código, es una señal de que se está violando esta regla de diseño.

---

## Suite de pruebas obligatoria por número de lienzos resultantes

Además de los tests por fase, el sistema debe tener una suite específica que verifique el **número total de plantillas (`sheets`) generadas**, usando como base de datos de prueba la proporción real de moldes por prenda: la mayoría de prendas tienen una relación de moldes del tipo **1-2-1** (ej: 1 Delantero, 2 Mangas, 1 Trasero), y como mucho **uno de esos factores llega a 3**. Los fixtures de prueba deben reflejar esta proporción realista, no cantidades arbitrarias sin relación al mundo textil real.

### Test Suite 1 — Resultado en 1 solo lienzo
- **Fixture:** 1 producto ancla cuya cantidad total, expandida a moldes (proporción 1-1-2 tipo Polo), quepa **completa** en un único lienzo sin sobrante.
- **Ejemplo:** 3 Polos (Delantero=3, Trasero=3, Manga=6), con capacidad de sobra en el lienzo.
- **Assert:** `sheets.length === 1`, `repetitions === 1`, `unplaced_pieces.length === 0`.

### Test Suite 2 — Resultado en exactamente 2 lienzos
- **Fixture:** 1 producto ancla con cantidad no múltiplo exacto de la capacidad del lienzo (ver Fase 3) → 1 plantilla estándar (repetida N veces) + 1 residual con el sobrante.
- **Ejemplo:** 97 Polos, capacidad 5 por lienzo → 19 repeticiones + 1 residual (2 polos).
- **Assert:** `sheets.length === 2`, la suma de `count * repetitions` coincide exactamente con lo solicitado, `unplaced_pieces.length === 0`.

### Test Suite 3 — Resultado en exactamente 3 lienzos
- **Fixture (caso de reflujo, ver Fase 5):** 1 producto ancla con cantidad grande (ej. 52 unidades) + 1 producto de relleno (prioridad 2) con cantidad que NO cabe como filler en la plantilla del ancla y genera su propia familia (ej. 15 unidades) — el remanente de ambos se consolida.
- **Assert:** `sheets.length === 3` (plantilla ancla, plantilla del relleno, remanente combinado), suma total de piezas correcta, `unplaced_pieces.length === 0` (salvo que se pruebe explícitamente el umbral de tolerancia de R7, en cuyo caso se testea por separado).

### Test Suite 4 — Multi-tela (R10)
- **Fixture:** 1 producto (ej. Short) con un molde en tela principal y otro en tela especial/estampada, con dimensiones de lienzo distintas para cada tela.
- **Assert:** los `sheets` resultantes están correctamente etiquetados por `fabric_id`, cada grupo respeta su propio `canvas`, y `product_completion` refleja correctamente la combinación de ambos grupos.

### Regla general de esta suite
Los tests no deben fijar de antemano CÓMO se compone cada lienzo — solo deben verificar: (a) el número total de `sheets`, (b) que la suma de piezas ubicadas + `unplaced_pieces` sea igual al total solicitado, y (c) que ninguna plantilla individual exceda la capacidad física de su lienzo. Fijar de más el resultado esperado (posiciones exactas, orden exacto) haría el test frágil y contradiría el principio de "no hardcodear casos".

---

## Errores a NO repetir (lecciones de intentos anteriores)

- ❌ **No** correr el motor de nesting una vez por cada lienzo/repetición esperando que dé resultados consistentes. Esto generó 4 lienzos en vez de 2 con un solo producto, por variabilidad del algoritmo genético de SVGnest. **Corrección:** calcular el layout UNA VEZ, repetir el resultado como dato, no como nueva ejecución.
- ❌ **No** generar el layout de un lienzo residual/remanente **copiando el layout de otra plantilla y borrando piezas o unidades sobrantes** (tampoco "de derecha a izquierda" ni ningún otro patrón de recorte). Esto fue observado en producción: un lienzo residual resultó ser una copia recortada de otro, con huecos enormes y solo 41.8% de aprovechamiento. **Corrección:** cada composición distinta necesita su propia llamada real a `nestOnce` (o resultado de caché válido para esa misma composición exacta). Este es el error inverso al anterior — no es "nunca recalcular", es "recalcular exactamente una vez por cada composición distinta, ni más ni menos", reutilizando caché cuando la composición ya se calculó antes.
- ❌ **No** implementar lógica para combinar 2+ productos de prioridad 1. La regla de ancla única elimina esta necesidad — si aparece en el diseño, es un error conceptual, no un caso válido a resolver.
- ❌ **No** mezclar la lógica de "cuántas unidades caben" con la lógica de "cuántos lienzos generar" en la misma función — deben ser responsabilidades separadas (Fase 0 vs Fase 3).
- ❌ **No** asumir un número fijo de moldes por producto, de productos en la orden, o de telas (`fabric_id`) distintas, en ninguna parte del código.
- ❌ **No** dejar que el desperdicio pequeño genere lienzos extra sin pasar primero por el filtro de `waste_threshold` (Fase 6 debe ser el último paso dentro de cada grupo de tela, no algo opcional).
- ❌ **No** implementar todas las fases de una sola vez sin tests intermedios — el orden de fases de este documento existe para poder validar incrementalmente y detectar bugs como los anteriores antes de que se acumulen.

---

## Orden sugerido de entrega (para ir validando contigo)

1. Fase 0 + Fase 1 → probar con el caso mínimo (1 producto, ej. 97 Polos → 2 plantillas) y verificar que el caché funciona (contador de invocaciones reales).
2. Fase 2 → probar partición por tela con el caso de Short + pieza estampada (aunque las Fases 3+ aún no estén implementadas, mockeando su resultado).
3. Fase 3 → probar el caso mínimo completo (Fase 0+1 ya cubre esto, aquí se valida integrado con Fase 1/2 de expansión).
4. Fase 4 + Fase 5 → probar el caso de ancla + relleno con reflujo de remanentes (Test Suite 3).
5. Fase 6 → probar el umbral de tolerancia con un remanente deliberadamente pequeño.
6. Fase 7 → probar el caso multi-tela completo de principio a fin (Test Suite 4) y la completitud de producto combinando grupos.
7. Fase 8 → panel de administración, cargable en paralelo desde el inicio si el equipo lo permite.

Cada entrega debe venir acompañada de sus tests pasando, antes de avanzar a la siguiente fase.
