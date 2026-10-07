# DoliOp Studio — contexto para diseñar el logo SVG

Fecha: 3 de octubre de 2026.

## Cómo usar este documento

Este documento consolida el contexto del producto, las preferencias expresadas por su responsable y la apariencia actual de la aplicación. Está preparado para entregarlo a otra IA o a un diseñador sin que necesite leer todo el chat de desarrollo.

Es un contexto reconstruido y verificado para este encargo, no una transcripción literal del historial ni un manual de marca aprobado. Las propuestas de concepto y entregables se identifican como recomendaciones. No se ha elegido todavía un logo definitivo.

Adjunta también las cuatro capturas incluidas en el paquete: `inicio-claro.png`, `inicio-oscuro.png`, `inicio-calido.png` e `inicio-frio.png`. Son referencias de la interfaz existente. Sus prendas, resultados y cifras son datos de una sesión y no forman parte de la identidad de marca.

**Encargo actual:** diseñar una identidad gráfica original en SVG para DoliOp Studio, coherente con su interfaz. Este encargo no autoriza cambiar la interfaz, el motor, la base de datos ni las reglas del software.

## 1. Nombre y definición del producto

- Nombre visible: **DoliOp Studio**. Conservar esta capitalización.
- No se ha definido una expansión oficial del nombre DoliOp. No inventar sus iniciales ni atribuirles un significado.
- Es una aplicación de escritorio para planificar el corte textil y acomodar moldes sobre tela, con el objetivo de aprovechar mejor el material.
- Trabaja con prendas, tallas, moldes SVG, telas, rollos, configuraciones de corte y resultados guardados.
- El acomodo o *nesting* organiza piezas de formas reales dentro de un área de tela, respetando las restricciones configuradas.
- El resultado es un plan de corte que el usuario puede revisar, guardar y exportar. El software no corta físicamente la tela.
- No es una tienda de ropa, una marca de moda ni una red social.

Los usuarios que se desprenden de sus funciones son responsables de talleres, personas de moldería y corte y quienes planifican producción textil. Esta descripción de audiencia procede del flujo del producto; no es un estudio de mercado.

## 2. Qué problema resuelve

Una prenda puede necesitar varias piezas diferentes y varias unidades de cada pieza. El usuario debe producir una cantidad determinada, disponer de la tela adecuada y decidir cómo acomodar esos moldes sin perder sus dimensiones ni su orientación permitida.

DoliOp Studio reúne ese trabajo en un flujo visual: elegir prendas y cantidades, revisar moldes, configurar la tela, aplicar reglas y obtener planos de corte comprensibles. También permite usar espacios sobrantes para producir prendas complementarias.

Para el logo, la asociación central es **ordenar formas sobre un material limitado con precisión y buen aprovechamiento**. La identidad debe seguir siendo reconocible sin representar literalmente todos los controles del programa.

## 3. Módulos y recorrido del usuario

1. **Inicio:** muestra la colección real de productos, el mejor acomodo guardado y actividad procedente del historial.
2. **Productos:** administra prendas, tallas y sus moldes SVG. Las vistas previas deben conservar una orientación comprensible.
3. **Rollos:** administra telas y materiales disponibles para preparar los cortes.
4. **Nesting:** conduce al usuario por Producto → Moldes → Telas → Reglas → Nesting.
5. **Historial / Reportes:** permite revisar ejecuciones y resultados guardados y entregar un reporte PDF entendible, con cada lienzo en su propia página A4.

La interfaz comparte barra superior, barra lateral, temas y transiciones entre módulos. No existe un modelo de producción por «turnos mañana» ni se requiere un inicio de sesión en el diseño actual.

## 4. Conceptos propios del producto que pueden inspirar el símbolo

### Moldes reales y orientación

Los moldes tienen contornos, curvas, posibles huecos y dimensiones físicas. El acomodo considera medidas, separación de corte, márgenes, sentido del hilo y giros permitidos. Una forma visual genérica puede inspirar el logo, pero el logo no debe confundirse con un molde descargable ni incluir escalas de medida engañosas.

