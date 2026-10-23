# R15: unión por borde largo, alineación y prioridad de P1

## Corrección solicitada

La disposición armónica debe unir paneles compatibles por su parte larga, alinearlos y concentrar P1 hacia el borde solicitado. El rescate se coloca después y conserva las posiciones confirmadas de P1. Por indicación del usuario, se mantiene la línea interior de la unión como referencia en la interfaz, el SVG y el PDF.

## Hallazgos reproducidos

Se leyó el registro 77 de la base central y se reprodujo su entrada sin escribir ejecuciones ni movimientos de inventario. Es un pedido de 100 prendas Athletic, talla S, con giros de 0° y 180°, disposición armónica y borde Superior.

Las dos mangas contienen bordes rectos de 617,657 mm y 617,047 mm. La unión natural por esos bordes conserva el mismo giro relativo y requiere una caja envolvente un 2,42 % mayor que la suma de las cajas individuales, debido a la diferencia entre sus extremos curvos. La comprobación anterior rechazaba esa unión por superar la relación 1, aunque sus contornos físicos no se solapan.

Además, el selector favorecía cajas compactas y cantidad de agrupaciones antes que uniones largas útiles y el largo real de P1. El constructor armónico solo comparaba una disposición de filas para rollos, sin contrastarla con columnas bajo el mismo objetivo físico.

Se comprobó con la versión anterior y con la corregida que el rescate conserva las posiciones de P1. La distribución inicial de P1 y sus agrupaciones eran el problema del caso observado. Ver P2 cerca del borde superior no indica por sí mismo que se haya colocado primero: puede ocupar un hueco que quedó después de fijar P1.

## Cambios

- Se priorizan bordes principales compatibles respecto de las dimensiones reales de cada panel. Se reutiliza la relación mínima de compatibilidad geométrica existente; no se reconocen mangas por su nombre, producto o identificador.
- Entre uniones principales válidas se prefiere mantener el mismo sentido relativo de la tela cuando los contornos ya son opuestos, compartir el borde largo y alinear sus extremos. Se conservan los giros autorizados; no se reflejan ni deforman los moldes.
- Una unión larga válida puede superar la relación 1 entre cajas envolventes. Siguen siendo obligatorios el contacto real, la ausencia de solapamientos y la cabida en el lienzo.
- La alternativa flexible mantiene las parejas por bordes principales y libera agrupaciones débiles por tramos cortos. La cantidad de grupos adicionales ya no prevalece sobre el borde solicitado y el largo físico de P1.
- Se comparan filas y columnas. En ambos casos se puntúan las dimensiones físicas del lienzo, evitando minimizar por error el eje intercambiado de cálculo. En rollos se conserva la prioridad vigente de reducir el largo de P1 y la preferencia del borde; en lienzos fijos se mantienen las opciones de borde existentes.
- El refinamiento conserva un acomodo completo previo cuando el nuevo candidato no lo mejora.
- Las líneas de unión se identifican y representan como referencias internas. Su longitud no se presenta como metraje de tela ni como un tiempo ahorrado medido.

La configuración se registra como `armonica-2`. Los reportes anteriores conservan sus geometrías y la interpretación correspondiente a su versión.

## Comprobación del caso adjunto

En el registro reproducido, cada manga 1 se emparejó con una manga 2 por 617,047 mm de borde común. El desfase de sus extremos y de sus cotas superiores es cero en el sistema local de la pareja; ambos paneles mantienen giro relativo 0°.

Se conservan 3 prendas por capa en 33 capas y una prenda residual: 100 prendas completas. Las posiciones y los giros de P1 permanecen iguales antes y después de buscar el rescate.

- Residual anterior: 128,5919 cm de largo útil de corte.
- Residual corregido: 65,9651 cm de largo útil de corte.
- Diferencia: 62,6268 cm de largo previsto, aproximadamente 0,9394 m² de área útil para esta anchura.
- Área útil cortada del pedido: de 125,678879 a 124,739477 m², ponderada por las capas.
- Rescate en la repetición con semilla 71513: de 201 a 231 prendas completas.

Las 33 capas del estándar continúan utilizando el largo completo configurado. La devolución de franja se aplica al residual de una capa. Estos valores comparan los planes calculados; no representan una salida de inventario ni garantizan un óptimo global. Se preservan las advertencias y comprobaciones independientes del ancho real del rollo.

Una segunda entrada, Ropa de baño, conserva 100 prendas con 15 por capa en 6 capas más un residual de 10. Sus cantidades, áreas y posiciones principales también se verificaron sobre los SVG.

## Verificaciones y entrega

- 247 pruebas automáticas aprobadas.
- 103 verificaciones de regresión del motor real en navegador, sin errores de página.
- 33 comprobaciones armónicas: giros, bordes, separación, huecos, unión de paneles desiguales, alineación, referencia interna, cancelación, nueva ejecución y conservación de coordenadas de P1.
- Reproducción de dos pedidos reales, integración independiente del área SVG y conteos físicos multiplicados por capas.
- Nueve casos PDF, 30 páginas A4, texto dentro de página y una hoja por plano. Se inspeccionaron visualmente el estándar y el residual con su referencia interna.
- Tauri: archivos compilados comprobados, ambos modos completos, cancelación y siguiente ejecución. Durante esa prueba se conservaron 7 productos, 62 registros, 92,247582 m de stock y un movimiento de rollo.
- Ocho vistas nativas de Reglas en cuatro temas y dos anchuras, sin desbordamiento.
- 45 módulos propios del motor con sintaxis válida y hasta 500 líneas.

Evidencias de desarrollo: `output/verification/r15-edge-audit/`. La comparación de posiciones es geométrica; no se deduce de la apariencia de una miniatura.

Ejecutable: `src-tauri/target/release/app.exe`, versión 0.3.23, compilado el 23 de octubre de 2026 a las 10:31:05. SHA-256: `BE7930D8924CF5FD2EF804FA2C1A00BD4EEF97DA668728CE362FCFAB401CDF14`.
