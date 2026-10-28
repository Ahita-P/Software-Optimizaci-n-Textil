# Separación uniforme entre moldes

## Hallazgo y alcance

El campo de Reglas estaba expresado en milímetros. La separación se aplicaba entre las piezas enviadas al motor, pero los componentes de un supermolde R15 se unían en contacto directo. Por tanto, una separación positiva no se respetaba dentro de esos grupos.

La indicación actual exige una distancia mínima entre todas las piezas físicas, también dentro de R15 y entre P1 y P2. La interfaz utilizará centímetros y el cálculo y SQLite conservarán milímetros. Dos centímetros en pantalla equivalen a veinte milímetros en el motor.

## Implementación prevista

1. Convertir el valor de interfaz una sola vez al preparar la ejecución; adaptar resúmenes, ayudas y reportes. Conservar 0,2 cm como valor inicial, equivalente a los 2 mm anteriores.
2. Identificar la unidad de los borradores. Convertir valores antiguos de milímetros a centímetros al recuperarlos, sin reinterpretar resultados históricos.
3. Mantener las parejas R15 alineadas por bordes rectos, desplazándolas por la separación elegida. Solo con cero se permite contacto y corte compartido.
4. Representar el grupo mediante una envolvente de búsqueda que reserva su espacio interior. Esa envolvente no se convierte en una pieza física ni aumenta su área declarada.
5. Verificar la separación después de reconstruir todos los contornos, tanto en P1 como en el resultado con rescate. Conservar los giros, las medidas, las prendas completas y las capas.
6. Comprobar distancias y áreas con cero, 0,2 cm y 2 cm; probar grupos, cascadas, rescate y capacidades. Recalcular consumo, merma y devolución a partir del plano aceptado.
7. Compilar y comprobar la aplicación Tauri. Conservar las distribuciones anteriores y los datos del usuario.

Una separación mayor puede reducir las prendas por capa o aumentar el largo utilizado. Ese espacio queda libre entre piezas y no debe contabilizarse como área de moldes. No se aplicará una suma fija al desperdicio: los resultados se obtendrán de la geometría y de las capas calculadas.

## Resultado verificado

Implementado y compilado en Tauri release 0.3.25. El campo, los resúmenes y el reporte PDF presentan centímetros; el motor, el historial y la columna `separacion_mm` conservan milímetros. Los borradores identifican la unidad del campo y las nuevas solicitudes registran la política `all-pieces-1`. Los planos importados conservan sus posiciones; la separación configurada se aplica a los residuales que genere el motor.

R15 conserva las parejas alineadas con la distancia solicitada y una guarda geométrica de aproximación. La envolvente de búsqueda reserva el hueco; después se reconstruyen los moldes originales y se recalculan las áreas físicas. Solo con cero hay bordes coincidentes y longitud de corte compartido. Una comprobación final rechaza contornos demasiado próximos, también dentro de un supermolde y entre P1 y P2.

Comprobaciones aprobadas:

- 274 pruebas automatizadas, incluidas conversiones de unidades, borradores antiguos, parejas, cascadas y distancias alrededor de aberturas.
- 103 verificaciones generales del motor, 36 de disposición armónica y 40 con R16.
- 55 verificaciones específicas de separación con 0, 0,2 y 2 cm; acomodo normal y armónico, planos repetidos, prendas completas de rescate, área de piezas y consumo. Un plano con 1,9 cm se rechaza cuando se solicitan 2 cm.
- Caso aislado de veinte paneles rectangulares en lienzo de 500 × 500 mm: la disposición armónica pasó de 1,001052 m de corte con cero a 1,131014 m con 2 cm. En ambas opciones se conservaron 0,4 m² de piezas y veinte unidades. Son resultados de ese caso, sin prometer el mismo incremento para otras prendas.
- Tauri: escribir 2 cm produjo 20 mm en las tres copias de la solicitud. El borrador conservó 2 cm al cambiar de módulo y la ayuda visual se actualizó con ese valor.
- JAMMERS T-4 del catálogo SQLite: cinco piezas para una prenda, comprobadas con cero y con 2 cm; área física idéntica en ambos cálculos. No se guardaron ejecuciones ni se confirmaron cortes de prueba. Permanecieron 8 productos, 247 moldes, 83 filas de ejecución, 92,247582 m de rollo y un movimiento de inventario.
- Compilación de las cinco interfaces y comprobación de los 49 módulos propios del motor con hasta 500 líneas.

Las evidencias se conservan en `output/verification/spacing/`. Las distribuciones anteriores no se reemplazaron; el ejecutable actualizado está en `src-tauri/target/release/app.exe`.