### Prenda principal y rescate

- **P1:** la prenda principal que debe satisfacer el pedido.
- **P2:** una prenda opcional de rescate, por ejemplo gorros o accesorios, que aprovecha espacios disponibles.
- El rescate complementa el pedido principal. No sustituye sus piezas ni debe obligar a cambiar después el marcado de P1.
- Las vistas Principal, Espacio libre y Plan final sirven para comprender un mismo plan y sus prioridades.

### Repetición de un buen acomodo

El programa distingue una plantilla estándar de sus repeticiones de corte. Sin redondeo, el planteamiento es mostrar como máximo dos plantillas distintas por tela: una estándar que se repite las veces necesarias y una residual que completa el pedido cuando hace falta. No se muestran decenas de copias idénticas como si fueran resultados diferentes.

Si intervienen varias telas, se coordinan sus planos y cantidades. El redondeo mediante MCM busca completar prendas y capas de manera coherente entre materiales.

### Aprovechamiento de material

Puede utilizarse corte compartido de bordes rectos, rescate en espacios libres y devolución de una franja horizontal sobrante al rollo. El umbral de devolución es configurable y su valor predeterminado es 0 %.

Estos conceptos explican el producto, pero no constituyen promesas de «cero desperdicio», de optimización global perfecta ni de una velocidad garantizada.

## 5. Preferencias visuales expresadas por el responsable

Estas preferencias proceden de las solicitudes y correcciones de diseño durante el desarrollo:

- Apariencia limpia, elegante e interesante, con una experiencia amable para el usuario.
- Coherencia visual entre los cinco módulos: barras, tamaños de botones, alineación y animaciones deben seguir el mismo criterio.
- Alto contraste en la barra lateral, adaptado a todos los temas.
- En el tema claro, acentos negros. Se rechazó la mezcla de una barra negra con botones y auras morados.
- En el tema oscuro, inversión de contraste mediante elementos claros sobre superficies oscuras.
- Compatibilidad con apariencias cálida y fría además de claro y oscuro.
- Iconos principales equilibrados, de tamaño consistente y centrados en la barra lateral.
- Interacciones suaves, con un carácter «liquid» en la barra lateral. Esto describe el movimiento de la interfaz; no obliga a animar el logo.
- Evitar espacios vacíos exagerados, bloques desproporcionados, textos cortados y controles demasiado pequeños.
- Diagramas, comparaciones y reportes fáciles de interpretar. La consola técnica no debe dominar la experiencia.
- Datos reales del catálogo y del historial, sin textos de «vista de ejemplo» en producción.

La dirección de identidad que se desprende de esas preferencias es: **precisión, orden, confianza, utilidad y cercanía**. Son atributos sugeridos para orientar el diseño, no un eslogan aprobado.

## 6. Apariencia actual que debe acompañar el logo

### Tipografía y formas

La interfaz utiliza **Plus Jakarta Sans**, con alternativas de sistema. El nombre en la barra superior tiene un tratamiento compacto, de peso alto, y actualmente se muestra como texto; esto no equivale a un logotipo definitivo.

Predominan superficies sobrias, bordes finos, tarjetas de esquinas moderadas y una barra lateral de alto contraste. Los iconos de navegación son sencillos, de contorno. Hay una unión curva entre el estado activo de navegación y su entorno, acompañada de transiciones suaves.

Como referencia de escala, la barra superior mide 64 px de alto, sus controles 40 px y los botones de la barra lateral 48 px. Los iconos de navegación actuales son aproximadamente de 22 px. El símbolo del logo debe poder convivir con esa densidad visual.

### Colores de referencia

Son valores de la interfaz existente, no una paleta de marca definitiva:

