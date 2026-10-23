# Registro de producción en Excel: Corte

Implementado el 18 de octubre de 2026. La función trabaja con archivos locales `.xlsx`. No utiliza Google Sheets ni envía datos a servicios externos.

## Visor y sugerencias de variantes

**Historial → Ver libro Excel** abre el último destino de Corte. El visor permite elegir otro archivo, navegar por todas sus hojas, buscar en la hoja completa, consultar el valor y la fórmula de una celda, ir a una referencia como J2, cambiar el zoom y mostrar filas o columnas ocultas. La carga se divide en bloques de 100 filas para mantener fluida la interfaz; la búsqueda se aplica a toda la hoja, no solo al bloque visible. Admite hasta 256 columnas por hoja y no edita ni recalcula el archivo. Los valores de las fórmulas proceden del último guardado. Las vistas que contienen `DUMMYFUNCTION` se identifican como fórmulas de compatibilidad.

El botón **Ver libro completo** del registro de Corte consulta el Excel seleccionado sin perder el lote y las variantes de la vista previa. Después de guardar permite consultar el libro actualizado.

Al vincular una prenda se priorizan nombres similares, variaciones de singular/plural y diferencias menores de escritura. Todas las variantes con coincidencia se ofrecen juntas, sin limitar su cantidad a las primeras 150. La talla se prioriza solo si coincide, admitiendo la notación T-4/4 o T-M/M; nunca se aproxima una talla a otra. **Ver todo el catálogo** permite salir de las sugerencias. No se elige una variante nueva automáticamente. Los vínculos anteriores explícitos se recuerdan. Una referencia completa o SKU único permite registrar variantes con atributos incompletos; esos campos permanecen vacíos. La columna de origen **Talla-Modelo** se muestra con su propio nombre, sin convertirla en un atributo comercial. Las referencias duplicadas se bloquean. Sin referencia se requieren los siete atributos y una coincidencia única.

Corte utiliza Arial, el verde del libro suministrado y una tabla con filtros y bandas alternas que reutiliza su estilo de tabla. Al actualizar una hoja Corte anterior se renueva ese formato conservando sus registros, identificadores, fecha y observaciones.

## Uso

1. Abre **Historial**, selecciona un resultado completado y pulsa **Registrar en Corte**.
2. Selecciona el catálogo Excel. Para retomar el libro usado anteriormente, pulsa **Usar último Excel**.
3. Revisa el **lote de producción**, generado automáticamente a partir de la ejecución: #60 corresponde a **LOTE-000060**. Es de solo lectura y se conserva al reexportar. Los lotes manuales de registros anteriores se mantienen. Es independiente del lote del rollo de tela.
4. Selecciona el catálogo de origen y la variante comercial para cada prenda principal o de rescate del resultado. Revisa código, nombre, marca, modelo, estampado, color y talla. La equivalencia con la prenda de DoliOp requiere elección explícita; no se inventan marcas ni se aproximan tallas.
5. Revisa las cantidades y pulsa **Guardar copia con Corte**. Si el libro ya contiene una hoja Corte creada por DoliOp, el botón será **Actualizar Corte**.

La primera exportación pide una ubicación nueva para la copia y conserva el original. Las actualizaciones del libro seleccionado crean una copia de recuperación junto al archivo. Cierra el Excel si Windows lo mantiene bloqueado. Si el archivo cambió desde la vista previa, vuelve a seleccionarlo antes de exportar.

## Cantidades y fórmulas

- **Previstas del lote:** prendas completas previstas por el resultado, incluidas sus capas. Una prenda que utiliza dos telas se cuenta una sola vez.
- **Cortadas del lote:** la misma producción, pero únicamente cuando el corte ya está confirmado en DoliOp. Mientras esté pendiente, la celda queda vacía.
- **Stock actual de tienda:** consulta mediante fórmulas del catálogo de origen en ese archivo. No es inventario en línea ni se añade a las unidades cortadas. Vacío, guiones, texto y cantidades no enteras o negativas se muestran como stock no registrado; un cero numérico se conserva como cero.
- **Vinculación:** detecta coincidencia única, variante ausente, variante duplicada o falta de stock registrado.
- **Total cortadas del lote:** el campo B3 selecciona el lote y la fórmula de F3 suma sus unidades confirmadas. El stock de tienda no se suma entre filas.

