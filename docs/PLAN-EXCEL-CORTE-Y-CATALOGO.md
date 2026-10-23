# Hoja Corte vinculada al catálogo de productos

Fecha: 18 de octubre de 2026. Estado: primera y segunda etapas implementadas para Excel local; integración directa con Google Sheets pendiente. Incluye la definición de stock confirmada por el usuario.

## 1. Alcance acordado

Añadir una sola hoja, **Corte**, al libro que utiliza el cliente. Esta hoja documentará la revisión del proceso de producción por lote correspondiente a la etapa de corte.

Se conservarán las nueve hojas existentes, sus datos, tablas y formato. La primera implementación se realizará sobre una copia del Excel. La conexión directa a Google Sheets quedará para una fase posterior.

El usuario ha confirmado que se necesitan dos cantidades separadas:

- **Cortadas del lote (u.):** prendas completas cuyo corte se ha confirmado para ese lote.
- **Stock actual de tienda (u.):** existencias consultadas en el catálogo de tienda elegido. Su alcance es el archivo local mientras no exista conexión a Google.

Estas cantidades no se sumarán entre sí. La confirmación del corte continuará descontando tela del rollo mediante el movimiento de inventario existente. Este registro adicional no convertirá automáticamente las piezas cortadas en prendas terminadas disponibles para venta.

## 2. Hallazgos en el archivo recibido

La inspección del Excel fue de solo lectura. Su huella SHA-256 antes y después fue `d5e691746928bb9041b605a9fe2b54eee9a98cd1139227d6387be553736e3add`.

El libro contiene General, NAP, Niña, Niño, Hombre, Mujer, Accesorios, Productos Tienda Virtual y Productos Tienda Berendson. No existe una hoja Corte ni un rótulo de revisión de producción por lote en sus celdas.

- **General:** 132 productos. El código está en B y el nombre en C.
- **NAP:** 1.011 filas de variantes. A contiene el código, B el nombre, C el código completo, L la marca, M el modelo, N el estampado, O el color y P la talla. La categoría J utiliza búsquedas sobre General.
- **Hojas por categoría:** presentan vistas derivadas del catálogo. Su Stock está en N y está vacío en las filas de producto inspeccionadas.
- **Productos Tienda Virtual:** 76 filas identificadas por código. Código y nombre están en C:D; marca, modelo, estampado, color y talla en E:I. Stock está en R.
- **Productos Tienda Berendson:** 98 filas identificadas, con la misma disposición de columnas que Tienda Virtual.

Las dos hojas de tienda contienen datos introducidos como valores, sin fórmulas. En Stock hay números, celdas vacías y guiones. Una celda vacía o con guiones no demuestra que el stock sea cero.

### Compatibilidad de las fórmulas exportadas

Se encontraron 5.177 fórmulas con `__xludf.DUMMYFUNCTION`. Por ejemplo, Niña!C2 contiene:

```excel
=IFERROR(__xludf.DUMMYFUNCTION("FILTER(NAP!A2:A1012,NAP!E2:E1012=TRUE)"),"P001")
```

Niña!C3 conserva una expresión `COMPUTED_VALUE` y el producto como valor alternativo. La presencia de valores visibles o de caché no demuestra que esas vistas se actualicen al modificar NAP. No se ha realizado todavía una prueba de recálculo en Microsoft Excel.

Por tanto, **conservar literalmente todas las fórmulas exportadas no equivale a conservar su comportamiento original de Google Sheets**. Para la hoja nueva se utilizarán referencias a General, NAP y a los datos de tienda, sin depender de esas vistas de compatibilidad.

Una reparación de las vistas existentes se presupuestará y autorizará por separado si se necesita. No se sustituirán masivamente las expresiones por FILTER sin comprobar las tablas y los espacios de derrame existentes.

### Identificación incompleta o repetida

- NAP contiene `P098-Variado` en las filas 714 y 715.
- Tienda Virtual contiene cuatro grupos repetidos al comparar código, marca, modelo, estampado, color y talla: filas 39–41; 56–57; 62, 64 y 65; y 66 y 72.
- Los SKU no están completos en todos los productos y no sirven como clave universal.
- Hay variantes cuyos campos están incompletos o contienen guiones. No se escogerá automáticamente la primera coincidencia ni se fusionarán esos registros.

## 3. Qué representa una fila

Una fila de Corte representará **un detalle de lote para una variante comercial y una prioridad determinadas**. El mismo lote podrá ocupar varias filas cuando incluya diferentes productos, tallas, estampados o prendas de rescate.

Se mantendrán separados:

1. El lote de producción definido por el usuario.
2. La ejecución de DoliOp que originó el plan.
3. El lote del rollo de tela, que ya utiliza el inventario y no identifica por sí solo un lote de producción.

