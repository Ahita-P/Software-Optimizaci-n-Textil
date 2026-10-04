# Devolución de franjas y avance del cálculo — 0.3.4

Fecha: 3 de octubre de 2026.

## Por qué quedaba espacio

En la ejecución 13 registrada en SQLite, ATHLETIC produjo 100 prendas: un estándar de siete unidades repetido catorce veces y un residual de dos. El estándar incluyó un gorro por capa. La búsqueda intentó dos gorros, no obtuvo un acomodo completo y aceptó el último candidato confirmado. Un fallo de esa búsqueda heurística no demuestra una imposibilidad matemática.

Los huecos entre contornos no equivalen a espacio donde cabe una prenda completa: deben caber todos los paneles del gorro, con su separación, giros y sentido del hilo. El optimizador actual tampoco garantiza el mejor acomodo global. Las estrategias de búsqueda y la cuota de rescate se revisarán en la siguiente optimización de reglas.

La regla anterior exigía que la franja del final representara al menos un 30% del largo útil y tuviera 15 mm. Una banda menor permanecía dentro del área del corte, aunque estuviera completamente libre.

Al medir el SVG final guardado del estándar de esa ejecución, la banda inferior libre tiene 203,823 mm (20,38 cm), el 8,35% de sus 2440 mm útiles. El corte guardado usa los 2440 mm completos; con umbral 0%, ese mismo acomodo delimita un corte de 2236,177 mm. Esta comparación se hizo en memoria, sin recalcular la búsqueda ni modificar la ejecución histórica. Un nuevo cálculo podrá obtener posiciones distintas.

## Regla configurada por el usuario

En Reglas aparece **Franja que vuelve al rollo**, con un porcentaje de 0 a 100 y **0% por defecto**. Con 0% se recupera cualquier banda horizontal completa que quede libre al final del lienzo; se retiró el mínimo oculto de 15 mm. La línea cruza todo el ancho y se sitúa después de las piezas y la separación de corte. Los huecos internos entre moldes continúan disponibles para rescate; no se tratan como una banda continua.

El valor elegido se conserva en la tabla `Configuracion` de SQLite, con la clave `nesting.returnStripThresholdPct`. Cada nueva ejecución guarda además su propio `config.franja_devolucion_min_pct`; cambiar la preferencia no reinterpreta resultados anteriores. No se modifica el esquema de la BD ni se generan prendas o ejecuciones precargadas.

Se evalúa una franja antes del rescate para delimitar el área disponible. Después se mide otra vez el acomodo final, incluyendo sus piezas de rescate. Ese mismo resultado alimenta el consumo, la merma, la franja recuperada, el plan guardado y la visualización. El SVG mantiene sus dimensiones físicas en milímetros y muestra la banda que permanece en el rollo.

La devolución reduce el consumo previsto del plan. Guardar o exportar aún no confirma un corte físico ni descuenta automáticamente las existencias del rollo.

## Estado de avance

El panel principal muestra una animación de piezas, mensajes de la etapa real y tiempo transcurrido. Durante el cálculo la barra es indeterminada: no inventa un porcentaje ni un tiempo restante. Al completar el trabajo muestra 100%.

**Ver detalle del proceso** abre un diálogo con los mensajes de la sesión. Es accesible por teclado y puede cerrarse con Escape. La animación respeta la preferencia de movimiento reducido. El historial conserva los registros técnicos existentes; no se reincorporan al PDF.

## Alcance

No cambia la búsqueda de capacidad de P1, el MCM, los criterios R15 ni la búsqueda lineal actual de rescate. El cambio de devolución es la regla solicitada en esta entrega. La búsqueda más eficaz de huecos y el tratamiento global de P2 siguen diferenciados en el plan de optimización de reglas.

La versión se distribuye en `src-tauri/target/release/app.exe` y `output/demo/v0.3.4`. Se conservan las versiones anteriores y la base SQLite del usuario.

## Verificación de la entrega

- 72 pruebas JavaScript aprobadas: umbral configurable, banda menor de un milímetro, límites de porcentaje, balance por repetición, mensajes de avance y registro de la regla.
- 43 comprobaciones con geometría real en el navegador: contornos dentro del corte, franja menor de 15 mm y rescate que termina más abajo que la prenda principal, además de cantidades, MCM y cancelación existentes.
- 26 módulos propios del motor pasan la comprobación de sintaxis y el límite de 500 líneas. Las interfaces y las bibliotecas externas conservan su alcance separado.
- Compilación nativa Tauri 0.3.4 y generación del instalador NSIS completadas.
- Verificación en Tauri contra SQLite: preferencia 30% guardada y recuperada tras recargar; luego se restauró el estado original sin preferencia, por lo que vuelve al 0% inicial. Los siete productos, 203 moldes activos y trece registros de ejecución permanecieron intactos.
- Ejecución de prueba en memoria con una talla real de TRAJE DE AGUA: pedido completo, corte posterior a todos los contornos, consumo consistente con el corte final y tres vistas SVG con dimensiones físicas idénticas. No se guardó una ejecución de prueba.
- Revisión visual de los cuatro temas, diálogo centrado, apertura por botón, cierre con Escape, devolución del foco y movimiento reducido; sin errores JavaScript en Tauri. La leyenda distingue la banda devuelta en el visor final.

Las pruebas de velocidad publicadas en `RESULTADOS-OPTIMIZACION-MOTOR.md` corresponden a la entrega 0.3.3 y no se presentan como una nueva medición de la búsqueda de rescate.
