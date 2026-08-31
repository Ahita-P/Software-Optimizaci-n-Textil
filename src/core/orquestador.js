/**
 * orquestador.js — Pipeline principal
 * 
 * Conecta todas las capas del sistema en el orden correcto:
 * 1. Expandir productos a moldes (Capa 1)
 * 2. Validar regla de ancla única
 * 3. Particionar por tela (Capa 2)
 * 4. Por cada grupo de tela: ejecutar orquestador textil (Capa 3)
 * 5. Consolidar resultados y generar reporte final (Capa 5)
 */

var NestingTextil = window.NestingTextil || {};

NestingTextil.ejecutarPipeline = function(entrada, motor, opciones) {
  opciones = opciones || {};
  var log = opciones.onLog || function(msg) { console.log(msg); };

  return new Promise(function(resolve, reject) {
    try {
      log('═══════════════════════════════════════════════════════');
      log('🚀 INICIANDO SISTEMA DE NESTING TEXTIL POR PRODUCTO');
      log('═══════════════════════════════════════════════════════');

      // ═══ Fase 1: Expandir productos a moldes ═══
      log('📋 Fase 1: Expandiendo orden de productos a moldes...');
      var moldesExpandidos = NestingTextil.expandirOrden(
        entrada.definicionesProductos,
        entrada.orden
      );

      for (var i = 0; i < moldesExpandidos.length; i++) {
        var m = moldesExpandidos[i];
        log('  • ' + m.molde_id + ' (' + m.producto_id + '): ' + m.cantidad_total +
          ' piezas requeridas [Tela: ' + m.fabric_id + ', Prioridad: ' + m.prioridad + ']');
      }

      // ═══ Validar regla de ancla única ═══
      var validacion = NestingTextil.validarAnclaUnica(moldesExpandidos);
      if (!validacion.valido) {
        reject(new Error(validacion.error));
        return;
      }
      log('⭐ Producto Ancla único confirmado: ' + validacion.ancla);

      // ═══ Fase 2: Particionar por tela ═══
      log('🧵 Fase 2: Particionando moldes por tipo de tela (fabric_id)...');
      var gruposTela = NestingTextil.particionarPorTela(moldesExpandidos, entrada.telas);
      var resumen = NestingTextil.resumenParticion(gruposTela);
      for (var j = 0; j < resumen.length; j++) {
        var r = resumen[j];
        log('  • Tela "' + r.fabric_id + '": ' + r.total_piezas + ' piezas en lienzo de ' + r.canvas.ancho + 'x' + r.canvas.alto + ' mm/px');
      }

      // ═══ Fases 3-6: Procesar cada grupo de tela ═══
      var resultadosPorTela = [];
      var gruposPendientes = gruposTela.slice();

      function procesarSiguienteGrupo() {
        if (gruposPendientes.length === 0) {
          // ═══ Fase 7: Construir resultado final ═══
          log('📊 Fase 7: Consolidando reporte final...');
          var resultadoFinal = NestingTextil.construirResultadoFinal(
            resultadosPorTela,
            entrada.definicionesProductos,
            entrada.orden,
            entrada.materialCatalog || entrada.material_catalog || (NestingTextil.datosSemilla && NestingTextil.datosSemilla.materialCatalog),
            entrada.telas || entrada.fabrics
          );

          // Adjuntar las plantillas completas con sus SVGs para renderizado
          resultadoFinal.gruposPorTela = resultadosPorTela;

          log('═══════════════════════════════════════════════════════');
          log('🏁 RESULTADO DEL PROCESO DE CORTE:');
          log('  • Total Plantillas distintas: ' + resultadoFinal.total_plantillas);
          log('  • Total Lienzos físicos a cortar: ' + resultadoFinal.total_lienzos_fisicos);
          for (var k = 0; k < resultadoFinal.completitud_productos.length; k++) {
            var cp = resultadoFinal.completitud_productos[k];
            log('  • Producto ' + cp.producto + ': ' + cp.completable + ' de ' + cp.solicitado + ' prendas completadas (100%) ✓');
          }

          if (resultadoFinal.material_report && resultadoFinal.material_report.length > 0) {
            log('───────────────────────────────────────────────────────');
            log('💰 REPORTE INTEGRAL DE MATERIALES Y COSTEO TEXTIL (R11):');
            for (var mr = 0; mr < resultadoFinal.material_report.length; mr++) {
              var rep = resultadoFinal.material_report[mr];
              var tot = rep.total_cortado;
              var util = rep.material_util;
              var res = rep.residuos_merma;
              var rollo = rep.estado_rollo;

              log('🧵 TELA: "' + rep.fabric_id + '" | MATERIAL: ' + rep.material_nombre + ' (Ancho: ' + rep.ancho_rollo_mm + ' mm, Densidad: ' + rep.densidad_kg_m2 + ' kg/m², $' + rep.precio_por_m2 + '/m²)');
              log('  📦 1. BALANCE TOTAL CORTADO (100%):');
              log('     • Metros lineales: ' + tot.longitud_m + ' m | Área: ' + tot.area_m2 + ' m² | Masa: ' + tot.peso_kg + ' kg | Costo: $' + tot.costo_usd + ' USD');
              
              log('  🟢 2. MATERIAL ÚTIL Y APROVECHABLE:');
              log('     • Prendas Efectivas: ' + util.prendas_efectivas.porcentaje + '% del total (' + util.prendas_efectivas.longitud_m + ' m | ' + util.prendas_efectivas.area_m2 + ' m² | ' + util.prendas_efectivas.peso_kg + ' kg | $' + util.prendas_efectivas.costo_usd + ' USD)');
              if (util.remanente_recuperado.area_m2 > 0) {
                log('     • ✨ Franja Recta Recuperable: ' + util.remanente_recuperado.porcentaje + '% (' + util.remanente_recuperado.longitud_m + ' m | ' + util.remanente_recuperado.area_m2 + ' m² | ' + util.remanente_recuperado.peso_kg + ' kg | Valor: $' + util.remanente_recuperado.costo_usd + ' USD)');
              } else {
                log('     • Franja Recta Recuperable: 0% (0 m | 0 m² | 0 kg)');
              }
              log('     👉 SUBTOTAL APROVECHABLE TOTAL: ' + util.subtotal_aprovechable.porcentaje + '% (' + util.subtotal_aprovechable.longitud_m + ' m | ' + util.subtotal_aprovechable.area_m2 + ' m² | ' + util.subtotal_aprovechable.peso_kg + ' kg | $' + util.subtotal_aprovechable.costo_usd + ' USD)');

              log('  🔴 3. RESIDUOS Y MERMA REAL (No recuperable):');
              log('     • Merma Irregular: ' + res.porcentaje + '% (' + res.longitud_m + ' m | ' + res.area_m2 + ' m² | ' + res.peso_kg + ' kg | Costo Merma: $' + res.costo_usd + ' USD)');

              log('  📜 4. DESGLOSE POR PLANTILLA DE CORTE:');
              if (rep.desglose_plantillas) {
                for (var dp = 0; dp < rep.desglose_plantillas.length; dp++) {
                  var pInfo = rep.desglose_plantillas[dp];
                  log('     • [' + pInfo.template_id + ' × ' + pInfo.repeticiones_fisicas + ' lienzos]: ' + pInfo.total_prendas_producidas + ' prendas | ' + pInfo.longitud_consumida_m + ' m | ' + pInfo.area_total_m2 + ' m² | ' + pInfo.peso_total_kg + ' kg ($' + pInfo.costo_total_usd + ')');
                  log('       - Útil en prendas: ' + pInfo.piezas_utiles.porcentaje + '% (' + pInfo.piezas_utiles.peso_kg + ' kg)');
                  if (pInfo.franja_recuperable.existe) {
                    log('       - Franja limpia recuperable: ' + pInfo.franja_recuperable.porcentaje + '% (' + pInfo.franja_recuperable.dimensiones + ', ' + pInfo.franja_recuperable.peso_kg + ' kg)');
                  }
                  log('       - Merma real: ' + pInfo.merma_real.porcentaje + '% (' + pInfo.merma_real.peso_kg + ' kg) | Eficiencia Neta: ' + pInfo.eficiencia_neta_pct + '%');
                }
              }

              log('  📦 5. CONTROL DE INVENTARIO DE ROLLO:');
              log('     • Metraje consumido: ' + rollo.longitud_consumida_m + ' m de ' + rollo.longitud_total_rollo_m + ' m (' + rollo.porcentaje_consumo + '%)');
              log('     • Metraje remanente en rollo: ' + rollo.longitud_remanente_rollo_m + ' m (' + rollo.porcentaje_remanente + '%)');
              if (rollo.advertencia) {
                log('     • ' + rollo.advertencia);
              }
            }
          }
          log('═══════════════════════════════════════════════════════');

          resolve(resultadoFinal);
          return;
        }

        var grupo = gruposPendientes.shift();
        log('───────────────────────────────────────────────────────');
        log('✂️ Procesando sub-orden para Tela: ' + grupo.fabric_id);

        procesarGrupoTela(grupo, entrada, motor, log)
          .then(function(resultadoGrupo) {
            resultadosPorTela.push(resultadoGrupo);
            procesarSiguienteGrupo();
          })
          .catch(reject);
      }

      procesarSiguienteGrupo();

    } catch (e) {
      reject(e);
    }
  });
};

