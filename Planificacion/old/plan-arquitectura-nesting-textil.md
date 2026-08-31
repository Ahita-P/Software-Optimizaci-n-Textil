# Plan de arquitectura: Sistema de nesting textil sobre SVGnest (desde cero)

## Punto de partida

- Base: **SVGnest sin modificar** (el algoritmo NFP/genético de nesting tal como está). No se debe tocar ni reescribir el core de SVGnest.
- Todo lo nuevo se construye como una **capa de orquestación externa** que usa a SVGnest como una función/servicio: "dado un conjunto de piezas y un lienzo, dame el mejor acomodo posible". SVGnest resuelve el problema geométrico (¿cómo encajan estas piezas?); la capa de orquestación resuelve el problema logístico (¿cuántos lienzos, con qué piezas, cuántas veces se repite cada uno, qué se hace con el sobrante?).
- **Regla de oro:** la capa de orquestación llama a SVGnest **una vez por cada layout distinto que necesita calcular**, nunca una vez por cada lienzo físico repetido. Ver sección "Errores a NO repetir" al final — este fue el bug real ya detectado en el intento anterior.

---

## Arquitectura en capas

```
┌─────────────────────────────────────────────┐
│  Capa 4: Reporte / Salida                     │  → product_completion, unplaced_pieces
├─────────────────────────────────────────────┤
│  Capa 3: Orquestador de remanentes            │  → consolidación, pool, recursividad (R3, R6)
├─────────────────────────────────────────────┤
│  Capa 2: Orquestador de plantillas            │  → prioridades, relleno, multi-molde (R2, R5)
├─────────────────────────────────────────────┤
│  Capa 1: Expansión de input                   │  → producto → molde (R8), multi-lienzo (R1)
├─────────────────────────────────────────────┤
│  Capa 0: SVGnest (motor NFP, sin modificar)   │  → "¿cómo encajan estas piezas en este lienzo?"
└─────────────────────────────────────────────┘
```

Cada capa solo debe conocer la interfaz de la capa inmediatamente inferior, no sus detalles internos. Esto permite testear cada capa por separado.

---

## Fases de construcción (orden recomendado)

### Fase 0 — Wrapper mínimo sobre SVGnest
**Objetivo:** tener una función `nestOnce(pieces[], canvas) → { placements[], waste_percent, unplaced[] }` que sea el único punto de contacto con SVGnest en todo el sistema.
- Requisito: debe ser **determinística en su interfaz** (misma entrada de piezas y lienzo → se trata como una sola ejecución, no se re-invoca "por las dudas").
- Requisito: debe soportar los flags de **R4** (ángulos de rotación permitidos por pieza, `allow_mirror` por pieza) como parámetros de entrada — si SVGnest no los soporta nativamente, este wrapper debe filtrar/restringir las orientaciones antes de pasarlas al motor.
- Entregable de la fase: tests que confirmen que `nestOnce` da un resultado estable y que respeta rotación/espejo restringidos.

### Fase 1 — Un solo molde, multi-lienzo (R1)
**Objetivo:** dado 1 molde con cantidad `Q`, generar la salida correcta de plantilla(s).
- Algoritmo:
  1. Llamar a `nestOnce` con una cantidad suficientemente grande de copias del molde (o incrementando de a 1) para encontrar la **capacidad máxima real `C`** que cabe en un lienzo, y fijar ese layout como "plantilla estándar".
  2. Calcular `lienzos_completos = floor(Q / C)`, `sobrante = Q % C`.
  3. Si `sobrante > 0`, llamar a `nestOnce` **una segunda vez** (y solo una vez) con `sobrante` piezas para obtener el layout residual.
  4. Devolver máximo 2 entradas de plantilla: estándar (repetida `lienzos_completos` veces) + residual (si aplica).
- **Criterio de aceptación:** con cualquier `Q`, el resultado nunca debe tener más de 2 plantillas distintas cuando hay un solo molde en la orden.

### Fase 2 — Expansión de producto a molde (R8)
**Objetivo:** aceptar input en formato `order: [{product, quantity}]` + `product_definitions`, y expandirlo a una lista plana de moldes con cantidad individual, antes de pasar a Fase 1/3.
- Requisito: el código de expansión debe ser genérico para **N productos con M moldes cada uno** (sin límites ni nombres hardcodeados).
- Requisito: cada molde expandido conserva referencia a: producto de origen, cantidad requerida por unidad, y prioridad heredada del producto.
- Entregable: test con al menos 3 productos heterogéneos (ver caso de generalización ya definido).