Si varias ejecuciones pertenecen al mismo lote de producción, cada una conservará su detalle. El resumen podrá agruparlas por lote y variante mediante fórmulas.

Una prenda que necesita dos telas se contará una sola vez como producto completo. Las capas ya estarán incluidas en la cantidad de prendas del pedido; no se multiplicará otra vez ese total. P1 y P2 tendrán líneas distinguibles y el rescate solo aportará conjuntos completos.

## 4. Identidad comercial y relación con DoliOp

Se utilizará el criterio solicitado: **Código + Nombre del Producto + Marca + Modelo + Estampado + Color + Talla**.

Además, la vinculación conservará el catálogo de origen. Una existencia de Tienda Virtual y otra de Tienda Berendson no se interpretarán como el mismo inventario sin una definición del cliente.

El código y las variantes serán la identidad operativa. El nombre se contrastará con el catálogo y se conservará en el registro confirmado. Un cambio posterior de nombre se mostrará como diferencia del catálogo y no reescribirá el hecho histórico del corte.

El vínculo se seleccionará explícitamente desde el catálogo. No se deducirá únicamente de un nombre parecido. Los datos que faltan en DoliOp —marca comercial, modelo, estampado y color comercial— se elegirán entre variantes existentes o se solicitarán al usuario.

**Tiburonazo** podrá configurarse como marca preferida del cliente y **Clásico** como elección cuando exista esa variante. No se escribirán como constantes para todos los registros. La selección se guardará en SQLite.

Las variantes se elegirán para cada lote o detalle de ejecución. Un mismo producto y talla de DoliOp puede cortarse con distintas telas, colores y estampados en diferentes lotes; una asociación fija producto-talla no basta.

La talla interna y la comercial tendrán una equivalencia explícita cuando difieran. El color hexadecimal de la interfaz y el nombre del material no se utilizarán como sustitutos del color predominante de una prenda. Tampoco se trasladará el costo de tela al precio de venta, ni el peso total del material al peso unitario del producto.

## 5. Disposición propuesta de Corte

La hoja tendrá una tabla principal con filtros, encabezados fijos y columnas de identificación visibles al desplazarse. Los controles técnicos podrán agruparse para mantener la lectura compacta.

**Identificación del lote:** fecha de corte, lote de producción, ejecución y prioridad.

**Variante:** catálogo de origen, código, nombre del producto, marca, modelo, estampado, color y talla.

**Cantidades:** previstas del lote, cortadas del lote y stock actual de tienda. La cantidad prevista seguirá siendo una previsión hasta la confirmación del corte.

**Control:** estado del corte, estado de la vinculación y un identificador estable del detalle exportado. Los auxiliares de coincidencias y referencia al catálogo se mantendrán inspeccionables y agrupados.

El resumen por lote y variante sumará únicamente cantidades de corte confirmadas. El stock de tienda es una consulta: no se totalizará repetidamente por cada fila de un lote que muestre la misma variante. El peso, las medidas de los lienzos y los ahorros seguirán disponibles en los reportes de DoliOp; no se añadirá toda la información técnica a esta hoja de seguimiento.

Las fechas se almacenarán como fechas, las cantidades como enteros y los códigos como texto. Se distinguirá entre cero, dato desconocido y variante inexistente.

## 6. Fórmulas y datos que escribe el software

### Datos procedentes del software o de una confirmación

Lote, ejecución, prioridad, cantidades previstas, cantidades cortadas confirmadas, fecha, estado e identificador del envío son hechos del proceso. El programa los escribirá a partir de SQLite y de la confirmación del usuario.

La identidad de la variante se tomará del catálogo elegido y se guardará junto al lote. Los registros confirmados conservarán ese contexto, aunque después cambie el catálogo.

### Datos reutilizados mediante fórmulas

Las fórmulas servirán para:

- Mostrar y contrastar el nombre del código seleccionado en General.
- Comprobar las coincidencias exactas de la variante en el catálogo elegido.
- Consultar Stock únicamente cuando exista una coincidencia única con un valor numérico registrado.
- Sumar prendas cortadas por lote, variante y estado confirmado.
- Detectar envíos repetidos y señalar variantes pendientes de vinculación.

Se emplearán familias como INDEX/MATCH, COUNTIF/COUNTIFS y SUMIFS, o comparaciones exactas con SUMPRODUCT cuando sea necesario. Se elegirán expresiones verificables en Excel y Google Sheets, evitando depender de macros o funciones exclusivas de un solo entorno.

Ejemplo conceptual para el resumen, con nombres de rangos que se definirían durante la implementación:

