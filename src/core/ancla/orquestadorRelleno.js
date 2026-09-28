/**
 * src/core/ancla/orquestadorRelleno.js — Fase 3: 2da Etapa de Relleno en Huecos Libres
 * 
 * Búsqueda de capacidad máxima de producto de Prioridad 2 (ej. Gorros) en los espacios
 * residuales dejados por el producto ancla (ej. Polos), con soporte de Super-Moldes R15
 * y respeto estricto del límite vertical de corte del 30%.
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  /**
   * 2DA ETAPA: Búsqueda Automática de Capacidad de Relleno en Huecos Libres.
   * 
   * @param {Object} params
   * @param {Array} params.plantillas - Plantillas ancla ya generadas
   * @param {string} params.productoAnclaId - ID del producto ancla (Prioridad 1)
   * @param {Array} params.moldesAncla - Moldes del producto ancla
   * @param {string} params.productoRellenoId - ID del producto de relleno (Prioridad 2)
   * @param {Array} params.moldesRelleno - Moldes del producto de relleno
   * @param {Object} params.canvas - Dimensiones del lienzo
   * @param {Object} params.motor - Motor de nesting
   * @param {Object} params.config - Configuración del motor (incluye criterio de parada)
   * @param {Function} params.onLog - Función de logging
   * @returns {Promise<Object>} Resultado del relleno con layouts combinados por plantilla
   */
  function ejecutarEtapaRelleno(params) {
    var plantillas = params.plantillas || [];
    var productoAnclaId = params.productoAnclaId;
    var moldesAncla = params.moldesAncla || [];
    var productoRellenoId = params.productoRellenoId;
    var moldesRelleno = params.moldesRelleno || [];
    var canvas = params.canvas;
    var motor = params.motor;
    var config = params.config || {};
    var onLog = params.onLog || function() {};

    if (!productoRellenoId || moldesRelleno.length === 0 || plantillas.length === 0) {
      return Promise.resolve({
        producto_relleno_id: null,
        total_unidades_colocadas: 0,
        detalle_por_plantilla: [],
        mensaje: 'No se definió producto de relleno de Prioridad 2.'
      });
    }

    onLog('───────────────────────────────────────────────────────');
    onLog('🔲 2DA ETAPA: Búsqueda Automática de Capacidad de Relleno para "' + productoRellenoId + '"');

    var iteracionesMotor = config.iteracionesMaxRelleno || config.iteracionesMax || 3;
    var maxPruebasCapacidad = config.maxSearchIterationsRelleno || 15;

    // R15: Configuración de Super-Moldes para la 2da etapa
    var r15Activo = config.r15_activo !== undefined ? !!config.r15_activo : false;
    var r15RellenoActivo = config.r15_relleno_activo !== undefined ? !!config.r15_relleno_activo : false;
    var configR15 = {
      min_edge_length_mm: config.r15_min_edge_length_mm || 50,
      tolerance_angle_deg: config.r15_tolerance_angle_deg || 1.0,
      activar_cascada: config.r15_activar_cascada !== undefined ? config.r15_activar_cascada : true
    };

    function crearPiezasAncla(numSets) {
      var piezas = [];
      for (var i = 0; i < moldesAncla.length; i++) {
        var m = moldesAncla[i];
        piezas.push({
          molde_id: m.molde_id || m.id,
          nombre: m.nombre || m.id,
          cantidad_total: numSets * (m.qty_per_unit || 1),
          qty_per_unit: m.qty_per_unit || 1,
          svgPath: m.svgPath || null,
          poligono: m.poligono || null,
          color: m.color || '#3498db',
          rotaciones_permitidas: m.rotaciones_permitidas || [0, 180],
          permitir_espejo: !!m.permitir_espejo
        });
      }
      return piezas;
    }

    function crearPiezasRelleno(numSets) {
      var piezas = [];
      for (var i = 0; i < moldesRelleno.length; i++) {
        var m = moldesRelleno[i];
        var rots = m.rotaciones_permitidas ? m.rotaciones_permitidas : (config && config.rotacionesRelleno === 2)
          ? (m.rotaciones_permitidas || [0, 180])
          : (NestingTextil.calcularArrayRotaciones ? NestingTextil.calcularArrayRotaciones(config && config.rotacionesRelleno, [0, 90, 180, 270]) : [0, 90, 180, 270]);
        piezas.push({
          molde_id: m.molde_id || m.id,
          nombre: m.nombre || m.id,
          cantidad_total: numSets * (m.qty_per_unit || 1),
          qty_per_unit: m.qty_per_unit || 1,
          svgPath: m.svgPath || null,
          poligono: m.poligono || null,
          color: m.color || '#e67e22',
          rotaciones_permitidas: rots,
          permitir_espejo: (m.permitir_espejo !== undefined) ? m.permitir_espejo : true
        });
      }
      return piezas;
    }

    return new Promise(function(resolve, reject) {
      var pIdx = 0;
      var totalGlobalRelleno = 0;
      var detallePorPlantilla = [];

      function procesarSiguientePlantilla() {
        if (pIdx >= plantillas.length) {
          onLog('  🏁 Búsqueda de relleno completada: ' + totalGlobalRelleno + ' unidades totales de "' + productoRellenoId + '" colocadas.');
          resolve({
            producto_relleno_id: productoRellenoId,
            total_unidades_colocadas: totalGlobalRelleno,
            detalle_por_plantilla: detallePorPlantilla
          });
          return;
        }

        var pl = plantillas[pIdx];
        pIdx++;

        var setsAncla = pl.unidades_por_plantilla || 1;
        var reps = pl.repeticiones || 1;
        var evalFranja = pl.evaluacion_franja || {};

        var canvasEfectivo = {
          ancho: canvas.ancho,
          alto: canvas.alto
        };

        if (evalFranja.corte_30 && evalFranja.punto_corte_mm > 0) {
          canvasEfectivo[evalFranja.eje_corte === 'y' ? 'alto' : 'ancho'] = evalFranja.punto_corte_mm;
          onLog('  • [' + pl.template_id + ']: Espacio de relleno delimitado hasta Y = ' + evalFranja.punto_corte_mm + ' mm (corte transversal 30%).');
        } else {
          onLog('  • [' + pl.template_id + ']: Espacio completo disponible para relleno (' + setsAncla + ' ' + productoAnclaId + 's de ancla).');
        }

        var piezasSueltasAncla = crearPiezasAncla(setsAncla);
        var piezasBaseAncla = piezasSueltasAncla;
        var superMoldesMapAncla = {};

        if (r15Activo && NestingTextil.crearSuperMoldes) {
          var configAncla = Object.assign({}, configR15, { prefijo_id: 'SM_' + productoAnclaId + '_' });
          var resR15Ancla = NestingTextil.crearSuperMoldes(piezasSueltasAncla, canvas, configAncla);
          piezasBaseAncla = resR15Ancla.piezasParaMotor;
          superMoldesMapAncla = resR15Ancla.superMoldesMap || {};
          if (resR15Ancla.metricas && resR15Ancla.metricas.super_moldes_creados > 0) {
            onLog('  🔗 [' + pl.template_id + ']: Ancla pre-acoplada en ' + resR15Ancla.metricas.super_moldes_creados + ' Super-Molde(s) (' + resR15Ancla.metricas.moldes_juntados + ' moldes) para el nesteo conjunto.');
          }
        }

        var mejorK = 0;
        var mejorLayoutCombinado = null;
        var buscarMaximo = config.buscarMaximoRelleno !== false;
        var targetFijo = config.cantidadFijaRelleno ? Math.max(1, parseInt(config.cantidadFijaRelleno)) : 5;

        function probarK(kCandidato) {
          if (buscarMaximo && kCandidato > maxPruebasCapacidad) {
            onLog('    ⏹ Límite de búsqueda alcanzado (' + maxPruebasCapacidad + ' sets probados). Capacidad final: ' + mejorK + ' sets.');
            finalizarPlantilla(mejorK, mejorLayoutCombinado);
            return;
          }
          if (!buscarMaximo && kCandidato <= 0) {
            onLog('    ⏹ No cabe ningún set de relleno en el espacio disponible.');
            finalizarPlantilla(0, null);
            return;
          }

          var piezasRellenoSueltas = crearPiezasRelleno(kCandidato);
          var piezasRellenoParaMotor = piezasRellenoSueltas;
          var superMoldesMapRelleno = {};

          if (r15Activo && r15RellenoActivo && NestingTextil.crearSuperMoldes) {
            var configRelleno = Object.assign({}, configR15, { prefijo_id: 'SM_' + productoRellenoId + '_' });
            var resR15Relleno = NestingTextil.crearSuperMoldes(piezasRellenoSueltas, canvas, configRelleno);
            piezasRellenoParaMotor = resR15Relleno.piezasParaMotor;
            superMoldesMapRelleno = resR15Relleno.superMoldesMap || {};
            if (resR15Relleno.metricas && resR15Relleno.metricas.super_moldes_creados > 0) {
              onLog('    🔗 Relleno acoplado en ' + resR15Relleno.metricas.super_moldes_creados + ' Super-Molde(s) para ' + kCandidato + ' sets.');
            }
          }

          var piezasCombinadas = piezasBaseAncla.concat(piezasRellenoParaMotor);
          var superMoldesMapCombinado = Object.assign({}, superMoldesMapAncla, superMoldesMapRelleno);

          var numRot = (config && config.rotacionesRelleno) ? config.rotacionesRelleno : 4;
          onLog('    • Probando ' + kCandidato + ' sets de "' + productoRellenoId + '" (con ' + numRot + ' rotaciones) en [' + pl.template_id + ']...');

          var iters = Math.max(8, iteracionesMotor);
          motor.nestear(piezasCombinadas, canvasEfectivo, {
            iteracionesMax: iters,
            rotations: numRot,
            spacing: (config && config.spacing !== undefined) ? config.spacing : 2,
            useHoles: false,
            exploreConcave: false,
            fidelity: 'high'
          })
            .then(function(resComb) {
              if (resComb.fitsCompletely) {
                var layoutDesempaquetado = NestingTextil.aplicarDesempaquetadoR15 ? NestingTextil.aplicarDesempaquetadoR15(resComb, superMoldesMapCombinado, r15Activo) : resComb;
                layoutDesempaquetado.superMoldesMap = superMoldesMapCombinado;
                mejorK = kCandidato;
                mejorLayoutCombinado = layoutDesempaquetado;

                if (!buscarMaximo) {
                  onLog('      ✓ ' + kCandidato + ' sets de relleno caben exitosamente.');
                  finalizarPlantilla(mejorK, mejorLayoutCombinado);
                } else {
                  onLog('      ✓ ' + kCandidato + ' sets sí caben en los huecos libres.');
                  probarK(kCandidato + 1);
                }
              } else {
                if (!buscarMaximo) {
                  onLog('      ✗ ' + kCandidato + ' sets no caben. Probando con ' + (kCandidato - 1) + ' sets...');
                  probarK(kCandidato - 1);
                } else {
                  onLog('      ✗ ' + kCandidato + ' sets no caben. Capacidad máxima confirmada: ' + mejorK + ' sets.');
                  finalizarPlantilla(mejorK, mejorLayoutCombinado);
                }
              }
            })
            .catch(reject);
        }

        function finalizarPlantilla(kFinal, layoutFinal) {
          var totalPlPrendas = kFinal * reps;
          totalGlobalRelleno += totalPlPrendas;

          var areaUnidadMm2 = (NestingTextil.calcularAreaPorUnidad && moldesRelleno) ? NestingTextil.calcularAreaPorUnidad(moldesRelleno) : 0;
          var areaUnitariaM2 = areaUnidadMm2 / 1000000;
          var areaPorLienzoM2 = kFinal * areaUnitariaM2;
          var areaTotalLoteM2 = totalPlPrendas * areaUnitariaM2;

          pl.resultado_relleno = {
            producto_id: productoRellenoId,
            unidades_colocadas_por_lienzo: kFinal,
            total_unidades_producidas: totalPlPrendas,
            area_unitaria_m2: Number(areaUnitariaM2.toFixed(4)),
            area_por_lienzo_m2: Number(areaPorLienzoM2.toFixed(4)),
            area_total_lote_m2: Number(areaTotalLoteM2.toFixed(4)),
            resultado_combinado: layoutFinal
          };

          detallePorPlantilla.push({
            template_id: pl.template_id,
            unidades_por_lienzo: kFinal,
            total_producidas: totalPlPrendas,
            area_recuperada_m2: Number(areaTotalLoteM2.toFixed(4))
          });

          if (kFinal > 0) {
            onLog('  ✨ [' + pl.template_id + ']: Capacidad de relleno = ' + kFinal + ' ' + productoRellenoId + 's por lienzo (×' + reps + ' lienzos = ' + totalPlPrendas + ' prendas).');
          } else {
            onLog('  ℹ️ [' + pl.template_id + ']: No cabe ninguna unidad de relleno en los huecos disponibles.');
          }

          procesarSiguientePlantilla();
        }

        if (buscarMaximo) {
          probarK(1);
        } else {
          probarK(targetFijo);
        }
      }

      procesarSiguientePlantilla();
    });
  }

  NestingTextil.orquestadorRelleno = {
    ejecutarEtapaRelleno: ejecutarEtapaRelleno
  };
  NestingTextil.ejecutarEtapaRelleno = ejecutarEtapaRelleno;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      ejecutarEtapaRelleno: ejecutarEtapaRelleno
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
