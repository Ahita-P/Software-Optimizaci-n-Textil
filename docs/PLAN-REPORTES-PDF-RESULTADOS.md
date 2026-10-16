# Plan de rediseño del reporte PDF de resultados

Fecha: 15 de octubre de 2026.

Estado: implementado y verificado el 16 de octubre de 2026. La planificación original se conserva a continuación; la validación de la entrega se detalla al final.

## 1. Propósito y destinatario

El PDF debe entenderse sin conocer DoliOp Studio. Debe permitir revisar qué prendas contempla el plan, cuánto material utiliza, qué aporta el rescate y cómo ejecutar los cortes. Mantendrá la identidad visual de la aplicación, adaptada a lectura e impresión sobre fondo claro.

El lector debe poder responder:

1. ¿Se completa el pedido y hay prendas principales adicionales por redondeo?
2. ¿Cuántas prendas completas de rescate se prevén?
3. ¿Cuánta tela, en m² y kg estimados, se aprovecha gracias al rescate?
4. ¿Cómo cambia el aprovechamiento y cuánta merma queda?
5. ¿Cuántos metros deben prepararse, incluidos los márgenes, y qué franja permanece en el rollo?
6. ¿Qué plano corresponde a cada tela, cuántas veces debe realizarse y cuáles son sus medidas?
7. ¿El consumo sigue previsto o ya se confirmó el corte en inventario?

El documento describirá **producción prevista**, no prendas físicamente fabricadas. Confirmar el consumo del rollo tampoco acredita por sí solo la confección de las prendas.

## 2. Hallazgos del PDF actual

La revisión del generador y de un PDF existente muestra estas oportunidades:

- La identificación inicial incluye el motor y después aparece el tiempo de cálculo. Esos datos desplazan información útil del resultado.
- La sección de decisiones enumera iteraciones, variantes del motor y parámetros de búsqueda. El destinatario no necesita esa configuración para comprender el beneficio ni preparar el corte.
- La comparación sin rescate/con rescate puede dividirse entre dos páginas. Parte del resultado queda aislada en una hoja casi vacía.
- Hay tablas de resultados, pero el beneficio del rescate no ocupa la primera jerarquía visual que ya tiene en la interfaz.
- La presentación numérica del PDF sigue una ruta distinta a la nueva interfaz. Hay que compartir los cálculos para evitar diferencias de precisión, ponderación o comparabilidad.
- Ya existe una página A4 independiente por plantilla distinta y el SVG se ajusta proporcionalmente. Se conservará ese comportamiento.
- La leyenda actual incluye «Verde: corte compartido», aunque el verde también identifica P2. Debe explicar cada marca de manera inequívoca.

La revisión de ese archivo sirve para evaluar contenido y composición; sus cifras no se utilizarán como valores fijos del nuevo reporte.

## 3. Organización propuesta

### Bloque A. Resumen del pedido y del beneficio

Será el inicio del documento, sin una portada vacía que obligue a pasar de página para encontrar los resultados.

**Encabezado compacto:** logo, «Reporte de corte», número del reporte, fecha, producto principal y talla. Solo se incorporarán otros datos de identificación si realmente están almacenados.

**Cumplimiento del pedido:** tabla breve con producto, función —principal o rescate—, cantidad solicitada, prendas completas previstas y balance. Separar los extras de P1 por redondeo de las prendas P2. Para rescate automático, la solicitud se describe como «Máximo posible», sin inventar una cantidad pedida.

**Tres destacados de beneficio**, siguiendo la jerarquía de la interfaz:

- Prendas completas de rescate, con el nombre del producto.
- Tela aprovechada en rescate: m², kg estimados y valor del material en S/.
- Mejora del aprovechamiento en puntos porcentuales, acompañada por el aprovechamiento final.

Las cifras de este resumen corresponden a **todo el pedido, incluidos todos los planos y sus repeticiones**. Una etiqueta de ámbito lo dejará explícito.

Un estado breve indicará «Consumo previsto · corte pendiente de confirmar» o «Consumo registrado · corte confirmado». Si el registro no está vinculado a inventario, se dirá de forma directa, sin confundirlo con un corte confirmado de consumo cero.

### Bloque B. Qué cambia con el rescate

Dos barras horizontales con igual longitud y escala, una debajo de otra:

- **Sin rescate:** piezas principales + espacio que quedaría como merma.
- **Con rescate:** las mismas piezas principales + piezas de rescate + merma restante.

