/**
 * Busca capacidades confirmadas por el solver; un fallo heurístico no prueba imposibilidad.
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

    var canvasKey = NestingTextil.layoutCacheInput(moldesProducto, canvas, fabricId, Object.assign({},motor.configuracion,config)) + '|' + limitePedido;

    // R15: Configuración de Super-Moldes Previo a la Búsqueda
    var r15Activo = config.r15_activo !== undefined ? !!config.r15_activo : false;
    var sufijoR15 = r15Activo ? '_r15' : '';
    var configR15 = {
      priorizar_borde_largo:true,
    spacing_mm:config.spacing??motor.configuracion?.spacing??2,
      min_edge_length_mm: config.r15_min_edge_length_mm ?? 50,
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
      if (capCacheada && capCacheada.resultadoLayout && capCacheada.resultadoLayout.fitsCompletely) {
        onLog('⚡ Capacidad y acomodo confirmados de caché: C = ' + capCacheada.capacidad + '.');
        return Promise.resolve(capCacheada);
      }
    }

    // 2. Estimación inicial por área
    var areaLienzo = canvas.ancho * canvas.alto;
    var areaPorUnidad = NestingTextil.calcularAreaPorUnidad(moldesProducto);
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
      orientacion_acomodo:config.orientacion_acomodo,
      rotations: config.rotations || 2,
      ...(config.populationSize !== undefined ? { populationSize:config.populationSize } : {}),
      ...(config.mutationRate !== undefined ? { mutationRate:config.mutationRate } : {}),
      iteracionesMax: iteracionesMotor
    };
    var estrategia={};
    function probar(prepared,count,key,compare){
      var options={claveCache:key,configSvgNest:quickNestConfig,iteracionesMax:iteracionesMotor,searchPhase:compare?'refine':'capacity'};
      if(NestingTextil.evaluarAcomodos)return NestingTextil.evaluarAcomodos({piezas:crearPiezas(count),preparado:prepared,
        canvas,motor,config,estado:estrategia,onLog:onLog,opcionesMotor:options,compararCompletos:compare});
      return motor.nestear(prepared.piezasParaMotor,canvas,options).then(layout=>({layout,prepared}));
    }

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

      async function finalizar(capacidadFinal, resultadoLayoutFinal) {
        try {
          // A failed heuristic probe is not an upper-bound proof. Recheck the nearest
          // unconfirmed quantity with the final search effort, within the existing budget.
          var areaLimit=Math.ceil(areaLienzo/areaPorUnidad);
          while(capacidadFinal>0&&capacidadFinal<Math.min(limitePedido,areaLimit)&&iteraciones<MAX_SEARCH_ITERATIONS){
            iteraciones++;
            var nextCount=capacidadFinal+1;
            onLog('Revisando capacidad cercana: '+nextCount+' prendas con búsqueda completa.');
            var next=await probar(prepararPiezasParaNesteo(nextCount),nextCount,null,true);
            if(!next.layout?.fitsCompletely)break;
            capacidadFinal=nextCount;resultadoLayoutFinal=next.layout;
            ultimoSuperMoldesMap=next.prepared.superMoldesMap;ultimoMetricasR15=next.prepared.metricas;
          }
          if(capacidadFinal>0&&NestingTextil.evaluarAcomodos){
            var finalPrepared=prepararPiezasParaNesteo(capacidadFinal);
            // Compare the confirmed capacity only once, reusing solver caches from the search.
            var selected=await probar(finalPrepared,capacidadFinal,null,true);
            if(selected.layout?.fitsCompletely){
              resultadoLayoutFinal=selected.layout;ultimoSuperMoldesMap=selected.prepared.superMoldesMap;ultimoMetricasR15=selected.prepared.metricas;
            }
          }
        onLog('🎯 Capacidad confirmada: C = ' + capacidadFinal + ' sets completos por lienzo (en ' + iteraciones + ' pruebas).');
        if (resultadoLayoutFinal && ultimoSuperMoldesMap) {
          resultadoLayoutFinal.superMoldesMap = ultimoSuperMoldesMap;
          if (ultimoMetricasR15) resultadoLayoutFinal.metricas_r15_pre = ultimoMetricasR15;
        }
        var confirmed = {
          capacidad: capacidadFinal,
          resultadoLayout: resultadoLayoutFinal,
          superMoldesMap: ultimoSuperMoldesMap,
          metricasR15: ultimoMetricasR15
        };
        if (cache && capacidadFinal > 0 && resultadoLayoutFinal && resultadoLayoutFinal.fitsCompletely) {
          cache.guardarCapacidad(productoId + sufijoR15, canvasKey, confirmed);
        }
        resolve(confirmed);
        } catch(error){reject(error);}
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

        probar(r15Mid,mid,claveCacheMid)
          .then(function(candidate) {
            var resMid=candidate.layout,r15Mid=candidate.prepared;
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
          .catch(reject);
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

        probar(r15Sig,siguienteCandidato,claveSig)
          .then(function(candidate) {
            var resSig=candidate.layout,r15Sig=candidate.prepared;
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
          .catch(reject);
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

        probar(r15Bajo,siguienteBajo,claveBajo)
          .then(function(candidate) {
            var resBajo=candidate.layout,r15Bajo=candidate.prepared;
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
          .catch(reject);
      }

      // EVALUACIÓN DEL PRIMER CANDIDATO
      iteraciones++;
      onLog('🚀 Evaluando primer candidato (' + estimacionInicial + ' sets)...');

      var r15Inicial = prepararPiezasParaNesteo(estimacionInicial);
      var claveInicial = cache ? cache.generarClaveProducto(productoId, estimacionInicial, fabricId + sufijoR15) : null;

      probar(r15Inicial,estimacionInicial,claveInicial)
        .then(function(candidate) {
          var resInicial=candidate.layout,r15Inicial=candidate.prepared;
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
        .catch(reject);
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
