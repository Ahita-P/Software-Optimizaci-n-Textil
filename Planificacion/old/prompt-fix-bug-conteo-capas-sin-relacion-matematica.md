# Prompt técnico: el número de capas generadas no tiene relación matemática con la cantidad de piezas restantes — exigir trazabilidad del cálculo, no otra corrección a ciegas

## Contexto

Anexo a los documentos ya existentes:
- `plan-arquitectura-nesting-textil.md`
- `prompt-nesting-textil-svgnest.md`
- `prompt-fix-bug-nesteo-residual.md` (Bug 1)
- `prompt-fix-bug-lienzos-insuficientes.md` (Bug 2/3)
- `prompt-fix-regla-priorizacion-demanda.md` (Bug 4)
- `prompt-fix-bug-limite-2-lienzos-y-baja-densidad.md` (Bug 5)

**Estado:** según quien mantiene el sistema, ya se aplicaron correcciones a partir de los documentos anteriores. La evidencia nueva muestra que el problema central (el sistema no cubre el total del pedido y se detiene en una cantidad de lienzos/capas que no corresponde a la cantidad solicitada) **persiste**, con un patrón que ahora se puede describir con precisión matemática.

## Lógica esperada (confirmada como correcta — no es lo que hay que cambiar)

El comportamiento correcto, ya especificado en la Fase 1 del plan de arquitectura y confirmado por el usuario del sistema, es:

```
mientras queden piezas suficientes de CADA molde de la plantilla actual para llenar una capa igual a las anteriores:
    repetir la misma capa (misma composición, mismo layout) → repetitions += 1
cuando ya no alcanza para una capa completa igual a las anteriores:
    calcular qué piezas sobran de cada molde (el remanente real)
    generar UNA plantilla diferenciada ("residual") con exactamente ese remanente, nesteada de forma independiente (ver Bug 1)
si después de esa plantilla residual todavía sobran piezas de algún molde que no entró en el residual:
    generar la siguiente familia de plantillas necesaria (Fase 3/4/5), repitiendo este mismo ciclo
hasta que: total ubicado === total solicitado, o el remanente final esté por debajo de waste_threshold (→ unplaced_pieces)
```

Este ciclo es exactamente lo que ya se especificó como corrección en `prompt-fix-bug-lienzos-insuficientes.md` y `prompt-fix-bug-limite-2-lienzos-y-baja-densidad.md`. **Este documento no reemplaza esas correcciones — evidencia que, aplicadas o no, el síntoma final sigue sin resolverse**, y pide un nivel de verificación distinto: no otra hipótesis de causa, sino trazabilidad del cálculo real.

## Evidencia que demuestra que el número de capas NO se deriva de la cantidad real

- **Orden:** Polo-Delantero = 50, Polo-Trasero = 50, Polo-Manga = 100 (total = 200 piezas, proporción exacta 1:1:2).
- **Lienzo 1 ("Tizada Principal"):** 3 capas, 19 piezas/capa → 57 piezas producidas, 61.8% aprovechamiento.
- **Lienzo 2 ("Tizada Remanente 1"):** 1 capa, 18 piezas (composición mixta), 57.2% aprovechamiento.
- **Total ubicado: 57 + 18 = 75 de 200 piezas solicitadas.** Sin reporte de `unplaced_pieces` para las 125 restantes; el sistema se detiene ahí.

**El problema matemático:** si el Lienzo 1 combina los 3 moldes en una proporción cercana a la real (ej. ~5 Delantero + 5 Trasero + 9 Manga = 19 piezas/capa, que respeta aproximadamente la razón 1:1:2 del pedido), el número máximo de capas que deberían poder repetirse con esa composición, antes de que CUALQUIER molde se agote, es:

```
max_capas = min( floor(50/5), floor(50/5), floor(100/9) ) = min(10, 10, 11) = 10
```

El sistema generó **3**, no 10. Y no hay ninguna combinación razonable de una capa de 19 piezas, con un pedido de 200, que matemáticamente justifique detenerse en solo 3 repeticiones antes de pasar a un residual — y mucho menos que ese residual (18 piezas) sea la única plantilla adicional generada, dejando 125 piezas sin ubicar ni reportar.