Cuando existe una referencia completa o SKU, las fórmulas consultan esa identidad y la columna **Referencia del catálogo** la conserva en Corte. Sin referencia comparan los siete atributos y toleran tallas almacenadas como número o texto. Se regeneran en cada exportación para abarcar los datos existentes en el catálogo. Si se agregan filas nuevas al catálogo, reabrirlo en DoliOp y actualizar Corte amplía los rangos de consulta. Un stock ausente no impide registrar producción y permanece identificado como no registrado.

## Confirmación y reexportación

Registrar un resultado en Excel **no confirma el corte**, no descuenta tela y no aumenta el stock comercial. Primero confirma el corte mediante la acción habitual de Historial; después vuelve a registrar ese mismo resultado en el mismo libro. Se actualizará de pendiente a confirmado sin crear otro detalle ni duplicar unidades.

Cada detalle conserva un identificador estable. Reexportar la misma ejecución actualiza sus filas. Los lotes nuevos siguen el número de ejecución, por lo que pueden tener saltos si se exportan solo algunos registros. Los registros existentes conservan fecha, identidad y observaciones. Cambios incompatibles en cantidades, lote o variante se presentan como conflicto y no se sobrescriben silenciosamente. Las hojas Corte anteriores se actualizan al formato con referencia sin perder sus filas.

La columna **Observaciones** admite notas del usuario y se conserva. Los filtros abarcan la tabla completa, incluidas sus columnas auxiliares ocultas. No elimines ni cambies los encabezados o identificadores de Corte. Una hoja Corte ajena a DoliOp o con datos fuera de la estructura gestionada se conserva sin sustituirla.

## Persistencia y alcance

La migración 7 añade `CorteArchivo`, `CorteExportacion` y `CorteVinculo` a la base central. Guardan destino, recibo de operación, cantidades y equivalencias comerciales. No se utiliza otra base de datos ni un catálogo incrustado en el código. La plantilla incorporada al ejecutable aporta únicamente estilos, sin productos ni producción de ejemplo.

Las nueve hojas del archivo suministrado conservan su contenido original, fórmulas, objetos y relaciones. La hoja nueva consulta los catálogos de datos y evita depender de vistas exportadas con `DUMMYFUNCTION`. Reparar esas vistas previas no forma parte de esta entrega.

Las consultas de stock reflejan este archivo local; la sincronización con una hoja de Google y su autorización se mantienen pendientes. Los registros históricos que no conservan cantidades completas por producto se rechazan con una explicación, sin repartir cantidades por aproximación.

## Verificación

Las pruebas de Rust cubren conservación del libro, fórmulas, selección inequívoca, stock desconocido y cero, actualización pendiente/confirmado, ausencia de duplicados, notas, estilos, fechas y conflictos de escritura. Una prueba adicional explícita verifica el catálogo suministrado sin modificarlo.

`npm run test:desktop:corte` verifica el flujo en Tauri con un libro desechable, ocho combinaciones de tema y anchura y dos exportaciones de la misma ejecución. Comprueba que no cambian productos, reportes, metraje disponible ni movimientos de rollo, y retira sus propios recibos de comprobación. Requiere Tauri abierto con inspección CDP y el catálogo con Corte generado en la carpeta de salidas.

El recálculo se verificó con un motor de hojas de cálculo al cambiar stock, introducir cero, borrar el dato y duplicar una variante. La comprobación de recálculo dentro de Microsoft Excel queda pendiente; no se ha reparado ni recalculado el catálogo original en esa aplicación.
