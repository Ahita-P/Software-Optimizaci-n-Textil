# Prompt técnico: el límite de "máximo 2 plantillas" se está aplicando a órdenes multi-molde (debería ser exclusivo del caso de 1 solo molde), y falta maximizar piezas por capa antes de doblar

## Contexto

Anexo a los documentos ya existentes:
- `plan-arquitectura-nesting-textil.md`
- `prompt-nesting-textil-svgnest.md`
- `prompt-fix-bug-nesteo-residual.md` (Bug 1)
- `prompt-fix-bug-lienzos-insuficientes.md` (Bug 2/3: no converge)
- `prompt-fix-regla-priorizacion-demanda.md` (Bug 4: cuello de botella por molde de baja demanda)

Nueva evidencia que **precisa** el diagnóstico del Bug 3 y agrega un problema adicional de calidad de packing.

## Evidencia observada

- **Orden:** 200 piezas totales, multi-molde (varios productos).
- **Lienzo 1 ("Tizada Principal"):** **50 capas (dobleces)**, **1 pieza por capa** → 50 piezas producidas. Aprovechamiento: **10.4%**. Merma: **89.6%**. Largo de corte: 0.48 m × 50 capas = 24 m de tela para producir 50 unidades de un solo molde.
- **Lienzo 2 ("Tizada Remanente 1"):** 1 capa, 22 piezas (combinación de varios moldes), 63.7% de aprovechamiento.
- **Total ubicado: 50 + 22 = 72 de 200 piezas solicitadas.** El sistema vuelve a detenerse en **exactamente 2 lienzos**, igual que en el caso anterior (62/160), y el usuario nuevamente identifica el mismo patrón: **parece haber un límite literal a generar única y exclusivamente 2 lienzos**, sin importar cuántos moldes distintos componen la orden ni cuánto falte por cubrir.

## Diagnóstico (dos problemas distintos, ambos presentes en esta evidencia)

### Problema A — El límite de "máximo 2 plantillas" se está aplicando fuera de su caso de uso correcto

El plan de arquitectura define explícitamente este límite **solo para el caso de un único molde en toda la orden**:

> *Fase 1, criterio de aceptación: "con cualquier Q, el resultado nunca debe tener más de 2 plantillas distintas cuando hay un solo molde en la orden."*

Esta regla es correcta **únicamente** para ese caso particular (un molde, capacidad C, estándar + residual). **No debe generalizarse** a órdenes con múltiples moldes/productos. Si el código que decide "cuántas plantillas generar" no está verificando primero cuántos moldes distintos componen la orden, y aplica el límite de 2 plantillas como si fuera una regla universal del sistema, eso explica exactamente el síntoma reportado dos veces ahora (con 160 y con 200 piezas, en ambos casos multi-molde, en ambos casos exactamente 2 lienzos sin cubrir el total).

**Corrección:** el límite de 2 plantillas debe estar condicionado explícitamente a `cantidad_de_moldes_distintos_en_la_orden === 1`. Para cualquier otro caso (2 o más moldes), el número de plantillas es una salida del algoritmo (Fase 3, 4, 5) y **no tiene un tope fijo** — debe seguir generando tantas familias de plantillas (ancla, relleno, remanente, pool) como sea necesario hasta cubrir el pedido o hasta que el `waste_threshold` justifique dejar algo como `unplaced_pieces`.

### Problema B — No se está maximizando la cantidad de piezas por capa antes de recurrir a más dobleces

El objetivo del sistema (aclarado ahora explícitamente) es: **maximizar la cantidad de moldes que entran en una sola capa, y minimizar la cantidad de capas/dobleces necesarios, llegando igual a cubrir el 100% del pedido.** Doblar la tela 50 veces para cortar 1 sola pieza por doblez es exactamente lo opuesto a esto — es un uso ineficiente del proceso de corte (más tiempo, más manipulación física de la tela) aunque el aprovechamiento de MATERIAL fuera aceptable, y en este caso ni siquiera lo es (10.4%).

