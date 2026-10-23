# Calibración de R15: supermoldes y corte compartido

## Problemas encontrados

- El emparejamiento elegía primero el borde más largo, aunque la unión dejase una envolvente poco compacta.
- La cascada podía incorporar muchos componentes rígidos. Un fallo del grupo activaba una preferencia por piezas libres para el resto de la búsqueda, aunque cambiase la cantidad.
- Los giros del grupo se obtenían intersectando listas sin compensar el giro local de sus componentes. La intersección vacía podía sustituirse por 0°.
- Solo se comprobaba el tamaño del grupo antes de girarlo y se probaba la alineación centrada de los bordes.
- La envolvente podía descartar polígonos pequeños al conservar únicamente el mayor. Las métricas podían atribuir ahorro a grupos sin una colocación real.
- La poligonización compartida dependía de la tolerancia dejada por una ejecución anterior.

## Criterio implementado

1. R15 sigue siendo opcional y usa las medidas y giros de cada molde. No hay excepciones por nombres de productos, mangas o tallas.
2. Se detectan parejas con un tramo recto realmente coincidente, normales opuestas y sin solapamientos. Se comprueban alineaciones centradas y en ambos extremos; un borde aproximadamente paralelo no se convierte artificialmente en un corte compartido.
3. Se evalúa la envolvente en los giros legalmente posibles del conjunto. Para cada componente se exige que `giro del grupo + giro local` pertenezca a sus giros permitidos. No se inventan giros cuando la intersección es vacía.
4. Se prefieren parejas compactas; una unión no puede aumentar el área de la envolvente rectangular respecto de la suma de las envolventes individuales. Con igual compactación, se prioriza la longitud compartida.
5. La cascada permanece disponible, con grupos pequeños (hasta cuatro componentes por defecto). Solo utiliza tramos exteriores aún libres; cada línea registra exactamente los dos componentes que la comparten. Una cascada se conserva en la alternativa selectiva cuando mejora la compactación de su pareja inicial.
6. Se prueba primero la alternativa selectiva que conserva parejas complementarias. Si cabe, se evita forzar además todos los grupos neutros. Las piezas libres siguen siendo una alternativa y el agrupamiento más rígido queda como respaldo si ambas estrategias flexibles fallan.
7. En la capacidad confirmada y en los planos de una capa se comparan los candidatos válidos por largo y preferencia de orientación. A igual consumo y orientación, se favorece el corte compartido. No se acepta una solución incompleta para aumentar el porcentaje de uso.
8. Un fallo no desactiva R15 para otras cantidades. Al comparar la misma capacidad final se evita repetir exactamente un candidato fallido; esa memoria es local a la búsqueda e incluye geometría, cantidad, lienzo y configuración.
9. En rescate, un reintento libera los grupos de P2 si impedían acomodar una prenda completa. P1 fija conserva sus posiciones y el rescate sigue sujeto al largo disponible, los materiales compatibles y sus N moldes completos.

## Precisión y rendimiento

Se reutilizan bordes, vértices, cajas giradas y compatibilidades entre tipos de geometría. Las copias conservan identidades independientes. La comparación reutiliza las cachés de layouts y NFP existentes; no se incorpora un límite de tiempo de ejecución.

La envolvente para el solver se obtiene de una unión conectada de todos los componentes. Si no se puede construir una envolvente segura, los moldes permanecen independientes. Para no multiplicar el coste del NFP con vértices de curvas, se simplifica únicamente esta envolvente auxiliar con una tolerancia de 0,5 mm. Cuando la simplificación queda por dentro, se intenta una expansión conservadora de 1 mm y se verifica por diferencia de polígonos que cubre el contorno anterior. Si no lo cubre, se conserva la unión sin simplificar. Esto puede reservar un pequeño espacio adicional para el solver; no escala ni modifica los moldes originales.

Los SVG originales se restauran antes de validar posiciones, áreas y cantidades. La validación final existente vuelve a comprobar todos los contornos del plano. Las métricas de corte compartido conservan precisión numérica, usan la transformación completa del SVG y cuentan únicamente grupos colocados.

Los contornos compuestos y comandos que el detector R15 todavía no interpreta se mantienen como piezas independientes; siguen disponibles para el motor general.

## Verificación reproducible

