# Planos SVG preacomodados

## Alcance acordado

Importar un SVG libre para medir su lienzo o vincularlo a un producto y talla en SQLite. Conservar medidas, orientación y posiciones. No añadir prendas de rescate. Ofrecer el plano vinculado al elegir el producto y talla en Nesting.

La capacidad por plano se declara al vincularlo; un dibujo sin identificación de moldes no demuestra por sí solo cuántas prendas completas contiene. El informe distinguirá esa declaración del residual comprobado contra los moldes del catálogo.

## Cantidades y reglas

- Con redondeo: repetir el SVG original en capas completas hasta cubrir el pedido.
- Sin redondeo: repetir únicamente las capas completas necesarias y calcular un solo residual para las prendas restantes, usando los moldes de la misma talla y sus giros, hilo, separación y R15 configurados. No modificar el SVG principal.
- Si el pedido es menor que la capacidad y no hay redondeo, generar solamente el residual.
- Si faltan moldes para el residual o no cabe completo, explicar el conflicto sin convertirlo en sobreproducción ni generar piezas incompletas.
- La devolución de franja conserva su regla de una sola capa; en un análisis libre se mide el lienzo completo tal como se entregó.
- El análisis libre no inventa una cantidad de prendas, material, peso, precio ni ahorro frente a otro acomodo.

## Integración

1. Tabla propia para SVG original, geometría normalizada en mm, medidas, capacidad declarada y vínculo opcional a ProductoTalla. Eliminación lógica; los reportes conservan su propio snapshot.
2. Lector de contornos cerrados con transformaciones, curvas y aberturas. Vista previa para revisar y excluir bordes o elementos auxiliares. Informar superposiciones; no sumar dos veces áreas superpuestas.
3. Ejecutor independiente que reutiliza los cálculos, las vistas y los reportes existentes. El motor interviene exclusivamente en el residual. Usar el trabajo en segundo plano y la campana para conservar el proceso al navegar.
4. Importación libre desde Nesting y biblioteca por talla desde Productos y Nesting. Botones de 40 px, tokens actuales, estados de foco, teclado, carga y error, vistas adaptables y temas coherentes. Aplicar ui-styling y design-system sobre los componentes existentes.
5. Identificar en resultados, historial y PDF qué plano fue importado y cuál fue generado, con capacidades declaradas y capas. El inventario solo cambia mediante la confirmación de corte existente; los análisis libres sin producción quedan identificados como análisis.

## Verificación

Pruebas de áreas y transformaciones, curvas y huecos, exclusión del marco, archivos no vectoriales, solapamientos y escala; cantidades 95/10 con redondeo y sin él, pedidos menores al plano y cantidades divisibles; conservación del original y de los permisos del residual. Probar persistencia, vínculos por talla, reapertura, temas, navegación, historial y PDF. Compilar y verificar Tauri release con la base central, sin consumir inventario ni sobrescribir reportes anteriores.

## Implementación verificada · 19 de octubre de 2026

- Biblioteca en SQLite mediante migración 9. Entrada «Planos SVG» en Producto de Nesting y «Gestionar planos» en el detalle de cada talla de Productos. El retiro de un plano es lógico; no cambia los reportes ya guardados.
- Importación libre con dimensiones físicas, selección de contornos y capas; vínculo opcional a producto/talla con capacidad declarada. Sin rescate ni modificaciones del acomodo importado. Un SVG sin escala física requiere confirmar sus medidas.
- Lector vectorial con curvas, transformaciones, contornos compuestos y huecos. Uniones de áreas para evitar duplicar superficie. Rechaza imágenes rasterizadas, referencias externas, máscaras y contornos fuera del lienzo. Los elementos abiertos y auxiliares se omiten con aviso.
- Motor independiente para un residual completo, respetando los moldes reales, sus giros, el hilo, la separación y R15 configurados. Esta integración no modifica la estrategia general de los supermoldes.
- Ejecución en segundo plano, historial, reapertura y PDF. El análisis libre no genera producción ficticia ni permite confirmar un descuento de inventario. Los planos vinculados siguen el flujo existente de confirmación de corte.
- 201 pruebas unitarias, 47 comprobaciones del lector/ejecutor SVG, 103 verificaciones de regresión geométrica y cinco pruebas nativas de persistencia aprobadas. Los 39 módulos propios del motor cumplen el límite de 500 líneas.
- Tauri release probado contra la base central: caso de 95 prendas, capacidad 10, nueve capas originales más un residual de cinco con moldes reales. La ejecución continuó al cambiar de módulo. Biblioteca por talla, oferta en Nesting, cuatro temas y tamaños 1100 × 720 y 1440 × 900 comprobados.
- PDF comprobado visualmente y por estructura: A4, una hoja por plano, sin texto fuera de página. Se retiraron únicamente los registros QA creados durante las pruebas. Los snapshots anteriores y el inventario permanecieron intactos.

## Límites de esta primera entrega

El vínculo admite un lienzo de una tela. Un residual que necesite moldes asignados a otra tela se rechaza con explicación. La capacidad declarada de un SVG no constituye reconocimiento automático de prendas: debe revisarla el usuario antes de producir. Si faltan los moldes de la talla, pueden usarse capas completas del plano; para generar el residual se necesitan dichos moldes. No se incorporan DXF, PDF rasterizado ni edición manual del acomodo.

## Corrección de reimportación de exportaciones propias

El SVG aportado por el usuario permite reproducir una clasificación incorrecta de fondos, márgenes y franja como piezas. Se excluirán esas capas auxiliares conservando los identificadores, las transformaciones y las prioridades originales. Las dimensiones útiles, los márgenes y la línea de corte se recuperarán de los metadatos geométricos validados del archivo, distinguiendo aprovechamiento neto y sobre lienzo completo. La franja solo se considerará en una capa; los demás archivos conservarán el análisis del lienzo completo. No se modifica la búsqueda del motor ni se inventa la cantidad de prendas completas. Se comprobará el archivo real como regresión, su persistencia y el ejecutable Tauri con la base central, sin consumir inventario.

Verificado con el archivo original de la ejecución 48: 32 piezas (16 P1 y 16 P2), 2.50689454869809 m² en piezas, 72.77635270144471% sobre el corte útil y 68.68204243008465% sobre el área útil completa. La línea de corte y los márgenes se recuperan del archivo; no se agregan por segunda vez. Los metadatos se comprueban contra los contornos: una línea que atraviese piezas no puede atribuir devolución de tela. La capacidad de prendas completas sigue siendo una declaración independiente.

Se aprobaron 63 comprobaciones del importador/ejecutor SVG, 103 verificaciones de regresión del motor y 201 pruebas unitarias. En Tauri se cargó el archivo de Descargas, se guardó y reabrió el resultado, se verificaron los identificadores y las posiciones de sus 32 piezas y se generó su PDF. El análisis no invocó al motor de acomodo. Los datos anteriores y las existencias permanecieron sin cambios; se retiró solo el registro QA identificado de esta comprobación. Los 40 módulos propios del motor mantienen sintaxis válida y hasta 500 líneas.
