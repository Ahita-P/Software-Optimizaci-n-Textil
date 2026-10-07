# Centrado de la vista previa · 0.3.15

El SVG del simulador conservaba una regla anterior con `position: absolute` e `inset: 18px`. Al darle ancho automático, esa regla lo colocaba a la izquierda e impedía que participara en el centrado del contenedor.

Se devuelve el SVG al flujo normal y se equilibra el espacio del `viewBox` alrededor de la tela y sus cotas. Las medidas útiles, los márgenes, la proporción física y los datos enviados al motor permanecen iguales.

La comprobación nativa `tests/desktop-canvas-preview.cjs` mide el centro de la tela dibujada, verifica su proporción útil y física y comprueba que cabe en el contenedor. Revisa ambos lienzos en los cuatro temas, con ventanas de 1100, 1440 y 1920 píxeles, y restaura el borrador original. Las capturas y resultados quedan en `output/verification/v0.3.15`.
