# Prompt técnico: Sistema de nesting textil por producto (motores intercambiables)

## Contexto

Eres una IA generadora de código encargada de implementar una capa de lógica sobre uno o más motores de nesting 2D (basados en No-Fit-Polygon) para optimizar el acomodo de moldes (piezas SVG) sobre tela. El sistema soporta **múltiples motores intercambiables** (ver documento `prompt-motores-intercambiables.md`): actualmente **SVGnest** y **Deepnest**, accesibles ambos a través de una única función común `nestOnce(pieces, canvas, options)`, donde `options.engine` decide cuál se usa.

El nesting básico (colocar piezas en un plano minimizando espacio) **ya existe y funciona en los motores**. Tu tarea es implementar la **capa de orquestación** que decide: cuántos lienzos generar, qué piezas van en cada uno, cómo se combinan, y cómo se gestionan los sobrantes — de forma **completamente dinámica**, sin casos particulares hardcodeados, y sin depender de qué motor esté activo.

**Ningún motor se modifica.** Toda la lógica nueva es una capa externa que usa a `nestOnce()` como función: "dado un conjunto de piezas y un lienzo, dame el mejor acomodo posible" — sin que la capa de orquestación sepa (ni le importe) si por debajo corrió SVGnest, Deepnest, u otro motor registrado en el futuro.

---

## Glosario

| Término | Definición |
|---|---|
| **Molde** | Una pieza/patrón textil (polígono SVG) de la cual se necesita una cantidad determinada de copias. |
| **Lienzo** | Un plano de tela (SVG de salida). Es el "bin" del problema de bin packing. "Lienzo" y "capa" son el mismo concepto. |
| **Plantilla** | Un diseño de acomodo específico (qué piezas y cuántas de cada una) que puede repetirse idénticamente en N lienzos. |
| **Producto** | Agrupación lógica de moldes que conforman una prenda (ej: "Polo" = 1×Delantero + 1×Trasero + 2×Mangas). El input del usuario especifica cantidad de PRODUCTOS, no de moldes sueltos. |
| **Ancla / Producto ancla** | El único producto de prioridad 1 en una ejecución. Define la estructura base de la(s) plantilla(s) principal(es). **Regla fija: solo puede haber 1 producto ancla por ejecución** — nunca 2 productos de prioridad 1 combinándose. |
| **Prioridad** | Atributo manual (1, 2, 3...) asignado a nivel de producto (todos sus moldes lo heredan). Prioridad 1 = único producto ancla. Prioridad 2+ = productos de relleno, que aprovechan espacio libre dejado por el ancla. |
| **Pool de remanentes** | Conjunto acumulado de piezas sobrantes (del ancla y/o de productos de relleno) que no completaron una plantilla propia, y que se consolidan para nestearse juntas en lienzo(s) compartido(s). |
| **fabric_id** | Identificador de la tela a la que pertenece un molde. Por defecto, todos los moldes de un producto comparten la tela principal; el usuario puede reasignar moldes específicos a una tela distinta (ej: una pieza estampada). |
| **waste_threshold** | Parámetro configurable (%) que define el porcentaje máximo de área de un lienzo que puede quedar sin usar antes de que el sistema prefiera aceptar ese desperdicio en vez de generar un lienzo adicional. |

---

## Principio central: Producto como unidad de nesteo + Ancla única

- El sistema **siempre nestea por producto completo**, no por molde individual suelto, siempre que sea posible. Si caben 5 Polos completos en un lienzo, la plantilla se define en "5 polos", no en "5 delanteros + 5 traseros + 10 mangas" tratados por separado.
- **Regla fija: solo existe 1 producto de prioridad 1 (ancla) por ejecución.** Nunca hay 2 productos ancla combinándose en una misma plantilla. Esto elimina la necesidad de buscar combinaciones óptimas entre múltiples anclas — la capacidad de la plantilla estándar se calcula únicamente en función del producto ancla.
- Los productos de prioridad 2+ (relleno) existen para aprovechar el espacio libre que deja el ancla en sus lienzos — pueden ser productos completos también (ej: rellenar con Shorts el espacio libre de los lienzos de Polos).

---

## Objetivo general del sistema

