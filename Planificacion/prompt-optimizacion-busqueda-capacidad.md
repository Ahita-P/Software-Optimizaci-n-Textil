# Optimización: búsqueda eficiente de capacidad máxima por lienzo

## Problema detectado

El sistema actual determina cuántos "sets" (unidades de producto) caben en un lienzo probando **secuencialmente de 1 en 1** (1, 2, 3, 4, 5...), corriendo el nesting completo de SVGnest en cada intento. Esto es **O(N)** corridas de nesting solo para descubrir la capacidad, cada una tardando varios segundos — con capacidades reales de 15-20+ sets, el usuario espera minutos antes de que el sistema siquiera empiece a generar el resultado final.

## Objetivo

Reducir el número de corridas de nesting necesarias para encontrar la capacidad máxima real `C` (cuántas unidades de producto caben en un lienzo), de **O(N)** a **O(log N)**, y reducir el costo de cada corrida individual durante la fase de búsqueda.

---

## Estrategia de optimización (4 mejoras, implementar en este orden de prioridad)

### 1. Búsqueda exponencial + binaria (reemplaza la búsqueda lineal actual)

**⚠️ Aclaración crítica (para evitar la implementación incorrecta ya observada):** el salto de la Fase A debe ser **exponencial desde el primer intento** (1, 2, 4, 8, 16, 32...), **nunca lineal** (1, 2, 3, 4, 5, 6, 7, 8...). Si en el log de ejecución aparecen pruebas consecutivas con incrementos de +1 (ej: "probando 6", "probando 7", "probando 8"), la implementación es incorrecta y debe corregirse — no es una variación aceptable de la estrategia, es el mismo problema de rendimiento que se buscaba eliminar.

**Reemplazar** el loop `for (let n = 1; ; n++)` por:

**Fase A — Salto exponencial** (encontrar un rango `[lo, hi]` donde `lo` cabe y `hi` no cabe):
```
lo = 0 (o el resultado de la estimación por área, ver punto 2)
hi = max(1, estimación_inicial)
mientras nestOnce(hi unidades, canvas) quepa completo:
    lo = hi
    hi = hi * 2   // SIEMPRE se duplica, nunca se suma +1
si se alcanzó MAX_SEARCH_ITERATIONS sin encontrar un "hi" que falle: ver punto 1b (circuit breaker)
```

**Fase B — Búsqueda binaria** (converger al valor exacto entre `lo` y `hi`):
```
mientras hi - lo > 1:
    mid = floor((lo + hi) / 2)
    si nestOnce(mid unidades, canvas) cabe completo:
        lo = mid
    si no:
        hi = mid
C = lo  // capacidad máxima real
```

- **Resultado esperado:** para encontrar `C = 20`, la búsqueda lineal actual necesita 20 corridas; esta estrategia necesita aproximadamente `log2(20) × 2 ≈ 9-10` corridas — pero además, la Fase A por sí sola debería necesitar solo `log2(20) ≈ 5` corridas para encontrar el rango, no 20.
- **Importante:** cada corrida de `nestOnce` en esta fase debe evaluar únicamente "¿cupo completo, sí o no?" (ver punto 3, no requiere el mejor layout posible, solo la respuesta booleana + qué porcentaje de piezas colocó).
- **Detener inmediatamente al primer fallo:** en cuanto una corrida de la Fase A devuelva "no cabe completo", esa es la señal para **dejar de incrementar** y pasar de inmediato a la Fase B (búsqueda binaria) entre el último valor exitoso y ese primer valor fallido. No se debe seguir probando valores adicionales más allá de ese primer "no cabe" bajo ningún criterio (ni para "confirmar", ni por costumbre del loop anterior).

### 1b. Límite máximo de iteraciones (circuit breaker de seguridad)

Independientemente de que la búsqueda exponencial+binaria esté bien implementada, el sistema debe tener un **tope duro de iteraciones** como red de seguridad ante bugs, estimaciones muy erróneas, o comportamientos inesperados del motor de nesting:

