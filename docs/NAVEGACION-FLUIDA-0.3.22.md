# Navegación y botón de detención — 0.3.22

## Cambios

- El catálogo se consulta en dos lecturas de SQLite para todas las prendas y sus moldes. Se conserva el contenido vectorial, las medidas originales, las tallas, las cantidades y los indicadores de orientación.
- Productos filtra y ordena la proyección del catálogo que acaba de leer de SQLite. Cada alta, edición y eliminación vuelve a leer los datos antes de anunciar el cambio. Esta proyección solo vive en el documento abierto; no es otra base de datos.
- Inicio reutiliza la consulta inicial del catálogo. Inicio y Rollos evitan cargar de nuevo por el primer evento `pageshow`; siguen actualizando al recuperar una página conservada y al recibir cambios.
- La migración comprueba su registro sin volver a descargar y analizar el archivo de datos anteriores cuando ya no quedan copias de navegador pendientes.
- Una preparación de nesting idéntica a la guardada no vuelve a escribirse. Las escrituras siguen ordenadas: al salir se espera la última configuración, y un fallo conserva la escritura para reintentar e informa al usuario.
- Plus Jakarta Sans se incluye en el ejecutable con su licencia OFL. Las cinco interfaces ya no solicitan sus fuentes a Internet.
- La barra lateral responde inmediatamente a la navegación, con sus gotas y el indicador del botón elegido. Se acorta la transición compartida a 120 ms y se salta la transición anterior al iniciar otra navegación rápida. Los eventos de transición se registran antes del primer dibujo, también en WebView2. Se respeta la preferencia de movimiento reducido.
- «Detener Motor» conserva una distribución flex, su icono y texto centrados, la misma anchura que el botón de ejecución y una altura mínima de 42 px. El atributo `hidden` controla su visibilidad tanto en el arranque local como en el seguimiento nativo.

## Verificación

`npm test`: 155 pruebas aprobadas. Incluyen consulta del catálogo con doce prendas, tallas sin moldes, eliminaciones lógicas, equivalencia con las consultas individuales, actualización de medidas y guardado de la preparación durante escrituras lentas.

`npm run test:desktop:navigation`: aprobado contra el release 0.3.22 y la base central física. Se recorrieron los cinco módulos repetidamente en claro y oscuro, se restauró la preparación, se inició un trabajo real y se volvió a recorrer los módulos con el trabajo activo. Se comprobó la alineación del botón y se detuvo ese trabajo desde la interfaz. No hubo errores de página. Se eliminaron únicamente los registros no confirmados del cálculo de prueba; el catálogo, el historial del usuario, las preferencias y el metraje permanecieron iguales.

La medición de consultas con el catálogo existente pasó de 29 a 7 en la apertura de Productos, de 27 a 13 en Inicio, de 20 a 14 en Nesting, de 17 a 11 en Rollos y de 18 a 12 en Historial. Estos conteos incluyen el arranque y las notificaciones, además del catálogo. Los tiempos pueden variar con el equipo y con el motor activo; cada módulo sigue siendo uno de los cinco documentos de la aplicación.

Evidencia local: `output/verification/v0.3.22/desktop-navigation.json`, `stop-button-aligned.png` y `output/verification/navigation/before.json` / `after.json`. Los resultados generados no se versionan.

## Ejecutable

Compilado y probado en `src-tauri/target/release/app.exe`. Versión anterior conservada como `app-0.3.21-before-navigation.previous`.

La base central sigue en `%APPDATA%/com.doliop.studio/doliop.db`. Esta corrección no altera las reglas geométricas del motor ni el inventario de tela.