Dado:
- Un catálogo de productos (`product_definitions`): cada uno con sus moldes constituyentes, `qty_per_unit` por molde, prioridad, y `fabric_id` por molde.
- Una orden (`order`): cantidad solicitada por producto.
- Dimensiones de lienzo **por tela** (`canvas` por `fabric_id`).
- Un `waste_threshold` configurable (%).

El sistema debe generar el conjunto mínimo de plantillas (por tela) tal que:
1. Todas las piezas solicitadas queden ubicadas, salvo que su sobrante final esté por debajo del `waste_threshold` (se reporta como excepción, sin generar un lienzo extra solo para eso).
2. Se minimice el número total de lienzos físicos.
3. Se minimice el desperdicio de área por lienzo.
4. Ambos objetivos (2 y 3) tienen igual peso.

El número final de lienzos y su composición **es una salida del algoritmo, no un supuesto de entrada**. No debe haber reglas fijas de "siempre generar N plantillas" — el sistema evalúa dinámicamente qué combinación produce el mejor resultado.

---

## Restricciones funcionales

### R1 — Multi-lienzo por producto ancla (bin packing + optimización de cómputo)

1. **Intento directo primero:** antes de calcular la capacidad máxima teórica del lienzo, intentar nestear directamente la cantidad completa solicitada del producto ancla. Si cabe entera en un solo lienzo con espacio de sobra → ese es el único lienzo, fin del proceso (no hace falta seguir calculando).
2. **Si no cabe entera:** calcular la **capacidad máxima real `C`** (cuántas unidades completas del producto ancla caben en un lienzo), probando incrementalmente o mediante el motor de nesting.
3. Calcular `repeticiones = floor(pedido / C)` y `sobrante = pedido % C` (en unidades de producto, no en moldes sueltos).
4. **Plantilla estándar:** el layout de `C` unidades se calcula **una sola vez** vía `nestOnce`, y se marca para repetirse `repeticiones` veces como dato (no se vuelve a invocar el motor por cada repetición).
5. **Plantilla residual (si `sobrante > 0`):** se nestea **de forma independiente y real**, invocando `nestOnce` con exactamente `sobrante` unidades. **Nunca se deriva copiando el layout de la plantilla estándar y borrando piezas** (ver advertencia crítica abajo).
6. **Caché de layouts por (producto, cantidad):** cuando se calcula el layout para una cantidad específica de un producto (ya sea la plantilla estándar o un residual), el resultado se guarda asociado a la clave `(product_id, cantidad_de_unidades, fabric_id)`. Si en una ejecución futura aparece la misma combinación (algo común en producción: el mismo sobrante se repite entre órdenes), se reutiliza el resultado cacheado en vez de recalcular. Esto da velocidad sin sacrificar calidad de nesteo ni sumar complejidad de lógica de recorte.

**⚠️ Advertencia crítica (bug real detectado en producción):** el layout de una plantilla residual/remanente **NO se obtiene copiando el layout de otra plantilla y eliminando piezas sobrantes** (ni por molde individual ni por "unidad de producto completa borrada de derecha a izquierda"). Esto fue observado en producción: un lienzo residual resultó ser una copia recortada de otro lienzo, con huecos enormes y solo 41.8% de aprovechamiento, porque el nesting irregular (NFP) entrelaza piezas de distintas unidades para ahorrar espacio — no las coloca en bloques limpios y removibles. **Regla general: toda plantilla con una composición de piezas distinta a otra ya calculada (y no encontrada en caché) requiere su propia llamada independiente a `nestOnce`.**

### R2 — Prioridades + relleno de espacio libre entre lienzos

- El único producto de prioridad 1 (ancla) define la estructura de sus lienzos (R1).
- Productos de prioridad 2+ existen para **aprovechar el espacio libre en TODOS los lienzos ya generados por el ancla** — no se limitan a un solo lienzo ni a un solo tipo de plantilla. Un mismo producto de relleno puede distribuirse entre múltiples lienzos distintos del ancla mientras tenga unidades pendientes y haya espacio.
- **El "espacio libre" a rellenar incluye dos tipos de área, tratados de forma unificada por este mismo mecanismo:**
  1. **Huecos internos irregulares** — el espacio disperso entre las piezas ya nesteadas del ancla.
  2. **Franja sobrante al final del lienzo, únicamente si es menor al 30% del área del lienzo** (ver R11 — si es ≥30%, esa franja se corta y regresa al rollo, y **nunca** se ofrece al relleno).
