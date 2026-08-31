# Prompt técnico: corregir bug de nesteo residual "copiado y recortado" (sistema de nesting textil sobre SVGnest)

## Contexto del proyecto

Este sistema es una capa de orquestación externa construida **sobre SVGnest sin modificar** (algoritmo NFP/genético de nesting). SVGnest resuelve "¿cómo encajan estas piezas en este lienzo?"; la capa de orquestación decide cuántos lienzos generar, con qué piezas, cuántas repeticiones, y cómo se gestionan los sobrantes.

Regla de oro ya establecida en el diseño: **SVGnest se invoca una vez por cada layout DISTINTO que se necesita, nunca una vez por cada lienzo físico repetido, y tampoco cero veces para un layout con composición distinta.**

## Bug ya detectado y corregido anteriormente (para contraste — NO reintroducir)

- **Síntoma:** el sistema corría el nesting una vez por cada repetición de la MISMA plantilla, generando resultados inconsistentes (ej. 4 lienzos en vez de 2 con un solo molde), por la variabilidad propia del algoritmo genético de SVGnest.
- **Solución aplicada:** calcular el layout una sola vez y repetir el resultado como dato (`repetitions: N`), nunca como nueva ejecución del motor.

## Bug actual (nuevo, opuesto al anterior — este es el que hay que resolver)

Al generar el lienzo residual/remanente de una plantilla (ej. "Tizada Remanente 1"), el sistema **no está corriendo un nesteo independiente**. En su lugar, está tomando el layout ya calculado para el lienzo estándar y **derivándolo por copia**: toma las posiciones del lienzo estándar y borra las piezas sobrantes que no corresponden a la cantidad real del residual, sin reacomodar las piezas restantes.

### Evidencia observada
- **Lienzo 1 (estándar):** 27 piezas bien acomodadas, aprovechamiento alto (nesting real).
- **Lienzo 2 ("Tizada Remanente 1"):** mismo layout exacto que el Lienzo 1, pero con piezas borradas y sin reacomodar → huecos enormes → 41.8% de aprovechamiento / 58.2% de merma.
- Esto no es nesting, es "copiar y borrar" (crop del layout ancla), y confirma que el lienzo residual no pasa por su propio `nestOnce`.

### Diagnóstico de causa raíz (a confirmar/corregir por quien implemente el fix)
En algún punto del código que genera la plantilla residual, en vez de llamar a la función de nesteo (`nestOnce(pieces[], canvas)`) con las piezas y cantidades reales de ESA plantilla, se está:
1. Reutilizando el array de `positions` ya calculado para la plantilla estándar, y
2. Recortando ese array a la cantidad de piezas del residual (slice/filter), sin volver a invocar el motor de nesting.

Esto probablemente ocurre porque se asumió (incorrectamente) que "ya tenemos un layout válido, solo hay que sacar piezas" — pero eso solo es correcto si las posiciones restantes siguen siendo un nesteo válido para esa cantidad menor, lo cual el algoritmo NFP no garantiza (de hecho casi nunca lo es, porque el layout estándar fue optimizado para la cantidad completa, no para la cantidad reducida).

## Distinción clave entre ambos bugs (para que quien resuelva esto no los confunda)

| | Bug anterior (ya corregido) | Bug actual (a corregir ahora) |
|---|---|---|
| Comportamiento | Corría el nesting una vez por cada repetición de la MISMA plantilla | NO corre el nesting para el lienzo residual — lo deriva copiando y recortando la plantilla estándar |
| Consecuencia | Resultados inconsistentes entre repeticiones idénticas, cómputo desperdiciado | Resultado pésimo (huecos enormes) para plantillas con composición distinta |
| Solución | Una sola plantilla estándar, repetida como dato (`repetitions: N`) | Cada plantilla DISTINTA (estándar, residual, cualquier remanente) necesita su propio nesteo independiente, con las piezas/cantidades reales de esa plantilla |

**Regla unificada que debe quedar codificada de forma explícita:** el nesting se corre **una vez por cada layout DIFERENTE que se necesite** — ni una vez por cada lienzo físico repetido de un mismo layout (bug anterior), ni cero veces para un layout con composición distinta que se deriva por recorte de otro ya calculado (bug actual).

## Tarea a resolver

1. **Ubicar** en el código todos los puntos donde se genera un lienzo residual o remanente (Fase 1 "sobrante", Fase 3/5 "remanente combinado", pool de remanentes) y verificar si alguno deriva sus `positions` por copia/recorte de otro layout en vez de invocar `nestOnce` con sus propias piezas y cantidades.
2. **Corregir** cada uno de esos puntos para que llamen a `nestOnce(pieces[], canvas)` con la composición real de esa plantilla específica (sus propios moldes y cantidades), obteniendo un layout propio y optimizado — nunca derivado por recorte de otro layout ya calculado.
3. **Verificar** que la plantilla estándar (que sí se repite igual N veces) siga sin recalcularse en cada repetición — no reintroducir el bug anterior al corregir este.
4. **Agregar un test de regresión específico** para ambos bugs a la vez:
   - Dado un molde con cantidad no múltiplo exacto de la capacidad por lienzo (ej. 52 piezas, capacidad 27 por lienzo → 1 estándar de 27 + 1 residual de 25), verificar que:
     - El lienzo estándar se calcula UNA vez y se marca con `repetitions` > 1 si aplica, sin nuevas invocaciones a `nestOnce` por cada repetición.
     - El lienzo residual (25 piezas) tiene su propio `waste_percent` calculado a partir de un nesteo real de esas 25 piezas — y ese `waste_percent` debe ser razonable para esa cantidad (comparable al que SVGnest daría corriendo nativamente sobre 25 piezas sueltas), no el resultado de recortar el layout de 27.
     - Las posiciones (`positions`) del lienzo residual son distintas de un simple subconjunto de las posiciones del lienzo estándar (o al menos no puede asumirse ni forzarse que lo sean — deben venir de una ejecución propia del motor).

## Qué NO hacer al resolver esto

- No "arreglar" el síntoma promediando o reacomodando manualmente las piezas ya recortadas — la solución correcta es invocar el motor de nesting real con las piezas correctas, no parchear el resultado del recorte.
- No volver a introducir el bug anterior (recalcular la plantilla estándar en cada repetición) como efecto colateral de este fix.
- No hardcodear la detección de "esto es un residual" por nombre (`"remainder"`, `"Remanente"`, etc.) si el sistema ya tiene una estructura de datos que distingue plantillas por su composición — la corrección debe aplicar a **cualquier plantilla con composición de piezas distinta a otra ya calculada**, sea residual, remanente combinado, o de relleno.

## Criterio de aceptación final

Todo lienzo cuya composición de piezas (moldes y/o cantidades) sea distinta a la de otro lienzo ya calculado debe tener sus propias `positions` provenientes de una invocación real a `nestOnce` con esa composición exacta — nunca derivadas por copia/recorte de otro layout.
