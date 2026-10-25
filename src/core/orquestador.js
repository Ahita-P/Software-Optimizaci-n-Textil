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
  var runCache = motor.cache || opciones.cache || NestingTextil.crearCacheLayouts();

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
      if(!Object.prototype.hasOwnProperty.call(entrada,'productoRelleno')) {
        var legacyRescue=Object.keys(entrada.definicionesProductos).find(function(key){return key!==validacion.ancla && Number(entrada.definicionesProductos[key].prioridad)===2;});
        entrada=Object.assign({},entrada,{productoRelleno:legacyRescue?{producto:legacyRescue}:null});
      }
      if(entrada.productoRelleno?.producto===validacion.ancla)throw new Error('La prenda de rescate debe ser distinta de la principal.');
      var anchorRequest = entrada.orden.find(function(item) { return String(item.producto) === String(validacion.ancla); });
      if (!anchorRequest || !Number.isSafeInteger(anchorRequest.cantidad) || anchorRequest.cantidad < 1) throw new Error('Falta una cantidad válida para el pedido principal.');

      // ═══ Fase 2: Particionar por tela ═══
      log('🧵 Fase 2: Particionando moldes por tipo de tela (fabric_id)...');
      var gruposTela = NestingTextil.particionarPorTela(moldesExpandidos, entrada.telas);
      var resumen = NestingTextil.resumenParticion(gruposTela);
      for (var j = 0; j < resumen.length; j++) {
        var r = resumen[j];
        log('  • Tela "' + r.fabric_id + '": ' + r.total_piezas + ' piezas en lienzo de ' + r.canvas.ancho + 'x' + r.canvas.alto + ' mm');
      }

      // ═══ Fases 3-6: Procesar cada grupo de tela ═══
      var resultadosPorTela = [];
      var gruposPendientes = gruposTela.slice();
      var sincronizacionMcmInfo = null;
      var infosCapacidadPorTela = {};

      function procesarSiguienteGrupo() {
        if (gruposPendientes.length === 0) {
          try {
          var rescueDefinition=entrada.productoRelleno && entrada.definicionesProductos[entrada.productoRelleno.producto];
          var rescueQuota=NestingTextil.conciliarRescate(resultadosPorTela,rescueDefinition,entrada.config||{},log);
          resultadosPorTela.forEach(function(g){NestingTextil.actualizarSalidaGrupo(g,entrada.config||{});});
          var producedTarget=resultadosPorTela[0].plantillas.reduce(function(n,t){return n+t.unidades_por_plantilla*t.repeticiones;},0);
          if(!entrada.config?.redondeo_lienzo && producedTarget!==anchorRequest.cantidad)throw new Error('Un pedido sin redondeo debe ser exacto.');
          NestingTextil.verificarConteos(resultadosPorTela,entrada.definicionesProductos[validacion.ancla],producedTarget,false);
          if(rescueDefinition)NestingTextil.verificarConteos(resultadosPorTela,rescueDefinition,rescueQuota.completas,true);
          // ═══ Fase 7: Construir resultado final ═══
          log('📊 Fase 7: Consolidando reporte final...');
          var resultadoFinal = NestingTextil.construirResultadoFinal(
            resultadosPorTela,
            entrada.definicionesProductos,
            entrada.orden,
            entrada.materialCatalog || entrada.material_catalog,
            entrada.telas || entrada.fabrics
          );

          if (resultadoFinal.completitud_productos.some(function(p) { return p.completable < p.solicitado; })) throw new Error('El resultado no contiene todos los moldes necesarios para completar el pedido.');
          // Adjuntar las plantillas completas con sus SVGs para renderizado
          resultadoFinal.gruposPorTela = resultadosPorTela;
          resultadoFinal.cuota_rescate=rescueQuota||null;
          if (motor.estadisticas) resultadoFinal.rendimiento_motor = motor.estadisticas();
          if (entrada.productoRelleno && entrada.productoRelleno.producto) {
            var rescueSheets = resultadoFinal.sheets.map(function(s) {
              return Object.assign({}, s, { resultado:s.resultado_relleno && s.resultado_relleno.resultado_combinado });
            });
            resultadoFinal.completitud_rescate = NestingTextil.calcularCompletitud(
              entrada.definicionesProductos, [{producto:entrada.productoRelleno.producto,cantidad:0}], rescueSheets, []
            );
          }

          // Adjuntar metadatos de sincronización MCM si aplica
          if (sincronizacionMcmInfo) {
            resultadoFinal.sincronizacion_mcm = sincronizacionMcmInfo;
          }

          log('═══════════════════════════════════════════════════════');
          log('🏁 RESULTADO DEL PROCESO DE CORTE:');
          log('  • Total Plantillas distintas: ' + resultadoFinal.total_plantillas);
          log('  • Total Lienzos físicos a cortar: ' + resultadoFinal.total_lienzos_fisicos);
          for (var k = 0; k < resultadoFinal.completitud_productos.length; k++) {
            var cp = resultadoFinal.completitud_productos[k];
            log('  • Producto ' + cp.producto + ': ' + cp.completable + ' de ' + cp.solicitado + ' prendas completadas ✓');
          }

          if (sincronizacionMcmInfo) {
            log('───────────────────────────────────────────────────────');
            log('🔄 SINCRONIZACIÓN MCM MULTI-LIENZO:');
            log('  • Solicitadas: ' + sincronizacionMcmInfo.unidades_solicitadas + ' prendas → Producidas: ' + sincronizacionMcmInfo.unidades_sincronizadas + ' prendas completas (+' + sincronizacionMcmInfo.demasia_unidades + ' demasía útil)');
            log('  • MCM de capacidades: ' + sincronizacionMcmInfo.mcm + ' sets');
            for (var fId in sincronizacionMcmInfo.capas_por_tela) {
              log('  • Tela "' + fId + '": ' + sincronizacionMcmInfo.capas_por_tela[fId] + ' capas completas, sin plantilla residual');
            }
            log('  • CERO piezas huérfanas: todas las piezas cortadas forman productos completos.');
          }

          if (resultadoFinal.material_report && resultadoFinal.material_report.length > 0) {
            log('───────────────────────────────────────────────────────');
            log('💰 REPORTE INTEGRAL DE MATERIALES Y COSTEO TEXTIL (R11):');
            for (var mr = 0; mr < resultadoFinal.material_report.length; mr++) {
              var rep = resultadoFinal.material_report[mr];
              var tot = rep.total_cortado;
              var util = rep.material_util;
              var res = rep.residuos_merma;
              var dev = rep.devuelto_al_rollo;
              var rollo = rep.estado_rollo;

              log('🧵 TELA: "' + rep.fabric_id + '" | MATERIAL: ' + rep.material_nombre + ' (Ancho: ' + rep.ancho_rollo_mm + ' mm, Densidad: ' + rep.densidad_kg_m2 + ' kg/m², $' + rep.precio_por_m2 + '/m²)');
              log('  📦 1. BALANCE TOTAL CORTADO NETO (100%):');
              log('     • Metros lineales: ' + tot.longitud_m + ' m | Área: ' + tot.area_m2 + ' m² | Masa: ' + tot.peso_kg + ' kg | Costo: $' + tot.costo_usd + ' USD');
              
              log('  🟢 2. MATERIAL ÚTIL (Prendas Efectivas):');
              log('     • Prendas Efectivas: ' + util.prendas_efectivas.porcentaje + '% del total (' + util.prendas_efectivas.longitud_m + ' m | ' + util.prendas_efectivas.area_m2 + ' m² | ' + util.prendas_efectivas.peso_kg + ' kg | $' + util.prendas_efectivas.costo_usd + ' USD)');

              log('  🔴 3. RESIDUOS Y MERMA REAL (No recuperable):');
              log('     • Merma Irregular: ' + res.porcentaje + '% (' + res.longitud_m + ' m | ' + res.area_m2 + ' m² | ' + res.peso_kg + ' kg | Costo Merma: $' + res.costo_usd + ' USD)');

              if (dev && dev.area_m2 > 0) {
                log('  ♻️ 4. FRANJA DEVUELTA AL ROLLO:');
                log('     • Área devuelta: ' + dev.area_m2 + ' m² (' + dev.longitud_m + ' m) | Masa: ' + dev.peso_kg + ' kg | Valor NO cobrado: $' + dev.valor_no_cobrado_usd + ' USD');
              }

              log('  📜 5. DESGLOSE POR PLANTILLA DE CORTE:');
              if (rep.desglose_plantillas) {
                for (var dp = 0; dp < rep.desglose_plantillas.length; dp++) {
                  var pInfo = rep.desglose_plantillas[dp];
                  log('     • [' + pInfo.template_id + ' × ' + pInfo.repeticiones_fisicas + ' capas]: ' + pInfo.total_prendas_producidas + ' prendas | ' + pInfo.longitud_consumida_m + ' m | ' + pInfo.area_total_m2 + ' m² | ' + pInfo.peso_total_kg + ' kg ($' + pInfo.costo_total_usd + ')');
                  log('       - Útil en prendas: ' + pInfo.piezas_utiles.porcentaje + '% (' + pInfo.piezas_utiles.peso_kg + ' kg)');
                  if (pInfo.evaluacion_franja) {
                    var ef = pInfo.evaluacion_franja;
                    if (ef.corte_30) {
                      log('       - ✂️ Franja ' + ef.franja_pct + '% devuelta al rollo (' + ef.area_devuelta_m2 + ' m², ' + ef.area_devuelta_kg + ' kg)');
                    } else if (ef.espacio_relleno_incluye_franja) {
                      log('       - 🟡 Franja sobrante ' + ef.franja_pct + '%: Espacio para relleno (' + ef.espacio_relleno_franja_m2 + ' m²)');
                    }
                  }
                  log('       - Merma real: ' + pInfo.merma_real.porcentaje + '% (' + pInfo.merma_real.peso_kg + ' kg) | Eficiencia Neta: ' + pInfo.eficiencia_neta_pct + '%');
                }
              }

              log('  📦 6. CONTROL DE INVENTARIO DE ROLLO:');
              log('     • Metraje consumido: ' + rollo.longitud_consumida_m + ' m de ' + rollo.longitud_total_rollo_m + ' m (' + rollo.porcentaje_consumo + '%)');
              log('     • Metraje remanente en rollo: ' + rollo.longitud_remanente_rollo_m + ' m (' + rollo.porcentaje_remanente + '%)');
              if (rollo.advertencia) {
                log('     • ' + rollo.advertencia);
              }
            }
          }
          log('═══════════════════════════════════════════════════════');

          resolve(resultadoFinal);
          } catch(finalError){reject(finalError);}
          return;
        }

        var grupo = gruposPendientes.shift();
        log('───────────────────────────────────────────────────────');
        log('✂️ Procesando sub-orden para Tela: ' + grupo.fabric_id);

        var opcionesGrupo = {
          cache: runCache,
          unidadesSincronizadas: sincronizacionMcmInfo ? sincronizacionMcmInfo.unidades_sincronizadas : null,
          infoCapacidadPrevia: infosCapacidadPorTela[grupo.fabric_id] || null
        };

        procesarGrupoTela(grupo, entrada, motor, log, opcionesGrupo)
          .then(function(resultadoGrupo) {
            resultadosPorTela.push(resultadoGrupo);
            procesarSiguienteGrupo();
          })
          .catch(reject);
      }

      // ═══ FASE PREVIA: Descubrir Capacidades y Sincronizar MCM si hay Multi-Lienzo con Redondeo ═══
      if (entrada.config && entrada.config.redondeo_lienzo && gruposTela.length > 1) {
        log('───────────────────────────────────────────────────────');
        log('🔄 Multi-Lienzo detectado (' + gruposTela.length + ' telas) con Modo Redondeo activo.');
        log('🔍 Fase A: Buscando capacidades máximas independientes por tela para sincronización MCM...');

        NestingTextil.sincronizarCapacidades({grupos:gruposTela,entrada:entrada,pedido:anchorRequest,motor:motor,cache:runCache,log:log})
          .then(function(selected) {
            infosCapacidadPorTela=selected.infoByFabric;sincronizacionMcmInfo=selected.meta;
            procesarSiguienteGrupo();
          }).catch(reject);
      } else {
        procesarSiguienteGrupo();
      }

    } catch (e) {
      reject(e);
    }
  });
};