- **Re-nesteo dinámico:** cada vez que se inserta o retira una pieza de relleno en una plantilla, se debe re-evaluar el nesteo de esa plantilla específica para maximizar aprovechamiento — no insertar en el primer hueco disponible sin más.
- Orden de procesamiento: primero se resuelve el ancla (R1) → se evalúa la franja sobrante contra el umbral del 30% (R11) → luego se evalúa el espacio libre restante (huecos internos + franja sobrante si quedó, por ser <30%) de cada lienzo generado y se intenta rellenar recursivamente con prioridad 2, luego 3, etc.
- **Reporte explícito de intento fallido:** si el producto de relleno **no logra ubicar ni una sola unidad** en ningún espacio disponible de ningún lienzo, el sistema debe reportarlo explícitamente (ej: `"No fue posible ubicar el producto de relleno en el espacio disponible"`), no fallar en silencio ni simplemente omitirlo del resultado.

### R3 — Consolidación de remanentes (ancla + relleno)

- El disparador de esta restricción es: **el remanente del producto ancla** (lo que no complete una repetición de su plantilla estándar) **y el remanente/sobrante de un producto de relleno** (lo que un producto de prioridad 2+ no alcanzó a ubicar como filler, por falta de espacio o porque el ancla ya se agotó) — **no dos productos ancla compitiendo** (eso ya no puede ocurrir, ver "Ancla única").
- Cuando un producto de relleno no cabe (ni una unidad) en el espacio libre de la plantilla del ancla, y su cantidad justifica una plantilla propia, se le genera su propia familia (aplicando R1 sobre ese producto). El remanente de esa familia propia, junto con el remanente del ancla (que ya no puede "estirarse" porque el ancla se agotó), se **consolidan en un pool común**.
- Los remanentes de distintos productos (ancla o relleno) se agrupan en este pool en vez de generar lienzos casi vacíos por separado.

### R4 — Restricciones geométricas de tela

- Cada molde tiene un conjunto configurable de **ángulos de rotación permitidos** (no asumir libertad de 0-360°; puede estar restringido por dirección de veta/grano de tela).
- Cada molde tiene un flag `allow_mirror: boolean`. Si es `false`, el algoritmo no debe usar la versión reflejada/espejada de esa pieza, aunque mejore el aprovechamiento del espacio.

### R6 — Recursividad total del pool de remanentes

- Si el pool de remanentes consolidado (R3) no cabe en un único lienzo, se aplica la misma lógica de R1 (multi-lienzo) **sobre el pool**, generando tantos lienzos de remanentes como sean necesarios, con el mismo doble objetivo (minimizar lienzos + minimizar desperdicio).

### R7 — Umbral de tolerancia configurable (waste_threshold)

- Antes de generar un lienzo adicional solo para un sobrante pequeño, calcular qué porcentaje del área total de un lienzo ocuparía ese sobrante.
- Si ese porcentaje es **menor** al `waste_threshold_percent` configurado, no generar el lienzo adicional: reportar esas piezas en `unplaced_pieces` (excepción explícita, no fallo silencioso).
- Si es mayor o igual, aplicar la lógica normal (R1/R6).

### R8 — Agrupación por producto (expansión de cantidades + reporte de completitud)

- El input del usuario especifica **cantidad de productos** (`order`), no cantidades por molde. Cada producto (`product_definitions`) define qué moldes lo componen y en qué cantidad por unidad (`qty_per_unit`).
- **Paso previo obligatorio** antes de aplicar R1-R7: expandir cada producto solicitado a sus moldes constituyentes (cantidad_producto × qty_per_unit por molde).
- La prioridad se asigna a nivel de producto: todos los moldes de un mismo producto heredan la misma prioridad.
- **Reporte de completitud de producto (obligatorio en la salida):** para cada producto solicitado, calcular `completable = min( cantidad_ubicada(molde_i) / qty_per_unit(molde_i) )` para todos los moldes `i` que lo componen. Si `completable < requested`, identificar el/los `limiting_mold` (el molde cuello de botella — puede provenir de cualquier grupo de tela, ver R10). Este reporte se agrega como array `product_completion`, independiente de `sheets`.
- **Advertencia explícita anti-hardcoding:** `product_definitions` es un diccionario abierto y arbitrario. El código no debe referenciar nombres de producto ni cantidades de moldes por producto de forma literal en ninguna parte de la lógica.

