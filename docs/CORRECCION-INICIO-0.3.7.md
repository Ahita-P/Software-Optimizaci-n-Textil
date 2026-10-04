# CorrecciÃ³n de Inicio Â· 0.3.7

El seguimiento global del motor cambia la etiqueta accesible de la campana para indicar su estado. Inicio aÃºn intentaba localizarla por su etiqueta anterior y cambiar su enlace. Esa bÃºsqueda devolvÃ­a `null` y el mÃ³dulo se detenÃ­a antes de cargar la colecciÃ³n, la mesa de corte y la actividad reciente. Fue una regresiÃ³n de interfaz; la base SQLite conservaba los datos.

ActualizaciÃ³n 0.3.8: las comprobaciones de esta nota se realizaron con la copia que Windows aislaba en el perfil del editor. No demostraban que la apertura desde el Explorador usara ese mismo archivo. Los datos ya fueron reunidos en la base central del usuario y la comprobaciÃ³n actual compara la ruta fÃ­sica en los cinco mÃ³dulos: vÃ©ase `CENTRALIZACION-SQLITE-0.3.8.md`. El historial central actual contiene 15 registros visibles.

Se retirÃ³ esa configuraciÃ³n antigua: la campana queda a cargo del componente compartido de notificaciones. Inicio vuelve a consultar el catÃ¡logo y el historial de SQLite durante el arranque. TambiÃ©n actualiza sus bloques cuando recibe el aviso de un cÃ¡lculo finalizado con registro guardado, aunque el usuario permanezca en Inicio.

## ComprobaciÃ³n de la compilaciÃ³n nativa

- 88 pruebas JavaScript correctas, con casos de arranque mientras la campana estÃ¡ inactiva, calculando y mostrando un resultado. Se verifica tambiÃ©n la actualizaciÃ³n al finalizar un proceso y una base sin productos ni ejecuciones.
- Ejecutable Tauri release identificado como **0.3.7** mediante su API nativa.
- CatÃ¡logo real: **7 productos y 203 moldes activos**; seis prendas en la primera pÃ¡gina de la colecciÃ³n, con nombres y enlaces cotejados con SQLite.
- Historial: **13 registros consultables** y ocho filas recientes que coinciden con Reportes. La tabla de ejecuciones conserva 14 filas; la vista del historial reÃºne los registros segÃºn sus reglas de consulta existentes.
- Mejor plano: ATHLETIC, **69,1%**, `viewBox="0 0 1440 2440"`; se compararon los 36 trazados con el SVG guardado. La ilustraciÃ³n inicial queda oculta cuando existe este resultado.
- Inicio carga despuÃ©s de visitar Productos, Rollos, Reportes y Nesting; el seguimiento de la campana y la ampliaciÃ³n del lienzo siguen disponibles.
- Los cuatro temas conservan los datos y el SVG. El aviso de finalizaciÃ³n vuelve a consultar el historial almacenado; esa prueba envÃ­a solo un evento de interfaz, sin ejecutar un pedido ficticio.
- Las existencias permanecen en **80 m**, con iguales cantidades de productos, moldes y registros antes y despuÃ©s de la comprobaciÃ³n.

Evidencia: `output/verification/historical/v037-home-before.json`, `output/verification/historical/v037-home-qa.json` y capturas nativas `v037-home-*.png`. Las reglas del motor mantienen su versiÃ³n 0.3.6; este parche corrige Inicio.

La distribuciÃ³n se encuentra en `output/demo/v0.3.7`. El empaquetador comprueba mediante SHA-256 que los ejecutables de las versiones anteriores se conservan.