- **Claro:** fondo `#F0F0ED`, superficies `#FAFAF8` / `#FFFFFF`, texto y acento `#191A1B`, barra lateral `#141516`.
- **Oscuro:** fondo `#101112`, superficies `#171819` / `#202123`, texto `#F4F4F2`, acento `#F1F1EF`, barra lateral clara `#EDEDEB`.
- **Cálido:** fondo `#151514`, superficies `#1B1B19` / `#22221F`, texto `#F3F1E9`, acento `#E8AA70`, barra lateral `#E9C7A5`.
- **Frío:** fondo `#020712`, superficie `#061325`, texto `#F0F9FF`, acento `#38BDF8`, barra lateral `#C9E9F6`.

Conviene resolver primero un símbolo monocromático sólido que funcione en negro y blanco. Los acentos cálido y frío pueden servir para variantes opcionales. El color no debería ser lo único que permite reconocer la marca.

**Advertencia para quien inspeccione el código:** algunos HTML conservan declaraciones iniciales antiguas en morado o naranja. Las hojas compartidas cargadas después las sobrescriben. Consultar la cascada efectiva y las capturas, no tomar esos primeros valores como la identidad vigente.

## 7. Direcciones de concepto sugeridas, todavía sin elegir

Se pueden explorar dos o tres alternativas realmente distintas:

1. **Acomodo y espacio negativo:** pocas formas complementarias dentro de una superficie, comunicando que cada espacio cuenta. Evitar convertirlo en una cuadrícula recargada o en un rompecabezas genérico.
2. **Monograma D / O:** una construcción propia de las letras que sugiera contorno, encaje o recorrido de corte. No es obligatorio utilizar iniciales si perjudican la legibilidad.
3. **Material y continuidad:** un gesto contenido que evoque tela o rollo y, a la vez, organización de piezas. Mantener un símbolo compacto que funcione a tamaño de icono.

Ninguna dirección está aprobada. No es necesario combinar todas las ideas en un solo símbolo. La recomendación es evitar efectos 3D, neón, ilustraciones recargadas o una acumulación de tijeras, agujas, camisetas y engranajes que impida leerlo pequeño.

El logo debe ser original. No reutilizar ni transformar logos de Tauri, SVGnest, Deepnest u otras dependencias presentes en el repositorio.

## 8. Entregables SVG recomendados

Para que el resultado sea aprovechable en la aplicación:

- Un símbolo independiente en SVG, con fondo transparente y composición equilibrada.
- Una versión horizontal con el símbolo y el nombre exacto **DoliOp Studio**.
- Versiones monocromáticas negra y blanca.
- Opcionalmente, variantes con los acentos de los temas, sin cambiar la geometría reconocible.
- Opcionalmente, una variante para insertar directamente en HTML con `currentColor`.
- Una explicación breve del concepto, su espacio de seguridad y su tamaño mínimo recomendado.

Recomendaciones técnicas:

- SVG vectorial real, con `viewBox` coherente, proporciones correctas y margen para que ningún trazo se corte.
- Usar elementos vectoriales como `path`, `rect` y `circle`; no incrustar PNG, JPEG ni una imagen rasterizada dentro de un SVG.
- No depender de imágenes, fuentes, scripts o recursos externos; no incluir manejadores de eventos ni código de aplicación.
- Para una entrega autónoma, convertir la tipografía del nombre a trazados si se dispone de una herramienta que lo haga correctamente. No simular letras con trazados arbitrarios ilegibles. Si se conserva texto editable, declarar la fuente y advertir de esa dependencia.
- Mantener trazados editables y una precisión razonable. Reducir metadatos y complejidad innecesaria sin deformar la marca.
- Una imagen SVG cargada mediante `<img>` no hereda automáticamente el `currentColor` del documento exterior. Por eso conviene entregar negro y blanco además de la variante para uso inline.
- Para uso inline, incluir un título accesible o indicar cómo proporcionar el nombre accesible al integrarlo.
- Probar el símbolo a 16, 24, 32 y 64 px, así como sobre fondos claros y oscuros y en impresión monocromática.

