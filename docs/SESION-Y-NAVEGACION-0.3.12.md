# Navegación y ejecuciones consecutivas — 0.3.12

## Navegación estable

La ventana principal ahora tiene un fondo opaco. No se desvanece la pantalla saliente hasta dejarla vacía ni se oculta el módulo completo mientras SQLite responde. La cabecera y la barra lateral permanecen visualmente estables durante la transición compartida entre los cinco módulos.

Se conserva en memoria de la ventana un indicio del tema para pintar el siguiente documento desde su primer momento. No es otra base de preferencias: SQLite sigue siendo la autoridad y confirma el tema al cargar. Se retiraron las escrituras de tema que se hacían durante la inicialización de Inicio, Productos, Nesting e Historial. Las animaciones respetan la preferencia de movimiento reducido del sistema.

## Preparar el siguiente pedido

**Nuevo proceso** limpia el resultado visible, sus enlaces, las asignaciones de moldes y la prenda de rescate. Reinicia la cantidad en una unidad y vuelve a Producto. Mantiene las medidas de tela y reglas para que puedas reutilizarlas, y permite elegir una prenda distinta.

Si cambias una decisión del pedido después de un cálculo, el visor deja de presentar el plan anterior como si correspondiera a esa configuración. El plan anterior sigue disponible en Historial y en la campana. Cambiar únicamente de fase o de lienzo en el editor no altera las decisiones de corte.

La configuración y el resultado tienen referencias separadas. Consultar un resultado anterior no hace que el último cálculo lo reemplace al regresar. Si preparas otro pedido mientras el motor trabaja, la ejecución actual continúa y su resultado queda accesible desde la campana; no sustituye la preparación nueva.

## Recursos del motor

Cada petición lleva su propio identificador y datos congelados. Una sola ventana de motor atiende las ejecuciones consecutivas. Se bloquean los inicios simultáneos y los pedidos ya procesados. Un resultado pendiente por error de guardado debe guardarse desde la campana antes de iniciar otro.

Los workers de SVGnest se terminan al cancelar y se liberan al completar o fallar. También se liberan sus referencias y las URL temporales. Las respuestas de una generación anterior no afectan a la siguiente. El motor oculto procesa una petición a la vez y limpia las referencias de geometría al cerrar cada ejecución.

Antes de navegar se retiran los listeners nativos de notificaciones del documento anterior, incluidas las suscripciones que todavía se estaban registrando. Así no se acumulan con cada cambio de módulo. La ventana de cálculo conserva sus listeners mientras siga abierta.

Estas correcciones no cambian las reglas textiles, las medidas, los giros, el MCM ni las cantidades solicitadas. No añaden un límite de tiempo automático. Calcular sigue sin descontar inventario: el descuento requiere **Confirmar corte**.

## Pruebas

La prueba nativa `tests/desktop-session.cjs` navega rápidamente por los cinco módulos, utiliza dos productos del catálogo SQLite, alterna SVGnest estándar y su perfil con huecos, cancela un cálculo, provoca un fallo de ajuste y ejecuta un nuevo pedido en la misma sesión. Comprueba identidad del resultado, cantidades, ausencia de resultados anteriores en la nueva preparación, reutilización de la ventana del motor, liberación de workers y stock sin descuentos.

Las verificaciones y capturas se guardan en `output/verification/v0.3.12`. Los cálculos de prueba quedan en el historial con corte pendiente; no se confirman cortes físicos ni se eliminan registros anteriores.

La secuencia nativa pasó con ROPA DE BAÑO y SHORTS. Se verificó por separado que editar la cantidad de un resultado y navegar a Productos no recupera el plan anterior. El motor terminó con cero workers activos en cada cierre, y solo se mantuvieron las ventanas `main` y `nesting-engine`. El inventario permaneció en 80 m. Pasaron 115 pruebas JavaScript y 34 Rust.

## Versión para probar

- `src-tauri/target/release/app.exe`
- `output/demo/v0.3.12/portable/DoliOp Studio.exe`
- `output/demo/v0.3.12/DoliOp-Studio-Demo-v0.3.12-setup.exe`

Las distribuciones anteriores se conservan y la base SQLite central no se sustituye.
