# Prompt técnico: regla faltante — un molde de baja demanda no debe limitar las capas/repeticiones de toda la plantilla ancla

## Contexto

Este documento es un **anexo** a los ya existentes:
- `plan-arquitectura-nesting-textil.md` (Fase 3: "múltiples moldes de prioridad 1 combinados"; Fase 5: reflujo y consolidación de remanentes)
- `prompt-nesting-textil-svgnest.md` (R2, R3, R5)
- `prompt-fix-bug-nesteo-residual.md` y `prompt-fix-bug-lienzos-insuficientes.md` (bugs 1 y 3, ya documentados)

Se identificó un **mecanismo concreto** que probablemente es la causa raíz (o una causa importante) del Bug 3 (el sistema no converge a una solución completa) cuando la orden combina **varios moldes de prioridad 1 con demandas totales muy distintas entre sí**.

## Evidencia observada

- **Lienzo 1 ("Tizada Principal"):** 3 capas (doblez), 17 piezas por capa → **51 piezas producidas**.
- **Pedido total:** 200 piezas.
- El sistema generó solo 3 capas de esta plantilla y no continuó generando más, dejando 149 piezas sin cubrir por esta vía (y presumiblemente atascado intentando resolver el resto, lo cual conecta con el Bug 3 ya documentado: el proceso no converge y el usuario debe detenerlo manualmente).

## El problema (mecanismo de cuello de botella)

Cuando la plantilla ancla combina **N moldes distintos en una sola composición fija que se repite como capas**, el número máximo de capas que esa plantilla puede repetirse queda determinado matemáticamente por el molde **más restrictivo**:

```
max_capas_posibles = min( floor(cantidad_total_solicitada(molde_i) / cantidad_por_capa(molde_i)) )
                      para todos los moldes i incluidos en esa plantilla
```

Si la combinación elegida en la Fase 3 incluye un molde cuya **cantidad total solicitada es baja** en comparación con los demás moldes de la mezcla (aunque sea con una cantidad pequeña por capa, ej. 1 o 2 unidades), ese molde se agota mucho antes que el resto y **trunca las capas de toda la plantilla**, aunque el resto de los moldes en la mezcla tengan demanda de sobra para sostener muchas más repeticiones.

Esto explica el patrón observado: una plantilla con buen aprovechamiento por capa (62.5%) que sin embargo solo llega a 3 capas cuando el pedido total (200) exigiría muchas más — el algoritmo de combinación (Fase 3) probablemente está armando la mezcla en base a la **proporción de piezas por producto** (ej. 1-2-1) sin verificar cuál de los moldes incluidos tiene la **menor cantidad total absoluta**, y ese molde de baja demanda termina limitando todo.

## La regla que falta (propuesta a implementar)

**Priorización por demanda total al construir la plantilla ancla combinada (Fase 3):**

1. Antes de fijar la composición de la plantilla ancla, calcular para cada combinación candidata el `max_capas_posibles` (fórmula de arriba) y detectar cuál molde de la mezcla es el "cuello de botella" (el que da el mínimo).
2. Si el cuello de botella tiene una demanda total **desproporcionadamente menor** a la de los demás moldes de la mezcla (ej. su `max_capas_posibles` es mucho menor al que tendrían los demás moldes si se calculara cada uno por separado), el algoritmo debe **evaluar excluir a ese molde de la plantilla ancla que se repite muchas veces**, y resolverlo por una de estas vías (ya contempladas en el plan de arquitectura, pero no conectadas hoy con este criterio de decisión):
   - Tratarlo como material de **relleno** (Fase 4) sobre el espacio libre de otras plantillas ya definidas, si el espacio lo permite.
   - Darle **su propia familia de plantillas** (estándar + residual) si su cantidad lo justifica (Fase 5 / R3).
   - Consolidarlo directamente en el **pool de remanentes** si su cantidad es chica desde el principio (Fase 5 / R6).