```excel
=SUMIFS(UnidadesCortadas,Lote,LoteSeleccionado,Variante,VarianteSeleccionada,Estado,"Confirmado")
```

Este ejemplo expresa la regla de negocio; no es una fórmula ya instalada ni validada en el archivo. La identidad de variante incluirá todos los componentes solicitados y su origen.

Para recuperar Stock se aplicará esta secuencia:

1. Validar que los componentes necesarios de la variante estén completos.
2. Comparar exactamente los siete componentes contra el origen seleccionado. Si se utilizan criterios de COUNTIFS/SUMIFS, escapar los caracteres comodín presentes en los textos.
3. Con cero coincidencias, indicar que la variante no está registrada.
4. Con más de una, indicar que la vinculación es ambigua.
5. Con una coincidencia y Stock vacío, con guiones o no numérico, mostrar stock no registrado.
6. Con una coincidencia y un número válido, mostrar ese número, incluido cero cuando esté realmente registrado.

No se usará una suma para ocultar productos duplicados ni `IFERROR(...,0)` para convertir faltantes en existencias cero. No se tomará el número de fila como identificador permanente: ordenar la tienda no debe asociar el lote a otro producto.

Las fórmulas leerán el contenido del propio libro. No consultarán automáticamente la SQLite privada de DoliOp ni el archivo compartido en la nube. El programa será responsable de escribir los hechos del corte; Google Sheets se incorporará después como otro destino.

## 7. Significado del stock y confirmación

**Cortadas del lote** se actualizará después de la confirmación del corte. Antes podrá conservarse un registro pendiente, con la cantidad prevista separada y sin atribuir unidades al corte confirmado.

**Stock actual de tienda** se consultará desde la columna R del origen elegido. Se identificará como existencia según el catálogo de este archivo. Editar ese catálogo permitirá recalcular la consulta; editar el Google Sheets remoto no actualizará este Excel descargado mientras no exista una conexión o una nueva importación.

El corte se ubica antes de la confección y de la disponibilidad para venta. Actualizar automáticamente el stock de tienda requiere una regla adicional sobre cuándo el producto se considera terminado y en qué almacén ingresa. Esa regla no se añadirá implícitamente a esta funcionalidad.

No se descontará tela al exportar. La operación de confirmación de inventario ya existente seguirá siendo la que registra el consumo del rollo, una sola vez.

## 8. Flujo propuesto en Historial

1. El usuario abre un resultado completo y elige **Registrar en Corte**.
2. Selecciona un archivo Excel o reutiliza el destino configurado.
3. El programa identifica las hojas y columnas disponibles y comprueba la plantilla. La configuración del destino se guarda en la SQLite central.
4. El usuario asigna el lote de producción y el catálogo de origen.
5. Se vincula cada detalle P1/P2 con su variante comercial. El programa puede recordar elecciones anteriores y ofrecerlas como sugerencias editables.
6. Una vista previa muestra identidad, cantidades, estado y consulta del stock, junto a cualquier coincidencia ambigua o dato faltante.
7. El usuario confirma el registro. El programa añade los detalles nuevos o reconoce los ya enviados por su identificador estable.
8. Se conserva el recibo de exportación, el destino, la fecha y las cantidades realmente escritas.

Los registros pendientes podrán completarse al confirmar el corte sin crear un segundo detalle. Reabrir o volver a exportar el mismo detalle no sumará otra vez sus unidades.

El envío a Corte y la confirmación del consumo serán acciones distinguibles. Si el archivo está abierto, bloqueado o cambia durante la operación, se notificará el problema sin repetir el descuento del rollo.

## 9. Persistencia y escritura del archivo

Las migraciones aditivas propuestas guardarán en la base central la configuración del libro, las equivalencias comerciales, las variantes seleccionadas por lote y los recibos de exportación. Se utilizarán claves estables y restricciones de unicidad por destino y detalle.

La exportación conservará un identificador de detalle en Corte. Ese identificador permitirá reconciliar un reintento cuando el archivo se haya guardado pero el proceso se haya interrumpido antes de confirmar el recibo en SQLite. Una celda modificada por el usuario que contradiga el recibo se mostrará como conflicto.

No se intentará una supuesta transacción única entre SQLite y Excel. Se registrará la operación pendiente, se escribirá una copia temporal del archivo, se comprobará y se sustituirá el destino de forma controlada. Se conservará una copia de recuperación y se finalizará el recibo en SQLite. Un reintento verificará primero los identificadores existentes.

Antes de modificar el archivo se verificará que no haya cambiado desde su lectura. Un renombrado o traslado del libro requerirá confirmar el destino conservando su identidad lógica. Los catálogos se volverán a leer: no se rellenarán desde listas de productos incrustadas en el código.

