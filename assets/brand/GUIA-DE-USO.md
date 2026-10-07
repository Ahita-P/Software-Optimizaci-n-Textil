# DoliOp Studio — propuesta de logo

Propuesta 01 · 3 de octubre de 2026

## Concepto

El símbolo reúne dos piezas complementarias en una silueta inspirada en la letra D. La pieza mayor sugiere el molde principal; la pieza menor ocupa un espacio que queda disponible. El canal curvo que las separa alude a contornos de corte, separación y acomodo. Es una interpretación gráfica del producto, no un molde para producción.

Las curvas contenidas y las esquinas moderadas acompañan la interfaz descrita en el contexto. La geometría se mantiene en todas las variantes y funciona primero en monocromo. El nombre conserva exactamente la capitalización **DoliOp Studio**.

## Archivos principales

- `doliop-studio-logo-negro.svg`: símbolo y nombre en una línea, en negro puro, para fondos claros e impresión monocromática.
- `doliop-studio-logo-blanco.svg`: la misma composición en blanco puro, para fondos oscuros.
- `doliop-studio-simbolo-negro.svg`: símbolo independiente, para navegación e iconos.
- `doliop-studio-simbolo-blanco.svg`: símbolo independiente en blanco.

También se incluyen versiones `calido`, `frio` y `currentColor` del símbolo y del logo horizontal.

Las variantes cálida y fría están preparadas para fondos oscuros de esos temas. En la cálida, el símbolo usa `#E8AA70` y el nombre `#F3F1E9`; en la fría, usa `#38BDF8` y `#F0F9FF`. Las variantes negra y blanca conservan un solo color. Para la barra lateral, elige la variante según el contraste real de su superficie.

## Características del SVG

- Logo horizontal: `viewBox="0 0 466 112"`.
- Símbolo: `viewBox="0 0 96 96"`.
- Fondo transparente en todos los archivos de logo y símbolo.
- Curvas y letras construidas con trazados editables; sin imágenes rasterizadas, scripts, recursos externos ni fuentes incrustadas.
- Símbolo con dos trazados; composición horizontal con catorce trazados organizados en grupos.
- Título y descripción accesibles incluidos.

Los fondos de `vista-previa.svg`, `vista-previa.png` y `logo-vista-clara.png` forman parte de la presentación. Para integrar el logo, utiliza los SVG cuyo nombre empieza por `doliop-studio-`.

## Tipografía

El nombre utiliza Plus Jakarta Sans: Bold para «DoliOp» y Medium para «Studio». Se ha convertido a curvas a partir de los archivos de la [fuente original de Tokotype](https://github.com/tokotype/PlusJakartaSans/tree/master/fonts/ttf), conservando sus glifos y espaciado tipográfico. No necesitas instalar la fuente para ver o utilizar el logo.

Los trazados pueden editarse como formas, pero el nombre ya no es un campo de texto. Si necesitas reconstruirlo, utiliza los pesos indicados de la fuente original. Se incluye `REFERENCIA-FUENTE-OFL.txt` con la licencia que acompaña a la fuente.

## Tamaño y espacio de seguridad

- Símbolo: mínimo recomendado de **16 × 16 px**; se prefiere **24 × 24 px** o más en la interfaz.
- Logo horizontal: mínimo recomendado de **160 px de ancho**; se prefiere **200 px** o más cuando el espacio lo permita.
- Impresión: como punto de partida, símbolo de al menos **6 mm** de lado y composición horizontal de al menos **36 mm** de ancho. Comprueba el resultado con el soporte y proceso de impresión que vayas a usar.
- Espacio de seguridad: deja alrededor una distancia de al menos **un cuarto de la altura visible del símbolo**, medida desde el contorno exterior. En el SVG del símbolo, esa altura es de 72 unidades: reserva 18 unidades. El margen transparente del archivo cubre solo parte de ese espacio; añade margen en la composición cuando sea necesario.
- Escala proporcionalmente; conserva el canal entre las dos piezas.

## Uso de currentColor

La variante `currentColor` hereda el color de su contenedor cuando el SVG se inserta **inline** en HTML. Un archivo cargado con `<img src="…">` no hereda automáticamente el color del documento exterior; en ese caso, utiliza la versión negra, blanca, cálida o fría.

Si insertas varias copias inline en una misma página, asigna identificadores únicos a cada SVG y actualiza la referencia de `aria-labelledby`. Si el símbolo acompaña un nombre accesible ya visible, puedes marcarlo como decorativo al integrarlo.

## Verificación realizada

Se revisó visualmente el símbolo a 16, 24, 32 y 64 px en negro sobre claro y blanco sobre oscuro. Se comprobó la composición horizontal sobre los cuatro fondos descritos en el contexto, incluida una vista a 160 px de ancho.

La validación de los diez SVG de logo confirmó XML válido, márgenes transparentes, ausencia de recortes del símbolo a los tamaños revisados y uso exclusivo de elementos vectoriales, sin dependencias externas. La versión de impresión entregada es el SVG negro monocromático.

Esta entrega es una propuesta de identidad. Se creó a partir del documento de contexto; no se dispuso de las cuatro capturas mencionadas en él.
