# Prompt técnico: Sistema de nesting textil multi-lienzo con prioridades y consolidación de remanentes (sobre SVGnest)

## Contexto

Eres una IA generadora de código encargada de implementar una capa de lógica sobre (o integrada con) **SVGnest**, un algoritmo de nesting 2D basado en No-Fit-Polygon para optimizar el acomodo de moldes (piezas SVG) sobre tela.

El nesting básico de SVGnest (colocar piezas en un plano minimizando espacio) **ya existe y funciona**. Tu tarea es implementar la **capa de orquestación** que decide: cuántos lienzos (planos/SVG) generar, qué piezas van en cada uno, cómo se combinan distintos moldes, y cómo se gestionan los sobrantes — de forma **completamente dinámica**, sin casos particulares hardcodeados.

---

## Glosario (terminología del dominio)

| Término | Definición |
|---|---|
| **Molde** | Una pieza/patrón textil (polígono SVG) del cual se necesita cortar una cantidad determinada de copias. |
| **Lienzo** | Un plano de tela con dimensiones fijas (ancho × alto), equivalente a un SVG de salida. Es el "bin" del problema de bin packing. Un lienzo es también llamado "capa" (son el mismo concepto). |
| **Plantilla / Familia de lienzo** | Un diseño de acomodo específico (qué moldes y cuántos de cada uno) que puede repetirse idénticamente en N lienzos. |
| **Lienzo estándar** | La plantilla principal de una familia, que se repite el máximo número de veces posible. |
| **Lienzo residual / remanente** | Lienzo que contiene las piezas sobrantes que no alcanzaron para completar una repetición más de la plantilla estándar. |
| **Prioridad** | Atributo numérico manual (1, 2, 3...) asignado a cada molde por el usuario antes de correr el algoritmo. Prioridad 1 = molde(s) ancla/principal(es) que definen la estructura de una familia de lienzos. Prioridad 2+ = moldes de relleno, diseñados para aprovechar espacio libre de lienzos ya definidos por prioridades menores (número menor = mayor prioridad estructural). |
| **Pool de remanentes** | Conjunto acumulado de piezas sobrantes de distintos moldes (independientemente de su prioridad original) que no completaron una plantilla propia, y que se consolidan para ser nesteadas juntas en lienzo(s) compartido(s). |
| **waste_threshold** | Parámetro configurable (%) que define el porcentaje máximo de área de un lienzo que puede quedar sin usar antes de que el sistema prefiera aceptar ese desperdicio en vez de generar un lienzo adicional. |
| **Producto** | Agrupación lógica de moldes que conforman una prenda (ej: "Polo" = 1×Delantero + 1×Trasero + 2×Mangas). El input del usuario especifica cantidad de PRODUCTOS, no de moldes directamente. |

---

## Objetivo general del sistema

Dado:
- Una lista de moldes, cada uno con: geometría (SVG/polígono), cantidad solicitada, prioridad, ángulos de rotación permitidos, y flag de "permite espejo/mirror" (sí/no).
- Dimensiones fijas del lienzo (ancho × alto), constantes para todos los lienzos generados.
- Un `waste_threshold` configurable (%).

El sistema debe generar **el conjunto mínimo de familias de lienzos** (plantillas + número de repeticiones cada una) tal que:

1. **Todas las piezas solicitadas de todos los moldes queden ubicadas** en algún lienzo, salvo que su sobrante final esté por debajo del `waste_threshold` (en cuyo caso se reporta como excepción/pendiente, sin generar un lienzo extra solo para eso).
2. Se **minimice el número total de lienzos físicos** generados.
3. Se **minimice el desperdicio de área** dentro de cada lienzo individual.
4. Ambos objetivos (2 y 3) tienen **igual peso** — no se debe sacrificar completamente uno por el otro.

El número final de lienzos, su composición y su cantidad de repeticiones **es una salida del algoritmo, no un supuesto de entrada**. El sistema no debe tener reglas fijas tipo "siempre generar una plantilla mixta primero" — debe evaluar dinámicamente qué combinación produce el mejor resultado según el objetivo anterior.

---