### Fase 3 — Múltiples moldes de prioridad 1 combinados (R2 parcial + R5)
**Objetivo:** cuando hay N moldes de prioridad 1, encontrar la combinación óptima de cuántas piezas de cada uno entran en una plantilla estándar compartida.
- Algoritmo (a alto nivel): búsqueda/optimización (puede ser heurística) que pruebe combinaciones de conteos por molde, evalúe con `nestOnce` si caben y qué desperdicio dejan, y elija la combinación que minimice desperdicio manteniendo consistencia con las proporciones de cantidades totales solicitadas.
- Requisito: debe generalizar sin asumir que solo hay 2 moldes de prioridad 1 (ver caso de validación con A y B, pero debe funcionar igual con 3+).

### Fase 4 — Relleno de espacio libre con prioridades 2+ (R2 completo)
**Objetivo:** una vez definidas las plantillas de prioridad 1 (Fase 3) y sus repeticiones, evaluar el espacio libre de cada una y rellenar con moldes de prioridad 2, luego 3, etc.
- Requisito: el relleno debe re-nestear la plantilla completa (no solo insertar en el hueco más obvio) cada vez que cambia su composición.
- Requisito: un molde de prioridad 2 puede distribuirse entre múltiples lienzos distintos (no se limita a un solo tipo de plantilla).

### Fase 5 — Reflujo y consolidación de remanentes (R3 + R6)
**Objetivo:** cuando un molde no cabe como relleno y su cantidad no se puede seguir "estirando" en el residual de otro molde ya agotado, generar su propia familia de plantillas, desacoplar el residual "huérfano", y consolidar todos los remanentes sueltos (de cualquier molde) en un pool común.
- Requisito: el pool de remanentes se debe re-nestear como si fuera una nueva "orden" con esos moldes y cantidades — reutilizando las Fases 1-4 sobre el pool (recursión, no lógica separada).
- Requisito: esta consolidación debe poder repetirse recursivamente si el pool en sí genera nuevos remanentes.

### Fase 6 — Umbral de tolerancia (R7)
**Objetivo:** antes de generar un lienzo nuevo solo por un remanente pequeño, comparar el área que ocuparía contra `waste_threshold_percent`. Si está por debajo, no generar el lienzo y reportar esas piezas en `unplaced_pieces`.
- Este es el **último filtro**, aplicado después de que todas las fases anteriores ya intentaron ubicar todo.

### Fase 7 — Reporte final (product_completion)
**Objetivo:** con el resultado consolidado de todas las fases, calcular por producto cuántas unidades completas se pueden armar (`completable`) y cuál es el molde limitante si no se completó el pedido.

---

## Requisitos transversales (aplican a TODAS las fases)

1. **Nada de casos hardcodeados.** Ninguna fase debe tener lógica condicional basada en nombres de producto, cantidad fija de moldes, o cantidad fija de productos. Todo se lee de la estructura de datos de entrada.
2. **SVGnest se invoca por layout, no por lienzo físico.** Si un layout se repite 10 veces, se llama a `nestOnce` una vez y se marca `repetitions: 10` — nunca se llama 10 veces esperando el mismo resultado.
3. **Cada fase debe ser testeable de forma aislada**, con inputs sintéticos, sin depender de que las fases anteriores/posteriores estén implementadas (usar mocks de `nestOnce` donde haga falta).
4. **La salida siempre usa la misma estructura** (`sheets[]`, `unplaced_pieces[]`, `product_completion[]`) sin importar cuán simple o compleja sea la orden de entrada.
5. **Los tests de validación construidos durante el diseño (ver documento de restricciones) deben pasar en cada fase relevante**, no solo al final.

---

## Suite de pruebas obligatoria por número de lienzos resultantes

Además de los tests por fase, el sistema debe tener una suite específica que verifique el **número total de plantillas (`sheets`) generadas**, usando como base de datos de prueba la proporción real de moldes por prenda: la mayoría de prendas tienen una relación de moldes del tipo **1-2-1** (ej: 1 Delantero, 2 Mangas, 1 Trasero), y como mucho **uno de esos factores llega a 3** (ej: 1 Delantero, 3 Mangas/paneles, 1 Trasero — prendas con piezas adicionales, pero es la excepción, no la norma). Los fixtures de prueba deben reflejar esta proporción realista, no cantidades arbitrarias sin relación al mundo textil real.