### R9 — Panel de administración de moldes, productos y materiales (UI)

- Interfaz donde el usuario pueda, sin tocar código ni JSON manualmente:
  1. **Añadir un molde nuevo**: cargar su geometría SVG, nombre/id, restricciones geométricas (`allowed_rotations_deg`, `allow_mirror`), y su `fabric_id` por defecto.
  2. **Crear un producto o seleccionar uno existente**, y asignarle una prioridad.
  3. **Relacionar un molde a un producto**, definiendo su `qty_per_unit`, y opcionalmente **reasignar su `fabric_id`** si ese molde específico usa una tela distinta a la principal del producto (ver R10).
  4. **Gestionar el catálogo de materiales (R11):** agregar un material nuevo (nombre, densidad, precio/m², ancho y longitud de rollo), editar uno existente, o **seleccionar un material ya cargado** para asignarlo a un `fabric_id` antes de correr una ejecución — igual que se selecciona un producto, no se re-ingresan los datos del material cada vez.
  5. **Editar o eliminar** moldes/productos/materiales/relaciones existentes.
- **Selector de producto de relleno por ejecución (2da etapa, ver R2/R11):** al configurar una orden, además de elegir el producto ancla (prioridad 1) y su cantidad, la interfaz debe permitir **seleccionar opcionalmente un segundo producto** (ya existente en el catálogo, prioridad 2) para usarse específicamente como relleno de espacio sobrante — este producto de relleno **solo se procesa después de completada la 1ra etapa** (el nesteo del ancla), no se mezcla en la misma pasada. Si no se selecciona ninguno, el sistema simplemente no intenta rellenar (el espacio <30% no ocupado por el ancla queda como merma real, sin más intentos).
- No introduce un modelo de datos nuevo: lee/escribe sobre `product_definitions` y `material_catalog`.
- Validación: no permitir guardar un producto sin al menos 1 molde, ni un molde con `qty_per_unit <= 0`, ni un material con `densidad_kg_m2 <= 0` o `precio_por_m2 <= 0`.
- Persistencia: la configuración de productos, moldes y materiales se guarda y reutiliza entre distintas órdenes.

### R10 — Multi-tela (partición por `fabric_id`, reutilizando la pipeline sin modificarla)

- Cada molde, dentro de su relación con un producto, tiene un `fabric_id` (por defecto, la tela principal del producto). El usuario puede reasignar cualquier molde a una tela distinta (ej: una pieza estampada que se corta de otro rollo de tela).
- **Cada `fabric_id` tiene sus propias dimensiones de lienzo** (`canvas: {width, height}`), independientes entre sí (rollos de distinto ancho).
- Puede haber varios moldes agrupados bajo el mismo `fabric_id` (no se limita a 1 molde por tela especial).
- **Mecánica (simple, no reestructura nada):**
  1. Expandir producto → molde (R8).
  2. **Particionar** los moldes resultantes en grupos según su `fabric_id`.
  3. **Ejecutar la pipeline completa (R1-R7) una vez por cada grupo**, sin modificar su lógica interna — cada grupo es una sub-orden independiente, usando el `canvas` correspondiente a esa tela.
  4. Combinar los `sheets` de todos los grupos (cada uno etiquetado con su `fabric_id`) para el resultado final.
- `product_completion` (R8) se calcula mirando **todos los grupos de tela en conjunto**: un producto completo requiere piezas suficientes de TODOS sus moldes, sin importar de qué grupo de tela provengan.

### R11 — Catálogo de materiales (independiente) + consumo de rollo

