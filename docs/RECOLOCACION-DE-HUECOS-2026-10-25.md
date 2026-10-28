# Revisión de huecos después del acomodo armónico

## Diagnóstico

La ejecución 104, con 1,5 cm de separación, muestra ocho prendas por capa y un vacío superior entre los conjuntos. El acomodo existente prioriza reducir el largo de corte y construye filas o columnas por tipos de molde. La inserción usual agrega las piezas al final de cada fila; no revisa todos los huecos interiores después de completar el plano.

El tamaño del hueco no demuestra por sí mismo que quepa otra prenda completa: también deben caber sus demás moldes, con sus cantidades, separaciones y giros. Tampoco basta con cambiar el hueco de lugar para declarar un ahorro. Si las piezas inferiores siguen determinando el mismo largo, el consumo no disminuye.

## Ajuste de R16

Se incorpora una segunda pasada de recolocación, dentro de la opción existente de giros y encaje. No hay nuevos botones ni una regla independiente.

1. Conservar la búsqueda anterior como base. La evaluación de sus estados parciales no cambia; una preferencia visual no debe reducir la capacidad que ya encontraba.
2. Al terminar, volver a probar los elementos rígidos en contactos libres interiores. Los supermoldes R15 se trasladan o giran como conjuntos; sus componentes mantienen sus posiciones relativas.
3. Priorizar el consumo y el borde solicitado. En empates de consumo, concentrar las piezas hacia el inicio del rollo antes de favorecer una envolvente estrecha con un gran hueco superior.
4. Conservar los giros de un conjunto cuando el cambio solo sea visual. Una recolocación no necesita invertir una pieza si eso no mejora el consumo.
5. Intentar completar un candidato parcial colocando sus instancias pendientes en los huecos. Solo aceptar el candidato si aparecen todas las piezas solicitadas, sin duplicados.
6. Comprobar contornos, distancias y límites después del acomodo. El espacio permitido para la búsqueda y los giros siguen siendo los definidos por el usuario.
7. Mantener los presupuestos de búsqueda y la cancelación. La segunda pasada se reserva a la comprobación final y a los residuales; las pruebas rápidas de capacidad conservan su esfuerzo anterior. No establece un límite arbitrario de tiempo.
8. Recalcular la producción, capas, residual, franja y consumo del pedido completo antes del rescate. Las piezas P2 siguen utilizando el P1 ya fijado.

La implementación no usa nombres de prendas ni plantillas particulares. Los ensayos reales provienen de registros exportados de SQLite y no crean reportes de producción ni movimientos de inventario.

## Límites

La búsqueda sigue siendo heurística. Un intento que no logra colocar nueve prendas no prueba que sea matemáticamente imposible. La mejora tampoco garantiza eliminar todos los huecos: las formas, el hilo, las separaciones y las cantidades por prenda limitan las combinaciones válidas.

En los informes solo se considera ahorro de tela una reducción del consumo físico del pedido. Las recolocaciones con el mismo largo mejoran el orden, pero no alteran artificialmente sus porcentajes.

## Verificación final del 26 de octubre

Se compiló y abrió Tauri release 0.3.27, con R16 identificado como `encaje-3`. Pasaron 281 pruebas automáticas, las comprobaciones de separación y R16 y las pruebas independientes con curvas cuatro veces más detalladas. Los 50 módulos propios del motor conservan hasta 500 líneas.

La reproducción nativa de la ejecución 104, con 1,5 cm de separación, completó cien prendas en unos 22,9 segundos: ocho por capa durante doce capas y cuatro en el residual. El corte estándar sigue siendo de 1530,716 mm y el residual de 817,797 mm. La concentración de las piezas hacia el inicio del rollo mejoró; el consumo de ese pedido se mantiene. No se presenta la recolocación como un ahorro de tela.

Se conservaron ocho productos, 247 moldes, 98 registros de ejecución, 92,247582 m de rollo y un movimiento de inventario, antes y después del ensayo. No se guardó ninguna ejecución de prueba ni se confirmó ningún corte. El caso con 2 cm también mantuvo ocho prendas por capa y cuatro en el residual, con verificación de distancias.

Las evidencias están en `output/verification/hole-repair/`. Los SVG históricos se conservan; el ajuste se aplica al lanzar un nuevo cálculo. No se generaron nuevos instaladores ni portables.
