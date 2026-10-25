# R16 · Optimizar giros y encaje

Implementación del 24 de octubre de 2026, autorizada mediante «Ejecuta la planificación». Complementa el [plan aprobado](PLAN-ENCAJE-ARMONICO-Y-ALTERNANCIA-2026-10-24.md).

Actualización posterior del mismo día: el cliente solicitó restituir el corte optimizado en todas las capas. Las referencias a devolución limitada a una capa describen la política de la primera entrega; el criterio vigente se documenta en [Restaurar el corte optimizado en planos repetidos](RESTAURACION-CORTE-OPTIMIZADO-POR-CAPAS-2026-10-24.md).

## Uso y alcance

En Nesting, paso 4 «Reglas», activar R15 «Disposición armónica» y después R16 «Optimizar giros y encaje». La nueva opción comienza desactivada y depende de R15. No se añadió una pantalla ni botón de comparación.

La búsqueda elige giros por instancia: puede conservar el sentido, alternarlo o mezclar orientaciones. Prueba contactos y desfases derivados de los contornos, y acerca filas o columnas completas. Las parejas protegidas siguen siendo bloques indivisibles; se conserva su referencia interior. Ninguna decisión depende de nombres de prendas, tallas o de las fotografías del cliente.

Se respetan los permisos efectivos del molde y del hilo. R16 no añade giros, espejos ni cambios de tamaño. El ajuste a las dimensiones guardadas por el usuario sigue ocurriendo en la preparación existente, antes de la búsqueda.

## Selección y seguridad geométrica

- Se conserva el acomodo armónico anterior como candidato completo. La búsqueda en haz acota alternativas, no segundos de ejecución.
- Los contactos usan contornos expandidos por la separación y la tolerancia geométrica. Se comprueban todas las piezas anteriores que puedan interferir, no solo la vecina inmediata.
- Antes de adoptar el encaje se verifican las envolventes con Clipper. Después de reconstruir los supermoldes, se verifican también contornos físicos, límites, cantidades y áreas. Un fallo conserva la alternativa armónica válida.
- Se corrigió además el tratamiento de una envolvente cóncava que al expandirse encierra un hueco. Se bloquea conservadoramente esa abertura; no se elimina ninguna isla física desconectada. La geometría original del molde permanece intacta. Este arreglo beneficia también a R15 sin R16.
- Para un pedido completo se compara consumo bruto con márgenes, capas, residual y producción adicional. No se sustituye una referencia por un plan con mayor consumo físico o mayor sobreproducción. En MCM se conservan como alternativas las capacidades y planos de la sincronización anterior.
- Si la referencia no encuentra un plano, R16 puede encontrar uno nuevo. Si la búsqueda adicional falla, una referencia válida puede continuar. Cancelar siempre propaga la cancelación.

R16 actúa sobre P1. P2 se busca después, mediante el rescate existente de prendas completas, con las posiciones de P1 fijadas. No se alteraron márgenes interiores, permisos textiles, reglas de inventario ni devolución de franjas: los planos con varias capas siguen usando el largo completo; la devolución corresponde únicamente a un plano de una capa en rollo.

## Persistencia y salida

La configuración lleva `r16_encaje_armonico` y, cuando está activa, `r16_version: encaje-1`. Llega al trabajo nativo, al contexto del resultado, al JSON de configuración del historial y a las firmas de caché. El borrador SQLite conserva el interruptor al cambiar de módulo. Modificarlo invalida el resultado anterior de la preparación.

Los registros antiguos sin este campo mantienen su significado y sus SVG. No se añadieron tablas ni datos de negocio de ejemplo. En un SVG preacomodado no se mueven piezas: la opción solo puede intervenir en un residual nuevo generado con los moldes vinculados.

Las vistas y exportaciones usan el resultado seleccionado y las áreas recalculadas. La descripción de reglas del reporte reconoce el ajuste guardado. No se inventa un porcentaje de ahorro atribuible a R16: compactar un dibujo sin cambiar superficie cortada ni capas no significa ahorrar tela. Kg y costo siguen dependiendo del gramaje y precio registrados.

## Verificación realizada

Pasaron las 260 pruebas automatizadas, 34 comprobaciones físicas con R16 apagada, 38 con R16 encendida y 63 de SVG preacomodados. La batería incluye giros mixtos, contacto geométrico, caché, cancelación, protección del pedido, fallos de candidatos reconstruidos y MCM con y sin referencia viable. Las comprobaciones del navegador cubren:

