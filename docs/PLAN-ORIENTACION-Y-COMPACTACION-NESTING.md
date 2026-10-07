# Orientación opcional y compactación del corte

Fecha: 7 de octubre de 2026. Estado: implementado y verificado en Tauri 0.3.19. El alcance y las mediciones se detallan en `IMPLEMENTACION-ORIENTACION-0.3.19.md`.

## Objetivo

Permitir elegir hacia qué borde se concentra el acomodo. Para rollos, la prioridad productiva será completar P1 con el menor largo de corte físicamente válido, aprovechar el ancho disponible y después incorporar prendas P2 completas en la tela retenida.

La devolución exige una franja continua de ancho completo. Un porcentaje elevado de área ocupada no basta para demostrar un menor consumo de rollo. El acomodo debe evaluarse por largo bruto de corte multiplicado por repeticiones, considerando márgenes y todos los destinos necesarios para completar la prenda.

## Hallazgo confirmado en el código

`SVGnest-master/util/placementworker.js` selecciona posiciones con el criterio `rectbounds.width * 2 + rectbounds.height`, desempata por menor coordenada X y aporta el ancho a la evaluación de la población. Este sesgo favorece estrechar el acomodo y puede generar una pila vertical. El adaptador actual compara el largo entre resultados completos recibidos, pero recibe alternativas creadas con ese sesgo; eso no garantiza explorar un acomodo de menor alto.

La captura del usuario muestra P1 a la izquierda y P2 a la derecha. Es un indicio del problema, no una prueba de que una distribución específica quepa con los mismos contornos, giros y separaciones. Habrá que comparar esas alternativas con geometría real.

## Opción propuesta

La regla será opcional y se guardará con la configuración, el borrador y la ejecución. Las alternativas propuestas son Automático, Superior, Inferior, Izquierda y Derecha. Automático conservará el comportamiento anterior de los registros que no tengan el campo nuevo.

La preferencia actuará durante la búsqueda y sus desempates. No se resolverá girando, reflejando o trasladando únicamente el SVG que se muestra. Esas transformaciones podrían invalidar el hilo o la línea de devolución y ocultar que la solución original no fue compactada.

En rollos, Superior tendrá el objetivo de minimizar el extremo inferior de P1 y dejar una franja final al rollo. Izquierda y Derecha deberán actuar como preferencias horizontales subordinadas al largo consumido. Inferior necesita definir explícitamente cómo se identifica y representa una franja previa, porque la lógica actual solo devuelve la banda final. No se habilitará ese caso si no está representado correctamente en interfaz, SVG, PDF y consumo de inventario.

En lienzos fijos, la elección puede aplicar un criterio de concentración por borde sin atribuir devolución de rollo que no corresponda. La selección y su efecto deberán explicarse en lenguaje de producción.

## Cambios previstos, en orden

1. Registrar una referencia reproducible del caso actual, con sus entradas guardadas, contornos, reglas, repeticiones, largo bruto, P1/P2 completos y tiempo. No sobrescribir el historial ni confirmar un corte físico.
2. Agregar un contrato validado de orientación en preparación de entrada, borrador SQLite y parámetros conservados en Historial. Los registros antiguos mantendrán su significado y SVG.
3. Propagar el objetivo hasta los workers y su evaluación de candidatos/población. Priorizar completitud, ausencia de colisiones y permisos; luego consumo y orientación. Usar las mismas reglas en todos los intentos, sin cambiar cantidades ni tolerancias para acelerar artificialmente.
4. Separar la búsqueda de P1 del rescate. Confirmar un acomodo compacto de P1 y su banda de corte; admitir P2 únicamente dentro de la tela que se retiene, según la política que el usuario confirme. Reubicar P1 solo si el resultado sigue siendo más compacto o equivalente y todas las vistas conservan sus mismas posiciones finales.
5. Mantener estándar y residual por destino y conservar MCM, prendas completas y repeticiones. Evaluar el consumo de todas las plantillas; optimizar un residual aislado no justifica empeorar el estándar repetido muchas veces.
6. Incorporar la orientación a las claves de caché de layouts y geometría cuando cambie el cálculo. Evitar reutilizar posiciones de otra política y conservar la cancelación y ejecución en segundo plano.
7. Generar la línea de corte y el balance a partir de posiciones verificadas. El inventario se descontará únicamente con la confirmación existente, usando consumo bruto y repeticiones.
8. Comparar ambos criterios con pedidos pequeños/grandes, uno/dos materiales, MCM activado/desactivado, R15, giros e hilo, formas curvas y rescate completo repartido entre destinos. Medir tiempo, largo consumido y completitud por separado.

## Criterios de aceptación

- Ningún cambio de escala física, reflexión no autorizada, solapamiento o molde omitido para mejorar un indicador.
- P1 debe completar el pedido, con demasía explícita solo cuando corresponda al redondeo.
- P2 debe formar prendas completas y respetar la capacidad de todos sus materiales compatibles.
- En modo de consumo mínimo, el rescate no debe extender el corte confirmado para P1.
- La banda devuelta no puede contener piezas ni margen necesario para el corte.
- Las vistas Principal, Espacio libre y Plan final deben compartir las posiciones finales de P1. SVG y PDF deben representar la misma solución.
- La preferencia elegida debe mantenerse al cambiar de módulo, reabrir un resultado y repetir una ejecución.
- Medir mejora de consumo y tiempo sobre los mismos casos. Documentar los escenarios que empeoren; una heurística no certifica el óptimo global.

## Alcance de la entrega visual anterior (0.3.17)

Se reorganizan cabecera, indicadores y balance de materiales; los precios de entrada de Rollos se presentan en soles. Se preservan valores guardados y los nombres internos históricos de costos para compatibilidad; no se aplica conversión de moneda. El plano, la geometría, las reglas del motor y el movimiento de inventario no se modifican en esta entrega.

En 0.3.19, Superior es la selección inicial para una preparación sin preferencias previas. Los borradores antiguos se recuperan como Automático. Inferior se ofrece únicamente cuando todos los destinos de P1 son lienzos fijos; su uso con rollos se rechaza antes de calcular. La devolución de una franja previa en rollos permanece fuera del alcance, tal como exigía este plan.
