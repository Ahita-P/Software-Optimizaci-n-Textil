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
        log('  • Tela "' + r.fabric_id + '": ' + r.total_piezas + ' piezas en lienzo de ' + r.canvas.ancho + 'x' + r.canvas.alto + ' mm');
      }

      // ═══ Fases 3-6: Procesar cada grupo de tela ═══
      var resultadosPorTela = [];
      var gruposPendientes = gruposTela.slice();
      var sincronizacionMcmInfo = null;
      var infosCapacidadPorTela = {};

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

          if (resultadoFinal.completitud_productos.some(function(p) { return p.completable < p.solicitado; })) throw new Error('El resultado no contiene todos los moldes necesarios para completar el pedido.');
          // Adjuntar las plantillas completas con sus SVGs para renderizado
          resultadoFinal.gruposPorTela = resultadosPorTela;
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
                log('  ♻️ 4. MATERIAL DEVUELTO AL ROLLO (Regla del 30%):');
                log('     • Área devuelta: ' + dev.area_m2 + ' m² (' + dev.longitud_m + ' m) | Masa: ' + dev.peso_kg + ' kg | Valor NO cobrado: $' + dev.valor_no_cobrado_usd + ' USD');
              }

              log('  📜 5. DESGLOSE POR PLANTILLA DE CORTE:');
              if (rep.desglose_plantillas) {
                for (var dp = 0; dp < rep.desglose_plantillas.length; dp++) {
                  var pInfo = rep.desglose_plantillas[dp];
                  log('     • [' + pInfo.template_id + ' × ' + pInfo.repeticiones_fisicas + ' lienzos]: ' + pInfo.total_prendas_producidas + ' prendas | ' + pInfo.longitud_consumida_m + ' m | ' + pInfo.area_total_m2 + ' m² | ' + pInfo.peso_total_kg + ' kg ($' + pInfo.costo_total_usd + ')');
                  log('       - Útil en prendas: ' + pInfo.piezas_utiles.porcentaje + '% (' + pInfo.piezas_utiles.peso_kg + ' kg)');
                  if (pInfo.evaluacion_franja) {
                    var ef = pInfo.evaluacion_franja;
                    if (ef.corte_30) {
                      log('       - ✂️ Corte al 30%: Franja ' + ef.franja_pct + '% devuelta al rollo (' + ef.area_devuelta_m2 + ' m², ' + ef.area_devuelta_kg + ' kg)');
                    } else if (ef.espacio_relleno_incluye_franja) {
                      log('       - 🟡 Franja sobrante ' + ef.franja_pct + '% (<30%): Espacio para relleno (' + ef.espacio_relleno_franja_m2 + ' m²)');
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
          return;
        }

        var grupo = gruposPendientes.shift();
        log('───────────────────────────────────────────────────────');
        log('✂️ Procesando sub-orden para Tela: ' + grupo.fabric_id);

        var opcionesGrupo = {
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

        var idxDesc = 0;
        var capacidades = [];
        var gruposInfo = [];

        function descubrirSiguienteCapacidad() {
          if (idxDesc >= gruposTela.length) {
            // Calcular MCM
            var mcmVal = NestingTextil.calcularMCMArray(capacidades);
            var qSolicitado = (entrada.orden && entrada.orden[0] && entrada.orden[0].cantidad) || 100;
            var qSincronizado = Math.ceil(qSolicitado / mcmVal) * mcmVal;
            if (!Number.isSafeInteger(qSincronizado)) throw new Error('La sincronización de cantidades excede el rango permitido.');
            var demasia = qSincronizado - qSolicitado;

            var capasPorTela = {};
            for (var ci = 0; ci < gruposInfo.length; ci++) {
              var gInf = gruposInfo[ci];
              capasPorTela[gInf.fabric_id] = Math.round(qSincronizado / gInf.capacidad);
            }

            sincronizacionMcmInfo = {
              activo: true,
              mcm: mcmVal,
              unidades_solicitadas: qSolicitado,
              unidades_sincronizadas: qSincronizado,
              demasia_unidades: demasia,
              c1: capacidades[0] || null,
              c2: capacidades[1] || null,
              capacidades: capacidades,
              capas_por_tela: capasPorTela,
              capas_tela_1: capasPorTela[gruposTela[0].fabric_id] || 0,
              capas_tela_2: (gruposTela[1] && capasPorTela[gruposTela[1].fabric_id]) || 0
            };

            log('📐 Sincronización MCM Calculada:');
            log('  • Capacidades por lienzo: ' + gruposInfo.map(function(gi) { return gi.fabric_id + ' = ' + gi.capacidad + ' sets'; }).join(' | ') + ' → MCM = ' + mcmVal);
            log('  • Producción Sincronizada: ' + qSolicitado + ' solicitadas → ' + qSincronizado + ' prendas completas (+' + demasia + ' demasía útil)');
            for (var fKey in capasPorTela) {
              log('  • Tela "' + fKey + '": ' + capasPorTela[fKey] + ' capas tendidas (100% llenas, sin residual).');
            }
            log('  • Garantía: CERO piezas huérfanas / desparejadas entre telas.');
            log('───────────────────────────────────────────────────────');

            procesarSiguienteGrupo();
            return;
          }

          var gActual = gruposTela[idxDesc];
          idxDesc++;

          // Extraer ancla del grupo
          var moldesAnclaG = [];
          for (var mi = 0; mi < gActual.moldes.length; mi++) {
            if (gActual.moldes[mi].prioridad === 1) {
              moldesAnclaG.push(gActual.moldes[mi]);
            }
          }
          if (moldesAnclaG.length === 0) {
            descubrirSiguienteCapacidad();
            return;
          }

          var prodAncla = moldesAnclaG[0].producto_id;
          var defProd = entrada.definicionesProductos[prodAncla];
          var moldesCompG = [];
          if (defProd && defProd.moldes) {
            for (var dmIdx = 0; dmIdx < defProd.moldes.length; dmIdx++) {
              var dm = defProd.moldes[dmIdx];
              if (dm.fabric_id === gActual.fabric_id) {
                moldesCompG.push(dm);
              }
            }
          }
          if (moldesCompG.length === 0) moldesCompG = moldesAnclaG;

          log('  🔎 Buscando capacidad máxima para Tela "' + gActual.fabric_id + '"...');
          var cache = NestingTextil.crearCacheLayouts ? NestingTextil.crearCacheLayouts() : null;

          NestingTextil.buscarCapacidadMaxima({
            moldesProducto: moldesCompG,
            canvas: gActual.canvas,
            productoId: prodAncla,
            fabricId: gActual.fabric_id,
            motor: motor,
            cache: cache,
            limitePedido: (entrada.orden && entrada.orden[0] && entrada.orden[0].cantidad) || 100,
            config: entrada.config || {},
            onProgreso: log
          })
          .then(function(infoCap) {
            var cVal = (typeof infoCap === 'object' && infoCap.capacidad !== undefined) ? infoCap.capacidad : infoCap;
            if (!Number.isSafeInteger(cVal) || cVal < 1) throw new Error('No cabe un conjunto completo en la tela ' + gActual.fabric_id + '. Revisa sus dimensiones y giros.');
            infosCapacidadPorTela[gActual.fabric_id] = infoCap;
            capacidades.push(cVal);
            gruposInfo.push({ fabric_id: gActual.fabric_id, capacidad: cVal });
            log('  ✓ Tela "' + gActual.fabric_id + '": Capacidad C = ' + cVal + ' sets por lienzo.');
            descubrirSiguienteCapacidad();
          })
          .catch(reject);
        }

        descubrirSiguienteCapacidad();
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

    var cache = NestingTextil.crearCacheLayouts ? NestingTextil.crearCacheLayouts() : null;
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
      fabricId: grupo.fabric_id,
      motor: motor,
      cache: cache,
      config: entrada.config || {},
      onProgreso: log
    })
    .then(function(resultadoAncla) {

      // ═══ EVALUACIÓN REGLA DEL 30% POR PLANTILLA ═══
      var anchoRolloMm = grupo.canvas.ancho || 1500;
      for (var p = 0; p < resultadoAncla.plantillas.length; p++) {
        var pl = resultadoAncla.plantillas[p];
        // Construir un objeto sheet compatible para evaluarFranja30Porciento
        var sheetParaEval = {
          canvas: grupo.canvas,
          resultado: pl.resultado
        };
        var evalFranja = NestingTextil.evaluarFranja30Porciento(sheetParaEval, anchoRolloMm);
        pl.evaluacion_franja = evalFranja;

        if (evalFranja.corte_30) {
          log('  ✂️ [' + pl.template_id + ']: Franja sobrante = ' + evalFranja.franja_pct + '% (≥30%) → Corte recto en ' + evalFranja.punto_corte_mm + ' mm. Tela devuelta al rollo sin costo.');
        } else if (evalFranja.franja_sobrante_mm > 10) {
          log('  🟡 [' + pl.template_id + ']: Franja sobrante = ' + evalFranja.franja_pct + '% (<30%) → Disponible para relleno.');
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
            if ((dmr.fabric_id || 'principal') === grupo.fabric_id) {
              moldesRellenoCompletos.push(dmr);
            }
          }
        }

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
        // Generar los 3 SVGs nativos para cada plantilla
        for (var k = 0; k < resAncla.plantillas.length; k++) {
          var pItem = resAncla.plantillas[k];
          pItem.canvas = grupo.canvas;
          if (NestingTextil.validarPlano) {
            NestingTextil.validarPlano(pItem.resultado,grupo.canvas);
            var combined=pItem.resultado_relleno && pItem.resultado_relleno.resultado_combinado;
            if (combined) NestingTextil.validarPlano(combined,grupo.canvas);
          }
          if (NestingTextil.construirSvgEscenario) {
            pItem.escenario_1_svg = NestingTextil.construirSvgEscenario(pItem, 1, null);
            pItem.escenario_2_svg = NestingTextil.construirSvgEscenario(pItem, 2, null);
            pItem.escenario_3_svg = NestingTextil.construirSvgEscenario(pItem, 3, pItem.resultado_relleno || resRelleno);
          }
        }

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