## Restricciones funcionales a implementar

### R1 — Multi-lienzo (bin packing con capacidad fija)
- Si la cantidad total de piezas de uno o varios moldes no cabe en un solo lienzo, generar automáticamente tantos lienzos adicionales (de las mismas dimensiones fijas) como sea necesario.
- Ejemplo base: molde con 52 piezas, capacidad de 5 por lienzo → 10 lienzos estándar (50 piezas) + 1 lienzo residual (2 piezas).

### R2 — Prioridades manuales + relleno de espacio libre entre lienzos
- Cada molde tiene una prioridad manual asignada por el usuario.
- Los moldes de **prioridad 1** (uno o varios, ver R5) definen la estructura base de una familia de lienzos.
- Los moldes de **prioridad 2 y superiores** existen para **aprovechar el espacio libre sobrante en TODOS los lienzos ya generados** por prioridades menores (no se limitan a un solo lienzo ni a un solo tipo de plantilla): un mismo molde de prioridad 2 puede distribuirse a través de múltiples lienzos distintos mientras tenga piezas pendientes y haya espacio.
- **Re-nesteo dinámico:** cada vez que se inserta o retira una pieza de prioridad inferior en una plantilla, se debe re-evaluar el nesteo de esa plantilla específica (posiciones/rotaciones) para maximizar el aprovechamiento del espacio — no simplemente insertar en el primer hueco disponible.
- Orden de procesamiento: primero se nestean todos los moldes de prioridad 1 (define lienzos base), luego se evalúa el espacio libre de cada lienzo generado y se intenta rellenar recursivamente con prioridad 2, luego prioridad 3, etc.

### R3 — Consolidación/reflujo de remanentes entre moldes
- Cuando un molde no cabe como relleno en la plantilla de otro molde (no hay espacio libre suficiente ni para 1 unidad), y su cantidad no justifica "estirar" el lienzo residual ajeno (porque el molde ancla de ese residual ya se agotó y no puede repetirse más), el sistema debe:
  1. Generar su propia familia de plantillas (estándar + residual) si su cantidad lo justifica.
  2. **Desacoplar** el residual del molde original (que ya no tiene más unidades) y moverlo a un lienzo de remanentes.
  3. Cualquier remanente final de este nuevo molde (lo que no completó una repetición de su propia plantilla) se **consolida en el mismo lienzo de remanentes**, junto a remanentes de otros moldes.
- Los remanentes de distintos moldes (sin importar su prioridad original) deben agruparse en un **pool común**, evitando generar múltiples lienzos casi vacíos por separado.

### R4 — Restricciones geométricas de tela
- Cada molde tiene un conjunto configurable de **ángulos de rotación permitidos** (no asumir libertad de 0-360°; puede estar restringido a valores específicos, ej. solo 0°/180°, por dirección de veta/grano de tela).
- Cada molde tiene un flag `allow_mirror: boolean`. Si es `false`, el algoritmo **no debe generar ni usar la versión reflejada/espejada** de esa pieza en el nesting, aunque mejore el aprovechamiento del espacio.

### R5 — Generalización a N moldes de prioridad 1 simultáneos
- Puede haber **más de un molde de prioridad 1** al mismo tiempo (no limitarse a un único molde ancla). El algoritmo debe evaluar combinaciones de cantidades entre todos los moldes de prioridad 1 para definir la(s) plantilla(s) estándar óptima(s) que los combinen, generalizando la lógica de R1-R3 a N moldes en vez de asumir solo 1 o 2.

### R6 — Recursividad total del pool de remanentes
- Si el pool de remanentes consolidado (R3) no cabe en un único lienzo, se debe aplicar la misma lógica de R1 (multi-lienzo) **sobre el pool**, generando tantos lienzos de remanentes como sean necesarios, con el mismo doble objetivo (minimizar cantidad de lienzos + minimizar desperdicio).

