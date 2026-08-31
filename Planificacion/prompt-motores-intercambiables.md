# Prompt técnico: Motores de nesting intercambiables (arquitectura multi-motor)

## Contexto

El sistema ya tiene definida una capa de orquestación (ver documentos: `prompt-nesting-textil-svgnest.md` y `plan-arquitectura-nesting-textil.md`) que depende de una función única `nestOnce(pieces, canvas, options) → { placements[], waste_percent, unplaced[] }` como **único punto de contacto** con el motor de nesting (Fase 0 del plan de arquitectura).

Ahora se necesita que **esa función pueda respaldarse en distintos motores intercambiables**, empezando por dos:
1. **SVGnest** (ya integrado, JS puro, algoritmo genético + NFP).
2. **Deepnest** (fork de SVGnest con módulo nativo en C para acelerar el cálculo de NFP/Minkowski) — específicamente la variante desacoplada de Electron, pensada para correr en Node puro (repositorio base: `ShaMan123/Deepnest`).

El objetivo es que el resto del sistema (todas las fases 1-8 ya definidas) **nunca sepa ni le importe** qué motor se está usando por debajo — solo interactúan con `nestOnce()`.

---

## Objetivo

Implementar un **patrón de adaptador + registro de motores**, de forma que:
- Cada motor tenga su propio "adaptador" que traduce entre el formato común del sistema y el formato nativo de ese motor.
- Un registro central decida, según configuración, a qué motor reenviar cada llamada.
- Agregar un motor nuevo en el futuro (ej. un tercero) implique solo escribir un adaptador nuevo, sin tocar el resto del sistema.

---

## Estructura de carpetas requerida

```
/engines
  /svgnest
    adapter.js        ← traduce el formato común ↔ formato nativo de SVGnest
  /deepnest
    adapter.js        ← traduce el formato común ↔ formato nativo de Deepnest
  registry.js          ← mapa { "svgnest": adapterSvgnest, "deepnest": adapterDeepnest, ... }
  index.js             ← punto de entrada único: nestOnce(pieces, canvas, options)
```

---

## Contrato común que TODO adaptador debe cumplir

### Entrada
```typescript
interface PieceInput {
  id: string;
  svg_path: string;               // geometría de la pieza
  quantity: number;                // cuántas copias de esta pieza nestear en esta llamada
  allowed_rotations_deg: number[]; // ángulos permitidos, ver R4 del documento de restricciones
  allow_mirror: boolean;           // ver R4
}

interface CanvasInput {
  width: number;
  height: number;
}

interface NestOptions {
  engine: "svgnest" | "deepnest" | string; // motor a usar
  fidelity: "quick" | "high";              // ver documento de optimización de búsqueda de capacidad
  timeBudgetMs?: number;                   // presupuesto de tiempo, especialmente en modo "quick"
}
```

### Salida (idéntica sin importar el motor)
```typescript
interface NestResult {
  placements: Array<{
    piece_id: string;
    x: number;
    y: number;
    rotation_deg: number;
    mirrored: boolean;
  }>;
  fitsCompletely: boolean;   // true si TODAS las piezas solicitadas se ubicaron
  waste_percent: number;
  unplaced: string[];        // ids de piezas que no se pudieron ubicar
}
```

**Regla crítica:** ningún adaptador puede alterar este contrato. Si un motor no soporta nativamente algo (ej. ángulos de rotación restringidos, o el flag de espejo), el adaptador debe **simularlo/filtrarlo en la capa de traducción** (ej. generando variantes rotadas manualmente antes de pasarlas al motor, si el motor no lo soporta de forma nativa), nunca relajando la restricción silenciosamente.

---

## Implementación del registro (`registry.js`)

```javascript
const svgnestAdapter = require('./svgnest/adapter');
const deepnestAdapter = require('./deepnest/adapter');

const ENGINES = {
  svgnest: svgnestAdapter,
  deepnest: deepnestAdapter,
};

function getEngine(engineId) {
  const engine = ENGINES[engineId];
  if (!engine) {
    throw new Error(`Motor de nesting desconocido: "${engineId}". Motores disponibles: ${Object.keys(ENGINES).join(', ')}`);
  }
  return engine;
}

module.exports = { getEngine, ENGINES };
```

## Punto de entrada único (`index.js`)

```javascript
const { getEngine } = require('./registry');
const config = require('../config'); // debe incluir defaultEngine

async function nestOnce(pieces, canvas, options = {}) {
  const engineId = options.engine || config.defaultEngine || 'svgnest';
  const engine = getEngine(engineId);
  const result = await engine.nestOnce(pieces, canvas, options);
  validateNestResult(result); // función que verifica que cumple el contrato de salida exacto
  return result;
}

module.exports = { nestOnce };
```

