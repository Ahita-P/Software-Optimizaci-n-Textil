/**
 * src/core/ancla/buscadorCapacidad.js — Búsqueda Exponencial y Binaria Adaptativa O(log N)
 * 
 * Determina la capacidad máxima de prendas completas que caben en un lienzo:
 * - Estimación inicial por área geométrica
 * - Salto suave adaptativo (x1.3) con tope estricto en limitePedido
 * - Búsqueda binaria acotada
 * - Pre-acoplamiento R15 con Super-Moldes
 * - Circuit breaker por límite de iteraciones
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  /**
   * Busca de forma adaptativa y suave la capacidad máxima C en 1 lienzo (con tope estricto en limitePedido).
   * 
   * @returns {Promise<{capacidad: number, resultadoLayout: Object}>}
   */
  function buscarCapacidadMaxima(params) {
    var moldesProducto = params.moldesProducto;
    var canvas = params.canvas;
    var productoId = params.productoId;
    var fabricId = params.fabricId || 'principal';
    var motor = params.motor;
    var cache = params.cache;
    var limitePedido = (params.limitePedido !== undefined && params.limitePedido > 0) ? params.limitePedido : Infinity;
    var config = params.config || {};
    var onLog = params.onProgreso || function() {};

    var canvasKey = canvas.ancho + 'x' + canvas.alto;

    // R15: Configuración de Super-Moldes Previo a la Búsqueda
    var r15Activo = config.r15_activo !== undefined ? !!config.r15_activo : false;
    var sufijoR15 = r15Activo ? '_r15' : '';
    var configR15 = {
      min_edge_length_mm: config.r15_min_edge_length_mm || 100,
      tolerance_angle_deg: config.r15_tolerance_angle_deg || 1.0,
      activar_cascada: config.r15_activar_cascada !== undefined ? config.r15_activar_cascada : true
    };

    function prepararPiezasParaNesteo(numSets) {
      var piezasSueltas = crearPiezas(numSets);
      if (!r15Activo || !NestingTextil.crearSuperMoldes) {
        return { piezasParaMotor: piezasSueltas, superMoldesMap: {}, metricas: null };
      }
      var resR15 = NestingTextil.crearSuperMoldes(piezasSueltas, canvas, configR15);
      if (resR15.metricas && resR15.metricas.moldes_juntados > 0) {
        onLog('    🔗 R15 Pre-acoplamiento: ' + resR15.metricas.moldes_juntados + ' de ' + resR15.metricas.total_piezas + ' moldes acoplados en ' + resR15.metricas.super_moldes_creados + ' Super-Molde(s) antes de ordenar.');
      }
      return resR15;
    }

    // 1. Consultar caché
    if (cache) {
      var capCacheada = cache.obtenerCapacidad(productoId + sufijoR15, canvasKey);
      if (capCacheada === null || capCacheada === undefined) {
        capCacheada = cache.obtenerCapacidad(productoId, canvasKey);
      }
      if (capCacheada !== null && capCacheada !== undefined) {
        var capFinal = Math.min(capCacheada, limitePedido);
        onLog('⚡ Capacidad obtenida de caché: C = ' + capFinal + ' sets completos.');
        var claveLayoutCache = cache.generarClaveProducto(productoId, capFinal, fabricId + sufijoR15);
        var layoutCacheado = cache.obtener(claveLayoutCache);
        if (!layoutCacheado) {
          claveLayoutCache = cache.generarClaveProducto(productoId, capFinal, fabricId);
          layoutCacheado = cache.obtener(claveLayoutCache);
        }
        return Promise.resolve({
          capacidad: capFinal,
          resultadoLayout: layoutCacheado,
          superMoldesMap: (layoutCacheado && layoutCacheado.superMoldesMap) || null
        });
      }
    }

    // 2. Estimación inicial por área
    var areaLienzo = canvas.ancho * canvas.alto;
    var areaPorUnidad = NestingTextil.calcularAreaPorUnidad ? NestingTextil.calcularAreaPorUnidad(moldesProducto) : 100000;
    var factorEmpaquetado = config.factorEmpaquetado !== undefined ? config.factorEmpaquetado : 0.70;

    var estimacionInicial = Math.floor(areaLienzo / (areaPorUnidad / factorEmpaquetado));
    estimacionInicial = Math.max(1, estimacionInicial);
    if (limitePedido < Infinity) {
      estimacionInicial = Math.min(estimacionInicial, limitePedido);
    }

    onLog('📐 Estimación inicial por área: ~' + estimacionInicial + ' sets (Tope de pedido: ' + (limitePedido === Infinity ? 'Ilimitado' : limitePedido) + ')');

    var MAX_SEARCH_ITERATIONS = config.maxSearchIterations !== undefined ? config.maxSearchIterations : 10;
    var iteracionesMotor = config.iteracionesMax !== undefined ? config.iteracionesMax : 3;
    var iteraciones = 0;
    var FACTOR_CRECIMIENTO = 1.30;

    var quickNestConfig = {
      rotations: config.rotations || 2,
      populationSize: 6,
      mutationRate: 10,
      iteracionesMax: iteracionesMotor
    };

    function crearPiezas(numSets) {
      var piezas = [];
      var rots = NestingTextil.calcularArrayRotaciones ? NestingTextil.calcularArrayRotaciones(config.rotations, [0, 180]) : [0, 180];
      for (var i = 0; i < moldesProducto.length; i++) {
        var m = moldesProducto[i];
        piezas.push({
          molde_id: m.molde_id || m.id,
          nombre: m.nombre || m.id,
          cantidad_total: numSets * (m.qty_per_unit || 1),
          qty_per_unit: m.qty_per_unit || 1,
          svgPath: m.svgPath || null,
          poligono: m.poligono || null,
          color: m.color || '#3498db',
          rotaciones_permitidas: m.rotaciones_permitidas || rots,
          permitir_espejo: !!m.permitir_espejo
        });
      }
      return piezas;
    }

    return new Promise(function(resolve, reject) {
      var lo = 0;
      var hi = estimacionInicial;
      var ultimoResultadoExitoso = null;
      var ultimoSuperMoldesMap = null;
      var ultimoMetricasR15 = null;

      function finalizar(capacidadFinal, resultadoLayoutFinal) {
        onLog('🎯 Capacidad máxima confirmada: C = ' + capacidadFinal + ' sets completos por lienzo (en ' + iteraciones + ' pruebas rápidas).');
        if (cache && capacidadFinal > 0) {
          cache.guardarCapacidad(productoId + sufijoR15, canvasKey, capacidadFinal);
        }
        if (resultadoLayoutFinal && ultimoSuperMoldesMap) {
          resultadoLayoutFinal.superMoldesMap = ultimoSuperMoldesMap;
          if (ultimoMetricasR15) resultadoLayoutFinal.metricas_r15_pre = ultimoMetricasR15;
        }
        resolve({
          capacidad: capacidadFinal,
          resultadoLayout: resultadoLayoutFinal,
          superMoldesMap: ultimoSuperMoldesMap,
          metricasR15: ultimoMetricasR15
        });
      }

      function ejecutarBinaria(rangoLo, rangoHi) {
        if (rangoHi - rangoLo <= 1 || iteraciones >= MAX_SEARCH_ITERATIONS) {
          if (iteraciones >= MAX_SEARCH_ITERATIONS && rangoHi - rangoLo > 1) {
            onLog('⚠️ Límite de iteraciones alcanzado. Capacidad: ' + rangoLo);
          }
          finalizar(rangoLo, ultimoResultadoExitoso);
          return;
        }

        iteraciones++;
        var mid = Math.floor((rangoLo + rangoHi) / 2);
        onLog('  • [Búsqueda Binaria | Iter #' + iteraciones + '] Probando punto medio ' + mid + ' sets (Rango [' + rangoLo + ', ' + rangoHi + '])...');

        var r15Mid = prepararPiezasParaNesteo(mid);
        var claveCacheMid = cache ? cache.generarClaveProducto(productoId, mid, fabricId + sufijoR15) : null;

        motor.nestear(r15Mid.piezasParaMotor, canvas, { claveCache: claveCacheMid, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
          .then(function(resMid) {
            if (resMid.fitsCompletely) {
              rangoLo = mid;
              ultimoResultadoExitoso = resMid;
              ultimoSuperMoldesMap = r15Mid.superMoldesMap;
              ultimoMetricasR15 = r15Mid.metricas;
              onLog('    ✓ ' + mid + ' sets sí caben. Nuevo rango: [' + rangoLo + ', ' + rangoHi + ']');
            } else {
              rangoHi = mid;
              onLog('    ✗ ' + mid + ' sets no caben. Nuevo rango: [' + rangoLo + ', ' + rangoHi + ']');
            }
            ejecutarBinaria(rangoLo, rangoHi);
          })
          .catch(function() {
            rangoHi = mid;
            ejecutarBinaria(rangoLo, rangoHi);
          });
      }

      function crecerHaciaArriba(candidatoActual) {
        if (iteraciones >= MAX_SEARCH_ITERATIONS || candidatoActual >= limitePedido) {
          finalizar(lo, ultimoResultadoExitoso);
          return;
        }

        var siguienteCandidato = Math.max(candidatoActual + 1, Math.ceil(candidatoActual * FACTOR_CRECIMIENTO));
        if (limitePedido < Infinity) {
          siguienteCandidato = Math.min(siguienteCandidato, limitePedido);
        }

        if (siguienteCandidato <= candidatoActual) {
          finalizar(lo, ultimoResultadoExitoso);
          return;
        }

        iteraciones++;
        onLog('  • [Salto Suave x1.3 | Iter #' + iteraciones + '] Probando ' + siguienteCandidato + ' sets (Tope: ' + limitePedido + ')...');

        var r15Sig = prepararPiezasParaNesteo(siguienteCandidato);
        var claveSig = cache ? cache.generarClaveProducto(productoId, siguienteCandidato, fabricId + sufijoR15) : null;

        motor.nestear(r15Sig.piezasParaMotor, canvas, { claveCache: claveSig, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
          .then(function(resSig) {
            if (resSig.fitsCompletely) {
              lo = siguienteCandidato;
              ultimoResultadoExitoso = resSig;
              ultimoSuperMoldesMap = r15Sig.superMoldesMap;
              ultimoMetricasR15 = r15Sig.metricas;
              onLog('    ✓ ' + siguienteCandidato + ' sets caben en el lienzo.');
              if (siguienteCandidato >= limitePedido) {
                finalizar(lo, ultimoResultadoExitoso);
              } else {
                crecerHaciaArriba(siguienteCandidato);
              }
            } else {
              onLog('    ✗ ' + siguienteCandidato + ' sets NO caben. Rango acotado: [' + lo + ', ' + siguienteCandidato + ']');
              ejecutarBinaria(lo, siguienteCandidato);
            }
          })
          .catch(function() {
            onLog('    ✗ ' + siguienteCandidato + ' sets no caben. Rango acotado: [' + lo + ', ' + siguienteCandidato + ']');
            ejecutarBinaria(lo, siguienteCandidato);
          });
      }

      function reducirHaciaAbajo(candidatoAlto) {
        if (iteraciones >= MAX_SEARCH_ITERATIONS) {
          finalizar(lo, ultimoResultadoExitoso);
          return;
        }

        var siguienteBajo = Math.max(1, Math.floor(candidatoAlto / FACTOR_CRECIMIENTO));
        if (siguienteBajo >= candidatoAlto) siguienteBajo = candidatoAlto - 1;

        if (siguienteBajo <= 0) {
          finalizar(0, null);
          return;
        }

        iteraciones++;
        onLog('  • [Reducción Suave ÷1.3 | Iter #' + iteraciones + '] Probando ' + siguienteBajo + ' sets...');

        var r15Bajo = prepararPiezasParaNesteo(siguienteBajo);
        var claveBajo = cache ? cache.generarClaveProducto(productoId, siguienteBajo, fabricId + sufijoR15) : null;

        motor.nestear(r15Bajo.piezasParaMotor, canvas, { claveCache: claveBajo, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
          .then(function(resBajo) {
            if (resBajo.fitsCompletely) {
              lo = siguienteBajo;
              ultimoResultadoExitoso = resBajo;
              ultimoSuperMoldesMap = r15Bajo.superMoldesMap;
              ultimoMetricasR15 = r15Bajo.metricas;
              onLog('    ✓ ' + siguienteBajo + ' sets sí caben. Rango acotado: [' + lo + ', ' + candidatoAlto + ']');
              ejecutarBinaria(lo, candidatoAlto);
            } else {
              onLog('    ✗ ' + siguienteBajo + ' sets no caben.');
              reducirHaciaAbajo(siguienteBajo);
            }
          })
          .catch(function() {
            reducirHaciaAbajo(siguienteBajo);
          });
      }

      // EVALUACIÓN DEL PRIMER CANDIDATO
      iteraciones++;
      onLog('🚀 Evaluando primer candidato (' + estimacionInicial + ' sets)...');

      var r15Inicial = prepararPiezasParaNesteo(estimacionInicial);
      var claveInicial = cache ? cache.generarClaveProducto(productoId, estimacionInicial, fabricId + sufijoR15) : null;

      motor.nestear(r15Inicial.piezasParaMotor, canvas, { claveCache: claveInicial, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
        .then(function(resInicial) {
          if (resInicial.fitsCompletely) {
            lo = estimacionInicial;
            ultimoResultadoExitoso = resInicial;
            ultimoSuperMoldesMap = r15Inicial.superMoldesMap;
            ultimoMetricasR15 = r15Inicial.metricas;
            onLog('    ✓ ' + estimacionInicial + ' sets caben perfectamente.');
            if (estimacionInicial >= limitePedido) {
              finalizar(lo, ultimoResultadoExitoso);
            } else {
              crecerHaciaArriba(estimacionInicial);
            }
          } else {
            onLog('    ✗ La estimación inicial de ' + estimacionInicial + ' sets no cupo.');
            reducirHaciaAbajo(estimacionInicial);
          }
        })
        .catch(function() {
          onLog('    ✗ La estimación de ' + estimacionInicial + ' no cupo.');
          reducirHaciaAbajo(estimacionInicial);
        });
    });
  }

  NestingTextil.buscadorCapacidad = {
    buscarCapacidadMaxima: buscarCapacidadMaxima
  };
  NestingTextil.buscarCapacidadMaxima = buscarCapacidadMaxima;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      buscarCapacidadMaxima: buscarCapacidadMaxima
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