## 10. Implementación por etapas

### Primera etapa: plantilla Excel

Crear una copia del libro con la única hoja adicional Corte, sus columnas, fórmulas de consulta y controles. Conservar las hojas originales y verificar el archivo en Microsoft Excel. No se modificarán todavía la aplicación, el inventario ni el Google Sheets compartido.

### Segunda etapa: integración local

Añadir la selección de destino, las equivalencias en SQLite y la vista previa en Historial. Integrar el registro de cantidades confirmadas, el control de reenvíos y la recuperación ante archivos bloqueados o escrituras interrumpidas.

### Tercera etapa: enlace con Google Sheets

Reutilizar el modelo de variantes y los recibos para escribir en Corte dentro del archivo elegido por el usuario. Esta fase necesitará autorización de Google y acceso de edición. Se probará la conversión de las fórmulas de la plantilla al entorno nativo, sin asumir que copiar una fórmula exportada conserva automáticamente su comportamiento.

La reparación de las fórmulas de compatibilidad del catálogo original quedará como una tarea separada y delimitada.

## 11. Comprobaciones de aceptación

- Se conserva el original y la copia mantiene las nueve hojas previas. La única hoja nueva es Corte.
- Se comparan datos, fórmulas, tablas, validaciones, estilos y objetos originales para detectar alteraciones fuera del alcance.
- Cambiar el stock numérico de una variante única en una copia de prueba actualiza su consulta en Corte tras recalcular. Se restauran todos los datos temporales.
- Cambiar una variante o el origen consulta el producto correspondiente sin depender de una fila fija.
- Vacío, guiones, cero numérico y existencias positivas se distinguen correctamente.
- Una variante duplicada o inexistente produce una indicación concreta y no una asociación automática.
- Las equivalencias de tallas y variantes incompletas requieren una selección válida.
- P1 que utiliza dos telas no duplica prendas. Las capas se incluyen una sola vez. P2 se registra como prendas completas y conserva su prioridad.
- Una ejecución pendiente no se presenta como corte confirmado. Confirmar y exportar no vuelve a descontar tela.
- Reenviar el mismo detalle, reabrir la aplicación o recuperar una escritura interrumpida no duplica cantidades.
- Dos lotes diferentes con la misma variante se registran por separado y sus cantidades se agregan correctamente en el resumen.
- El stock de tienda no aumenta por exportar un corte. El stock consultado no se multiplica por las filas que lo muestran.
- Agregar la siguiente fila extiende las fórmulas y conserva filtros y formatos. Ordenar el catálogo no desvincula registros.
- Las cifras históricas confirmadas conservan la identidad y las cantidades registradas, y se distinguen de la consulta actual del catálogo.
- Se revisan nombres extensos, tallas numéricas y de texto, legibilidad y navegación. Se comprueba recálculo real, no solo valores almacenados.

## 12. Referencias técnicas

- [Microsoft: FILTER y matrices dinámicas](https://support.microsoft.com/en-us/excel/functions/filter-function).
- [Microsoft: COUNTIFS](https://support.microsoft.com/en-us/excel/functions/countifs-function).
- [Google: SUMAR.SI.CONJUNTO](https://support.google.com/docs/answer/3238496?hl=es).

Estas referencias respaldan el planteamiento original. La implementación de Corte utiliza SUMPRODUCT, INDEX y SUMIFS, con fórmulas de comparación literal para evitar interpretar asteriscos o signos de interrogación del catálogo como comodines. La estructura, los duplicados y las fórmulas de compatibilidad descritos proceden de la inspección del archivo recibido.

## 13. Estado de la implementación local

Se generó una copia del catálogo con Corte vacía, sin atribuir producción ficticia. La aplicación permite completar el libro desde un resultado de Historial mediante **Registrar en Corte**, con selección explícita de variantes y lote. La migración 7 guarda los destinos, equivalencias y recibos en la SQLite central. Las cantidades se obtienen del resultado conservado y la confirmación del corte se consulta en los movimientos de inventario existentes.

Las comprobaciones cubren conservación de las partes originales del Excel, duplicados, stock desconocido frente a cero, prendas P1/P2 completas, fechas, actualizaciones sin duplicados, notas conservadas, archivos modificados externamente y escrituras con copia de recuperación. Las fórmulas de la hoja nueva se recalcularon con un motor de hojas de cálculo y se verificó la integración dentro de Tauri. No se ha completado una validación de recálculo en Microsoft Excel; las fórmulas de compatibilidad de las hojas originales siguen fuera del alcance.

La guía de uso y los límites de esta entrega se detallan en [Excel Corte en Historial](EXCEL-CORTE-EN-HISTORIAL.md).
