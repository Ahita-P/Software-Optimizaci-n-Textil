# Corrección del encaje de contornos y de su verificación

## Problemas reproducidos

Las ejecuciones 85 y 102 contienen Ropa de Baño T-4, pero usan separaciones distintas. No se utilizan sus porcentajes como una comparación directa. Para comprobar la regresión se reprodujeron los mismos moldes, cantidades, dimensiones y separación de la ejecución 102 en cálculos aislados.

La búsqueda armónica aproxima las curvas con una tolerancia de 0,1 mm. La verificación final heredaba la configuración del último motor SVGnest; podía usar 2 mm. En entrantes curvos, esa aproximación podía ocupar espacios inexistentes y rechazar un encaje válido. Al descartar la alternativa, se recuperaba un acomodo menos compacto.

Además, la búsqueda descartaba algunas filas cuya altura provisional excedía el lienzo antes de intentar encajar sus contornos con los de otras filas. Eso favorecía ciertas combinaciones de giros individuales, aunque un motivo ordenado pudiera compactarse mejor.

## Cambios en 0.3.26

- La verificación usa una aproximación explícita de 0,1 mm, independiente de las ejecuciones anteriores. No modifica la configuración global del lector SVG.
- Se conserva la distancia mínima configurada. La corrección no rebaja el espacio solicitado ni admite superposiciones.
- R16 también construye motivos ordenados provisionales y los compacta por sus contornos antes de decidir si caben. El resultado definitivo siempre debe entrar en el lienzo original.
- Una comprobación de área evita explorar la franja provisional cuando sus contornos reservados ya superan el área disponible. Se conservan los presupuestos de búsqueda, la cancelación y los giros permitidos.
- El candidato nuevo solo sustituye al existente si mejora su valoración geométrica. Se mantiene la comparación del consumo de todo el pedido, con capas y residual, antes del rescate.
- Los conjuntos R15 siguen siendo rígidos durante esta búsqueda; no se desarman sus componentes ni se alteran medidas físicas.
- Las nuevas solicitudes identifican R16 como `encaje-2`. Los registros y SVG históricos no se recalculan ni se reemplazan.

## Verificación

El ensayo de Ropa de Baño T-4 con 1 cm conserva ocho prendas por capa y un residual de cuatro para completar cien. El plano estándar pasa de 1589,740 a 1457,067 mm; con doce capas, reduce 1592,076 mm de preparación, manteniendo el residual de 806,579 mm.

Estos valores pertenecen a ese caso. La mejora no implica un óptimo global para cualquier geometría. La comparación se hace con los mismos datos y no con una separación diferente.

La prueba `tests/contour-fit-browser.cjs` comprueba curvas sintéticas y permite reproducir registros exportados como datos de ensayo. Revisa las distancias con una segunda aproximación de 0,025 mm, cuatro veces más fina. No necesita escribir en SQLite ni confirmar cortes. Las evidencias se conservan en `output/verification/contour-fit/`.

Comprobaciones finales: 275 pruebas automáticas, 55 verificaciones de separación, 40 de R16 y 612 comprobaciones de curvas y distancias con los casos exportados. Los 49 módulos propios del motor mantienen sintaxis válida y hasta 500 líneas.

El ejecutable Tauri release 0.3.26 fue recompilado y abierto. La reproducción nativa completó cien prendas en unos 22,4 segundos, sin rechazos geométricos: ocho prendas × doce capas y cuatro en el residual. Se conservaron los ocho productos, 247 moldes, 87 registros de ejecución, 92,247582 m de rollo y un movimiento de inventario. No se guardó ningún reporte de prueba.

La prueba nativa está en `tests/desktop-contour-fit.cjs`. Al abrir la aplicación se conserva el resultado guardado del usuario; es necesario lanzar un nuevo cálculo para obtener el nuevo acomodo. No se generaron nuevos instaladores ni portables.
