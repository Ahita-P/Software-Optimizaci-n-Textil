/**
 * orquestadorAncla.js — Fase 3 (Capa 3) - Optimización de Capacidad y Flujo Directo
 * 
 * REGLAS FUNDAMENTALES:
 * 1. INTENTO DIRECTO PRIMERO: Si el pedido solicitado (ej. 10 gorros) cabe en 1 solo lienzo,
 *    se resuelve en 1 SOLA CORRIDA inmediata (~1 seg) sin búsquedas teóricas innecesarias.
 * 2. TOPE DE PEDIDO (Q): Si el pedido no cabe completo en 1 lienzo (ej. 100 polos),
 *    la búsqueda de capacidad máxima jamás prueba más de la cantidad solicitada (hi <= Q).
 * 3. SALTO SUAVE ADAPTATIVO (x1.3): Evita el sobrepaso pesado en piezas complejas.
 * 4. REUTILIZACIÓN INMEDIATA: La última prueba exitosa de la búsqueda se usa directamente
 *    como Plantilla Estándar final sin re-ejecutar.
 * 5. LÓGICA DE RESIDUOS 100% PRESERVADA.
 */

var NestingTextil = window.NestingTextil || {};

/**
 * Calcula el área geométrica de un molde en unidades cuadradas (mm²/px²).
 */
NestingTextil.calcularAreaMolde = function(molde) {
  if (molde.areaCalculada) {
    return molde.areaCalculada;
  }

  if (molde.poligono && Array.isArray(molde.poligono) && molde.poligono.length > 2 && window.GeometryUtil) {
    var a = Math.abs(window.GeometryUtil.polygonArea(molde.poligono));
    molde.areaCalculada = a;
    return a;
  }

  if (molde.svgPath && window.SvgParser && window.GeometryUtil) {
    try {
      var dummySvg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="' + molde.svgPath + '"/></svg>';
      var parsed = SvgParser.load(dummySvg);
      var poly = SvgParser.polygonify(parsed.childNodes[0]);
      if (poly && poly.length > 2) {
        var a = Math.abs(GeometryUtil.polygonArea(poly));
        molde.areaCalculada = a;
        return a;
      }
    } catch (e) {}
  }

  var w = molde.ancho || 350;
  var h = molde.alto || 450;
  var a = w * h * 0.75;
  molde.areaCalculada = a;
  return a;
};

/**
 * Calcula el área total requerida por una sola unidad completa del producto.
 */
NestingTextil.calcularAreaPorUnidad = function(moldesProducto) {
  var areaTotal = 0;
  for (var i = 0; i < moldesProducto.length; i++) {
    var m = moldesProducto[i];
    var qty = m.qty_per_unit || 1;
    var areaM = NestingTextil.calcularAreaMolde(m);
    areaTotal += areaM * qty;
  }
  return areaTotal;
};

/**
 * Busca de forma adaptativa y suave la capacidad máxima C en 1 lienzo (con tope estricto en limitePedido).
 * 
 * @returns {Promise<{capacidad: number, resultadoLayout: Object}>}
 */
