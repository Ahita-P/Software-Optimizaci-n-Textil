# Evaluación de Deepnest y corrección de los modos de nesting

Fecha: 3 de octubre de 2026.

## Hallazgo confirmado

El programa ejecuta SVGnest en JavaScript. El adaptador identificado como `deepnest` también llama a SVGnest, con una configuración que permite usar huecos. No ejecuta la implementación original de Deepnest, C++ ni WebAssembly. No hay alternancia automática entre dos motores.

La copia de Deepnest en `vendor/deepnest` no está conectada al flujo de Tauri. Su existencia en el repositorio no implica que esté funcionando en la aplicación. El adaptador de compatibilidad `src/engines/deepnest/adapter.js` sigue activo para leer configuraciones guardadas del modo de SVGnest con huecos.

## ¿Se puede integrar el Deepnest original?

Sí. La dificultad es su arquitectura, no una incompatibilidad fundamental entre lenguajes:

- `vendor/deepnest/index.mjs` y `main/background.js` necesitan Node.js y sus procesos de trabajo.
- `binding.gyp` compila `src/addon.cc` y `src/minkowski.cc`. El módulo utiliza NAN/V8 y se carga mediante `bindings('addon.node')`: no es una biblioteca con una interfaz C que Rust pueda invocar directamente.
- El módulo compilado debe ser compatible con la versión y arquitectura de Node empaquetadas. La compatibilidad de esta copia con Node 22 no se ha comprobado mediante una compilación.
- Parte del trabajo geométrico continúa en JavaScript (`main/processPair.mjs` usa Clipper). Tener un componente C++ no garantiza por sí solo menor tiempo total.

Tauri permite distribuir un proceso auxiliar de Node con la aplicación. La opción recomendada para una integración futura es un **sidecar controlado desde Rust**, con Node, el addon y los recursos necesarios empaquetados para Windows. El cliente no tendría que instalar Node ni mantener un servidor externo.