### R7 — Umbral de tolerancia configurable (waste_threshold)
- Antes de generar un lienzo adicional solo para un sobrante pequeño, calcular qué porcentaje del área total de un lienzo ocuparía ese sobrante.
- Si ese porcentaje es **menor** al `waste_threshold` configurado, **no generar el lienzo adicional**: reportar esas piezas como pendientes/no ubicadas en el resultado final (excepción explícita, no fallo silencioso).
- Si es **mayor o igual**, aplicar la lógica normal (R1/R6: generar el lienzo necesario).

---

### R8 — Agrupación por producto (expansión de cantidades + reporte de completitud)
- El input del usuario no especifica cantidades por molde individual, sino **cantidad de productos** (ej: "5 Polos, 3 Shorts"). Cada producto tiene una definición fija de qué moldes lo componen y en qué cantidad por unidad (ej: Polo = 1×Delantero + 1×Trasero + 2×Mangas).
- **Paso previo obligatorio** antes de aplicar R1-R7: expandir cada producto solicitado a sus moldes constituyentes, multiplicando la cantidad de producto por la cantidad de cada molde por unidad. Ejemplo: 5 Polos → Delantero=5, Trasero=5, Mangas=10.
- **La prioridad se asigna a nivel de producto**, no de molde individual: todos los moldes que pertenecen al mismo producto heredan automáticamente la misma prioridad.
- A partir de la expansión, cada molde resultante se trata como una entidad independiente para todo el resto de la lógica de nesting (R1-R7) — el algoritmo de nesting no necesita saber a qué producto pertenece cada pieza para acomodarla, solo lo necesita para el reporte final.
- **Reporte de completitud de producto (obligatorio en la salida):** para cada producto solicitado, calcular cuántas unidades completas se pueden armar con las piezas efectivamente ubicadas en los lienzos generados:
  - `completable = min( cantidad_ubicada(molde_i) / cantidad_requerida_por_unidad(molde_i) )` para todos los moldes `i` que componen ese producto.
  - Si `completable < requested` (por ejemplo, por unplaced_pieces de R7), identificar el/los `limiting_mold` (el molde que actúa de cuello de botella).
  - Este reporte debe añadirse a la salida como un array `product_completion`, independiente del array `sheets`.
- **Advertencia explícita anti-hardcoding:** `product_definitions` es un diccionario **abierto y arbitrario**. El catálogo real de producción incluye muchos más productos que Polo y Short (ej: Chompas, Pantalones, Chaquetas, Vestidos, cada uno con su propio número de moldes constituyentes, que puede variar de 1 a decenas). El código **no debe** referenciar nombres de producto ni cantidades de moldes por producto de forma literal en ninguna parte de la lógica — el número de productos, el número de moldes por producto, y sus cantidades por unidad deben leerse siempre desde `product_definitions` y `order`, nunca asumidos ni limitados a 2 productos o a 2-3 moldes por producto.

### R9 — Panel de administración de moldes y productos (UI)
- El sistema debe incluir una interfaz (panel de administración) donde el usuario pueda, sin tocar código ni JSON manualmente:
  1. **Añadir un molde nuevo**: cargar su geometría (SVG), darle un nombre/id, y definir sus restricciones geométricas (`allowed_rotations_deg`, `allow_mirror`).
  2. **Crear un producto nuevo o seleccionar uno existente**, y asociarle una prioridad (heredada por todos sus moldes, según R8).
  3. **Relacionar un molde a un producto**, definiendo su **`qty_per_unit`** (la "razón" o patrón: cuántas veces aparece ese molde en una unidad completa del producto — ej: Mangas = 2 por Polo).
  4. **Editar o eliminar** moldes/productos/relaciones ya creados.
- Esta interfaz **no introduce un modelo de datos nuevo**: simplemente lee y escribe sobre la estructura `product_definitions` ya definida en este documento (ver "Formato de entrada esperado"). El panel es una capa de captura de datos, no de lógica de nesting.
- Requisito de validación en el panel: no permitir guardar un producto sin al menos 1 molde asociado, ni un molde con `qty_per_unit <= 0`.
- Requisito de persistencia: la configuración de productos/moldes debe guardarse (base de datos o archivo de configuración) para reutilizarse entre distintas órdenes (`order`), sin necesidad de re-definir los productos cada vez que se hace un pedido nuevo.

