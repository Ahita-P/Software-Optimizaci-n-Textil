# Consumo de rollos y continuidad de Nesting — 0.3.11

## Uso del inventario

1. Configura el pedido y calcula el acomodo. Se guarda la ejecución y su resultado en SQLite sin consumir tela.
2. Pulsa **Guardar plan** y selecciona un rollo para cada tela. Ambos lienzos pueden utilizar el mismo rollo si corresponde al material elegido.
3. Pulsa **Confirmar corte**. La ventana compara el metraje disponible, lo que se descontará y lo que quedará. **Volver sin descontar** conserva el inventario.
4. **Confirmar y descontar tela** registra el consumo físico una sola vez por ejecución. Reabrir el resultado, exportar el PDF o reintentar la confirmación no repite el descuento.

El consumo suma el largo de corte de cada plantilla multiplicado por sus repeticiones. Incluye los márgenes y excluye la franja horizontal devuelta al rollo. Cuando varios lienzos usan el mismo rollo, primero se suman sus necesidades.

La confirmación vuelve a consultar el stock, el material, el ancho y la disponibilidad reales. Si un rollo no alcanza o cambió de material, no modifica ninguno de los rollos. Toda la operación y su comprobante se guardan en una transacción SQLite. Los rollos que se agotan pasan al estado `agotado`.

No se descuentan retrospectivamente las ejecuciones anteriores. Guardar un plan sigue siendo una propuesta; el usuario decide cuándo confirma el corte físico.

## Medidas y márgenes

El ancho y largo introducidos son el **área útil**, sin restar márgenes ni separación entre moldes. El margen lateral es el total repartido entre ambos lados; los márgenes superior e inferior se suman al largo.

Por ejemplo, 150 × 250 cm útiles, margen lateral total de 2 cm, superior de 1 cm e inferior de 1 cm requieren 152 × 252 cm de tela. La separación entre piezas se configura en Reglas, en milímetros; se retiró el control duplicado de separación de Telas.

La vista, el SVG guardado y el PDF incluyen ese marco físico. Los moldes conservan su tamaño: se trasladan dentro de los márgenes, sin escalarlos. La línea de corte incluye el margen inferior y conserva la franja sobrante detrás de ella. Las plantillas y métricas siguen registrando por separado el área útil y el corte bruto.

Las ejecuciones antiguas conservan su interpretación de medidas y sus SVG originales. El nuevo criterio se identifica con `measurement: useful` en la configuración guardada.

## Avisos de poca tela

La campana compartida muestra el progreso del motor, su finalización y los rollos con poco metraje o agotados. Consulta el inventario de SQLite, se actualiza al confirmar un corte y permite abrir el rollo correspondiente.

El umbral se configura en **Rollos → Atención al metraje**. El valor inicial es 15 m, conservando el umbral anterior; ahora se almacena en SQLite y se comparte con la campana. Con 0 m se mantienen los avisos de rollos agotados.

Los avisos leídos permanecen visibles mientras exista la condición de stock. Si cambia el metraje, vuelven a marcarse como nuevos.

## Continuidad al cambiar de módulo

La preparación se guarda en `Configuracion`, clave `nesting.workspace`: prendas, cantidad, reglas, asignaciones a telas, medidas de ambos lienzos, fase y vista elegida del resultado. Antes de navegar o cerrar desde la barra superior, la aplicación espera que se termine de guardar. Un error de guardado se muestra y evita perder la preparación al navegar.

El cálculo continúa en su ventana Tauri de trabajo mientras se usa otro módulo. Al regresar, se recuperan el progreso o el resultado registrado. También se recupera un cálculo terminado después de cerrar y abrir la app, aunque el usuario no hubiera abierto el resultado antes de cerrarla.

Cerrar toda la aplicación detiene un cálculo que aún no terminó; la preparación queda disponible para repetirlo. **Nuevo proceso** inicia una preparación nueva sin borrar las ejecuciones del historial.

## SQLite y reportes

- Base única: `%APPDATA%\com.doliop.studio\doliop.db`.
- Migración aditiva 06: `MovimientoRollo` guarda ejecución, rollo, material, lote, metraje consumido, stock anterior, stock posterior y fecha. La clave ejecución/rollo impide comprobantes duplicados.
- El historial y PDF distinguen **corte pendiente** de **corte confirmado**. El comprobante confirmado presenta una comparación de antes, consumo y después.
- Cada plantilla mantiene una hoja A4 propia. Se distinguen tela principal y secundaria incluso si utilizan el mismo material y rollo.
- Se eliminó el descuento directo de metraje sin trazabilidad, que no tenía llamadas de producción, y el antiguo listener de inventario basado en almacenamiento del navegador.

## Verificación

Las pruebas de inventario usan el esquema real y transacciones SQLite aisladas: repetición de confirmaciones, stock insuficiente, dos telas con un rollo, agotamiento exacto, cambios de material y confirmaciones simultáneas. Se comprueba que no haya descuentos parciales ni sobreventa.

La verificación nativa utilizó prendas y moldes del catálogo central. Un pedido de dos gorros se distribuyó en dos lienzos vinculados al mismo rollo, continuó mientras estaba abierto Inicio y recuperó su resultado y vista al volver. El consumo propuesto fue 1.153906 m. También se verificó la recuperación del resultado tras reiniciar Tauri y la exportación del PDF desde la interfaz.

Las ejecuciones reales de prueba se conservan en Historial con corte pendiente. El stock del usuario permaneció en 80 m. Se restablecieron su preparación y el umbral de avisos después de las comprobaciones.

Evidencia generada en `output/verification/v0.3.11`; PDF en `output/pdf/DoliOp-reporte-inventario-v0.3.11.pdf`. Estos archivos de verificación no forman parte del código de producción.

## Ejecutables

- Ejecutable actualizado: `src-tauri/target/release/app.exe`.
- Portátil nuevo: `output/demo/v0.3.11/portable/DoliOp Studio.exe`.
- Instalador nuevo: `output/demo/v0.3.11/DoliOp-Studio-Demo-v0.3.11-setup.exe`.

Las versiones anteriores se conservan. Los ejecutables utilizan la misma SQLite central del equipo; la distribución no sustituye ni incluye una copia oculta de la base del usuario.