- Los materiales **no se definen dentro de cada orden** — existe un **catálogo independiente de materiales** (`material_catalog`), gestionado desde el panel de administración (ver R9): se pueden **agregar, editar o eliminar** materiales ahí, y luego **seleccionar uno existente** al configurar una tela (`fabric_id`) o al correr una ejecución. Es el mismo patrón que `product_definitions`: catálogo reusable + referencia por id.
- Cada entrada del catálogo (`material_catalog[material_id]`) tiene:
  - `nombre`: identificador legible (ej. "Algodón 24/1", "Estampado floral A").
  - `densidad_kg_m2`: densidad en kg/m², usada para calcular peso a partir de área.
  - `precio_por_m2`: costo del material, usado para calcular costo total.
  - `ancho_rollo`: dimensión fija del rollo (ej. 140-150 cm) — corresponde al "alto" del lienzo, siempre se usa completo, es constante para todos los lienzos que usen este material.
  - `longitud_maxima_rollo`: longitud total nominal de un rollo nuevo de este material. **Por ahora se asume que cada ejecución empieza con un rollo nuevo/completo** (100% = `longitud_maxima_rollo`); queda como campo preparado para una futura integración con inventario real (rollos parcialmente usados), sin requerir rediseño del modelo cuando eso se implemente.
- Cada `fabric_id` de una orden **referencia un `material_id`** del catálogo (no repite sus datos): `fabrics.principal.material_id = "algodon_24_1"`. El sistema resuelve las propiedades del material consultando el catálogo al momento de ejecutar, no al momento de definir la orden.
- **Consumo de longitud del rollo:** el "largo" de cada lienzo (ej. 110cm) es el valor **nominal de planificación**, pero el consumo real final depende de la evaluación del 30% (ver abajo) — puede ser menor si se recorta una franja sobrante grande.
- **Advertencias de consumo de rollo:**
  - Al alcanzar **80%** de `longitud_maxima_rollo` consumida (sumando todos los lienzos generados en la ejecución, incluyendo repeticiones, ya con el ajuste del 30% aplicado), emitir una advertencia informativa.
  - Si el consumo **supera el 100%** (la producción requiere más longitud de la que tiene un rollo), el sistema **continúa haciendo los cálculos igualmente** (no bloquea la ejecución), pero debe mostrar un **aviso explícito de que el rollo es insuficiente** para cubrir la producción completa.
  - La lógica de "múltiples rollos automáticos" (equivalente a R1 pero a nivel de rollo) **queda fuera de alcance por ahora** — el sistema solo advierte, no genera automáticamente una segunda instancia de rollo.
- **Regla del 30% sobre la franja sobrante (mecánica clave, coordinada con R2):**
  1. Después de nestear un lienzo con el producto ancla, identificar la **franja sobrante**: el espacio de ancho completo (`ancho_rollo`) que queda libre después de la última pieza, mediante un corte recto vertical (perpendicular al largo) que separa el área usada del área vacía.
  2. Calcular qué porcentaje del área total del lienzo representa esa franja.
  3. **Si la franja es ≥30% del área del lienzo:** se corta ahí mismo y **regresa al rollo como material virgen, sin contar como consumido en absoluto** — no se paga, no se pesa, no se registra como desperdicio, y **no se le ofrece al producto de relleno**. Es, a todo efecto práctico, como si ese tramo del rollo nunca se hubiera cortado para este lienzo.
  4. **Si la franja es <30%:** se queda como parte del lienzo (sí cuenta como consumida) y pasa a ser **espacio candidato para el producto de relleno (R2)**, exactamente igual que los huecos internos irregulares — ver R2 para el mecanismo de relleno.
  5. Lo que ni el ancla ni el relleno logren ocupar (huecos internos + franja <30% sin usar) es **merma real** — desperdicio verdadero, sin recuperación posible.
  6. Si una plantilla estándar se repite N veces, este cálculo (franja sobrante, evaluación del 30%, relleno con producto 2) se aplica **por cada repetición individual**, ya que el resultado del relleno puede variar entre repeticiones según cuántas unidades de producto 2 queden disponibles en cada momento (ver R2 — un producto de relleno se agota progresivamente).
  7. **Visualización en 3 escenarios navegables (obligatoria, por cada lienzo/plantilla generado):** el resultado de cada plantilla (estándar, residual, o cualquier otra) debe poder explorarse en 3 vistas distintas que el usuario recorre manualmente después de terminada la ejecución (tipo stepper/carrusel, no animación automática):
     - **Escenario 1 — Resultado bruto:** el nesteo del producto ancla tal cual, sin ninguna capa de análisis superpuesta — solo las piezas colocadas.
     - **Escenario 2 — Análisis de espacio:** sobre el mismo layout exacto (mismas piezas, mismas posiciones), se superpone (a) un sombreado amarillo semi-transparente sobre el espacio identificado como usable para la 2da etapa (huecos internos + la franja sobrante si quedó <30%), y (b) una línea vertical roja marcando el punto de corte, únicamente si hubo corte por superar el 30% — el área a la derecha de esa línea queda sin sombrear en amarillo, ya que no se ofrece al relleno.
     - **Escenario 3 — Resultado final:** igual que el Escenario 2 (conservando la referencia visual de línea/sombreado), pero con las piezas del producto de relleno ya colocadas físicamente sobre las zonas amarillas.
     - Si no hubo corte (franja <30% o sin franja) ni relleno disponible/seleccionado, los 3 escenarios pueden coincidir o simplificarse, pero la estructura de navegación debe seguir existiendo.