La leyenda usará identificadores, rellenos y trazos reconocibles también en impresión en escala de grises. El color no será la única forma de identificar cada destino.

Debajo, una tabla compacta tendrá columnas **Indicador / Sin rescate / Con rescate / Diferencia** y estas filas:

- Aprovechamiento, en %; diferencia en puntos porcentuales.
- Merma dentro del corte, en m².
- Peso estimado de esa merma, en kg.
- Valor del material de esa merma, en S/ cuando exista precio registrado.

Las barras, su leyenda, la tabla y la nota de comparación se mantendrán juntas. No se partirá una comparación breve entre hojas.

Una nota numerada explicará que se compara **el mismo corte y el mismo acomodo principal, con y sin las piezas de rescate**. No se presentará como una competición contra otra ejecución independiente del motor. Solo se mostrará una mejora cuando los datos conservados permitan demostrar esa equivalencia.

### Bloque C. Destino y consumo de cada tela

Cada material tendrá un bloque con su nombre y una tabla de **Destino / Área (m²) / Peso estimado (kg) / Valor del material (S/)**:

- Piezas de la prenda principal.
- Piezas de las prendas de rescate.
- Merma restante dentro del corte.
- Total del área útil cortada.

Próximos a la tabla, separar visualmente:

1. **Franja útil conservada en el rollo:** m² y kg estimados. Está fuera del corte; no se suma a la merma ni al rescate.
2. **Metraje físico a preparar:** metros lineales con márgenes y repeticiones. Agrupar por rollo cuando varios planos consumen el mismo inventario.
3. **Base de valoración:** precio por m² y gramaje/densidad conservados en ese resultado. Son las referencias que permiten entender S/ y kg.
4. **Estado del consumo:** si está confirmado, mostrar el consumo efectivamente registrado y el saldo anterior/posterior de los movimientos disponibles; si está pendiente, mostrar únicamente la previsión. No sustituir un movimiento histórico por el saldo actual del catálogo.

El resumen global por material no se mezclará con cifras de una sola repetición. Las telas distintas conservarán sus propias densidades y precios.

Los márgenes están fuera del área útil: el peso y el valor de la tabla anterior no se presentarán como peso o costo total bruto del rollo. La longitud física con márgenes llevará su propia etiqueta. No se añadirá una valoración de márgenes si el registro no la conserva o no permite derivarla con certeza.

### Bloque D. Guía para realizar los cortes

Una tabla de preparación relacionará cada plano con su hoja de dibujo. Incluirá:

- Identificador legible del plano y material/rollo cuando conste.
- Tipo: estándar, residual u otra variante realmente almacenada.
- Prendas principales por corte y aportación del rescate cuando corresponda.
- Cantidad total de repeticiones de ese plano.
- Aportación total al pedido y página donde se encuentra el dibujo.

Se utilizará «Realizar N cortes de este plano en total». Así se evita interpretar «repetir N» como un primer corte más N cortes adicionales.

Cuando una prenda use dos telas, la tabla explicará que ambos planos aportan moldes a las mismas prendas. No se sumarán sus cantidades como prendas independientes. Si la completitud de P2 depende de varios planos o materiales, se mostrarán sus aportaciones sin atribuir prendas completas a cada plano por separado sin respaldo de los datos.

Los detalles necesarios para preparar el corte —medidas, márgenes, separación y sentido del hilo— se comunicarán de forma operativa y compacta. No se incluirá un volcado de todas las reglas internas. La relación completa de moldes solo se incorporará si aporta identificación necesaria al corte, evitando convertirla en un catálogo que desplace el resultado.

### Bloque E. Un plano final por hoja A4

Cada plantilla distinta tendrá su propia página A4. Las repeticiones de una plantilla idéntica se expresarán como cantidad; no producirán copias del mismo dibujo. Se incluirá el **plan final**; las otras vistas de la interfaz no generarán páginas redundantes.

En cada hoja:

- Encabezado: identificador del plano, material y tipo de corte, con correspondencia exacta con la guía de preparación.
- Cantidad de cortes de ese plano destacada, con producción por corte claramente diferenciada del total.
- Medidas del lienzo útil completo y medidas físicas del corte con márgenes, con etiquetas distintas. Un lienzo configurado de largo mayor no debe confundirse con el largo realmente cortado.
- Dibujo SVG vectorial, centrado y con el mayor tamaño disponible, manteniendo su orientación, contornos, posiciones y proporción.
- Línea de corte, franja que permanece en el rollo y leyenda de principal/rescate. Si existen bordes compartidos, se identificarán con su marca específica; no con una etiqueta genérica que confunda todo el verde con corte compartido.
- Una nota breve sobre la unidad física y el carácter proporcional de la impresión.

