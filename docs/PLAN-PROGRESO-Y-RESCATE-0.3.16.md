# Progreso, acceso al resultado y revisión del rescate

Fecha: 4 de octubre de 2026.

## Diagnóstico

El cálculo de Tauri se ejecuta en una WebView persistente. Sus mensajes se guardan en el registro de SQLite, pero únicamente los títulos de etapa llegan a la ventana visible. Por eso el diálogo de detalle termina en los mensajes de preparación de la tela.

La carga automática del resultado depende de una transición de activo a terminado y de que el usuario ya esté en el paso 5. Entrar en ese paso después de terminar no vuelve a consultar el resultado.

El rescate ya recorre estándar y residual dentro de cada grupo. Sin embargo, los moldes P2 se filtran por el destino principal/secundario, y esos destinos pueden representar dos lienzos del mismo material. Esa separación impide explorar el otro lienzo aunque su tela sea compatible. Debe distinguirse la identidad del lienzo del material requerido.

## Cambios de seguimiento y navegación

1. Transportar los mensajes reales del motor en lotes ordenados entre WebViews. Recuperar el detalle al volver a Nesting; conservar su guardado definitivo en SQLite.
2. Actualizar las descripciones del progreso según la etapa real, sin inventar porcentajes ni añadir límites de tiempo.
3. Consultar el resultado asociado al borrador al entrar en el paso 5, aunque el cálculo haya terminado en otro paso o módulo. Mostrar un error recuperable si falla su lectura.
4. Evitar cargas concurrentes y que una ejecución anterior sustituya una preparación nueva.
5. Probar dos ejecuciones sucesivas, navegación durante el cálculo, retorno después de terminar, reapertura del detalle y stock intacto.

## Contrato para corregir el rescate

- Explorar cada plantilla estándar y residual de todos los lienzos de material compatible. Un lienzo de otra tela no se considera intercambiable por compartir dimensiones.
- Cada candidato incluye todas las cantidades por prenda de los moldes P2 requeridos. Si no cabe el conjunto completo, descartar ese candidato; nunca conservar paneles sueltos.
- Mantener los moldes y la producción P1, los permisos de giro/hilo, separación, R15, medidas físicas y la franja que vuelve al rollo.
- La cantidad fija P2 es global y debe ponderarse por las repeticiones; no multiplicar silenciosamente la meta por cada lienzo.
- Actualizar conjuntamente conteos, reporte, snapshot y validaciones de SQLite si se permite que un molde use varios destinos compatibles. Mantener la interpretación de ejecuciones anteriores.
- Comprobar el caso donde no cabe ningún gorro completo, el caso estándar y residual y dos lienzos del mismo material. Comparar con dos materiales diferentes.

El usuario autorizó incluir también el rescate en esta entrega. Se implementaron los destinos compatibles según la identidad del material registrado, sus giros por lienzo y la conciliación de conjuntos completos. El snapshot conserva los destinos de cada molde P2; el guardado nativo y DetalleCorte usan ese mismo contrato. Los registros anteriores sin esa lista mantienen su destino original.

## Verificación de la entrega

- 130 pruebas JavaScript de la aplicación, incluido el orden y recuperación de mensajes. Los casos de rescate incluyen estándar y residual en dos lienzos, un lienzo secundario único, materiales diferentes, un candidato con un panel faltante y cantidad fija global. La reapertura conserva las cifras y el SVG originales al vincular el plan a inventario.
- 35 pruebas Rust de persistencia, cantidades, inventario y sesión. Los nuevos destinos suman prendas completas cuando son del mismo material y siguen exigiendo completar todos los materiales necesarios.
- Dos ejecuciones nativas sucesivas con SHORTS T-4 y GORROS T-S de SQLite, usando ambos perfiles de motor. En máximo se confirmaron 9 gorros completos en el lienzo principal y 10 en el secundario, 19 en total. Con cantidad fija de uno se produjo solamente un gorro.
- El detalle avanzó desde 13 mensajes durante el cálculo hasta el registro completo. Navegar a Productos, terminar el cálculo allí, regresar a Reglas y pulsar el paso 5 abrió el resultado sin tocar la campana.
- Los conteos de cada molde P2 en los SVG coinciden con DetalleCorte al guardar el plan. La prueba conservó 7 prendas, 203 moldes, 80 m de stock y cero movimientos de consumo; se restauró el borrador del usuario.

Las cifras anteriores son resultados de las pruebas indicadas, no datos incorporados al catálogo ni parámetros especiales del algoritmo. Las evidencias están en output/verification/v0.3.16.
