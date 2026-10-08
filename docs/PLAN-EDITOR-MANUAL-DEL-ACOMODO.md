# Plan de edición manual del acomodo final

Fecha: 7 de octubre de 2026. Estado: propuesta para revisión; funcionalidad no implementada.

## 1. Objetivo y alcance acordado

Permitir que el usuario seleccione, arrastre y gire los moldes existentes en el plano final para mejorar el acomodo. Los permisos proceden de la configuración del software, no de los ángulos que casualmente aparecen en el resultado del motor.

Indicaciones del usuario:

- Solo se mueven los moldes propuestos por el motor. No se agregan, eliminan ni duplican piezas.
- No se agranda el lienzo ni se cambian las medidas reales de los moldes.
- La devolución al rollo debe seguir funcionando; con umbral 0%, cualquier franja horizontal completamente libre elegible se devuelve.
- Primero se planifica. Este documento no autoriza modificaciones de código, motor, interfaces ni base de datos.

Interpretación operacional propuesta del límite: el área editable queda dentro de la zona que el motor ya destinó al corte. La franja que ya se devuelve al rollo no se convierte en espacio adicional de trabajo. El ajuste puede mantener o reducir el corte original; nunca superarlo. Esta interpretación diferencia expresamente el lienzo configurado completo del largo que realmente se cortaría.

El marco de edición permanece estable mientras se arrastra. La línea de corte se recalcula como resultado del movimiento, sin contraer el área de interacción en mitad del gesto. Deshacer puede recuperar una posición anterior válida dentro del mismo límite.

## 2. Hallazgos del proyecto actual

1. `src/scripts/nesting-results-view.js` muestra las vistas Principal, Espacio libre y Plan final. El SVG visible se clona desde el resultado y se ajusta al tamaño de la ventana.
2. `src/scripts/nesting-results.js` calcula métricas ponderadas por área y repeticiones, añade el marco físico con márgenes y serializa los SVG guardados.
3. `src/core/ancla/salidaGrupo.js` hace que las tres vistas compartan las posiciones finales de P1 y evalúa la franja sobre la geometría combinada cuando hay rescate.
4. `src/core/calculador/evaluadorFranja.js` calcula el último extremo ocupado, incluye la reserva de separación actual y aplica el umbral de devolución. Los lienzos fijos no generan esa devolución por compactar piezas.
5. `src/scripts/nesting-preflight.js` intersecta los giros elegidos con los permisos del molde y con el sentido del hilo. Esta política debe compartirse con el editor.
6. `src/core/validarPlano.js` verifica contornos, huecos, límites y solapamientos. No constituye por sí solo una verificación completa de la separación mínima, los permisos de giro y las cantidades de cada copia.
7. Los identificadores `data-molde` / `data-piece-id` identifican el molde de origen; pueden repetirse en varias copias. Los componentes R15 añaden otros identificadores, pero aún no existe un modelo uniforme y persistente de instancias editables.
8. El resumen guardado contiene SVG, métricas y solicitudes; no garantiza conservar por instancia todos los permisos efectivos, las pertenencias a conjuntos y la geometría estructurada necesaria para editar un registro histórico con seguridad.
9. `src-tauri/src/cut_plans.rs` exige que un plan vinculado coincida con el resultado registrado y rechaza sobrescribirlo con otra geometría. `execution_history.rs` también protege los registros cerrados. Son protecciones que deben mantenerse mediante revisiones, no desactivarse.
10. `MovimientoRollo` registra el consumo al confirmar un corte. La versión exacta del acomodo que se confirma debe quedar identificada.

Conclusión: no basta con mover un `<path>` y actualizar su atributo `transform`. La geometría, los cálculos, las tres vistas, la versión guardada y el consumo deben representar el mismo plan.

## 3. Experiencia de uso propuesta

Entrada: botón **Editar acomodo** en Plan final, cuando el cálculo esté terminado y ese corte no esté confirmado.

Durante la edición:

