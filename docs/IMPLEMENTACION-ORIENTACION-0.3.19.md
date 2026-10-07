# Orientación y compactación del acomodo

Implementación del plan aprobado. Fecha: 7 de octubre de 2026. Versión: 0.3.19.

## Uso

En Nesting → Reglas → Orientación del acomodo se puede elegir Automático, Superior, Izquierda, Derecha o Inferior. Las preferencias de borde actúan dentro de la búsqueda, sin girar ni reflejar el SVG presentado.

- Automático conserva el criterio anterior. Los borradores y registros sin la propiedad nueva mantienen este significado.
- En rollos, Superior, Izquierda y Derecha priorizan reducir el extremo inferior ocupado. La preferencia horizontal desempata después del largo: no justifica consumir más tela para pegar una pieza a un costado.
- En lienzos fijos, el motor concentra las piezas hacia el borde elegido. Inferior está disponible únicamente con estos lienzos. Se utiliza el lienzo fijo completo, sin atribuir devolución al rollo.
- Superior es la selección inicial cuando no existe un borrador ni una preferencia anterior. Un borrador existente sin orientación se abre en Automático; para probar la nueva compactación hay que elegir Superior.

## Motor y reglas conservadas

`src/motor/orientacion.js` contiene la validación y los criterios de comparación compartidos. El adaptador pasa la política al worker de SVGnest. Se evalúan posiciones desde la primera pieza; la evaluación de la población favorece completitud y cantidad de lienzos antes del largo ocupado. Las contribuciones del largo no pueden superar la penalización de abrir otro lienzo ni recompensar un molde omitido.

El worker conserva el rectángulo de las piezas ya colocadas y lo combina con cada candidato. Se evita reconstruir la lista completa de vértices para todas las posiciones. La mutación de la población intercambia el giro junto con el molde, conservando los permisos de cada pieza.

La orientación llega al intento directo, la búsqueda de capacidad, el estándar, el residual, los candidatos MCM y el rescate. El pedido exacto, los moldes por prenda, los márgenes exteriores, R15, el hilo, los giros, las repeticiones y la cancelación siguen aplicándose. Los perfiles estándar y con huecos comparten esta implementación; no se ha incorporado un backend nativo de Deepnest.

Las claves de layouts incluyen la política y las posiciones fijas cuando existen. Los NFP se reutilizan entre orientaciones porque sus contornos y permisos geométricos no cambian. No se reutilizan posiciones calculadas para otro borde.

## Rescate y corte

Con una orientación explícita en rollos, P2 no puede extender el largo ocupado reservado para P1. El porcentaje configurado sigue decidiendo si la franja se devuelve; no se modifica silenciosamente este umbral.

Cuando el acomodo permite recuperar sus contornos completos, `anclaFija.js` conserva las posiciones verificadas de P1 y el rescate busca entre ellas. También conserva los supermoldes y bordes compartidos de R15. Se descartan candidatos que exceden el largo retenido, que presentan colisiones o que no contienen todos los paneles necesarios para cada prenda P2.

Si una plantilla es un subconjunto de un supermolde desempaquetado, no se utiliza su antiguo contorno de unión como obstáculo: se vuelve a buscar con los moldes completos dentro del mismo límite de corte. El resultado final proporciona las mismas posiciones de P1 a las tres vistas. La coordinación entre destinos mantiene la producción P2 completa.

El consumo continúa siendo una previsión hasta que el usuario confirma el corte. Se calculan largo bruto, márgenes y repeticiones a partir del resultado. No se ha confirmado ningún corte durante esta verificación.

## SQLite, historial y PDF

La propiedad `config.orientacion_acomodo` utiliza los códigos `auto`, `top`, `bottom`, `left` y `right`. La preferencia se guarda con el borrador y mediante el servicio de configuración SQLite. Las ejecuciones conservan sus reglas en el JSON de registro existente; no hace falta crear otra base de datos ni cambiar el esquema.

Vincular rollos a un resultado conserva la configuración. Reabrir un resultado mantiene sus SVG y permite identificar el borde en el encabezado del plano. La tabla de decisiones de Historial y del PDF incluye la orientación y una explicación de su efecto. Los SVG conservan milímetros y el PDF mantiene cada lienzo en una hoja A4 propia y proporcional; esta hoja no es un patrón impreso a escala física 1:1.

## Verificación

- 140 pruebas unitarias aprobadas.
- 97 verificaciones con workers reales en navegador, incluyendo bordes, conservación de P1, área, giros, colisiones, R15, MCM, pedido exacto, prendas P2 completas entre destinos, caché y cancelación.
- Los 34 módulos propios del motor tienen sintaxis válida y hasta 500 líneas. Este control no implica que todas las interfaces HTML o las librerías de terceros cumplan ese límite.
- Tauri 0.3.19 ejecutó una preparación de dos ATHLETIC T-4 con datos reales de SQLite: dos prendas principales, cuatro GORROS completos y corte útil de 939.466 mm, igual al límite reservado para P1. Se verificó la configuración en SQLite mediante una clave temporal eliminada al terminar, sin alterar la preparación del usuario.
- Existencias antes y después: siete productos, 203 moldes, 80 m de rollo, cero movimientos y 45 ejecuciones. Los cálculos de comprobación no se añadieron al historial.
- Control revisado en cuatro temas. Resultado reabierto sin cambiar el SVG. PDF de comprobación: siete páginas A4, orientación Superior incluida, plano y prioridades representados correctamente.

## Comparación reproducible

Se reconstruyeron las entradas físicas conservadas de la ejecución #45: 100 prendas principales, rescate GORROS, R15, separaciones y márgenes. Para la comparación se declararon giros P1 de 0°/180° y P2 cada 90°; no se atribuyen permisos que no estén guardados en esa referencia. Ambas políticas se ejecutaron con semilla 7102026 y el mismo presupuesto de búsqueda. Los resultados son nuevos cálculos, no una edición del registro #45.

- Automático: 33.254402 m brutos previstos, 28 prendas P2 confirmadas y 39.36 s.
- Superior: 32.602840 m brutos previstos, 46 prendas P2 confirmadas y 40.35 s.
- Ambas políticas completaron 100 prendas P1 mediante un estándar de siete prendas repetido 14 veces y un residual de dos prendas.
- Superior redujo el consumo previsto en 0.651562 m (1.96%). El residual pasó de 1348.162 a 939.5 mm de corte útil.

Una referencia geométrica de tres piezas de 400 × 600 mm, sin giros, pasó de 1808 mm a 604 mm de largo de corte. Se verificó la misma área y cantidad de piezas.

Estas mediciones no certifican un óptimo global ni que cualquier pedido sea más rápido. En el pedido real, Superior tardó aproximadamente un segundo más y recuperó más prendas en menos tela. La elección conserva este intercambio de resultados de forma explícita. Se requieren más muestras si se quiere afirmar una mejora general de velocidad.

Las evidencias y SVG de comparación están en `output/verification/v0.3.19/`. El ejecutable verificado está en `src-tauri/target/release/app.exe`, SHA-256 `1EAF83A9207EA7158ADE833DDB3A3C459F7EE135F953F08642EB517E90E38769`. Los ejecutables anteriores se preservaron sin cerrar las sesiones que ya estaban abiertas. Hay que reabrir la app para cargar 0.3.19.