**Conclusión:** el número de capas/plantillas que el sistema decide generar **no se está calculando a partir de `floor(cantidad_restante_por_molde / cantidad_por_capa)`**, como exige la lógica de la Fase 1. Se está generando a partir de algún otro valor — un valor fijo, un valor por defecto, una métrica del motor de nesteo que no corresponde (ej. cantidad de iteraciones del algoritmo genético, o algún parámetro de configuración de "capas máximas" no relacionado con la cantidad de piezas pedidas), o una condición de corte que no depende del stock real restante.

## Tarea a resolver (distinta de las anteriores: se pide diagnóstico instrumentado, no otra hipótesis)

Dado que ya se aplicaron correcciones basadas en varias hipótesis de causa (Bugs 1, 2/3, 4, 5) y el síntoma numérico persiste sin relación matemática clara, **la prioridad ahora es instrumentar el código para exponer, de forma verificable, de dónde sale el número de capas/repeticiones que efectivamente se generan**, en vez de proponer una sexta hipótesis a ciegas:

1. **Loggear (o exponer como campo de diagnóstico en la respuesta) el valor exacto de `max_capas` calculado ANTES de generar cada plantilla**, junto con las cantidades restantes de cada molde y la composición de la capa usada para ese cálculo. Con esto se puede confirmar si el cálculo llega a 10 (como debería, según la evidencia) y luego algo lo trunca a 3, o si el cálculo en sí mismo da 3 (en cuyo caso el bug está en cómo se calcula `max_capas`, no en un truncamiento posterior).
2. **Ubicar el punto exacto del código donde se decide "dejar de generar más capas de esta plantilla y pasar a la siguiente" (o directamente terminar el proceso).** Confirmar si esa decisión usa `cantidad_restante_por_molde`, o si usa cualquier otro valor (iteraciones del motor NFP, un límite de tiempo, un contador no relacionado con la demanda real).
3. **Confirmar si existe algún parámetro de configuración (global o por defecto) que limite la cantidad de capas o plantillas** — por ejemplo, algo como `max_capas_default = 3` usado como valor de respaldo cuando el cálculo real falla o no se ejecuta. Si existe, debe eliminarse o corregirse para que el cálculo real (`floor` de cantidades restantes) sea siempre la fuente de verdad.
4. **Una vez identificado el punto exacto de la desviación, corregirlo para que `max_capas` (o el equivalente para decidir cuántas veces repetir/generar una plantilla) se derive siempre y únicamente de las cantidades reales restantes de cada molde involucrado en esa plantilla**, sin importar el motivo original que hoy produce el valor incorrecto.
5. **Agregar un test de regresión que verifique la fórmula matemática directamente**, no solo el resultado final: dado un mock de `nestOnce` que devuelve una composición conocida (ej. 5D+5T+9M = 19 piezas), y cantidades restantes conocidas (50/50/100), el sistema debe calcular `max_capas = 10` — y si no lo hace, el test debe fallar señalando explícitamente el valor incorrecto obtenido, para que quede documentado qué parte del código no está usando la fórmula correcta.

## Qué NO hacer al resolver esto

- No proponer una nueva hipótesis de causa (una "corrección" más) sin antes exponer el valor real de `max_capas` que el sistema está calculando internamente. Ya se intentaron varias correcciones basadas en hipótesis (Bugs 1, 4, 5) y el síntoma persiste con un patrón que apunta a un error de cálculo puntual y verificable, no a una causa arquitectónica nueva.
- No ajustar manualmente el resultado de este caso puntual (por ejemplo, forzando que dé 10 capas para esta orden específica) sin corregir la fórmula general — el test de regresión del punto 5 debe validar la fórmula en abstracto, no el resultado de esta orden en particular.
- No dar por resuelto el bug con solo mostrar más capas en la salida, sin haber confirmado (vía logging/instrumentación) que el número mostrado efectivamente proviene del cálculo `floor(cantidad_restante / cantidad_por_capa)` y no de otro valor coincidente por casualidad.

## Pregunta que el diagnóstico instrumentado debe responder explícitamente

**¿De dónde sale el "3"?** Es la pregunta central que debe quedar respondida con evidencia de código/logs, no con una suposición nueva. Hasta que esa pregunta tenga una respuesta verificable, cualquier otra corrección propuesta corre el riesgo de repetir el patrón de las correcciones anteriores: parecer razonable, pero no tocar la causa real.