function procesarGrupoTela(grupo, entrada, motor, log, opcionesGrupo) {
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

    var cache = opcionesGrupo && opcionesGrupo.cache;
    var cantidadSincronizada = opcionesGrupo && opcionesGrupo.unidadesSincronizadas;
    var infoCapacidadPrevia = opcionesGrupo && opcionesGrupo.infoCapacidadPrevia;

    // ═══ 1RA ETAPA: Resolver el ancla ═══
    NestingTextil.calcularPlantillasAncla({
      productoId: productoAncla,
      cantidadTotal: cantidadUnidades,
      unidadesSincronizadas: cantidadSincronizada || undefined,
      infoCapacidadPrevia: infoCapacidadPrevia || undefined,
      moldesProducto: moldesCompletos,
      canvas: grupo.canvas,
      medidasFisicas: entrada.telas[grupo.fabric_id],
      fabricId: grupo.fabric_id,
      motor: motor,
      cache: cache,
      config: entrada.config || {},
      onProgreso: log
    })
    .then(function(resultadoAncla) {

      // Evaluate the full-width horizontal strip before searching inside the retained fabric.
      var anchoRolloMm = grupo.canvas.ancho;
      for (var p = 0; p < resultadoAncla.plantillas.length; p++) {
        var pl = resultadoAncla.plantillas[p];
        // Construir un objeto sheet compatible para evaluarFranja30Porciento
        var sheetParaEval = {
          canvas: grupo.canvas,
          repeticiones:pl.repeticiones,
          resultado: pl.resultado
        };
        var evalFranja = NestingTextil.evaluarFranja30Porciento(sheetParaEval, anchoRolloMm, entrada.config);
        pl.evaluacion_franja = evalFranja;
        pl.evaluacion_franja_principal = evalFranja;

        if (evalFranja.corte_30) {
          log('  ✂️ [' + pl.template_id + ']: Franja sobrante = ' + evalFranja.franja_pct + '% (umbral ' + evalFranja.umbral_devolucion_pct + '%) → Corte recto en ' + evalFranja.punto_corte_mm + ' mm. Tela devuelta al rollo sin costo.');
        } else if(pl.repeticiones>1&&entrada.config?.franja_solo_una_capa===true) {
          log('  • ['+pl.template_id+']: '+pl.repeticiones+' capas: largo completo, sin devolución al rollo.');
        } else if (evalFranja.franja_sobrante_mm > 0) {
          log('  🟡 [' + pl.template_id + ']: Franja sobrante = ' + evalFranja.franja_pct + '% → Disponible para relleno.');
        }
      }

      // ═══ 2DA ETAPA: Búsqueda Automática de Relleno (Prioridad 2) ═══
      var prodRellenoId = null;
      var defRelleno = null;

      if (entrada.productoRelleno && entrada.productoRelleno.producto) {
        prodRellenoId = entrada.productoRelleno.producto;
        defRelleno = entrada.definicionesProductos[prodRellenoId];
      } else if (!Object.prototype.hasOwnProperty.call(entrada, 'productoRelleno')) {
        // Legacy callers without an explicit rescue selection de Prioridad 2 en las definiciones
        for (var pKey in entrada.definicionesProductos) {
          if (entrada.definicionesProductos.hasOwnProperty(pKey) && pKey !== productoAncla) {
            var cand = entrada.definicionesProductos[pKey];
            if (cand.prioridad === 2 || cand.prioridad === '2') {
              prodRellenoId = pKey;
              defRelleno = cand;
              break;
            }
          }
        }
      }

      if (defRelleno && prodRellenoId) {
        var moldesRellenoCompletos = [];
        if (defRelleno.moldes) {
          for (var mr = 0; mr < defRelleno.moldes.length; mr++) {
            var dmr = defRelleno.moldes[mr];
            if (NestingTextil.destinosMolde(dmr).includes(grupo.fabric_id)) {
              var effective=dmr.rotaciones_por_lienzo?.[grupo.fabric_id]||dmr.rotaciones_permitidas;
              moldesRellenoCompletos.push(Object.assign({},dmr,{rotaciones_permitidas:effective}));
            }
          }
        }

        var blocked=moldesRellenoCompletos.some(function(m){return !m.rotaciones_permitidas.length;});
        if(blocked){log('Rescate omitido en '+grupo.fabric_id+': los giros de sus moldes no respetan el hilo de este lienzo.');finalizarGrupo(resultadoAncla,null);return;}
        NestingTextil.ejecutarEtapaRelleno({
          plantillas: resultadoAncla.plantillas,
          productoAnclaId: productoAncla,
          moldesAncla: moldesCompletos,
          productoRellenoId: prodRellenoId,
          moldesRelleno: moldesRellenoCompletos,
          canvas: grupo.canvas,
          motor: motor,
          config: entrada.config || {},
          onLog: log
        })
        .then(function(resultadoRelleno) {
          finalizarGrupo(resultadoAncla, resultadoRelleno);
        })
        .catch(function(err) {
          if (err.name === 'AbortError') { reject(err); return; }
          log('  ⚠️ Error en 2da etapa de relleno: ' + err.message);
          resultadoAncla.plantillas.forEach(function(pl) { pl.advertencia = 'Rescate incompleto: ' + err.message; });
          finalizarGrupo(resultadoAncla, null);
        });
      } else {
        log('  ℹ️ No se definió producto de relleno de Prioridad 2 para esta tela.');
        finalizarGrupo(resultadoAncla, null);
      }

      function finalizarGrupo(resAncla, resRelleno) {
        try {
        resolve({
          fabric_id: grupo.fabric_id,
          canvas: grupo.canvas,
          capacidad_maxima_lienzo: resAncla.capacidad_maxima_lienzo,
          plantillas: resAncla.plantillas,
          resultado_relleno: resRelleno,
          piezas_no_colocadas: [],
          // Metadatos de Modo Redondeo de Lienzo y Sincronización MCM (si aplica)
          modo_redondeo: resAncla.modo_redondeo || false,
          sincronizacion_mcm: resAncla.sincronizacion_mcm || false,
          unidades_solicitadas: resAncla.unidades_solicitadas,
          unidades_sincronizadas: resAncla.unidades_sincronizadas || null,
          total_unidades_producidas: resAncla.total_unidades_producidas,
          demasia_unidades: resAncla.demasia_unidades || 0
        });
        } catch (validationError) { reject(validationError); }
      }
    })
    .catch(reject);
  });
}

window.NestingTextil = NestingTextil;