- Tres rectángulos que requieren mezclar 0° y 90° para caber; con el giro bloqueado no se inventa una solución.
- Alternancia de 180°, piezas curvas, huecos y contornos cóncavos.
- Separación física independiente, bordes válidos en rollos y lienzos fijos.
- Parejas largas con extremos alineados y su línea interna de referencia.
- P1 fijo durante el rescate, prendas P2 completas, capas y residual.
- Cancelación seguida de otra ejecución y lectura de SVG preacomodados sin moverlos.

También se reprodujeron en memoria las siete familias actuales del catálogo con tres prendas por caso y las medidas guardadas en SQLite. No se reutilizaron geometrías anteriores a la reparación del catálogo. Las entradas y resultados de esta auditoría son archivos de verificación excluidos de la distribución, no datos de producción dentro del motor.

Se ensayaron además estos pedidos completos con lienzo útil de 146 × 250 cm, tamaño bruto de 150 × 254 cm, separación de 2 mm, orientación superior, población de 6 y una iteración configurada:

- **Athletic T-4, 100 prendas:** 76,20 m² brutos con y sin R16. Conservó cinco prendas por capa y veinte capas. La compactación no se anunció como ahorro físico.
- **Enterizo T-10, 100 prendas:** 54,6904 → 54,4505 m² brutos. El beneficio procede del residual de una capa; se mantuvo la producción exacta.
- **Polos T-M, 95 prendas:** 180,5050 → 120,7853 m² brutos. Pasó de dos prendas por capa, 47 capas y un residual de una prenda a tres prendas por capa, 31 capas y un residual de dos prendas. La producción siguió siendo 95.
- **Dos telas con MCM, 17 prendas solicitadas:** con y sin R16 se produjeron 20 por el redondeo autorizado, con 0,4505 m² brutos. Se mantuvieron cuatro prendas completas de rescate y ninguna devolución de franja en los planos repetidos.

Son resultados de esas entradas y restricciones, no porcentajes prometidos para cualquier prenda. El tiempo medido de los tres pedidos reales aumentó aproximadamente de 1,1–1,7 s a 12,7–13,0 s. La protección calcula una referencia y la búsqueda adicional explora más giros y contactos. Los tiempos dependen del equipo, la geometría y el esfuerzo; no se añadió una cancelación por duración.

En Tauri se verificaron los archivos realmente incluidos en el ejecutable, el interruptor y su dependencia, la restauración del borrador al navegar, las tres copias de configuración de la solicitud nativa, un Enterizo real, cancelación y una ejecución posterior con otra geometría. La conexión corresponde a la base central del usuario. Antes y después permanecieron **7 productos, 203 moldes activos, 75 reportes, 92,247582 m de stock y 1 movimiento**. No se confirmó ningún corte ni se guardaron reportes de prueba.

## Archivos y reproducción

Los módulos nuevos son `src/motor/encajeArmonico.js`, `src/engines/svgnest/harmonicContacts.js` y `src/core/ancla/proteccionEncaje.js`. La integración está en el adaptador armónico, selección de candidatos, orquestación y sincronización MCM. La comprobación de calidad mantiene hasta 500 líneas por módulo propio del motor.

Comandos de comprobación:

```powershell
npm test
npm run check:engine
npm run test:encaje:browser
npm run test:harmony:browser
npm run test:svg:browser
```

Los tres comandos de navegador necesitan el servidor local y `DOLIOP_PLAYWRIGHT_MODULE` configurado como las demás verificaciones del proyecto; `DOLIOP_TEST_ORIGIN` permite elegir el origen. `tests/desktop-encaje.cjs` verifica el ejecutable con inspección nativa habilitada, conserva el borrador y no registra producción. Los resultados locales están en `output/verification/r16/`.

El ejecutable de prueba es `src-tauri/target/release/app.exe`, versión 0.3.23. Se recompiló Tauri; no se generó un nuevo portable ni instalador en esta tarea.

## Límites

Es una búsqueda heurística de alternativas válidas y ordenadas, no una demostración del óptimo global. Conserva las parejas de corte protegidas aunque liberarlas pudiera ahorrar más. P2 no puede desplazar P1: mejorar la distribución principal puede cambiar los huecos de rescate, sin garantizar más prendas adicionales. La nueva búsqueda aumenta el tiempo; por eso se mantiene opcional. Los reportes existentes muestran el resultado elegido sin convertir una mejora visual en ahorro inexistente.
