# Inicio de Nesting desde la barra inferior · 0.3.21

## Fallo reproducido

En Reglas, el botón inferior mostraba **Lanzar Nesting Textil**, pero su acción solo ejecutaba `irAFase(5)`. Se abría el visor sin iniciar una ejecución. El botón lateral sí llamaba al motor, por lo que probar únicamente ese acceso no detectaba el problema.

## Corrección

- El botón inferior de Reglas llama directamente a la misma función de inicio que el botón lateral. Los pasos anteriores siguen avanzando normalmente.
- La preparación informa que está verificando telas y medidas. Un bloqueo de inicialización se comunica en la interfaz.
- La preparación completa conserva un único estado ocupado: los clics rápidos no generan dos pedidos en paralelo. Los botones se liberan al terminar o al fallar.
- Los errores de inicialización se capturan desde el comienzo del intento, incluido el servicio de ejecución en segundo plano.
- La talla de rescate y los moldes enviados usan la selección única del catálogo. Al recuperar una preparación, el selector de Reglas se sincroniza con esa talla; un campo antiguo no puede registrar una talla y calcular con los moldes de otra.

No se cambian las reglas de acomodo, dimensiones, cantidades ni el momento del descuento de inventario.

Los resultados anteriores que declararon una talla de rescate y conservaron moldes de otra no se reetiquetan automáticamente. Deben recalcularse con la selección coherente; la validación del inventario mantiene protegida la correspondencia entre prenda, talla y molde.

## Verificación

- Pruebas del botón inferior desde Reglas, de errores de inicialización y de clics rápidos.
- Prueba nativa sobre una copia del perfil de WebView del usuario y la SQLite central: pedido guardado, talla P2, resultado vinculado a su rollo y una segunda ejecución con otra prenda en la misma sesión.
- Los registros propios de comprobación se retiran al finalizar. No se confirman cortes ni se descuenta tela.

Evidencia local: `output/verification/v0.3.21/`.

## Ejecutable

Cierra la ventana de la versión anterior y abre `src-tauri/target/release/app.exe`. La versión corregida es **0.3.21** y conserva la base de datos central del usuario.
