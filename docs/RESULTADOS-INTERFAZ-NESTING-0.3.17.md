# Resultados de nesting — presentación 0.3.17

Fecha: 7 de octubre de 2026.

## Cambios

- Cabecera del plan con producto, talla, pedido, número de planos, telas, estado en Historial y acciones agrupadas.
- Detalle del aprovechamiento y advertencias de medidas disponibles en bloques desplegables. Los indicadores principales conservan las cantidades del resultado.
- Balance por tela con costo local al material y cuatro métricas agrupadas: largo útil, área útil, merma interna y franja que permanece en el rollo. Las repeticiones se incluyen en los totales.
- Acción «Vincular rollos» para distinguir la asociación de inventario del resultado ya guardado en Historial. La confirmación física mantiene su flujo existente.
- Importes presentados en soles en nesting, Historial y PDF, consistentes con los precios de Rollos. No se convierten importes ni se migran columnas históricas `*_usd` en esta entrega.
- El plano, sus dimensiones, las posiciones de P1/P2 y su representación SVG se conservan.

## Verificación

- Suite del proyecto: **131 pruebas aprobadas**, 0 fallos, 0 omitidas y 0 canceladas.
- Control del motor: 32 módulos propios con sintaxis válida y hasta 500 líneas.
- Integridad: **47 archivos del motor y sus librerías** coinciden con la evidencia anterior; no se modificaron reglas ni geometría.
- Tauri release: ejecución **#45**, recuperada de la base central. **8 casos visuales**: temas oscuro, claro, cálido y frío, a 1180 y 1920 px. Sin desbordes ni errores JavaScript capturados; etiquetas y valores permanecen próximos. El SVG serializado no cambia al alternar temas.
- Estado anterior y posterior a la revisión: **7 productos**, **203 moldes**, **80 m** disponibles, **0 movimientos de rollo** y **45 ejecuciones**. No se inició el motor ni se confirmó un corte físico durante la prueba.
- PDF de prueba: 8 páginas A4, importes en S/ y ninguna etiqueta USD. Se revisaron visualmente la primera página y la hoja del plano residual. El PDF se generó en el espacio del proyecto sin registrar una nueva ejecución ni una exportación en SQLite.

Evidencias: `output/verification/v0.3.17/`. PDF: `output/pdf/DoliOp-resultados-v0.3.17.pdf`.

## Ejecutable actualizado

`src-tauri/target/release/app.exe`, versión **0.3.17**. Se compiló con `tauri build --no-bundle`; esta entrega actualiza el ejecutable del proyecto, no genera un instalador ni reemplaza las distribuciones anteriores.

SHA-256: `9A138DEE5BE78241B6A16FC51F6FF818895F0A2D24D01B19C3C8100314270516`.

## Orientación del motor

La propuesta está en `docs/PLAN-ORIENTACION-Y-COMPACTACION-NESTING.md`. Describe el sesgo actual por ancho, la orientación opcional, el objetivo de consumo, la relación con P2 y las pruebas necesarias. Permanece pendiente de revisión antes de implementar cambios en el motor.