La orientación de la hoja A4 se escogerá a partir del marco físico del dibujo, incluidos los márgenes. Se usará horizontal cuando corresponda a un plano más ancho; no se girarán las piezas para llenar la página. El encuadre conservará la franja y los límites del SVG aprobado.

La nota dirá: **«Vista proporcional en A4. No es una plantilla para cortar a escala real. Las dimensiones indicadas corresponden al plano físico; el SVG conserva la geometría en milímetros».**

Los nombres largos se resolverán mediante ajuste de líneas y un identificador corto enlazado con la guía, sin recortar información necesaria ni reducir indefinidamente el dibujo. El nombre completo quedará visible en la guía. Una cadena larga no debe impedir exportar el PDF.

### Extensión del documento

No se fijará una cantidad de páginas idéntica para todos los pedidos. Los bloques A–D podrán compartir hojas cuando se lean bien, y crecerán según los materiales y planos. Un pedido sencillo no debe arrastrar páginas de configuración ni hojas con dos líneas aisladas. Las páginas de planos siempre serán independientes.

## 4. Notas para comprender las cifras

Las ayudas de la interfaz se convertirán en referencias numeradas y notas breves al pie del bloque correspondiente. El PDF debe entenderse impreso; no dependerá del mouse, de enlaces ni de abrir la aplicación.

Notas principales:

1. **Tela aprovechada en rescate:** superficie convertida en moldes de prendas P2 completas, incluidas todas las repeticiones. La franja que permanece en el rollo es un concepto separado.
2. **Peso estimado:** área × densidad registrada para cada material; no es un pesaje con balanza. Si el gramaje está en g/m², se convierte a kg/m² antes del cálculo.
3. **Valor del material:** área × precio por m² registrado, en soles. Excluye confección y precio de venta. El valor recuperado no representa ingresos, utilidad ni dinero devuelto.
4. **Aprovechamiento:** superficie de las piezas ÷ superficie útil realmente cortada × 100. Excluye márgenes y la franja conservada.
5. **Mejora:** diferencia de aprovechamiento en puntos porcentuales sobre la misma base. No se rotulará como «porcentaje de ahorro».
6. **Metraje físico:** longitud del corte con márgenes × cantidad de repeticiones. El inventario se descuenta al confirmar el corte, una sola vez.

Solo se mostrarán las notas que correspondan a los datos presentes. Se evitarán párrafos largos junto a cada cifra y la repetición de la misma explicación en varias hojas. Las unidades permanecerán en las cabeceras de las tablas o junto a los valores destacados.

## 5. Cálculos y coherencia con la interfaz

- Reutilizar la capa compartida `result-benefits.js` y su adaptación del reporte guardado. El PDF tendrá su propia composición, pero no otra fórmula de negocio paralela.
- Tomar como fuente la ejecución almacenada en SQLite, sus plantillas, datos conservados y movimientos de inventario. No ejecutar nuevamente el motor ni sustituir datos históricos por medidas o precios actuales.
- Sumar áreas por plantilla y sus repeticiones antes de calcular el porcentaje global. No promediar porcentajes ni aplicar las repeticiones dos veces a totales que ya las incluyen.
- Mantener la identidad de superficie: principal + rescate + merma = área útil cortada, dentro de la tolerancia numérica. La franja conservada se muestra aparte.
- Calcular los kg y valores de cada tela con su densidad y precio; sumar después. No aplicar el gramaje o precio de una tela al conjunto de materiales.
- Contar prendas completas P1/P2 una sola vez, aunque tengan moldes repartidos entre varias telas. Los extras de P1 no se atribuyen a P2.
- Usar m², kg y metros lineales con tres decimales; %, puntos porcentuales y soles con dos. Conservar la precisión original durante el cálculo. Evitar que una cantidad positiva muy pequeña parezca cero mediante una indicación de umbral cuando sea necesario.
- Mostrar S/ sin convertir artificialmente valores históricos por el nombre interno de sus campos. No introducir USD en las etiquetas.
- El porcentaje sobre todo el lienzo configurado, si se incluye como dato secundario, llevará ese denominador explícito. No se confundirá con el aprovechamiento neto del corte.
- Los bordes compartidos, cuando estén registrados, podrán expresarse como longitud de corte compartido. No se traducirán en ahorro de tiempo o dinero sin medición que lo respalde.