- `MAX_SEARCH_ITERATIONS` = 10 (configurable), aplicado al **total combinado** de corridas de `nestOnce` durante las Fases A + B (no 10 por fase, 10 en total para encontrar `C`).
- Si se alcanza este límite **sin haber encontrado aún un valor que falle** (es decir, todo lo probado hasta ahora sigue cabiendo): tomar el último valor exitoso conocido como capacidad aproximada, registrar una advertencia en el log (ej: "Capacidad estimada por límite de iteraciones, puede no ser exacta"), y continuar el flujo normal con ese valor como `C`.
- Si se alcanza este límite **durante la búsqueda binaria** (raro, ya que binaria converge en `log2(rango)` pasos, casi siempre muchos menos que 10): tomar el valor `lo` actual (el mejor conocido que sí cabe) como `C` y continuar igual, con la misma advertencia en el log.
- Este límite existe para **detectar bugs**, no para reemplazar la lógica exponencial: si en producción se ve que el circuit breaker se activa seguido, es señal de que el salto exponencial no está funcionando como debería (ver aclaración crítica arriba) y hay que revisar la implementación, no simplemente subir el límite.

### 2. Estimación inicial por área (punto de partida, no arranca desde 1)

Antes de iniciar la búsqueda exponencial, calcular una estimación inicial:

```
área_lienzo = ancho_lienzo * alto_lienzo
área_por_unidad = suma(área_de_cada_molde_del_producto * qty_per_unit)
factor_empaquetado = 0.70  // conservador para nesting irregular; ajustable/configurable

estimación_inicial = floor(área_lienzo / (área_por_unidad / factor_empaquetado))
```

- Usar `hi = max(1, estimación_inicial)` como punto de partida de la Fase A (salto exponencial) en vez de `hi = 1`.
- `factor_empaquetado` debe ser un parámetro configurable del sistema (empieza en 0.70, se puede ajustar según los resultados reales observados en producción — si el sistema históricamente logra más o menos aprovechamiento, este factor se puede recalibrar).
- Esto acerca el punto de partida al valor real desde el primer intento, reduciendo aún más el número de saltos exponenciales necesarios.

### 3. Nesting de baja fidelidad durante la búsqueda, alta fidelidad solo al final

Si el motor de nesting (SVGnest) usa un algoritmo genético con parámetros configurables de población/generaciones/iteraciones:

- **Durante la búsqueda de capacidad** (Fases A y B del punto 1): configurar el motor con **parámetros mínimos** (población pequeña, pocas generaciones) — el objetivo aquí es solo obtener una respuesta rápida de "cabe o no cabe", no el mejor acomodo posible. Esto reduce drásticamente el tiempo de cada corrida individual durante la búsqueda.
- **Una vez encontrado `C`** (capacidad final confirmada): correr `nestOnce` **una última vez, con parámetros de calidad completa** (población/generaciones normales), exclusivamente para ese valor de `C` — este es el resultado que efectivamente se usará como plantilla estándar en la salida final.
- Aplicar el mismo criterio de dos fases (búsqueda rápida + cálculo final de calidad) al residual (`sobrante`), ya que también requiere su propia llamada real a `nestOnce` (ver Restricción R1 / advertencia anti-copy-crop ya definida).

### 4. Caché de resultados (ya definido en el plan de arquitectura — reforzar aquí su rol en la búsqueda)

- Cada corrida de `nestOnce` (tanto en modo búsqueda como en modo calidad final) debe consultar primero el caché por clave `(product_id, cantidad_de_unidades, fabric_id, modo_calidad)` antes de invocar al motor real.
- Si una ejecución anterior ya determinó, por ejemplo, que "8 sets no caben" para este mismo producto y lienzo, esa respuesta booleana también debe cachearse — no solo los layouts exitosos — para que búsquedas futuras (incluso de otras órdenes con el mismo producto/lienzo) salten pasos ya conocidos.

---

## Pseudocódigo consolidado