- Selección visible de una copia concreta: nombre del molde, prenda, talla, prioridad, tela y orientación actual.
- Arrastre con el ratón y controles de giro únicamente para las orientaciones permitidas. Por ejemplo, cuatro orientaciones podrían ser 0°, 90°, 180° y 270°; no son cuatro grados de rotación ni una autorización general para cualquier molde.
- Herramientas compactas: Deshacer, Rehacer, Restaurar acomodo del motor, Cancelar y Guardar ajuste.
- Movimiento con teclado para ajustes precisos en milímetros, con un paso configurable. El paso de movimiento no se confundirá con la separación mínima de corte.
- Zoom y desplazamiento de la vista separados del arrastre de moldes. Ampliar la vista no altera las dimensiones físicas.
- Avisos concretos: «Se cruza con otra pieza», «No respeta la separación», «Supera el área de corte» o «Este giro no respeta el hilo».
- Comparación compacta del original y del ajuste: largo de corte, tela devuelta, aprovechamiento neto y metraje total con repeticiones. Las cantidades de prendas y moldes permanecen visibles como constantes.
- Aviso antes de modificar una plantilla repetida: «Este cambio se aplicará a las 14 capas de esta plantilla», usando la cantidad real almacenada.

Un movimiento geométricamente inválido se previsualiza como inválido y no se acepta al soltar. Se conserva la última posición válida. Cancelar restaura el plan de partida; Guardar ajuste exige verificar el plan completo.

## 4. Modelo geométrico necesario

Crear un modelo independiente del DOM. El SVG se genera desde ese modelo y nunca será la única fuente de posiciones.

Cada instancia de molde debe conservar:

- Identificador estable y único de la copia, distinto del identificador del molde del catálogo.
- Ejecución, revisión, plantilla, material, producto, talla y prioridad.
- Referencia al molde original y copia inmutable de la geometría efectiva usada en la ejecución, ya expresada en milímetros.
- Contorno exterior y huecos; medidas y transformaciones CAD de origen conservadas o normalizadas de forma verificable.
- Posición, orientación absoluta y estado de espejo original, con un pivote consistente.
- Permisos de giro efectivos y reglas de hilo aplicadas al generar el plan.
- Pertenencia a un conjunto completo y, cuando corresponda, a un grupo R15.
- Relaciones y transformaciones locales de los componentes unidos por corte compartido.

El giro permitido es la intersección de permisos del molde, configuración de su prioridad y restricciones del hilo. No se deduce de las orientaciones utilizadas por el motor. Un gorro configurado con cuatro giros podría quedar limitado a dos por el hilo.

Los permisos usados en la ejecución se conservan en SQLite como parte del plan. Una edición posterior del catálogo no cambia silenciosamente las reglas o medidas de un resultado histórico. Para aplicar otras medidas o reglas se genera un nuevo cálculo.

La primera versión no permite reflejar piezas, escalarlas, deformarlas ni modificar sus contornos. Si el motor utilizó un espejo autorizado, se conserva ese estado original.

## 5. Validación de movimientos

### Coordenadas y precisión

- Convertir las coordenadas del puntero a coordenadas del área útil usando la transformación inversa del SVG, considerando zoom, márgenes, desplazamiento y redimensionado de ventana.
- Calcular y guardar en milímetros. Redondear solo lo que se muestra al usuario; no acumular redondeos entre movimientos.
- Componer la transformación de edición con la transformación base del molde. Evitar invertir por segunda vez geometrías CAD o vistas previas.

### Límites, separación y huecos

- Ningún contorno puede entrar en los márgenes, salir del ancho útil ni superar el largo de corte original autorizado para editar.
- Comprobar contornos reales; una caja rectangular sirve para descartar vecinos lejanos, no para decidir por sí sola si dos piezas colisionan.
- Conservar huecos y curvas. La discretización necesaria para validar debe usar una tolerancia documentada y no sustituir el trazado vectorial de exportación.
- Verificar separación entre piezas mediante operaciones poligonales o distancias robustas. La tolerancia numérica no puede convertirse en una autorización para violar la separación del usuario.
- El uso de aberturas internas debe seguir las reglas aplicables del plan; no confundir un hueco de tela real con un vacío decorativo del SVG.
- Excluir del análisis las líneas de corte, textos, fondos, márgenes y ayudas del editor.

### R15: corte compartido

Propuesta para la primera versión: mover los componentes que comparten corte como un bloque rígido. El usuario ve qué piezas se están moviendo juntas.

Los giros del bloque se validan componente por componente, considerando sus ángulos relativos; no basta con intersectar listas sin esas transformaciones. Las líneas compartidas se transforman y sus métricas se regeneran.

Separar un bloque R15 sería otra operación explícita, con nueva validación de separación y recalculo del ahorro de corte compartido. Queda fuera de la primera entrega para no romper silenciosamente esa regla.