## 6. Casos que el reporte debe resolver

- **Rescate desactivado:** mostrar producción y distribución del material principal, sin anunciar una mejora por rescate.
- **Rescate solicitado sin ninguna prenda completa:** mostrar cero prendas previstas y una nota basada en los avisos guardados. No contar moldes parciales como prendas.
- **Resultado antiguo sin comparación verificable:** mostrar la distribución conservada y «Comparación no verificable con este registro». No inventar una situación anterior ni una ganancia.
- **Precio o peso ausente:** usar «No registrado» u omitir el destacado correspondiente. Un dato ausente no se convierte en cero. Un precio explícitamente registrado como cero sí conserva ese significado.
- **Alguna tela sin peso o precio:** conservar las cifras válidas por material; no presentar una suma parcial como total del pedido.
- **Resultado incompleto, cancelado o fallido:** distinguir su estado y qué resultados válidos conserva, si los hay. No presentar un plan terminado ni instrucciones de corte cuando no lo sea. Los errores internos y las trazas permanecen fuera del reporte entregable.
- **Registro sin SVG:** mantener la información disponible e indicar que el plano no está conservado, sin dibujar un sustituto ficticio.
- **Varios materiales, planos o rollos compartidos:** agrupar consumo correctamente y conservar la relación entre moldes y prendas completas.
- **Inventario confirmado o pendiente:** reflejar el estado real al exportar y su fecha cuando esté registrada. Volver a exportar no modifica el consumo.

## 7. Información que saldrá del PDF entregable

No se incluirán nombre/variante del motor, iteraciones, tiempo de búsqueda, detalles NFP/WASM, parámetros genéticos, registros de consola, rutas de archivos, nombres de tablas de SQLite ni un «registro técnico del proceso».

Los efectos relevantes de las reglas sí se comunicarán como resultados: prendas adicionales por redondeo, cantidad de cortes, separación necesaria, orientación física ya dibujada, franja conservada y bordes compartidos cuando existan. No hace falta explicar MCM o R15 con sus identificadores internos para entender esos efectos.

La información técnica seguirá conservada internamente. El rediseño cambia la presentación del documento, no elimina evidencia de las ejecuciones ni modifica sus reglas.

## 8. Implementación prevista

### Etapa 1. Preparar el modelo de presentación

Conectar `report-pdf.js` con las métricas compartidas del reporte normalizado. Revisar los casos antiguos y la relación entre las plantillas y sus totales. Mantener el generador sin efectos sobre inventario o catálogo.

### Etapa 2. Construir resumen, comparación y balance

Implementar los bloques A–C con cifras de la misma fuente que Nesting e Historial, barras vectoriales, tablas y notas. Sustituir la comparativa anterior y retirar la configuración técnica del recorrido del documento.

### Etapa 3. Relacionar preparación y planos

Construir la guía de cortes, identificadores, referencias de página y páginas A4 del plan final. Conservar el SVG y mejorar únicamente su encuadre, metadatos y leyenda. La geometría de las piezas no se recalcula.

### Etapa 4. Resolver paginación y legibilidad

Añadir reserva de espacio para bloques indivisibles, cabeceras de tabla repetidas en continuaciones extensas y separación entre secciones. Evitar títulos sin contenido, filas cortadas, notas huérfanas, columnas excesivamente alejadas y reducción del cuerpo tipográfico para forzar contenido.

Usar textos y cifras seleccionables, gráficos vectoriales y fuentes compatibles con tildes, ñ, m² y símbolos de unidades. Verificar la lectura del PDF sin depender de las fuentes instaladas en el equipo receptor.

### Etapa 5. Verificar y entregar

Probar la exportación desde Tauri, revisar los números frente a la interfaz del mismo reporte y renderizar todas las páginas de los casos representativos. Entregar el PDF revisado antes de preparar un nuevo distribuible si se solicita después.

Archivos principales previstos: `src/scripts/report-pdf.js`, `src/scripts/report-data.mjs` solo si necesita una adaptación de presentación y la capa compartida de beneficios. Los componentes de composición se separarán por responsabilidad cuando haga falta; los módulos nuevos se mantendrán por debajo de 500 líneas, sin duplicar fórmulas ni crear otra interfaz o almacenamiento.

