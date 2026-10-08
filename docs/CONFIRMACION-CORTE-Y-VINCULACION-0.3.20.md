# Confirmación de corte y vinculación de rollos · 0.3.20

## Problema corregido

El resultado automático se guardaba en `Ejecucion.registro_json`, mientras que la vinculación física exigía otro paso en Nesting. El botón de confirmar permanecía oculto hasta guardar esa vinculación. Reportes explicaba que faltaba un rollo, pero no ofrecía una acción para completar el proceso desde esa pantalla.

## Comportamiento

- Las nuevas ejecuciones intentan vincular el rollo seleccionado en Telas al terminar. Consultan la SQLite central y validan material, disponibilidad, ancho bruto, márgenes y repeticiones. No eligen otro rollo automáticamente si la selección dejó de ser válida.
- La vinculación conserva el mismo identificador de ejecución, las plantillas estándar y residual, sus SVG, medidas, cantidades y datos de prioridad. No vuelve a ejecutar el motor y no descuenta inventario.
- Si el rollo no está disponible o no alcanza, el resultado sigue guardado y accesible. El usuario puede revisar la vinculación desde **Confirmar corte**.
- **Confirmar corte** aparece tanto en el resultado de Nesting como en los reportes completados. Un resultado sin vinculación abre primero la selección de rollos; después muestra el disponible, consumo previsto y metraje que quedará.
- Solo **Confirmar y descontar tela** modifica `Rollo.restante` y registra `MovimientoRollo`. El backend vuelve a comprobar el inventario y evita descontar dos veces la misma ejecución.
- Los cortes confirmados muestran su consumo y no permiten otra confirmación. Rollos, Reportes y la campana vuelven a consultar los datos almacenados.

## Reportes anteriores

Abre una ejecución completada en Historial y pulsa **Confirmar corte**. Revisa el rollo y pulsa **Vincular rollos y revisar consumo**. Este primer paso conserva el inventario. Confirma el descuento únicamente cuando se vaya a efectuar el corte físico.

No se vinculan en bloque los reportes anteriores: cada uno conserva su resultado original y necesita la elección del usuario. Si un registro antiguo no contiene el material o las dimensiones brutas necesarias, se informa que debe generarse un nuevo acomodo; no se deducen esas medidas del catálogo actual.

## Verificación

- 147 pruebas de JavaScript y 36 de Rust.
- Prueba nativa con la SQLite central: acceso a un reporte anterior, selección conservada, cálculo de prendas reales, vinculación automática y vinculación manual del mismo resultado.
- La vista previa conserva el inventario. Las pruebas de descuento físico, concurrencia y doble confirmación utilizan bases de memoria independientes.
- El registro temporal creado por la comprobación nativa se retira al terminar, sin modificar los reportes existentes, el catálogo ni el metraje del usuario.

Evidencia local: `output/verification/v0.3.20/`.

## Ejecutables

Compilación actual: `src-tauri/target/release/app.exe`.

Portable: `output/demo/v0.3.20/portable/DoliOp Studio.exe`. Mantiene la SQLite central del perfil del usuario y conserva las distribuciones anteriores.