### Test Suite 1 — Resultado en 1 solo lienzo
- **Fixture:** 1 producto (o varios) cuyas cantidades totales, ya expandidas a moldes (con proporción 1-2-1), quepan **completas** en un único lienzo sin sobrante.
- **Ejemplo:** 3 Polos (Delantero=3, Trasero=3, Manga=6), donde el lienzo tiene capacidad de sobra para las 12 piezas.
- **Assert:** `sheets.length === 1`, `repetitions === 1`, `unplaced_pieces.length === 0`.

### Test Suite 2 — Resultado en exactamente 2 lienzos
- **Fixture A (un solo molde, ver Fase 1):** cantidad no múltiplo exacto de la capacidad → 1 plantilla estándar (repetida N veces) + 1 residual.
- **Fixture B (varios moldes con proporción 1-2-1, prioridad 1 única):** cantidad total de producto que no cabe completa en un solo lienzo, generando 1 plantilla estándar repetida + 1 residual con el sobrante de todos los moldes del producto juntos (no exige aún reflujo de R3 porque las proporciones se mantienen).
- **Assert (ambos fixtures):** `sheets.length === 2`, la suma de `count * repetitions` de todas las piezas coincide exactamente con lo solicitado, `unplaced_pieces.length === 0`.

### Test Suite 3 — Resultado en exactamente 3 lienzos
- **Fixture (caso de reflujo, ver Fase 5):** 2 moldes de prioridad 1 con proporción y cantidades tales que uno se agota antes que otro y no caben juntos como relleno (ej: el caso de validación A=52/B=15 ya definido, o un equivalente con proporción 1-2-1 realista, ej. Delantero=52/Manga=15 de un mismo producto con proporción rota intencionalmente para el test).
- **Assert:** `sheets.length === 3` (plantilla ancla 1, plantilla ancla 2, remanente combinado), suma total de piezas correcta, `unplaced_pieces.length === 0` (salvo que se pruebe explícitamente el umbral de tolerancia de R7, en cuyo caso se testea por separado).

### Regla general de esta suite
Para cada uno de los 3 casos anteriores, el test no debe fijar de antemano CÓMO se compone cada lienzo (eso lo decide el algoritmo) — solo debe verificar: (a) el número total de `sheets`, (b) que la suma de piezas ubicadas + `unplaced_pieces` sea igual al total solicitado, y (c) que ninguna plantilla individual exceda la capacidad física del lienzo. Fijar de más el resultado esperado (posiciones exactas, orden exacto) haría el test frágil y contradiría el principio de "no hardcodear casos".

---

- ❌ **No** correr el motor de nesting una vez por cada lienzo/repetición esperando que dé resultados consistentes. Esto generó 4 lienzos en vez de 2 con un solo molde, por variabilidad del algoritmo genético de SVGnest. **Corrección:** calcular el layout UNA VEZ, repetir el resultado como dato, no como nueva ejecución.
- ❌ **No** mezclar la lógica de "cuántas piezas caben" con la lógica de "cuántos lienzos generar" en la misma función — deben ser responsabilidades separadas (Fase 0 vs Fase 1).
- ❌ **No** asumir un número fijo de moldes por producto o de productos en la orden, en ninguna parte del código (ni siquiera en tests que no sean explícitamente el caso de validación).
- ❌ **No** dejar que el desperdicio pequeño genere lienzos extra sin pasar primero por el filtro de `waste_threshold` (Fase 6 debe ser el último paso, no algo opcional).
- ❌ **No** implementar todas las fases de una sola vez sin tests intermedios — el orden de fases de este documento existe para poder validar incrementalmente y detectar bugs como el anterior antes de que se acumulen.

---

## Orden sugerido de entrega (para ir validando contigo)

1. Fase 0 + Fase 1 → probar con el caso mínimo (1 molde, ej. 50 piezas).
2. Fase 2 → probar con Polo/Short (2 productos).
3. Fase 3 + Fase 4 → probar con el caso A/B (2 moldes prioridad 1, más un molde de relleno prioridad 2).
4. Fase 5 → probar el caso complejo completo (A=52, B=15, sin priorizar entre ellos, con reflujo de remanentes).
5. Fase 6 + Fase 7 → probar el caso de N productos heterogéneos con completitud de producto.

Cada entrega debe venir acompañada de sus tests pasando, antes de avanzar a la siguiente fase.
