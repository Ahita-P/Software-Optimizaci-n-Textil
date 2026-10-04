# Cambios de campos del esquema

Comparación obtenida del DDL archivado y de la base instalada el 3 de octubre de 2026.

«Añadido» y «retirado» comparan nombres. No presuponen que el campo sea nuevo conceptualmente ni que exista una conversión automática entre campos renombrados.

## Propuesta inicial → instalada

### Producto

- **Añadidos:** `sku`, `categoria`, `descripcion`, `prioridad_defecto`, `esUsuario`, `activo`, `creado_en`, `eliminado_en`, `clave_local`, `tela_descripcion`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Talla

- **Añadidos:** `activo`, `creado_en`, `eliminado_en`.
- Cambian los índices, incluidos algunos únicos/parciales.

### ProductoTalla

- **Añadidos:** `activo`, `creado_en`, `eliminado_en`.
- Cambia la declaración de FK o su política de actualización/borrado; consultar el diccionario y los SQL.
- Cambian los índices, incluidos algunos únicos/parciales.

### Molde

- **Añadidos:** `fabric_id`, `rutaSvg`, `svgPath`, `activo`, `creado_en`, `eliminado_en`, `clave_local`, `svg_viewbox`, `svg_contenido`, `rotaciones_json`, `permitir_espejo`, `preview_invertido`.
- **Mismo nombre; tipo, nulabilidad, valor predeterminado o clave modificados:** `Nom_Mol`, `Cantidad`, `Rotaciones`, `Color`.
- Cambia la declaración de FK o su política de actualización/borrado; consultar el diccionario y los SQL.
- Cambian los índices, incluidos algunos únicos/parciales.

### Material

- **Añadidos:** `tipo`, `color`, `costo_m2`, `activo`, `creado_en`, `eliminado_en`, `clave_local`.
- **Retirados:** `Costo_M`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Rollo

- **Añadidos:** `lote`, `estado`, `fecha_ingreso`, `activo`, `eliminado_en`, `clave_local`, `ubicacion`.
- **Mismo nombre; tipo, nulabilidad, valor predeterminado o clave modificados:** `restante`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Ejecucion

- **Añadidos:** `fecha_hora`, `motor`, `iteraciones`, `separacion_mm`, `modo_redondeo`, `mcm_activo`, `demasia_unidades`, `r15_activo`, `tiempo_calculo_ms`, `estado`, `activo`, `eliminado_en`, `plan_uid`, `plan_json`, `registro_json`, `estado_registro`, `actualizado_en`, `error_mensaje`.
- **Retirados:** `motorMent`, `iterMotor`, `logRedondeo`, `porcentajeReciclado`, `metrosCReciclado`.
- Cambian los índices, incluidos algunos únicos/parciales.

### SolEjec

- **Mismo nombre; tipo, nulabilidad, valor predeterminado o clave modificados:** `prioridad`, `cantidadSol`.
- Cambia la declaración de FK o su política de actualización/borrado; consultar el diccionario y los SQL.

### Lienzo

- **Añadidos:** `fabric_id`, `ancho_cm`, `alto_cm`, `repeticiones_capas`, `unidades_por_lienzo`, `desperdicio_pct`, `corte_30_aplicado`, `largo_usado_cm`, `plano_svg_resultado`, `activo`, `tipo_plantilla`, `ancho_bruto_cm`, `largo_bruto_corte_cm`.
- **Retirados:** `Ancho_Li`, `Alto_Li`, `Metros_ut`, `sepFx`, `lngSupMoldea`.
- Cambia la declaración de FK o su política de actualización/borrado; consultar el diccionario y los SQL.

### DetalleCorte

- **Mismo nombre; tipo, nulabilidad, valor predeterminado o clave modificados:** `etapa`, `cantidad`.

### Registro

- **Añadidos:** `idLienzo`, `fabric_id`, `prendas_producidas`, `area_util_m2`, `kg_util`, `costo_util_usd`, `porcentaje_util`, `unidades_relleno`, `area_relleno_m2`, `kg_relleno`, `ganancia_relleno_usd`, `area_desperdicio_m2`, `kg_desperdicio`, `costo_desperdicio_usd`, `porcentaje_merma`, `area_devuelta_rollo_m2`, `costo_devuelto_usd`, `moldes_juntados_r15`, `longitud_compartida_m`, `reporte_completo_json`, `fecha_registro`, `activo`.
- **Retirados:** `Fecha`, `Hora`, `porcentajeUtil`, `kgUtil`, `gananciaUtil`, `porcentajeRecuperado`, `gananciaRecuperado`, `kgRecuperado`, `porcentajeDesperdicio`, `kgDesperdicio`, `costoDesperdicio`, `nuevoPctDesperdicio`, `gananciaReciclado`, `nuevoKgDesperdicio`, `nuevoCostoDesperdicio`.
- Cambia la declaración de FK o su política de actualización/borrado; consultar el diccionario y los SQL.
- Cambian los índices, incluidos algunos únicos/parciales.

### ArchivoEjecucion

Tabla nueva. Campos: `idArchivo`, `idEjecucion`, `tipo`, `plantilla`, `ruta`, `creado_en`.

### Configuracion

Tabla nueva. Campos: `clave`, `valor_json`, `actualizado_en`.

### MigracionDatos

Tabla nueva. Campos: `clave`, `origen_json`, `resumen_json`, `creado_en`.

## V2 → instalada

### Producto

- **Añadidos:** `clave_local`, `tela_descripcion`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Molde

- **Añadidos:** `clave_local`, `svg_viewbox`, `svg_contenido`, `rotaciones_json`, `permitir_espejo`, `preview_invertido`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Material

- **Añadidos:** `clave_local`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Rollo

- **Añadidos:** `clave_local`, `ubicacion`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Ejecucion

- **Añadidos:** `plan_uid`, `plan_json`, `registro_json`, `estado_registro`, `actualizado_en`, `error_mensaje`.
- Cambian los índices, incluidos algunos únicos/parciales.

### Lienzo

- **Añadidos:** `tipo_plantilla`, `ancho_bruto_cm`, `largo_bruto_corte_cm`.

### ArchivoEjecucion

Tabla nueva. Campos: `idArchivo`, `idEjecucion`, `tipo`, `plantilla`, `ruta`, `creado_en`.

### Configuracion

Tabla nueva. Campos: `clave`, `valor_json`, `actualizado_en`.

### MigracionDatos

Tabla nueva. Campos: `clave`, `origen_json`, `resumen_json`, `creado_en`.

La tabla técnica `_sqlx_migrations` se excluye de los cambios de entidades de la aplicación.