No se prevén cambios en el motor, la geometría, las reglas de rescate, el esquema de la BD ni los movimientos de stock. Si durante la implementación aparece un dato imposible de obtener con lo ya conservado, se señalará como ausente antes de proponer una ampliación independiente.

## 9. Verificación y criterios de aceptación

- El primer bloque permite identificar pedido, producción prevista y beneficio sin leer configuraciones del programa.
- Toda cifra indica su unidad y ámbito: pedido completo, material o una repetición del plano.
- El PDF y la interfaz coinciden para el mismo registro, con diferencias limitadas al formato de presentación.
- La comparación usa la misma área de corte y P1 verificablemente fijo; el cambio se expresa en puntos porcentuales.
- El resumen muestra m², kg estimados y S/ cuando los datos lo permiten, con las notas que explican su alcance.
- Principal, rescate y merma cuadran con el área útil cortada; los márgenes y la franja conservada no se cuentan dos veces.
- Las cantidades de prendas no se duplican por usar dos telas ni por repetir bloques informativos.
- La guía y las hojas de planos tienen identificadores, repeticiones y páginas concordantes. Un plano repetido muchas veces sigue teniendo una sola hoja de dibujo.
- Cada plano distinto ocupa una página A4 propia, con el SVG íntegro, proporción y orientación correctas, dimensiones legibles y leyenda comprensible en color y en gris.
- Nombres largos, múltiples materiales y tablas extensas no producen solapamientos, páginas vacías ni comparaciones breves divididas.
- Se prueban estándar/residual, varias telas, redondeo, rescate activo/desactivado/sin prendas, datos antiguos, valores ausentes, consumos pendientes/confirmados y cantidades positivas muy pequeñas.
- Se comprueba por extracción de texto que no reaparezcan iteraciones, motor, logs o registro técnico. Se revisan visualmente todas las páginas; una extracción correcta por sí sola no acredita una buena composición.
- La generación de bytes PDF no modifica stock ni resultados. La exportación final solo registra el archivo por el mecanismo existente; las pruebas de composición se harán sobre copias o generación en memoria para no llenar el historial de archivos de prueba.

## 10. Alcance de la planificación original

La entrega inicial definió el contenido, la jerarquía visual, las notas, las fuentes de datos y la validación del reporte. Tras su aprobación, se implementó la composición en el generador existente.

## 11. Implementación y validación

- Resumen de todo el pedido, comparativa sin/con rescate sobre una base verificable y notas numeradas. Se distinguen porcentaje, puntos porcentuales, m², kg estimados y valor del material en soles.
- Balance por tela, franja conservada y consumo previsto o confirmado. Las cantidades físicas incluyen las repeticiones y los márgenes correspondientes; los importes de material útil no se presentan como costo total de fabricación.
- Guía de cortes con aportes de P1/P2, total principal, cantidad de cortes y página del plano. Dos telas con el mismo nombre mantienen su identificación como principal o secundaria.
- Una hoja A4 por plano distinto, con SVG vectorial proporcional, tipo de corte, medidas y prioridades. Las repeticiones no duplican páginas.
- Configuración del motor, iteraciones, tiempo de búsqueda, rutas y logs excluidos del contenido entregable.
- Módulos separados de modelo, composición y planos. Las métricas se reutilizan desde la misma capa que Nesting e Historial; no se añadieron datos de prueba al catálogo ni a la BD.
- `npm test`: 169 pruebas correctas. `npm run build` y compilación Tauri de release completadas.
- Exportación en memoria de 12 escenarios, con revisión de 42 páginas: rescate, rescate desactivado, rescate sin prendas, dos telas, registros antiguos, datos ausentes, nombres largos, múltiples repeticiones, orientación horizontal, ejecución incompleta y SVG ausente. Verificación de A4, límites del texto, continuidad de comparaciones y referencias a páginas.
- Verificación nativa del generador con un resultado real de SQLite y comparación con las cifras del Historial. Se confirmó la ruta de la base central y que productos, moldes, resultados, movimientos, archivos registrados y saldo de rollos permanecieran sin cambios.
- PDF entregable generado a partir del reporte guardado, sin volver a ejecutar el motor ni confirmar un corte. El ejecutable actualizado conserva la versión 0.3.22 en la ruta habitual de release.