### Datos semilla / productos de prueba (seed data)

Para desarrollo y testing, usar los siguientes 3 productos de ejemplo, con proporciones realistas (ver Suite de pruebas por número de lienzos en el documento de plan de arquitectura):

```json
{
  "product_definitions": {
    "Polo": {
      "priority": 1,
      "molds": [
        { "id": "Polo-Delantero", "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Polo-Trasero",   "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Polo-Manga",     "qty_per_unit": 2, "allowed_rotations_deg": [0, 90, 180, 270], "allow_mirror": true }
      ]
    },
    "Short": {
      "priority": 1,
      "molds": [
        { "id": "Short-Delantero", "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Short-Trasero",   "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false }
      ]
    },
    "Gorro": {
      "priority": 1,
      "molds": [
        { "id": "Gorro-Copa",     "qty_per_unit": 2, "allowed_rotations_deg": [0, 90, 180, 270], "allow_mirror": true },
        { "id": "Gorro-Visera",  "qty_per_unit": 1, "allowed_rotations_deg": [0], "allow_mirror": false },
        { "id": "Gorro-Pretina", "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false }
      ]
    }
  }
}
```

- **Polo:** proporción 1-1-2 (Delantero-Trasero-Manga).
- **Short:** proporción 1-1 (Delantero-Trasero).
- **Gorro:** proporción 2-1-1 (Copa-Visera-Pretina) — cubre el caso de "un factor distinto de 1" mencionado como excepción realista, sin llegar al extremo de 3.

Estos 3 productos deben usarse como fixtures por defecto en los tests de integración (Suite de pruebas por número de lienzos del plan de arquitectura), y deben poder cargarse/editarse desde el panel de administración (R9) sin modificar código.

## Principio transversal obligatorio

El sistema **no debe contener lógica hardcodeada para casos específicos** (por ejemplo, "si hay exactamente 2 moldes, hacer X"). Debe ser un algoritmo genérico, iterativo o recursivo, que reciba una lista arbitraria de N moldes (con sus cantidades, prioridades, y restricciones geométricas) y determine dinámicamente:

1. Cuántas familias de plantillas se necesitan.
2. Qué molde(s) ancla(n) cada familia (según prioridad).
3. Cuántas repeticiones tiene cada familia.
4. Qué queda como remanente y cómo se consolida con otros remanentes.
5. Repetir el análisis hasta que no queden piezas pendientes de ningún molde (o hasta que el remanente final esté por debajo del `waste_threshold`).

---

## Formato de entrada esperado (sugerido)

```json
{
  "canvas": { "width": 1500, "height": 3000 },
  "waste_threshold_percent": 10,
  "product_definitions": {
    "Polo": {
      "priority": 1,
      "molds": [
        { "id": "Polo-Delantero", "svg_path": "...", "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Polo-Trasero", "svg_path": "...", "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Polo-Manga", "svg_path": "...", "qty_per_unit": 2, "allowed_rotations_deg": [0, 90, 180, 270], "allow_mirror": true }
      ]
    },
    "Short": {
      "priority": 1,
      "molds": [
        { "id": "Short-Delantero", "svg_path": "...", "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false },
        { "id": "Short-Trasero", "svg_path": "...", "qty_per_unit": 1, "allowed_rotations_deg": [0, 180], "allow_mirror": false }
      ]
    }
  },
  "order": [
    { "product": "Polo", "quantity": 5 },
    { "product": "Short", "quantity": 3 }
  ]
}
```

> Nota: `order` es lo que ingresa el usuario en la práctica. El sistema expande esto a moldes individuales usando `product_definitions` (ver R8) antes de aplicar R1-R7. El input alternativo simplificado (lista plana de moldes con cantidad directa, sin agrupación por producto) también debe soportarse, para casos donde no aplique la noción de "producto".

## Formato de salida esperado (sugerido)