```javascript
async function findMaxCapacity(product, canvas) {
  // Punto 4: revisar caché de capacidad ya conocida para este product+canvas
  const cached = cache.getCapacity(product.id, canvas.id);
  if (cached) return cached;

  // Punto 2: estimación inicial por área
  const areaLienzo = canvas.width * canvas.height;
  const areaPorUnidad = calcularAreaPorUnidad(product);
  const factorEmpaquetado = config.factorEmpaquetado ?? 0.70;
  let hi = Math.max(1, Math.floor(areaLienzo / (areaPorUnidad / factorEmpaquetado)));
  let lo = 0;

  // Punto 1b: circuit breaker de seguridad
  const MAX_SEARCH_ITERATIONS = config.maxSearchIterations ?? 10;
  let iterations = 0;

  // Punto 3: modo de baja fidelidad para la búsqueda
  const quickNestConfig = { population: 10, generations: 5 };

  // Punto 1, Fase A: salto EXPONENCIAL (nunca +1)
  let foundFailure = false;
  while (iterations < MAX_SEARCH_ITERATIONS) {
    iterations++;
    const result = await nestOnce(product, hi, canvas, quickNestConfig);
    if (result.fitsCompletely) {
      lo = hi;
      hi = hi * 2;
    } else {
      foundFailure = true;
      break;
    }
  }

  if (!foundFailure) {
    // Se agotó el límite de iteraciones sin encontrar un fallo: usar el mejor valor conocido
    console.warn(`Capacidad estimada por límite de iteraciones (${MAX_SEARCH_ITERATIONS}), puede no ser exacta.`);
    const C = lo;
    cache.setCapacity(product.id, canvas.id, C);
    return C;
  }

  // Punto 1, Fase B: búsqueda binaria (respeta el mismo presupuesto restante de iteraciones)
  while (hi - lo > 1 && iterations < MAX_SEARCH_ITERATIONS) {
    iterations++;
    const mid = Math.floor((lo + hi) / 2);
    const result = await nestOnce(product, mid, canvas, quickNestConfig);
    if (result.fitsCompletely) lo = mid; else hi = mid;
  }

  const C = lo;
  cache.setCapacity(product.id, canvas.id, C);
  return C;
}

async function getStandardTemplate(product, C, canvas) {
  // Punto 3: modo de alta fidelidad, solo una vez, para el valor final
  const highQualityConfig = { population: 100, generations: 50 };
  return nestOnce(product, C, canvas, highQualityConfig); // respeta caché por composición exacta
}
```

---

## Criterios de aceptación

1. Para un producto con capacidad real `C` en un lienzo dado, el número de llamadas reales a `nestOnce` en modo búsqueda no debe superar aproximadamente `2 * log2(C) + 2`.
2. **Verificación explícita anti-linealidad:** en el log de ejecución, los valores probados en la Fase A deben seguir progresión exponencial (ej: 1, 2, 4, 8, 16), nunca incrementos de +1 consecutivos. Un test debe capturar la secuencia de valores probados y verificar que cada uno es aproximadamente el doble del anterior (hasta el punto de quiebre donde entra la búsqueda binaria).
3. **Verificación del circuit breaker:** con un `MAX_SEARCH_ITERATIONS` bajo (ej. 3, forzado en un test) y un producto/lienzo donde la capacidad real requeriría más iteraciones, el sistema debe devolver un valor aproximado sin colgarse ni superar el límite de llamadas a `nestOnce`, y debe registrar la advertencia correspondiente en el log.
4. La llamada final de alta fidelidad para la plantilla estándar (y para el residual) se ejecuta **exactamente una vez cada una**, nunca dentro del loop de búsqueda.
5. El resultado final (capacidad `C` y su layout) debe ser **idéntico en composición** al que daría la búsqueda lineal anterior — esta optimización cambia la velocidad, no el resultado ni la calidad del layout final (salvo en el caso límite del circuit breaker, donde se documenta explícitamente que puede ser aproximado).
6. Test de regresión: comparar el `C` encontrado por este método contra el `C` encontrado por búsqueda lineal exhaustiva en un set de productos de prueba (Polo, Short, Gorro) — deben coincidir exactamente cuando no se activa el circuit breaker.
7. Test de rendimiento: medir el tiempo total de búsqueda antes/después del cambio con el caso real reportado (Polo Clásico, cantidad 100, lienzo 1500×2500) y confirmar una reducción significativa (objetivo orientativo: al menos 60-70% menos tiempo en la fase de búsqueda de capacidad).