- **Nota técnica de origen de moldes (CorelDraw → SVG):** muchos moldes exportados desde CorelDraw traen solo el contorno (`stroke`) con relleno vacío (`fill: none`). El cálculo de área y bounding box de cada pieza debe basarse en la **geometría del path** (los puntos/curvas del contorno cerrado), nunca en el `fill` (que puede estar vacío) ni sumar el grosor del `stroke` como si fuera parte del tamaño real de la pieza.
- **Cálculos y reporte final (obligatorio en la salida), por tela (`fabric_id`), resolviendo el `material_id` correspondiente:**
  - `área_devuelta_al_rollo_m2` = suma de las franjas sobrantes ≥30% que se cortaron y regresaron sin costo (informativo — nunca se cuenta como consumida, pagada, ni como desperdicio).
  - `área_total_consumida_m2` = suma de (`ancho_rollo` × `largo_definido`) de todos los lienzos generados (× repeticiones), **menos** `área_devuelta_al_rollo_m2`. Es lo único que efectivamente se corta y se paga.
  - `área_piezas_colocadas_m2` = suma de las áreas reales de todas las piezas efectivamente ubicadas, **tanto del ancla como del producto de relleno** (ambos cuentan como "tela en prendas útiles").
  - `área_desperdicio_real_m2` = `área_total_consumida_m2` − `área_piezas_colocadas_m2` (huecos internos + franja <30% que ni el ancla ni el relleno lograron ocupar).
  - `kg_usados` = `área_piezas_colocadas_m2` × `densidad_kg_m2`.
  - `kg_desperdicio_real` = `área_desperdicio_real_m2` × `densidad_kg_m2`.
  - `costo_total` = `área_total_consumida_m2` × `precio_por_m2` (ya excluye lo devuelto al rollo — no se cobra lo que nunca se cortó).
  - `porcentaje_consumo_rollo` = `longitud_total_consumida` / `longitud_maxima_rollo` × 100 (usando la longitud ya ajustada por las devoluciones), con las advertencias de 80%/100% ya descritas.

---

## Principio transversal obligatorio

El sistema no debe contener lógica hardcodeada para casos específicos. Debe ser un algoritmo genérico que reciba un catálogo arbitrario de productos/moldes y una orden arbitraria, y determine dinámicamente:
1. Cuántos grupos de tela hay (R10) y procesarlos por separado.
2. Dentro de cada grupo: cuántas plantillas se necesitan para el ancla (R1), qué relleno cabe (R2), qué remanentes se consolidan (R3/R6).
3. Repetir hasta que no queden piezas pendientes de ningún producto, o hasta que el remanente esté por debajo del `waste_threshold` (R7).

---

## Formato de entrada esperado (sugerido)

```json
{
  "waste_threshold_percent": 10,
  "material_catalog": {
    "algodon_24_1": {
      "nombre": "Algodón 24/1",
      "densidad_kg_m2": 0.18,
      "precio_por_m2": 12.5,
      "ancho_rollo": 1500,
      "longitud_maxima_rollo": 15000
    },
    "estampado_floral_A": {
      "nombre": "Estampado floral A",
      "densidad_kg_m2": 0.20,
      "precio_por_m2": 22.0,
      "ancho_rollo": 1200,
      "longitud_maxima_rollo": 8000
    }
  },
  "fabrics": {
    "principal": { "material_id": "algodon_24_1", "largo_lienzo": 3000 },
    "estampado_A": { "material_id": "estampado_floral_A", "largo_lienzo": 2000 }
  },
  "product_definitions": {
    "Short": {
      "priority": 1,
      "molds": [
        { "id": "Short-Delantero-Izq", "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Short-Delantero-Der", "qty_per_unit": 1, "fabric_id": "estampado_A", "allowed_rotations_deg": [0], "allow_mirror": false },
        { "id": "Short-Trasero", "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0, 180], "allow_mirror": false }
      ]
    }
  },
  "order": [
    { "product": "Short", "quantity": 40 }
  ]
}
```