- `npm test`: regresiones generales y casos específicos de R15.
- `npm run check:engine`: sintaxis y límite de 500 líneas por módulo propio del motor.
- `tests/browser-engine.cjs`: geometría, cantidades, MCM, telas, rescate, orientaciones y devolución al rollo.
- `tests/r15-calibration-browser.cjs`: pareja complementaria y reproducción aislada opcional de entradas exportadas. Puede contrastarse con la captura previa conservada en el directorio temporal de QA.
- `tests/desktop-r15.cjs`: recursos compilados y cálculo con geometría real del catálogo de SQLite, sin crear ejecuciones ni confirmar cortes.

Las pruebas comparativas se realizan con entradas exportadas, mismas dimensiones, reglas y cantidades, y semilla de búsqueda fija. Se cuentan los moldes físicos ponderados por capas y se integra el área de los SVG por un método independiente. La diferencia entre el área poligonal del motor y la integral de curvas se contrasta con el perímetro y la tolerancia geométrica, y se exige un error inferior al 0,1 %.

No se modifican reportes históricos ni existencias durante estas pruebas. Los nuevos criterios se aplican al recalcular; no se promete un óptimo global ni una reducción uniforme de tiempo para todos los productos.

## Resultados observados

Se aprobaron 222 pruebas unitarias, 103 verificaciones geométricas en navegador y la comprobación de sintaxis y tamaño de los 42 módulos propios del motor.

En una pareja complementaria de prueba se mantuvieron los dos moldes originales, con 412,31 mm de borde compartido. Su envolvente ocupa aproximadamente un 25 % menos que la suma de las cajas individuales. Es una comprobación geométrica aislada, no un ahorro porcentual prometido para cualquier pedido.

En las reproducciones aisladas de dos pedidos de 100 prendas, usando la entrada anterior y la misma semilla inicial:

- **Athletic:** pasó de 7 prendas por capa en 14 capas más un residual de 2, a 8 prendas por capa en 12 capas más un residual de 4. El área útil cortada pasó de 53,0683 a 45,7718 m² (13,75 % menos). El rescate pasó de 3 a 24 gorros completos. Se conservaron aproximadamente 7,209 m de bordes compartidos de P1 al ponderar sus capas. La duración observada pasó de 37,3 a 57,2 s.
- **Ropa de baño:** conservó 13 prendas por capa en 7 capas y un residual de 9. El rescate pasó de 7 a 8 gorros completos. El área útil cortada pasó de 28,7770 a 28,8961 m² (0,41 % más), y la duración observada de 43,0 a 54,5 s. El residual conservó 286,62 mm de borde compartido. Este caso no demuestra una mejora de consumo ni de tiempo; muestra el intercambio encontrado entre acomodo, rescate y corte compartido.

La integral independiente de los SVG difirió del área poligonal del motor en aproximadamente 0,0074 % para Athletic y 0,0253 % para Ropa de baño; ambas diferencias quedaron dentro de la tolerancia comprobada. Los conteos físicos de todos los moldes, ponderados por capas, coincidieron con las prendas completas informadas.

Estas mediciones son corridas individuales de una búsqueda heurística, no un benchmark estadístico. R15 permanece activa donde conserva un beneficio geométrico o de corte; la nueva lógica no garantiza que cada producto use menos tela ni que tarde menos.

## Estado de entrega

Frontend de producción y Tauri release compilados correctamente. El ejecutable actualizado está en `src-tauri/target/release/app.exe`, versión 0.3.23, generado el 23 de octubre de 2026 a las 04:30 (hora local). Se abrió la aplicación y se comprobó con `tests/desktop-r15.cjs` que carga exactamente los nuevos archivos del acoplador, la política geométrica, la envolvente y el selector de candidatos.

La comprobación nativa confirmó la conexión a la base central `C:/Users/tomin/AppData/Roaming/com.doliop.studio/doliop.db`. Se tomó un molde real del catálogo, de 130 × 220 mm, y se verificó un supermolde de dos componentes completos con 137,5 mm de corte compartido. También se comprobó la comparación con piezas libres, que en esa muestra fue la opción elegida por el criterio de acomodo. Ambos resultados conservaron dos contornos válidos.

Antes y después de la prueba permanecieron 7 productos activos, 54 registros de ejecución, 92,247582 m de existencias y 1 movimiento de rollo. No se añadieron ejecuciones ni se confirmó consumo de tela. No se generó otro portable ni se incrementó la versión del proyecto.