3. La plantilla ancla que se va a repetir muchas veces (muchas capas) debe construirse priorizando los moldes de **mayor demanda total** entre sí, de forma que `max_capas_posibles` de esa plantilla sea lo más alto posible — es decir, el criterio de optimización de la Fase 3 no debe ser solo "qué combinación minimiza desperdicio por capa", sino también **"qué combinación permite repetir la plantilla la mayor cantidad de veces posible sin desperdiciar la capacidad de los moldes de alta demanda"**.
4. Esto no contradice R5 (combinar N moldes de prioridad 1) ni la proporción real 1-2-1 de moldes por producto — sigue siendo válido combinar varios moldes en una plantilla. La corrección es que la **decisión de combinación debe pesar la demanda total de cada molde**, no solo la proporción de piezas por unidad de producto, al decidir qué entra en la plantilla que se repite masivamente.

## Tarea a resolver

1. **Agregar, dentro de la búsqueda/optimización de la Fase 3**, el cálculo de `max_capas_posibles` para cada combinación candidata, identificando el molde cuello de botella.
2. **Agregar un criterio de decisión explícito**: si excluir al molde cuello de botella de la plantilla ancla (y resolverlo por relleno, familia propia, o pool de remanentes) permite que la plantilla ancla alcance un `max_capas_posibles` significativamente mayor — y por lo tanto cubra una porción mucho mayor del pedido total con menos plantillas distintas — el algoritmo debe preferir esa opción, mantenehiendo el doble objetivo ya establecido (minimizar cantidad de lienzos + minimizar desperdicio, con igual peso).
3. **No hardcodear qué molde se excluye ni un umbral fijo de "desproporción".** El criterio debe calcularse dinámicamente comparando `max_capas_posibles` de cada molde candidato entre sí (ej. si el cuello de botella permite 10x menos capas que el resto de moldes involucrados, es un caso claro de exclusión; el umbral exacto de "desproporcionado" debe ser un parámetro ajustable, no un valor fijo en el código, para poder calibrarlo con casos reales).
4. **Conectar esta lógica con el Bug 3 (convergencia):** parte de por qué el proceso "nunca encuentra una opción válida" puede ser que sigue intentando forzar al molde de baja demanda dentro de la plantilla ancla en sucesivos intentos, sin nunca considerar la alternativa de sacarlo de la mezcla. Verificar si corregir esta regla resuelve (parcial o totalmente) la falta de convergencia reportada en `prompt-fix-bug-lienzos-insuficientes.md`.
5. **Test de regresión sugerido:** una orden con 3+ moldes de prioridad 1, donde uno tenga una cantidad total mucho menor que los demás (ej. Molde A=150, Molde B=140, Molde C=6), verificar que:
   - La plantilla ancla se construye priorizando A y B (los de mayor demanda), alcanzando el máximo de capas que ambos permitan en conjunto.
   - El molde C (baja demanda) no aparece en cada una de esas capas repetidas masivamente — se resuelve por relleno, familia propia, o pool de remanentes, según corresponda.
   - El total de piezas ubicadas + `unplaced_pieces` sigue sumando exactamente el total solicitado (296 en el ejemplo), sin piezas perdidas por el camino.

## Qué NO hacer al resolver esto

- No fijar un umbral de "demanda mínima para entrar en la plantilla ancla" como número hardcodeado (ej. "si tiene menos de 10 unidades, se excluye") — debe ser relativo a los demás moldes de la combinación evaluada, calculado dinámicamente.
- No excluir automáticamente cualquier molde de prioridad 1 con baja cantidad sin antes evaluar si igual conviene incluirlo (a veces un molde de baja cantidad no genera cuello de botella real si su `max_capas_posibles` igual es alto en términos absolutos — el criterio es la comparación relativa, no la cantidad absoluta por sí sola).
- No perder de vista que el molde excluido de la plantilla ancla sigue siendo parte del pedido — debe seguir su propio camino (relleno, familia propia, o pool) hasta quedar completamente resuelto o reportado en `unplaced_pieces` según el `waste_threshold`.