## 6. Franja devuelta y prioridad del rescate

Definiciones por plantilla: ancho útil `W`, largo configurado `H`, largo de corte original `L0` y largo de corte validado después del ajuste `L`.

Límites: `0 < L <= L0 <= H`. Los márgenes físicos se añaden por fuera como actualmente; no se descuentan del área útil ni se suman dos veces.

Procedimiento después de aceptar un movimiento:

1. Verificar la colocación de todas las instancias P1 y P2.
2. Obtener el último extremo ocupado por cualquier pieza, incluyendo la reserva de separación que corresponda según el evaluador compartido.
3. Aplicar el umbral de devolución guardado en el plan. Con 0%, la franja final realmente libre debe devolverse cuando existe.
4. Confirmar que el corte obtenido no supera `L0`.
5. Generar la línea y la franja desde esa evaluación, usando exactamente el mismo resultado para interfaz, persistencia y reportes.

La franja devuelta nunca puede contener P1 ni P2. Si P1 se compacta pero una pieza P2 permanece más abajo, esa P2 impide subir la línea hasta el nuevo extremo de P1. El usuario debe reacomodar también P2 para obtener esa reducción. El editor no la borra, no fabrica prendas incompletas y no declara tela ocupada como devuelta.

P2 no obtiene permiso para ampliar el corte original ni para entrar en la franja ya devuelta. No se recalcula un nuevo relleno automáticamente: únicamente se reubican las piezas existentes.

Con umbrales distintos de 0% puede haber cambios discontinuos en el corte al alcanzar el mínimo de devolución. Se mostrarán como consecuencia de la regla configurada, no como un error de porcentajes.

En lienzos fijos, mover piezas mantiene las dimensiones de la hoja. No se inventa una devolución al rollo ni una reducción de consumo equivalente a la de un rollo.

## 7. Cantidades, repeticiones y MCM

- Se editan plantillas distintas, no dibujos duplicados de todas las capas.
- Mover una pieza del corte estándar modifica su posición en todas las repeticiones de esa plantilla.
- El corte residual se edita independientemente, con sus propias repeticiones.
- No cambia la cantidad solicitada, la producción P1/P2, la capacidad expresada en prendas completas, el número de repeticiones ni el redondeo/MCM ya calculado.
- Antes de guardar se vuelven a verificar los conteos por molde, prioridad, talla y material, multiplicados por las repeticiones. Las prendas que necesitan dos telas se cuentan una sola vez.
- No se permite transferir piezas entre plantillas o materiales en la primera versión. Mover un dibujo de una plantilla repetida 14 veces a otra repetida una vez no conserva las cantidades físicas; esa función requeriría una planificación adicional.

## 8. Recalculo único de resultados

Mover o girar un molde rígido no cambia su área. El aprovechamiento solo cambia si cambia el área útil que realmente se corta. Si el corte conserva su largo, un acomodo visualmente más compacto no debe inventar una mejora del porcentaje.

Para cada plantilla validada:

- Área de piezas: suma de las áreas reales P1/P2, descontando sus huecos.
- Área útil cortada: `W × L`.
- Aprovechamiento neto: área de piezas / área útil cortada.
- Aprovechamiento sobre lienzo completo: área de piezas / (`W × H`).
- Merma del corte: área útil cortada menos área de piezas.
- Área devuelta: `W × (H - L)` cuando la devolución se aplica.
- Consumo bruto: largo útil cortado más los márgenes superior e inferior, multiplicado por las repeticiones y convertido a metros.

El resumen global se calcula sumando áreas y consumos ponderados por repeticiones. No se promedian porcentajes de plantillas con el mismo peso si tienen áreas o repeticiones diferentes.

Recalcular también desglose de materiales, pesos, costos previstos en soles, ahorro de corte compartido y comparaciones con el original. Conservar el criterio actual que distingue costo sobre área útil y metraje bruto; cambiar la contabilidad de márgenes sería una decisión aparte.

Las tres vistas se regeneran desde las mismas posiciones editadas: Principal muestra P1; Espacio libre muestra los huecos respecto de P1 y la franja, siguiendo la semántica actual; Plan final muestra P1 y P2. Esa vista intermedia no debe interpretarse como tela todavía libre después de colocar P2.

## 9. SQLite, revisiones y confirmación del corte

Conservar el resultado original del motor. Guardar un ajuste crea una revisión derivada de esa ejecución, con fecha, geometría validada y comparación con su versión de partida.