```json
{
  "sheets": [
    {
      "template_id": "template_1",
      "repetitions": 10,
      "pieces": [ { "mold_id": "A", "count": 5, "positions": [...] } ],
      "waste_percent": 4.2
    },
    {
      "template_id": "template_2",
      "repetitions": 2,
      "pieces": [ { "mold_id": "B", "count": 6, "positions": [...] } ],
      "waste_percent": 8.1
    },
    {
      "template_id": "remainder_pool_1",
      "repetitions": 1,
      "pieces": [
        { "mold_id": "A", "count": 2, "positions": [...] },
        { "mold_id": "B", "count": 3, "positions": [...] }
      ],
      "waste_percent": 15.0
    }
  ],
  "unplaced_pieces": [],
  "total_sheets_used": 13,
  "total_templates": 3,
  "product_completion": [
    { "product": "Polo", "requested": 5, "completable": 5, "limiting_mold": null },
    { "product": "Short", "requested": 3, "completable": 3, "limiting_mold": null }
  ]
}
```

---

## Caso de prueba / validación (obligatorio incluir en tests)

- **Entrada:** Molde A = 52 piezas (5 por lienzo estándar), Molde B = 15 piezas (no cabe como relleno junto a 5×A), ambos prioridad 1.
- **Resultado esperado (lógico, no hardcodeado — el algoritmo debe LLEGAR a esto, no partir de esto):**
  - Template 1: "A puro", 5×A por lienzo, 10 repeticiones (50×A). Remanente: 2×A.
  - Template 2: "B puro", N×B por lienzo (según capacidad real), repetido hasta agotar la mayoría de B. Remanente: resto de B.
  - Template 3: "Remanente combinado", 2×A + resto de B, nesteados juntos en un solo lienzo (o más, si no caben, aplicando R6).
- **Caso de control (debe funcionar igual de bien):** si un conjunto de moldes cabe perfectamente en una sola plantilla estándar + un único residual, el algoritmo debe converger a esa solución simple (2 lienzos), sin forzar divisiones innecesarias.
- **Caso de control mínimo (1 solo molde):** con un único molde (ej: 50 piezas, capacidad C por lienzo), el resultado debe ser **como máximo 2 plantillas**: una estándar repetida N veces + una residual (1 vez) si `50 % C != 0`, o **solo 1 plantilla** (sin residual) si `50 % C == 0`. Nunca deben generarse más de 2 plantillas cuando solo hay un molde en la orden, ya que R3 (consolidación de remanentes entre moldes) no tiene con qué aplicarse.
- **Caso de generalización obligatorio (N productos arbitrarios):** el sistema debe pasar también un test con al menos **3 productos distintos y heterogéneos** en cantidad de moldes (ej: "Polo" con 3 moldes, "Short" con 2 moldes, y un tercer producto inventado, ej. "Chompa" con 5 moldes — Delantero, Trasero, 2 Mangas, Capucha), en cantidades arbitrarias (ej: 5 Polos, 3 Shorts, 8 Chompas), verificando que:
  1. La expansión producto→molde funciona igual sin importar cuántos productos o moldes por producto se declaren.
  2. El `product_completion` se calcula correctamente para los 3 (o más) productos simultáneamente.
  3. No hay ninguna ruta de código que asuma un número fijo de productos o de moldes por producto.

---

## Entregable esperado de la IA generadora de código

1. Módulo de orquestación (independiente del motor de nesting NFP de SVGnest, que se usa como función de "¿esto cabe?" / "colócalo óptimamente") que implemente R1-R8.
2. Función pura que, dado un conjunto de moldes y un lienzo, determine la mejor combinación de plantilla(s) — con tests unitarios para el caso de validación arriba descrito, el caso de control simple, y el caso de generalización con N productos.
3. Lógica de consolidación de remanentes como un pool reprocesable (debe poder recibir remanentes de N iteraciones, no solo de 2 moldes).
4. Parámetro configurable `waste_threshold_percent` aplicado antes de finalizar el resultado.
5. Sin casos hardcodeados: cualquier prueba con distinta cantidad de moldes, cantidades y prioridades debe pasar por el mismo camino de código.
6. Panel de administración (R9) que permita gestionar `product_definitions` (moldes, productos, relaciones y `qty_per_unit`) desde una interfaz, con persistencia, cargado inicialmente con los 3 productos semilla (Polo, Short, Gorro).
