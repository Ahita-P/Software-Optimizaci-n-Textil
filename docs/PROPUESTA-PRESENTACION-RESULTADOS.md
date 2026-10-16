# Propuesta para comprender los resultados de nesting

Estado: implementada en los resultados de Nesting y en el resumen del Historial. El reporte PDF también incorpora esta presentación, según el plan de reportes PDF de resultados. La ilustración de orientación está incorporada a la interfaz.

## Qué debe poder responder el usuario

1. ¿El plan completa mi pedido principal y cuántas prendas adicionales permite rescatar?
2. ¿Cuánto material que habría quedado como merma se convierte en esas prendas?
3. ¿Cuánto mejora el aprovechamiento y sobre qué área se calculó?
4. ¿Qué tela se corta y qué franja permanece en el rollo?
5. ¿Qué representan los soles mostrados y cuándo se descuenta el inventario?

## Composición recomendada

### 1. Resumen de beneficio antes del plano

Mantener la identidad del pedido, talla y acceso al reporte en un encabezado compacto. Debajo, dar prioridad a tres cifras:

- **Prendas de rescate:** unidades completas adicionales, con el nombre del producto P2. Unidades incompletas o moldes sueltos no cuentan como prendas.
- **Tela recuperada:** área de piezas P2, expresada en m², con su peso estimado en kg visible. Representa tela transformada en prendas dentro del corte. Si el reporte conserva el precio, acompañarla con un segundo valor menor, **Valor recuperado · S/**, con su propia ayuda; sin párrafos junto a las cifras.
- **Mejora del aprovechamiento:** diferencia en puntos porcentuales entre P1 solamente y P1 + P2, sobre la misma área útil cortada.

La cantidad principal prevista y su balance respecto al pedido se mantienen visibles, con menor jerarquía. Si el redondeo produce prendas principales adicionales, indicarlas aparte: no son prendas de rescate.

Cada título lleva un botón de información. La cifra queda libre de párrafos. Los detalles aparecen al pasar el puntero, enfocar con teclado o pulsar el botón. Escape cierra la ayuda; el contenido no desaparece mientras el puntero esté sobre ella.

### 2. Comparación visual «Sin rescate / Con rescate»

Dos barras horizontales de igual longitud, colocadas una debajo de otra y con la misma escala:

- **Sin rescate:** prenda principal + merma que quedaría sin aprovechar.
- **Con rescate:** la misma prenda principal + tela convertida en P2 + merma restante.

P1 mantiene el color neutro y contorno continuo del plano; P2 conserva la identificación verde y discontinua; la merma usa una trama. Añadir leyenda y valores para que el color no sea la única diferencia. El plano y su orientación se conservan.

Al lado de la comparación, agrupar tres filas cortas: aprovechamiento, merma en m² y valor de la tela en la merma. Cada fila muestra antes, después y cambio; las etiquetas permanecen cerca de sus valores.

La base es **este mismo acomodo principal sin sus piezas de rescate**, no una segunda ejecución del motor. No se debe afirmar que el rescate supera a otro acomodo calculado de forma independiente. Solo afirmar que no aumenta el corte cuando las posiciones P1 y el largo retenido lo acrediten.

### 3. Destino de la tela y costo por material

Debajo del plano, usar un bloque compacto por tela. La tabla muestra el área, peso estimado en kg y valor del material de P1, P2 y merma. El metraje con márgenes, el precio y la franja conservada se agrupan al lado cuando existe espacio suficiente.

La franja conservada en el rollo aparece separada de esa composición: no está dentro del corte y no forma parte de su merma. Junto a ella, mostrar los metros brutos previstos, incluidos márgenes, y el estado del corte: pendiente de confirmar o ya descontado.

El monto asociado a P2 se denomina **Valor de tela recuperada**, en soles. No representa ingresos, utilidad ni dinero abonado al usuario. Tampoco implica por sí solo que se haya comprado menos tela.

## Dos alternativas de énfasis

**Beneficio primero — recomendada.** Resumen de tres cifras, comparación visual y plano. Permite entender en pocos segundos para qué sirvió el rescate; las cifras ampliadas quedan por material debajo del plano.

**Plano primero.** Mantener el plano como bloque inicial y presentar una banda compacta de beneficio encima. Al abrir «Comparar con solo P1», desplegar las barras y los valores. Resulta útil para usuarios que ya conocen el proceso y quieren revisar primero el corte.

Ambas opciones comparten los mismos cálculos y ayudas. No necesitan crear otra interfaz ni otro almacenamiento.

## Ayudas de las cifras

- **Tela recuperada:** «Área de los moldes de rescate que el plan convierte en prendas completas. Incluye las repeticiones de cada plantilla.»
- **Valor de tela recuperada:** «Área recuperada × precio por m² registrado para esta tela. Es el valor del material aprovechado; no incluye mano de obra ni precio de venta.»
- **Aprovechamiento:** «Área de las piezas ÷ área útil realmente cortada × 100. Excluye márgenes y la franja sin cortar que permanece en el rollo.»
- **Mejora del aprovechamiento:** «Aprovechamiento con P1 + P2 menos aprovechamiento con P1 solamente. Se expresa en puntos porcentuales.»
- **Merma evitada:** «Área que quedaría libre dentro del corte con P1, menos el área libre después de añadir P2. No incluye tela devuelta al rollo.»
- **Franja conservada:** «Banda horizontal libre que queda fuera de la línea de corte. Su devolución depende del umbral configurado. No se cuenta otra vez como recuperación por rescate.»
- **Metraje a preparar:** «Largo físico de cada corte, incluidos sus márgenes, multiplicado por sus repeticiones. Agrupado por rollo para comprobar el stock disponible.»
- **Confirmación del corte:** «El cálculo propone un consumo. El inventario se descuenta cuando se confirma el corte, una sola vez.»

## Correspondencia con los datos existentes

- Prendas completas P2: `completitud_rescate` del resultado o el total conservado en el snapshot (`rescueUnits`). No sumar por separado las unidades de ambas telas cuando pertenecen a la misma prenda.
- Área de rescate y valor: `material_util.remanente_recuperado` y `comparativa_eficiencia.recuperacion`.
- Comparación por tela: `comparativa_eficiencia.residuo_bruto` y `residuo_final`. Las claves históricas con sufijo `_usd` conservan valores que la aplicación actualmente presenta en PEN; no efectuar conversiones monetarias ficticias.
- Franja conservada: `devuelto_al_rollo`, fuera del área `total_cortado`.
- Metraje físico e inventario: requisitos de los planes de corte y movimientos confirmados del rollo; no confundirlos con la longitud útil de `total_cortado`, que excluye márgenes.
- Comparabilidad de P1: comprobar los datos del plan y `principal_fijo` de las plantillas. Los registros antiguos sin esa garantía no deben prometer igualdad del acomodo ni del metraje.

El resumen global se calcula sumando áreas y repeticiones antes de dividir. No promediar porcentajes de telas o plantillas. Los valores por tela conservan su ámbito visible y los valores del plano seleccionado no se mezclan con los de todo el pedido.

No convertir datos ausentes de reportes antiguos en ceros. Si faltan precio o geometría comparable, omitir el beneficio no demostrable e indicarlo en una ayuda breve. Las diferencias pequeñas derivadas del redondeo se presentan con precisión coherente.

Si el rescate está desactivado, mostrar el balance de P1 sin anunciar una mejora. Si se solicitó rescate pero no cabe ninguna prenda completa, mostrar cero prendas y una explicación contextual basada en los avisos conservados del motor. No presentar moldes parciales como producción adicional.

## Ilustración de orientación incorporada

La tarjeta ocupa las dos columnas disponibles y coloca un SVG junto a los controles. Cambia al seleccionar Superior, Izquierda, Derecha, Inferior o Automático. Resalta el borde, muestra piezas sin girarlas y, en rollos, una línea de corte horizontal y la franja libre.

En lienzos fijos no representa devolución al rollo. En rollos, Inferior sigue sin estar disponible. El dibujo se identifica como vista orientativa: no es una simulación del motor ni altera dimensiones, reglas, catálogo o resultados guardados. Respeta los cuatro temas y la preferencia de movimiento reducido.

## Verificación de la implementación

- `npm test`: 162 pruebas correctas.
- `npm run test:desktop:benefits`: revisión nativa con reportes reales de SQLite, incluidos rescate, rescate desactivado y datos antiguos. Se comprobaron 96 combinaciones de sección, registro, tema y ancho de ventana.
- Las ayudas funcionan con mouse, clic y teclado, se mantienen al desplazarse y se cierran con Escape.
- Se conservaron los contornos y dimensiones del SVG, los resultados guardados, el inventario y los archivos exportados. Las preferencias usadas para la verificación se restauraron.
- La compilación de Tauri se actualizó en `src-tauri/target/release/app.exe`. La etapa posterior del PDF está documentada en el plan de reportes PDF de resultados.