> Nota: `material_catalog` es independiente de la orden (se gestiona una vez desde el panel, R9, y se reutiliza entre ejecuciones). Cada entrada de `fabrics` solo referencia un `material_id` existente + el `largo_lienzo` elegido para esa ejecución (el `ancho_rollo`, que es el "alto" fijo del lienzo, se resuelve automáticamente desde el material, no se repite en `fabrics`). Ver R11.

## Formato de salida esperado (sugerido)

```json
{
  "sheets": [
    { "fabric_id": "principal", "template_id": "template_1", "repetitions": 8, "pieces": [...], "waste_percent": 5.0 },
    { "fabric_id": "principal", "template_id": "residual_1", "repetitions": 1, "pieces": [...], "waste_percent": 12.0 },
    { "fabric_id": "estampado_A", "template_id": "template_1", "repetitions": 6, "pieces": [...], "waste_percent": 7.5 },
    { "fabric_id": "estampado_A", "template_id": "residual_1", "repetitions": 1, "pieces": [...], "waste_percent": 20.0 }
  ],
  "unplaced_pieces": [],
  "total_sheets_used": 16,
  "total_templates": 4,
  "product_completion": [
    { "product": "Short", "requested": 40, "completable": 40, "limiting_mold": null }
  ],
  "material_report": [
    {
      "fabric_id": "principal",
      "material_id": "algodon_24_1",
      "area_devuelta_al_rollo_m2": 1.8,
      "area_total_consumida_m2": 13.5,
      "area_piezas_colocadas_m2": 11.2,
      "area_desperdicio_real_m2": 2.3,
      "kg_usados": 2.02,
      "kg_desperdicio_real": 0.41,
      "costo_total": 168.75,
      "longitud_total_consumida": 900,
      "porcentaje_consumo_rollo": 6.0,
      "advertencia_rollo": null
    },
    {
      "fabric_id": "estampado_A",
      "material_id": "estampado_floral_A",
      "area_devuelta_al_rollo_m2": 0.0,
      "area_total_consumida_m2": 8.4,
      "area_piezas_colocadas_m2": 6.1,
      "area_desperdicio_real_m2": 2.3,
      "kg_usados": 1.22,
      "kg_desperdicio_real": 0.46,
      "costo_total": 184.8,
      "longitud_total_consumida": 7000,
      "porcentaje_consumo_rollo": 87.5,
      "advertencia_rollo": "Consumo de rollo supera el 80% (87.5%). Verificar stock disponible."
    }
  ]
}
```

---

## Datos semilla / productos de prueba (seed data)

```json
{
  "product_definitions": {
    "Polo": {
      "priority": 1,
      "molds": [
        { "id": "Polo-Delantero", "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Polo-Trasero",   "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Polo-Manga",     "qty_per_unit": 2, "fabric_id": "principal", "allowed_rotations_deg": [0, 90, 180, 270], "allow_mirror": true }
      ]
    },
    "Short": {
      "priority": 1,
      "molds": [
        { "id": "Short-Delantero", "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Short-Trasero",   "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0, 180], "allow_mirror": false }
      ]
    },
    "Gorro": {
      "priority": 1,
      "molds": [
        { "id": "Gorro-Copa",     "qty_per_unit": 2, "fabric_id": "principal", "allowed_rotations_deg": [0, 90, 180, 270], "allow_mirror": true },
        { "id": "Gorro-Visera",  "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0], "allow_mirror": false },
        { "id": "Gorro-Pretina", "qty_per_unit": 1, "fabric_id": "principal", "allowed_rotations_deg": [0, 180], "allow_mirror": false }
      ]
    }
  }
}
```

