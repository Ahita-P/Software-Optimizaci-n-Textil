# Restaurar el corte optimizado en planos repetidos

Solicitud del cliente, 24 de octubre de 2026: volver a reducir el largo de corte de una plantilla aunque tenga varias capas.

Alcance autorizado:

1. Aplicar la franja horizontal y el umbral registrado también a las plantillas repetidas de rollo. Conservar la exclusión de lienzos fijos.
2. Usar el mismo largo verificado en todas las capas de la plantilla y multiplicar consumo y franja conservada por sus capas; añadir los márgenes a cada capa.
3. Mantener P1 y las prendas de rescate completas dentro del corte autorizado, sin invadir la franja que permanece en el rollo.
4. Comparar capacidades/MCM y alternativas de R16 con ese consumo físico, manteniendo las reglas de cantidades y redondeo.
5. Actualizar interfaz, SVG y PDF. Registrar la política nueva como `franja_solo_una_capa: false`. Los planes antiguos conservan sus SVG, cantidades y consumos guardados; una configuración antigua explícitamente `true` conserva su significado.
6. Verificar geometría, áreas, peso, valor, metraje con márgenes, repetición de capas y requisitos de inventario; recompilar y comprobar Tauri sin confirmar cortes de prueba.

El tamaño configurado por el usuario sigue siendo el límite disponible. La optimización cambia el largo previsto del corte, no la escala de los moldes ni sus permisos de giro. El descuento del rollo sigue requiriendo confirmación del corte.

## Validación completada

- 267 pruebas unitarias; 103 comprobaciones generales en navegador; 63 de SVG preacomodado; 36 de disposición armónica y 40 con R16. Sin fallos.
- Los 49 módulos propios del motor pasan sintaxis y límite de 500 líneas.
- Tauri release recompilado el 24/10/2026 a las 14:23:22. Verificación nativa con el catálogo y el rollo de SQLite central.
- Caso nativo: ATHLETIC T-4, 11 prendas, lienzo total de 150 × 150 cm y márgenes de 2 cm por borde. Un plano de 3 prendas por capa, con 3 capas, tiene corte físico de 129.4069 cm; el residual de 2 prendas tiene corte físico de 91.5709 cm. Ambos muestran su línea de corte. Metraje: 1.294069 × 3 + 0.915709 = 4.797916 m, incluidos márgenes.
- PDF nativo de cuatro hojas A4: resumen, balance y un plano en cada una de las dos hojas finales. Medidas, capas y metraje coherentes con la interfaz; revisión visual realizada.
- Conteos y existencias iguales antes y después: 7 productos, 212 moldes, 80 ejecuciones, 92.247582 m de rollo, 1 movimiento y 16 archivos de ejecución. No se guardaron ejecuciones ni se confirmaron cortes de prueba.
- Evidencias de verificación en `output/verification/repeated-cut/`; no son datos de producción ni forman parte del runtime.