Esquema propuesto, pendiente de diseño y migración durante la implementación:

- **RevisionPlano**: ejecución de origen, número de revisión, revisión de partida, tipo motor/manual, estado borrador/validada, reglas congeladas y resumen calculado.
- **PlantillaRevision**: dimensiones originales, límite editable, largo validado, material, unidades y repeticiones de cada plantilla de la revisión.
- **InstanciaMoldeRevision**: identidad de cada copia, geometría efectiva conservada en SQLite, permisos, prioridad, conjunto, grupo R15 y transformación. La referencia al catálogo no reemplaza la geometría histórica.
- Vincular archivos exportados y confirmación de corte con la revisión exacta utilizada. Los campos y relaciones definitivos se resolverán antes de escribir una migración.

La revisión guardada debe ser un conjunto coherente y transaccional. Una revisión publicada no se sobrescribe para convertirla silenciosamente en otra; se deriva una revisión nueva. Los datos geométricos son la autoridad y los SVG y resúmenes son representaciones regenerables del mismo conjunto.

El servicio nativo comprobará origen, estado del corte, conteos, reglas, límites, métricas y revisión esperada. Se diseñará una puerta de validación geométrica completa para guardar y confirmar; los porcentajes del DOM no se aceptarán como prueba de validez. La primera fase técnica debe demostrar cómo compartir o contrastar las operaciones poligonales entre validación interactiva y validación autoritativa sin resultados contradictorios.

Guardar un ajuste no consume tela. Confirmar corte usa el metraje bruto de la revisión seleccionada y vuelve a verificar el inventario real, sumando consumos si varias telas/plantillas comparten rollo. La confirmación permanece idempotente por ejecución y rollo.

La confirmación deja bloqueada la revisión física usada. Una ejecución con consumo confirmado queda de solo lectura para esta funcionalidad: editarla después no puede devolver automáticamente metraje ni aplicar un segundo descuento. Reversiones de inventario o nuevos cortes son operaciones distintas y quedan fuera de este plan.

Historial y pantalla principal consultan la revisión aplicada: mismo SVG, cantidades y métricas. Una revisión alternativa no cuenta como otra ejecución ni multiplica la producción en las estadísticas.

## 10. PDF, SVG y resultados anteriores

- El PDF identifica ejecución y revisión, distingue «Resultado del motor» de «Ajuste manual» y muestra los mismos datos de la interfaz.
- Cada plantilla mantiene su propia hoja A4, su proporción, leyenda P1/P2 y repeticiones. La página A4 sigue siendo una vista proporcional, no una plantilla impresa a tamaño real.
- El SVG descargable conserva unidades físicas en milímetros, márgenes y geometría de la revisión validada. No incluye selección, controles, cuadrícula del editor ni colores de una posición inválida.
- Los PDF/SVG ya exportados permanecen asociados a la revisión que los originó; al guardar otra revisión no se sobrescriben archivos anteriores.
- Los planes históricos sin identificación fiable de instancias y permisos siguen disponibles para consulta y exportación. No se habilita edición reconstruyendo datos por intuición a partir del dibujo o del catálogo actual. Se ofrece generar un nuevo plan cuando falte información.

## 11. Estado y rendimiento

- El borrador del editor se guarda en SQLite, separado de la revisión aplicada. Cambiar de módulo o reiniciar la app debe permitir recuperarlo sin convertirlo en un corte confirmado.
- Encapsular iniciar, suspender, restaurar y cerrar el editor, con limpieza de eventos y trabajos. La funcionalidad debe funcionar con la navegación HTML actual y poder reutilizarse si después se adopta un contenedor único.
- Un cálculo nuevo que termine en segundo plano no sustituye silenciosamente el plan que el usuario está editando. Se notifica su disponibilidad y cada sesión de edición pertenece a una ejecución concreta.
- Durante el arrastre se actualiza la representación con `requestAnimationFrame` y se buscan vecinos mediante un índice espacial. No se ejecutan el motor completo, NFP, PDF ni todas las consultas SQL en cada movimiento.
- Validación costosa en trabajo separado; resultado identificado por revisión y número de movimiento para descartar respuestas antiguas. Al soltar y al guardar se exige una validación completa.
- Cachés de geometría e índice espacial son temporales y se invalidan por cambios de posición. SQLite sigue siendo el almacenamiento persistente.