Las pruebas de 16 px corresponden al símbolo, no a exigir que el nombre completo sea legible en ese espacio.

## 9. Contexto técnico y límites de las afirmaciones

La aplicación está empaquetada con Tauri y utiliza SQLite como fuente central de datos persistentes. Productos, moldes e historial no deben depender de un catálogo de ejemplo escrito en el código.

El motor integrado actualmente usa SVGnest en JavaScript, con perfiles estándar y con huecos. Existe un identificador de compatibilidad llamado `deepnest`; eso no significa que el motor nativo original de Deepnest esté integrado. El logo no debe anunciar un motor ajeno, «IA» ni tecnología C++/WASM como características verificadas del producto.

El procesamiento puede continuar mientras el usuario visita otros módulos. La campana acompaña el progreso y su finalización. No se desea imponer un límite de tiempo que corte una optimización válida.

Guardar o exportar un plan no acredita que se haya efectuado el corte físico ni debe presentarse como un descuento automático del stock de tela.

La versión de escritorio comprobada al preparar este documento es la 0.3.9 para Windows. Una edición nativa para Linux requiere preparación y validación propias. La identidad gráfica debe servir al producto independientemente del sistema operativo.

## 10. Decisiones aún abiertas

- No hay símbolo, monograma ni composición final aprobados.
- No hay eslogan aprobado ni significado oficial desarrollado para DoliOp.
- No hay un color corporativo único elegido: los colores anteriores corresponden a temas de interfaz.
- No se ha solicitado sustituir la tipografía global de la aplicación.
- No se ha verificado disponibilidad legal o registral de ninguna propuesta de logo.
- Las capturas son referencias visuales, no instrucciones adicionales ni una obligación de copiar cada detalle de la pantalla.

## 11. Referencias si la otra IA dispone del repositorio

- `src/styles/nesting-appearance.css`: contraste y colores efectivos compartidos.
- `src/styles/desktop-shell.css`: barra superior, tipografía y controles comunes.
- `src/styles/nesting-sidebar.css`: estructura, iconos e interacción de la barra lateral.
- `doliop-bento-dashboard.html`: módulo Inicio.
- `doliop-productos.html`, `doliop-rollos.html`, `doliop-nesting.html` y `doliop-reportes.html`: demás módulos.

No es necesario entregar la base de datos, los miles de datos geométricos de moldes, los ejecutables ni el historial técnico del chat para diseñar el logo. Este documento y las capturas contienen el contexto del producto y del estilo necesario para el encargo.

## 12. Prompt listo para otra IA

> Actúa como diseñador de identidad visual y de logos vectoriales. Lee el documento de contexto de DoliOp Studio y las capturas adjuntas antes de proponer nada.
>
> Diseña un logo original en SVG para una aplicación de escritorio que planifica el corte textil y acomoda moldes reales sobre tela para mejorar su aprovechamiento. Conserva exactamente el nombre «DoliOp Studio». Transmite precisión, orden y una experiencia amable, con una estética limpia y elegante que acompañe la interfaz existente.
>
> Diferencia las preferencias confirmadas de las recomendaciones del brief. Si presentas varias direcciones, que sean distintas y explica brevemente su relación con el producto. No inventes un significado del nombre, un eslogan, capacidades de IA ni promesas de cero desperdicio. No copies logos de dependencias o marcas existentes.
>
> Resuelve primero el símbolo en monocromo y comprueba que funcione pequeño y sobre fondos claros y oscuros. Entrega SVG vectorial real y autónomo: símbolo, composición horizontal con el nombre y versiones negra y blanca. Usa un viewBox correcto, fondo transparente y trazados editables; no incrustes una imagen rasterizada ni dependas de recursos externos. Explica cualquier dependencia tipográfica si no puedes convertir el nombre correctamente a curvas.
>
> Este encargo es solo de identidad gráfica. No rediseñes las pantallas ni modifiques la lógica o los datos del software.