**Causa probable:** al construirse la plantilla ancla para el molde de mayor demanda (posiblemente como resultado de la regla de priorización por demanda ya propuesta en `prompt-fix-regla-priorizacion-demanda.md`), el sistema aisló ese molde y lo nesteó **sin intentar maximizar cuántas copias de ese mismo molde entran físicamente en una sola capa** — se conformó con 1 pieza y compensó la cantidad total repitiendo capas, en lugar de buscar primero cuántas unidades de ese molde caben lado a lado en el lienzo completo (Fase 0: encontrar la capacidad real `C`, "incrementando de a 1", tal como ya especifica el plan para el caso de un solo molde — este mismo principio debe aplicarse también cuando se aísla un molde dentro de una plantilla multi-molde).

**Aclaración importante para no reintroducir el Bug 4:** priorizar por demanda (evitar que un molde de baja cantidad limite las capas de la plantilla principal) **no significa** aislar al molde de mayor demanda en una plantilla de una sola pieza. Significa que ese molde debe definir la estructura/cantidad de repeticiones de la plantilla ancla, pero la plantilla ancla debe seguir intentando **combinar tantas piezas como sea físicamente posible por capa** — ya sea múltiples copias del mismo molde de alta demanda, y/o combinado con otros moldes compatibles (de alta o media demanda) que no generen cuello de botella.

## Tarea a resolver

1. **Condicionar el límite de "máximo 2 plantillas" exclusivamente al caso de 1 solo molde en la orden.** Para 2+ moldes, remover cualquier tope fijo de cantidad de plantillas — el número de familias de plantillas (ancla, relleno, remanente) debe ser una salida dinámica del algoritmo, nunca una constante.
2. **Antes de fijar cualquier plantilla (ancla, residual, o de un molde aislado), maximizar la cantidad de piezas que entran en una sola capa**, usando el ancho y alto completos del lienzo. Esto aplica tanto si la plantilla es de un solo molde como si combina varios: se debe buscar la composición de mayor densidad posible por capa antes de decidir cuántas capas hacen falta para cubrir la cantidad total.
3. **Agregar una validación de calidad de packing como salvaguarda:** si una plantilla resultante tiene un aprovechamiento por debajo de un umbral razonable (a definir/calibrar, ej. muy por debajo del aprovechamiento típico de otras plantillas de la misma orden), el sistema debe tratarlo como una señal de que el packing no maximizó piezas por capa, y reintentar la construcción de esa plantilla antes de aceptarla como resultado final — no aceptar un layout con 89.6% de merma como válido cuando hay piezas de sobra del mismo molde para llenar ese espacio.
4. **Verificar que, al remover el límite de 2 plantillas para multi-molde, el ciclo de generación de lienzos (Bug 3) efectivamente continúe** generando las familias de plantillas que hagan falta (vía Fase 3/4/5) hasta cubrir las 200 piezas del caso de evidencia, sin necesidad de que el usuario detenga el proceso manualmente.

## Qué NO hacer al resolver esto

- No "arreglar" este caso puntual subiendo el aprovechamiento mínimo aceptado solo para este molde — la corrección debe ser general: maximizar piezas por capa es un paso obligatorio para *cualquier* plantilla, no un parche para este caso.
- No reintroducir el Bug 4 (cuello de botella) tratando de "combinar todo en una sola plantilla gigante" sin criterio — la prioridad por demanda (Bug 4) y la maximización de piezas por capa (este documento) son dos reglas complementarias, no contradictorias: primero se decide qué moldes van juntos en la plantilla ancla (evitando cuellos de botella), y luego, dada esa composición, se maximiza cuántas veces/piezas de esa composición entran por capa.
- No asumir que "menos capas siempre es mejor" sin mirar el aprovechamiento — el objetivo real, como lo definió el usuario, es maximizar piezas por capa Y llegar a cubrir el 100% del pedido; minimizar capas es una consecuencia de maximizar piezas por capa, no un objetivo aislado que se pueda perseguir sacrificando piezas sin ubicar.

## Test de regresión sugerido

Con el mismo caso de evidencia (200 piezas, multi-molde):
- Ninguna plantilla individual debe aceptarse con una cantidad de piezas por capa menor a la capacidad real máxima de ese molde (o combinación) en el lienzo — verificable comparando contra cuántas piezas de ese mismo molde caben calculando manualmente el área disponible.
- El número total de plantillas generadas no debe estar limitado a 2 cuando la orden tiene más de un molde.
- La suma de piezas ubicadas en todos los `sheets` más `unplaced_pieces` debe ser igual a 200.
