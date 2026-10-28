# DoliOp Studio 0.3.28

Entrega para Windows x64 del 28 de octubre de 2026. Incluye el ejecutable para usar sin instalación y un instalador nuevo. Se conservan las distribuciones anteriores.

## Cambios incluidos

- El encaje de la disposición armónica conserva filas alineadas, parejas y alternancias repetibles de los giros permitidos.
- Las filas se completan antes de abrir otras para el mismo tipo de molde. El ajuste de huecos mueve los motivos como conjuntos y conserva sus posiciones internas.
- Se mantiene la búsqueda de menor consumo dentro de esas condiciones, sin giros inventados, moldes superpuestos ni separaciones omitidas.
- Separación entre piezas expresada en centímetros, también dentro de los conjuntos de moldes.
- Se conservan la prioridad de la prenda principal, el rescate de prendas completas, las capas, el residual y la devolución de la franja al rollo.
- Incluye las herramientas actuales de catálogo, rollos, evaluación de SVG preacomodados, historial, visor PDF y registro en un Excel local.

Los planos guardados conservan su resultado original. Para probar el acomodo corregido es necesario iniciar un nuevo cálculo con Disposición armónica y, si se desea, Optimizar giros y encaje.

## Validación de la entrega

Se ejecutaron 287 pruebas automáticas, 270 comprobaciones geométricas y de orden en navegador, y una reproducción de un pedido completo con verificación independiente de las distancias entre curvas. Se abrió Tauri 0.3.28 y se comprobó que contiene el motor corregido y conecta con la base central. Las pruebas no guardaron reportes nuevos ni consumieron inventario.

## Uso y datos

Extrae todo el ZIP antes de abrir el ejecutable del portable y conserva su carpeta Moldes. Como alternativa, utiliza el instalador. Ambas modalidades requieren Microsoft Edge WebView2 Runtime.

Los datos se guardan en `%APPDATA%\com.doliop.studio\doliop.db`. El portable permite abrir el programa sin instalarlo; utiliza el perfil de Windows y no transporta la base de datos dentro de su carpeta. Con el mismo usuario, portable e instalador comparten catálogo, historial e inventario.

La entrega incluye los SVG preparados para distribución. No incluye la base personal, los reportes ni el inventario del desarrollador. En un equipo nuevo, importa los moldes desde Productos y registra los materiales y rollos. Revisa las cantidades por prenda, medidas, separaciones y giros antes de calcular.

Calcular, guardar o exportar no descuenta tela. El consumo se registra al confirmar el corte.