NestingTextil.buscarCapacidadMaxima = function(params) {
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

  // ═══ 1. Consultar caché ═══
  if (cache) {
    var capCacheada = cache.obtenerCapacidad(productoId, canvasKey);
    if (capCacheada !== null && capCacheada !== undefined) {
      var capFinal = Math.min(capCacheada, limitePedido);
      onLog('⚡ Capacidad obtenida de caché: C = ' + capFinal + ' sets completos.');
      var claveLayoutCache = cache.generarClaveProducto(productoId, capFinal, fabricId);
      var layoutCacheado = cache.obtener(claveLayoutCache);
      return Promise.resolve({
        capacidad: capFinal,
        resultadoLayout: layoutCacheado
      });
    }
  }

  // ═══ 2. Estimación inicial por área (con tope en limitePedido) ═══
  var areaLienzo = canvas.ancho * canvas.alto;
  var areaPorUnidad = NestingTextil.calcularAreaPorUnidad(moldesProducto);
  var factorEmpaquetado = config.factorEmpaquetado !== undefined ? config.factorEmpaquetado : 0.70;

  var estimacionInicial = Math.floor(areaLienzo / (areaPorUnidad / factorEmpaquetado));
  estimacionInicial = Math.max(1, estimacionInicial);
  if (limitePedido < Infinity) {
    estimacionInicial = Math.min(estimacionInicial, limitePedido);
  }

  onLog('📐 Estimación inicial por área: ~' + estimacionInicial + ' sets (Tope de pedido: ' + (limitePedido === Infinity ? 'Ilimitado' : limitePedido) + ')');

  // Parámetros de iteración
  var MAX_SEARCH_ITERATIONS = config.maxSearchIterations !== undefined ? config.maxSearchIterations : 10;
  var iteracionesMotor = config.iteracionesMax !== undefined ? config.iteracionesMax : 3;
  var iteraciones = 0;

  var FACTOR_CRECIMIENTO = 1.30; // Salto suave adaptativo

  var quickNestConfig = {
    rotations: config.rotations || 2,
    populationSize: 6,
    mutationRate: 10,
    iteracionesMax: iteracionesMotor
  };

  function crearPiezas(numSets) {
    var piezas = [];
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
        rotaciones_permitidas: [0, 180],
        permitir_espejo: !!m.permitir_espejo
      });
    }
    return piezas;
  }

  return new Promise(function(resolve, reject) {
    var lo = 0;
    var hi = estimacionInicial;
    var ultimoResultadoExitoso = null;

    function finalizar(capacidadFinal, resultadoLayoutFinal) {
      onLog('🎯 Capacidad máxima confirmada: C = ' + capacidadFinal + ' sets completos por lienzo (en ' + iteraciones + ' pruebas rápidas).');
      if (cache && capacidadFinal > 0) {
        cache.guardarCapacidad(productoId, canvasKey, capacidadFinal);
      }
      resolve({
        capacidad: capacidadFinal,
        resultadoLayout: resultadoLayoutFinal
      });
    }

    // Búsqueda binaria acotada entre [lo, hi]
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

      var piezasMid = crearPiezas(mid);
      var claveCacheMid = cache ? cache.generarClaveProducto(productoId, mid, fabricId) : null;

      motor.nestear(piezasMid, canvas, { claveCache: claveCacheMid, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
        .then(function(resMid) {
          if (resMid.fitsCompletely) {
            rangoLo = mid;
            ultimoResultadoExitoso = resMid;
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

    // Crecimiento suave hacia arriba (x1.3 con tope en limitePedido)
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

      var piezasSig = crearPiezas(siguienteCandidato);
      var claveSig = cache ? cache.generarClaveProducto(productoId, siguienteCandidato, fabricId) : null;

      motor.nestear(piezasSig, canvas, { claveCache: claveSig, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
        .then(function(resSig) {
          if (resSig.fitsCompletely) {
            lo = siguienteCandidato;
            ultimoResultadoExitoso = resSig;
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

    // Reducción suave hacia abajo (÷1.3) si la estimación inicial no cupo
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

      var piezasBajo = crearPiezas(siguienteBajo);
      var claveBajo = cache ? cache.generarClaveProducto(productoId, siguienteBajo, fabricId) : null;

      motor.nestear(piezasBajo, canvas, { claveCache: claveBajo, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
        .then(function(resBajo) {
          if (resBajo.fitsCompletely) {
            lo = siguienteBajo;
            ultimoResultadoExitoso = resBajo;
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

    // ═══ EVALUACIÓN DEL PRIMER CANDIDATO (Estimación Directa con Tope) ═══
    iteraciones++;
    onLog('🚀 Evaluando primer candidato (' + estimacionInicial + ' sets)...');

    var piezasInicial = crearPiezas(estimacionInicial);
    var claveInicial = cache ? cache.generarClaveProducto(productoId, estimacionInicial, fabricId) : null;

    motor.nestear(piezasInicial, canvas, { claveCache: claveInicial, configSvgNest: quickNestConfig, iteracionesMax: iteracionesMotor })
      .then(function(resInicial) {
        if (resInicial.fitsCompletely) {
          lo = estimacionInicial;
          ultimoResultadoExitoso = resInicial;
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
};

/**
 * Orquestador de ancla textil:
 * 1. INTENTO DIRECTO PRIMERO: Si el pedido cabe en 1 lienzo (ej. 10 gorros), termina en 1 pasada (~1 seg).
 * 2. Si excede 1 lienzo, busca capacidad máxima con tope en cantidadTotal y genera multi-lienzo.
 */
NestingTextil.calcularPlantillasAncla = function(params) {
  var productoId = params.productoId;
  var cantidadTotal = params.cantidadTotal;
  var moldesProducto = params.moldesProducto;
  var canvas = params.canvas;
  var fabricId = params.fabricId || 'principal';
  var motor = params.motor;
  var cache = params.cache;
  var onLog = params.onProgreso || function() {};
  var config = params.config || {};

  var iteracionesMotor = config.iteracionesMax !== undefined ? config.iteracionesMax : 3;

  function expandirPiezasParaSets(moldes, numSets) {
    var piezas = [];
    for (var i = 0; i < moldes.length; i++) {
      var m = moldes[i];
      var qtyPorSet = m.qty_per_unit || 1;
      piezas.push({
        molde_id: m.molde_id || m.id,
        nombre: m.nombre || m.id,
        cantidad_total: numSets * qtyPorSet,
        qty_per_unit: qtyPorSet,
        svgPath: m.svgPath || null,
        poligono: m.poligono || null,
        color: m.color || '#3498db',
        rotaciones_permitidas: m.rotaciones_permitidas || [0, 180],
        permitir_espejo: !!m.permitir_espejo
      });
    }
    return piezas;
  }

  return new Promise(function(resolve, reject) {

    var areaLienzo = canvas.ancho * canvas.alto;
    var areaUnidad = NestingTextil.calcularAreaPorUnidad(moldesProducto);
    var areaTotalPedido = areaUnidad * cantidadTotal;
    var factorMaximoDirecto = 0.80; // Si el pedido ocupa más del 80% del lienzo, matemáticamente requiere multi-lienzo

    function ejecutarBusquedaMultiLienzo() {
      NestingTextil.buscarCapacidadMaxima({
        moldesProducto: moldesProducto,
        canvas: canvas,
        productoId: productoId,
        fabricId: fabricId,
        motor: motor,
        cache: cache,
        limitePedido: cantidadTotal,
        config: config,
        onProgreso: onLog
      })
      .then(function(infoCapacidad) {
        var capacidadC = (typeof infoCapacidad === 'object' && infoCapacidad.capacidad !== undefined) ? infoCapacidad.capacidad : infoCapacidad;
        var layoutEstandarYaCalculado = (typeof infoCapacidad === 'object' && infoCapacidad.resultadoLayout) ? infoCapacidad.resultadoLayout : null;

        if (capacidadC <= 0) {
          reject(new Error('No cabe ni 1 set completo de ' + productoId + ' en el lienzo de ' + canvas.ancho + 'x' + canvas.alto));
          return;
        }

        var plantillas = [];
        var repeticionesEstandar = Math.floor(cantidadTotal / capacidadC);
        var sobrantePrendas = cantidadTotal % capacidadC;

        onLog('📐 Plan de Corte Multi-Lienzo:');
        onLog('  • Plantilla Estándar: ' + capacidadC + ' sets × ' + repeticionesEstandar + ' repeticiones = ' + (repeticionesEstandar * capacidadC) + ' prendas.');
        if (sobrantePrendas > 0) {
          onLog('  • Plantilla Residual: ' + sobrantePrendas + ' prendas faltantes × 1 lienzo físico.');
        }

        function registrarPlantillaEstandar(layoutResult) {
          plantillas.push({
            template_id: 'Plantilla_Estandar_' + productoId + '_' + capacidadC + 'sets',
            tipo: 'estándar',
            unidades_por_plantilla: capacidadC,
            repeticiones: repeticionesEstandar,
            total_unidades_producidas: repeticionesEstandar * capacidadC,
            resultado: layoutResult
          });

          if (sobrantePrendas === 0) {
            onLog('⚡ Plantilla Estándar lista inmediatamente. Proceso completado.');
            resolve({
              producto: productoId,
              capacidad_maxima_lienzo: capacidadC,
              unidades_solicitadas: cantidadTotal,
              total_lienzos_fisicos: repeticionesEstandar,
              total_plantillas: 1,
              sobrante: 0,
              plantillas: plantillas
            });
            return;
          }

          onLog('⏳ Calculando Plantilla Residual (' + sobrantePrendas + ' prendas faltantes)...');

          var piezasResidual = expandirPiezasParaSets(moldesProducto, sobrantePrendas);
          var claveResidual = cache ? cache.generarClaveProducto(productoId, sobrantePrendas, fabricId) : null;

          motor.nestear(piezasResidual, canvas, { claveCache: claveResidual, iteracionesMax: iteracionesMotor })
            .then(function(resResidual) {
              plantillas.push({
                template_id: 'Plantilla_Residual_' + productoId + '_' + sobrantePrendas + 'sets',
                tipo: 'residual',
                unidades_por_plantilla: sobrantePrendas,
                repeticiones: 1,
                total_unidades_producidas: sobrantePrendas,
                resultado: resResidual
              });

              var totalLienzos = repeticionesEstandar + 1;
              onLog('🎉 Corte completado: ' + totalLienzos + ' lienzos físicos en total para cumplir exactamente ' + cantidadTotal + ' prendas de ' + productoId + '.');

              resolve({
                producto: productoId,
                capacidad_maxima_lienzo: capacidadC,
                unidades_solicitadas: cantidadTotal,
                total_lienzos_fisicos: totalLienzos,
                total_plantillas: plantillas.length,
                sobrante: sobrantePrendas,
                plantillas: plantillas
              });
            })
            .catch(reject);
        }

        if (layoutEstandarYaCalculado) {
          onLog('⚡ Reutilizando directamente el layout validado de ' + capacidadC + ' sets para la Plantilla Estándar.');
          registrarPlantillaEstandar(layoutEstandarYaCalculado);
        } else {
          var piezasEstandar = expandirPiezasParaSets(moldesProducto, capacidadC);
          var claveEstandar = cache ? cache.generarClaveProducto(productoId, capacidadC, fabricId) : null;
          motor.nestear(piezasEstandar, canvas, { claveCache: claveEstandar, iteracionesMax: iteracionesMotor })
            .then(registrarPlantillaEstandar)
            .catch(reject);
        }
      })
      .catch(reject);
    }

    // ═══ PASO 0: INTENTO DIRECTO SOLO SI EL ÁREA DEL PEDIDO ES VIABLE EN 1 LIENZO ═══
    if (areaTotalPedido <= areaLienzo * factorMaximoDirecto) {
      onLog('🔍 Paso 0: Verificando si el pedido completo (' + cantidadTotal + ' prendas de "' + productoId + '") cabe en 1 solo lienzo...');

      var piezasPedidoTotal = expandirPiezasParaSets(moldesProducto, cantidadTotal);
      var claveDirecta = cache ? cache.generarClaveProducto(productoId, cantidadTotal, fabricId) : null;

      motor.nestear(piezasPedidoTotal, canvas, { claveCache: claveDirecta, iteracionesMax: iteracionesMotor })
        .then(function(resDirecto) {
          if (resDirecto.fitsCompletely) {
            onLog('✨ ¡El pedido completo de ' + cantidadTotal + ' ' + productoId + ' cabe en 1 solo lienzo físico! (Listo en 1 pasada, 0 sobrante)');
            
            var plantillasDirectas = [{
              template_id: 'Plantilla_' + productoId + '_Unica',
              tipo: 'estándar',
              unidades_por_plantilla: cantidadTotal,
              repeticiones: 1,
              total_unidades_producidas: cantidadTotal,
              resultado: resDirecto
            }];

            resolve({
              producto: productoId,
              capacidad_maxima_lienzo: cantidadTotal,
              unidades_solicitadas: cantidadTotal,
              total_lienzos_fisicos: 1,
              total_plantillas: 1,
              sobrante: 0,
              plantillas: plantillasDirectas
            });
            return;
          }

          onLog('📦 El pedido de ' + cantidadTotal + ' prendas no cupo en 1 solo lienzo. Buscando capacidad óptima por lienzo...');
          ejecutarBusquedaMultiLienzo();
        })
        .catch(function() {
          ejecutarBusquedaMultiLienzo();
        });
    } else {
      // El pedido es masivo (ej: 100 polos = 400 piezas): Se salta el Paso 0 en 0 ms
      onLog('📐 El pedido de ' + cantidadTotal + ' prendas excede la capacidad de 1 lienzo (Área pedido: ' + Math.round(areaTotalPedido) + ' px² vs Lienzo: ' + areaLienzo + ' px²).');
      onLog('🔍 Paso 1: Buscando capacidad máxima por lienzo...');
      ejecutarBusquedaMultiLienzo();
    }
  });
};

window.NestingTextil = NestingTextil;