Fuentes oficiales: [sidecar Node en Tauri](https://v2.tauri.app/learn/sidecar-nodejs/), [binarios auxiliares](https://v2.tauri.app/develop/sidecar/), [addons C++ de Node](https://nodejs.org/api/addons.html).

## Adaptaciones necesarias antes de activar ese motor

1. Crear un protocolo de entrada y salida por stdin/stdout con identificador de ejecución, progreso, resultado, error y cancelación. Rust debe ser dueño del proceso y de su cierre. El sidecar no debe abrir otra base de datos: catálogo, reglas, consumo de rollos e historial siguen en la SQLite central.
2. Fijar la unidad física en milímetros. La copia local usa por defecto pulgadas y una escala de 72; no se pueden trasladar sus resultados al lienzo sin una conversión explícita y verificable.
3. Respetar los giros permitidos de cada molde. El flujo actual del proveedor prueba incrementos globales de `360 / rotations`; todavía no se ha demostrado que cumpla las restricciones de hilo por pieza de nuestro contrato.
4. Preservar identificadores, cantidades, margen y separación. La combinación de líneas del proveedor no debe aplicar un segundo corte compartido sobre la regla R15 de la aplicación.
5. Devolver lienzos independientes con geometría física, no el SVG que el proveedor compone apilando hojas. La aplicación conserva el plano estándar y sus repeticiones, el residual cuando corresponde y la sincronización MCM entre telas.
6. Mantener la misma posición de la prenda principal al añadir rescate, distinguir prioridades y verificar que no existan solapamientos. El PDF debe seguir mostrando cada plano en su propia hoja A4, con medidas indicadas.
7. Mantener ejecución en segundo plano, progreso y cancelación manual. No usar el límite de 60 segundos de `cli.mjs` ni introducir otro límite de tiempo oculto.
8. Adaptar el ciclo de búsqueda y el cierre de workers; el `EventTarget` compartido y las rutas dependientes del directorio de trabajo requieren aislamiento por ejecución.
9. Revisar las declaraciones de licencia de la revisión escogida antes de distribuirla: el paquete declara MIT, pero `LICENSES.md` enumera archivos con otras licencias, incluido `main/deepnest.js`. No se ha resuelto esa discrepancia.

Reescribir el motor completo en Rust o convertir esta copia a WASM supone un trabajo diferente. No se recomienda hacerlo como parte de una corrección del adaptador.

## Plan de la corrección actual, previo a editar el motor

Esta entrega corrige el flujo que ya está instalado; no activa todavía el Deepnest original.

1. Conservar el identificador `deepnest` para no romper configuraciones e historial guardados, pero mostrar su comportamiento real: **SVGnest con huecos**. El otro modo será **SVGnest estándar**. Eliminar afirmaciones de velocidad, C++ o Minkowski nativo que no corresponden al flujo ejecutado.
2. Transmitir todas las opciones al adaptador base, incluida la memoria de geometría/NFP, población, mutación, tolerancia, progreso y señal de cancelación. No modificar los objetos del llamante ni perder opciones futuras.
3. Devolver íntegro el resultado geométrico. Conservar todos los SVG, el largo ocupado en mm y los demás campos; no fabricar un porcentaje de desperdicio cuando falte un dato.
4. Registrar en nuevas ejecuciones el backend y el modo efectivos. No reescribir ejecuciones antiguas ni atribuirles un backend que no registraron.
5. Añadir pruebas de propagación de opciones, conservación de resultados, errores y cancelación. Comprobar en navegador el uso real de huecos, las medidas, los giros y la reutilización de NFP también a través del identificador `deepnest`.
6. Ejecutar las pruebas de la aplicación y las comprobaciones de calidad del motor. Recompilar Tauri, verificar su conexión a la SQLite central y generar una nueva demo conservando las anteriores.

Estas correcciones no cambian las cantidades solicitadas, las reglas textiles ni la geometría de los moldes. La mejora de rendimiento buscada es recuperar el trabajo de geometría que el adaptador estaba recalculando al perder su memoria compartida.

## Criterio para una futura integración original

Comparar ambas implementaciones con los mismos moldes, cantidades, reglas, unidades y criterios de búsqueda. Medir tiempo total y uso de memoria, y validar solapamientos, giros, producción completa, repeticiones y consumo de rollo antes de elegir un resultado. Un plan que no cumpla las reglas no puede sustituir al válido por ser más rápido.

La integración original queda pendiente de un prototipo compilado y de esas pruebas. Esta evaluación no equivale a una medición de su velocidad ni a una integración terminada.

## Corrección entregada y verificación en 0.3.9

El adaptador ya transmite las opciones completas y devuelve el resultado del backend sin reconstruirlo ni inventar porcentajes. Los modos, los valores predeterminados del constructor y los metadatos identifican SVGnest. Las nuevas ejecuciones y los planes vinculados a inventario conservan `engine_info` en sus JSON de SQLite; no hace falta otra base ni una migración del esquema. Un registro anterior se presenta como anterior, sin atribuirle una implementación que no guardó.

Comprobaciones realizadas:

- 100 pruebas de JavaScript y 27 de Rust aprobadas.
- 67 comprobaciones geométricas en navegador aprobadas: cantidades, estándar/residual, MCM, rescate, R15, contornos, huecos, giros, dimensiones, cancelación y devolución horizontal.
- En Tauri, ambos modos ejecutaron un molde del catálogo real y conservaron sus medidas registradas. Al pasar de dos a tres copias, el número de relaciones geométricas calculadas permaneció en 2 y se recuperaron 2 relaciones de la caché. Se validaron las posiciones y el área total de las piezas.
- Se comprobó el catálogo, el mejor SVG, la actividad reciente y los reportes en los cinco módulos y los cuatro temas.
- La ubicación física comprobada fue `%APPDATA%\com.doliop.studio\doliop.db`. Antes y después de la prueba nativa permanecieron 7 productos activos, 203 moldes activos, 16 reportes visibles y 80 m de inventario. La prueba del motor no guardó ejecuciones ficticias.
- Los 31 módulos JavaScript propios del motor tienen sintaxis válida y como máximo 500 líneas. Esta comprobación no es una certificación de tamaño de todas las interfaces o archivos Rust del proyecto.

Evidencia local: `output/verification/v0.3.9/unit-tests.txt`, `rust-tests.txt`, `browser-engine-performance.txt`, `desktop-smoke.json` y `desktop-engines.json`.

Se recompilaron `src-tauri/target/release/app.exe`, `src-tauri/target/debug/app.exe` y el instalador NSIS de 0.3.9. La nueva demo se distribuye en `output/demo/v0.3.9`, conservando las versiones anteriores.

La reutilización de geometría está comprobada para esos casos; todavía no hay un porcentaje de aceleración medido con pedidos de producción grandes, ni una comparación contra el Deepnest original.