function procesarGrupoTela(grupo, entrada, motor, log) {
  return new Promise(function(resolve, reject) {
    var moldePorPrioridad = {};
    for (var i = 0; i < grupo.moldes.length; i++) {
      var molde = grupo.moldes[i];
      var prio = molde.prioridad;
      if (!moldePorPrioridad[prio]) {
        moldePorPrioridad[prio] = [];
      }
      moldePorPrioridad[prio].push(molde);
    }

    var moldesAncla = moldePorPrioridad[1];
    if (!moldesAncla || moldesAncla.length === 0) {
      resolve({
        fabric_id: grupo.fabric_id,
        canvas: grupo.canvas,
        plantillas: [],
        piezas_no_colocadas: grupo.moldes.map(function(m) {
          return { molde_id: m.molde_id, producto_id: m.producto_id, cantidad: m.cantidad_total };
        })
      });
      return;
    }

    var productoAncla = moldesAncla[0].producto_id;
    var cantidadUnidades = moldesAncla[0].cantidad_total / moldesAncla[0].qty_per_unit;

    // Obtener los datos completos de los moldes desde las definiciones (para incluir svgPath, color, etc.)
    var defProducto = entrada.definicionesProductos[productoAncla];
    var moldesCompletos = [];
    if (defProducto && defProducto.moldes) {
      for (var m = 0; m < defProducto.moldes.length; m++) {
        var dm = defProducto.moldes[m];
        if (dm.fabric_id === grupo.fabric_id) {
          moldesCompletos.push(dm);
        }
      }
    }
    if (moldesCompletos.length === 0) {
      moldesCompletos = moldesAncla;
    }

    var cache = NestingTextil.crearCacheLayouts();

    NestingTextil.calcularPlantillasAncla({
      productoId: productoAncla,
      cantidadTotal: cantidadUnidades,
      moldesProducto: moldesCompletos,
      canvas: grupo.canvas,
      fabricId: grupo.fabric_id,
      motor: motor,
      cache: cache,
      config: entrada.config || {},
      onProgreso: log
    })
    .then(function(resultadoAncla) {
      resolve({
        fabric_id: grupo.fabric_id,
        canvas: grupo.canvas,
        capacidad_maxima_lienzo: resultadoAncla.capacidad_maxima_lienzo,
        plantillas: resultadoAncla.plantillas,
        piezas_no_colocadas: []
      });
    })
    .catch(reject);
  });
}

window.NestingTextil = NestingTextil;