- **Polo:** proporción 1-1-2 (Delantero-Trasero-Manga).
- **Short:** proporción 1-1 (Delantero-Trasero).
- **Gorro:** proporción 2-1-1 (Copa-Visera-Pretina) — cubre el caso de "un factor distinto de 1".

Estos 3 productos deben usarse como fixtures por defecto en tests de integración, y deben poder cargarse/editarse desde el panel de administración (R9) sin modificar código.

---

## Casos de prueba / validación obligatorios

1. **Caso mínimo (1 producto, cantidad no múltiplo exacto de la capacidad):** ej. 97 Polos, capacidad 5 por lienzo → 19 repeticiones + 1 residual con 2 polos. Resultado: **2 plantillas**.
2. **Caso pedido menor a la capacidad:** ej. capacidad 5 Polos, pedido 2 Polos → el intento directo (R1, paso 1) resuelve esto en **1 sola plantilla**, sin calcular capacidad máxima innecesariamente.
3. **Caso con relleno (R2/R3):** un producto ancla con cantidad grande + un producto de relleno de prioridad 2 con cantidad pequeña que cabe como filler en los lienzos del ancla; y una variante donde el relleno no cabe y genera su propia familia + remanente consolidado.
4. **Caso multi-tela (R10):** un producto con al menos 1 molde en tela distinta (ver ejemplo de Short con pieza estampada) — debe generar sheets separados por `fabric_id`, con dimensiones de lienzo propias por tela, y el `product_completion` debe considerar ambos grupos juntos.
5. **Caso de generalización (N productos heterogéneos):** usar los 3 productos semilla (Polo, Short, Gorro) en la misma ejecución (cada uno en su propia orden si son anclas distintas, ya que solo puede haber 1 ancla por ejecución — o como ancla + rellenos si se combinan en una sola orden).
6. **Test de "no copy-crop":** verificar explícitamente que el layout de una plantilla residual no es un subconjunto posicional del layout de la plantilla estándar (comparar que las posiciones no coincidan exactamente salvo que el caché aplique).

### Suite de pruebas por número de lienzos resultantes (usar proporciones realistas 1-2-1, máximo un factor en 3)

- **1 lienzo:** cantidad de producto que cabe completa sin sobrante.
- **2 lienzos:** cantidad no múltiplo exacto de la capacidad de un solo producto ancla (plantilla estándar + residual).
- **3 lienzos:** caso con remanente consolidado (ancla + relleno que no cupo, ver R3).

Regla general de esta suite: los tests no deben fijar de antemano CÓMO se compone cada lienzo — solo verificar (a) número total de `sheets`, (b) que la suma de piezas ubicadas + `unplaced_pieces` sea igual al total solicitado, y (c) que ninguna plantilla exceda la capacidad física de su lienzo.

---

## Entregable esperado de la IA generadora de código

1. Módulo de orquestación (independiente del motor NFP de SVGnest) que implemente R1-R11.
2. Wrapper `nestOnce(pieces[], canvas) → { placements[], waste_percent, unplaced[] }` como único punto de contacto con SVGnest, con soporte para `allowed_rotations_deg` y `allow_mirror` por pieza.
3. Capa de caché por `(product_id, cantidad, fabric_id)` para reutilizar layouts ya calculados.
4. Lógica de consolidación de remanentes como pool reprocesable (recursivo, no limitado a 2 productos), incluyendo los remanentes de rollo recuperados por corte recto (R11).
5. Partición por `fabric_id` que invoque la pipeline completa una vez por grupo, sin modificar su lógica interna.
6. Panel de administración (R9) con persistencia, cargado inicialmente con los 3 productos semilla, y con un **catálogo de materiales independiente y seleccionable** (agregar/editar/elegir material existente por `fabric_id`, no reingresar sus datos en cada ejecución).
7. Módulo de cálculo de material (R11): consumo de rollo, advertencias de 80%/100%, regla del 30% sobre la franja sobrante (devolución al rollo sin costo si ≥30%, coordinación con R2 para relleno si <30%), validación de geometría de moldes tipo CorelDraw (path, no fill/stroke), y el `material_report` completo (área, kg, costo) por tela.
8. Sin casos hardcodeados: cualquier prueba con distinta cantidad de productos, moldes, prioridades, telas y materiales debe pasar por el mismo camino de código.