- `validateNestResult` debe lanzar un error explícito si el adaptador devuelve un objeto que no cumple el contrato exacto (campos faltantes, tipos incorrectos) — esto evita que un bug en un adaptador se propague silenciosamente al resto del sistema.

---

## Tarea específica: adaptador de Deepnest

Antes de escribir `engines/deepnest/adapter.js`, la IA generadora de código debe **investigar en el repositorio fuente de Deepnest** (`ShaMan123/Deepnest` o el fork que se esté usando) lo siguiente:

1. **¿Cuál es la función/módulo de entrada real del motor de nesting?** (probablemente en `main/deepnest.js` o similar) — identificar su firma exacta: qué parámetros recibe y en qué formato (arrays de puntos `{x, y}`, no paths SVG directamente, muy probablemente).
2. **¿Cómo espera el "bin"/lienzo?** (¿como un polígono rectangular, o como dimensiones simples ancho/alto?).
3. **¿Cómo maneja rotaciones?** ¿Acepta una lista de ángulos permitidos por pieza, o solo un booleano "permitir rotación libre sí/no"? Si es más limitado que el contrato común (`allowed_rotations_deg` arbitrario), el adaptador debe compensarlo generando manualmente las variantes rotadas permitidas como piezas "pre-rotadas" antes de pasarlas al motor.
4. **¿Cómo maneja el espejo/mirror?** ¿Es un flag global o por pieza? Si es global, el adaptador debe desactivarlo por completo si CUALQUIER pieza en el lote tiene `allow_mirror: false`, y manejar el resto por separado si hace falta.
5. **¿Cómo se instala y ejecuta el módulo nativo en C (Minkowski/NFP)?** Verificar los pasos de build (`npm run build-all`, remoción de bindings de Electron) documentados en el propio repo, y confirmar que compilan correctamente en el entorno de destino (Node version, SO) antes de integrar.
6. **¿Qué formato de salida da el motor?** (posiciones x/y, rotación aplicada, qué pieza quedó sin ubicar) — mapear cada campo a la interfaz `NestResult` del contrato común.

**Entregable de esta tarea:** un archivo `engines/deepnest/adapter.js` funcional, con tests que verifiquen:
- Que un mismo conjunto de piezas y lienzo, corrido con `engine: "svgnest"` y con `engine: "deepnest"`, da resultados **válidos y comparables** (mismas piezas ubicadas o razones claras de por qué no, en formato idéntico).
- Que las restricciones de `allowed_rotations_deg` y `allow_mirror` se respetan igual de estrictamente en ambos motores, incluso si uno de ellos requiere simularlas en la capa de traducción.

---

## Uso esperado desde la capa de orquestación existente

Ningún código de las Fases 1-8 (expansión de producto, ancla única, prioridades, remanentes, multi-tela, etc.) debe modificarse para soportar múltiples motores — todas siguen llamando a la misma función:

```javascript
const { nestOnce } = require('./engines');

const resultado = await nestOnce(piezas, lienzo, { engine: 'deepnest', fidelity: 'quick' });
```

El motor a usar puede definirse:
- Globalmente, en configuración del sistema (`config.defaultEngine`).
- Por orden específica (el usuario elige qué motor usar para esa producción).
- Opcionalmente, en modo comparación: correr la misma composición de piezas con ambos motores y quedarse con el de mejor `waste_percent` (uso experimental/benchmarking, no para producción regular salvo que se decida lo contrario).

---

## Criterios de aceptación

1. Agregar Deepnest como motor **no requiere tocar ninguna fase de la pipeline existente** (R1-R10) — solo agrega un adaptador nuevo y lo registra.
2. `nestOnce()` sigue siendo la única función que el resto del sistema conoce; ningún módulo de negocio importa código de `engines/svgnest` o `engines/deepnest` directamente.
3. Cambiar el motor por defecto es un cambio de **una sola línea de configuración**, no de código disperso.
4. Los tests de la Fase 0 (definidos en el plan de arquitectura) deben poder correr contra **cualquier motor registrado**, parametrizando el motor como variable del test — no duplicar la suite de tests por motor.
5. Si un adaptador falla en instalarse o compilarse (ej. el módulo nativo de Deepnest no compila en el entorno actual), el sistema debe **degradar con un error claro al intentar usar ese motor específico**, sin afectar el funcionamiento del resto de motores ya registrados (ej. SVGnest debe seguir funcionando aunque Deepnest falle).