## 12. Entregas propuestas y condiciones para avanzar

1. **Contrato de datos y reglas.** Documentar instancia, conjunto, plantilla, revisión y límite físico. Resolver cómo conservar permisos y componentes R15 desde ambos motores. Entregable: especificación de datos y migración propuesta, aún sin aplicarla.
2. **Prueba técnica aislada.** Validar equivalencia de coordenadas, giros, huecos, colisiones y separación con geometría representativa, incluido R15. Comparar validación interactiva y autoritativa. El resultado decide la viabilidad técnica antes de tocar producción.
3. **Edición básica por plantilla.** Selección, arrastre, giros permitidos, teclado, límites, deshacer/rehacer y grupos R15 rígidos. Mantener cantidades y el tamaño físico.
4. **Corte y métricas.** Recalcular franja, márgenes, aprovechamiento y consumo desde un único modelo. Incorporar comparación con el motor y regenerar las tres vistas.
5. **Revisiones e inventario.** Aplicar una migración aditiva, recuperación del borrador, guardado transaccional y bloqueo de cortes confirmados. Integrar selección de revisión con la confirmación existente.
6. **Historial y exportaciones.** Consumir la revisión aplicada en Inicio, Reportes, PDF y SVG. Mantener acceso al original y archivos anteriores.
7. **Pruebas en Tauri.** Verificar interacciones reales, tamaños de ventana, temas, varios lienzos, sesiones sucesivas y motor en segundo plano. Preparar una nueva versión solo después de aceptar el alcance e implementar estas fases.

Cada fase debe cumplir sus criterios antes de la siguiente. No se promete una duración hasta medir la prueba técnica.

## 13. Pruebas de aceptación

- Dos copias del mismo molde se seleccionan por separado sin mover la equivocada.
- Un molde con cuatro giros permite los cuatro cuando las reglas lo permiten; con hilo estricto solo permite la intersección correspondiente.
- Mover 10 mm significa 10 mm con cualquier zoom, tamaño de ventana o escala de pantalla. Deshacer/restaurar recuperan exactamente las transformaciones anteriores.
- Ninguna pieza cambia de área, talla, prioridad, material, espejo o cantidad por un movimiento.
- Se rechazan solapamientos, separación insuficiente, salida por un borde y entrada en la franja ya devuelta. Las curvas y huecos se validan como geometría, no solo como cajas.
- Con umbral 0%, compactar todas las piezas reduce el corte y aumenta la devolución; si P2 queda más abajo, la línea no la atraviesa. Con otros umbrales se aplica la misma regla almacenada.
- Se mantienen prendas P2 completas, conteos multitelas, MCM y repeticiones. Una edición del estándar se aplica a sus repeticiones; el residual no cambia inadvertidamente.
- Un grupo R15 conserva sus bordes compartidos y los permisos efectivos de cada componente.
- Las tres vistas, el historial, la pantalla principal, el PDF y el SVG muestran la misma revisión y sus mismas métricas.
- Guardar no cambia el inventario; confirmar descuenta una vez el consumo de la revisión confirmada. Doble clic, saldo cambiado, corte ya confirmado o revisión desactualizada no producen descuentos incorrectos.
- Cambiar de módulo, cerrar/reabrir y recibir otra ejecución terminada conservan la sesión de edición correcta. Fallos de guardado no dejan métricas y SVG pertenecientes a versiones diferentes.
- Los planes históricos incompatibles se abren de solo lectura, sin inventar identificadores, medidas ni permisos.

## 14. Decisiones de interfaz por revisar antes de implementar

Recomendaciones de la primera entrega: editar cada molde individual salvo componentes R15 unidos; guardar ajustes como revisiones del mismo resultado; conservar el motor original; no transferir entre lienzos; no editar cortes ya confirmados; no añadir prendas P2 nuevas automáticamente.

Antes de implementar, revisar expresamente la interpretación del límite de edición del apartado 1 y el tratamiento de bloques R15 del apartado 5. Lo acordado es no agrandar el lienzo ni modificar el inventario al mover piezas; el techo de la zona ya destinada al corte es la política conservadora propuesta para cumplirlo.

Calidad: módulos propios con responsabilidades separadas y objetivo de hasta 500 líneas; ninguna regla especial por nombre de producto; geometría y permisos procedentes de la base y de la configuración de la ejecución. Pruebas enfocadas en invariantes físicos y de inventario, no en reproducir la implementación.
