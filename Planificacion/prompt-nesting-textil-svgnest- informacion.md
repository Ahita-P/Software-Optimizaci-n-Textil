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
- **Re-nesteo dinámico:** cada vez que se inserta o retira una pieza de relleno en una plantilla, se debe re-evaluar el nesteo de esa plantilla específica para maximizar aprovechamiento — no insertar en el primer hueco disponible sin más.
- Orden de procesamiento: primero se resuelve el ancla (R1) → luego se evalúa el espacio libre de cada lienzo generado y se intenta rellenar recursivamente con prioridad 2, luego 3, etc.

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
- **Consumo de longitud del rollo:** el "largo" de cada lienzo (ej. 110cm) es **fijo para efectos de conteo** — cada lienzo generado consume ese valor completo de la longitud disponible del rollo del material asignado, sin importar cuán compacto quedó el nesteo (salvo la excepción de recuperación de remanente, ver abajo).
- **Advertencias de consumo de rollo:**
  - Al alcanzar **80%** de `longitud_maxima_rollo` consumida (sumando todos los lienzos generados en la ejecución, incluyendo repeticiones), emitir una advertencia informativa.
  - Si el consumo **supera el 100%** (la producción requiere más longitud de la que tiene un rollo), el sistema **continúa haciendo los cálculos igualmente** (no bloquea la ejecución), pero debe mostrar un **aviso explícito de que el rollo es insuficiente** para cubrir la producción completa.
  - La lógica de "múltiples rollos automáticos" (equivalente a R1 pero a nivel de rollo) **queda fuera de alcance por ahora** — el sistema solo advierte, no genera automáticamente una segunda instancia de rollo.
- **Recuperación de remanente de rollo por corte recto (mecánica clave):**
  - Después de nestear un lienzo, evaluar si queda una **franja limpia de ancho completo** (`ancho_rollo` entero, sin ninguna pieza) al final (o inicio) del largo definido — es decir, un corte recto vertical (perpendicular al largo) que separa el área usada del área vacía.
  - Si existe esa franja (ej. las piezas ocupan solo 95cm de los 110cm definidos, dejando 15cm × ancho_rollo completamente libres), esos 15cm **no se cuentan como desperdicio real**: se registran como un **remanente de rollo recuperado**, y esa franja (`15cm × ancho_rollo`) se agrega al pool de remanentes (R3/R6) como material disponible para la siguiente etapa de nesteo, igual que si fuera un retazo de tela nuevo y utilizable.
  - **Condición estricta:** esto solo aplica si el espacio libre es una única franja rectangular contigua de ancho completo. Si el espacio libre está disperso en huecos irregulares entre las piezas (lo normal en nesting irregular), **eso sí es desperdicio real** — no se puede recuperar sin cortar piezas ya colocadas.
  - Si una plantilla estándar se repite N veces, la franja recuperable (si existe) se repite igualmente N veces — debe multiplicarse por `repetitions` al calcular el total de remanente recuperado de esa plantilla.
- **Cálculos y reporte final (obligatorio en la salida), por tela (`fabric_id`), resolviendo el `material_id` correspondiente:**
  - `área_total_consumida_m2` = suma de (`ancho_rollo` × `largo_definido`) de todos los lienzos generados (× sus repeticiones).
  - `área_piezas_colocadas_m2` = suma de las áreas reales de todas las piezas efectivamente ubicadas.
  - `área_remanente_recuperado_m2` = suma de las franjas rectas recuperadas.
  - `área_desperdicio_real_m2` = `área_total_consumida_m2` − `área_piezas_colocadas_m2` − `área_remanente_recuperado_m2`.
  - `kg_usados` = `área_piezas_colocadas_m2` × `densidad_kg_m2`.
  - `kg_desperdicio_real` = `área_desperdicio_real_m2` × `densidad_kg_m2`.
  - `kg_remanente_recuperado` = `área_remanente_recuperado_m2` × `densidad_kg_m2` (informativo — no es pérdida, es material que vuelve a estar disponible).
  - `costo_total` = `área_total_consumida_m2` × `precio_por_m2` (se cobra toda la tela cortada del rollo, incluyendo remanentes recuperados, ya que físicamente se cortaron del rollo — el ahorro real ocurre si esos remanentes se reutilizan en la etapa de pool, no en el costo de esta ejecución).
  - `porcentaje_consumo_rollo` = `longitud_total_consumida` / `longitud_maxima_rollo` × 100, con las advertencias de 80%/100% ya descritas.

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
      "area_total_consumida_m2": 13.5,
      "area_piezas_colocadas_m2": 11.2,
      "area_remanente_recuperado_m2": 0.9,
      "area_desperdicio_real_m2": 1.4,
      "kg_usados": 2.02,
      "kg_desperdicio_real": 0.25,
      "kg_remanente_recuperado": 0.16,
      "costo_total": 168.75,
      "longitud_total_consumida": 900,
      "porcentaje_consumo_rollo": 6.0,
      "advertencia_rollo": null
    },
    {
      "fabric_id": "estampado_A",
      "material_id": "estampado_floral_A",
      "area_total_consumida_m2": 8.4,
      "area_piezas_colocadas_m2": 6.1,
      "area_remanente_recuperado_m2": 0.0,
      "area_desperdicio_real_m2": 2.3,
      "kg_usados": 1.22,
      "kg_desperdicio_real": 0.46,
      "kg_remanente_recuperado": 0.0,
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
7. Módulo de cálculo de material (R11): consumo de rollo, advertencias de 80%/100%, detección de franja recta recuperable, y el `material_report` completo (área, kg, costo) por tela.
8. Sin casos hardcodeados: cualquier prueba con distinta cantidad de productos, moldes, prioridades, telas y materiales debe pasar por el mismo camino de código.
