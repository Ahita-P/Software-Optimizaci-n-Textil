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
 * Máximo Común Divisor (Algoritmo de Euclides).
 */
function calcularMCD(a, b) {
  a = Math.abs(Math.round(a || 0));
  b = Math.abs(Math.round(b || 0));
  while (b) {
    var t = b;
    b = a % b;
    a = t;
  }
  return a || 1;
}

/**
 * Mínimo Común Múltiplo de dos enteros.
 */
function calcularMCM(a, b) {
  a = Math.abs(Math.round(a || 0));
  b = Math.abs(Math.round(b || 0));
  if (!a || !b) return a || b || 1;
  return Math.round((a * b) / calcularMCD(a, b));
}

/**
 * Mínimo Común Múltiplo de un array de enteros.
 */
function calcularMCMArray(arr) {
  if (!arr || !arr.length) return 1;
  var res = arr[0];
  for (var i = 1; i < arr.length; i++) {
    res = calcularMCM(res, arr[i]);
  }
  return res;
}

NestingTextil.calcularMCD = calcularMCD;
NestingTextil.calcularMCM = calcularMCM;
NestingTextil.calcularMCMArray = calcularMCMArray;

/**
 * Genera el array de rotaciones angulares según la cantidad de grados de libertad deseados.
 * 2 -> [0, 180]
 * 4 -> [0, 90, 180, 270]
 * 8 -> Cada 45°
 * 12 -> Cada 30°
 * 24 -> Cada 15° (0°, 15°, 30°, ..., 345°)
 */
function calcularArrayRotaciones(numRots, fallback) {
  if (numRots === 2) return [0, 180];
  if (numRots === 4) return [0, 90, 180, 270];
  if (numRots === 8) return [0, 45, 90, 135, 180, 225, 270, 315];
  if (numRots === 12) return [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  if (numRots === 24) {
    var rots24 = [];
    for (var a = 0; a < 360; a += 15) rots24.push(a);
    return rots24;
  }
  if (typeof numRots === 'number' && numRots > 0) {
    var step = 360 / numRots;
    var res = [];
    for (var s = 0; s < 360; s += step) res.push(Math.round(s));
    return res;
  }
  return fallback || [0, 180];
}
NestingTextil.calcularArrayRotaciones = calcularArrayRotaciones;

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
 * R15: Desempaqueta Super-Moldes del resultado y anexa métricas R15 al layout.
 */
function aplicarDesempaquetadoR15Helper(layoutResult, superMoldesMap, r15Activo) {
  if (!r15Activo || !superMoldesMap || Object.keys(superMoldesMap).length === 0 || !layoutResult) {
    return layoutResult;
  }

  if (NestingTextil.desempaquetarSuperMoldes) {
    var infoDesempaquetado = NestingTextil.desempaquetarSuperMoldes(layoutResult, superMoldesMap);
    if (NestingTextil.calcularMetricasCorteCompartido) {
      layoutResult.metricas_r15 = NestingTextil.calcularMetricasCorteCompartido(infoDesempaquetado);
    }
  }

  return layoutResult;
}
NestingTextil.aplicarDesempaquetadoR15 = aplicarDesempaquetadoR15Helper;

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

  // ═══ R15: Configuración de Super-Moldes Previo a la Búsqueda ═══
  var r15Activo = config.r15_activo !== undefined ? !!config.r15_activo : false;
  var sufijoR15 = r15Activo ? '_r15' : '';
  var configR15 = {
    min_edge_length_mm: config.r15_min_edge_length_mm || 100,
    tolerance_angle_deg: config.r15_tolerance_angle_deg || 1.0,
    activar_cascada: config.r15_activar_cascada !== undefined ? config.r15_activar_cascada : true
  };

  /**
   * R15: Prepara y acopla las piezas en Super-Moldes ANTES de llamar al motor.
   */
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

  // ═══ 1. Consultar caché ═══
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
        rotaciones_permitidas: m.rotaciones_permitidas || calcularArrayRotaciones(config.rotations, [0, 180]),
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

    // ═══ EVALUACIÓN DEL PRIMER CANDIDATO (Estimación Directa con Tope) ═══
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

  // ═══ MODO REDONDEO DE LIENZO (Capa Completa / Sin Plantilla Residual) ═══
  var modoRedondeo = !!(config && config.redondeo_lienzo);

  // ═══ R15: Configuración de Super-Moldes ═══
  var r15Activo = config.r15_activo !== undefined ? config.r15_activo : false;
  var configR15 = {
    min_edge_length_mm: config.r15_min_edge_length_mm || 100,
    tolerance_angle_deg: config.r15_tolerance_angle_deg || 1.0,
    activar_cascada: config.r15_activar_cascada !== undefined ? config.r15_activar_cascada : true
  };

  /**
   * R15: Aplica pre-acoplamiento de Super-Moldes a una lista de piezas.
   * Retorna { piezasParaMotor, superMoldesMap, metricas }.
   */
  function aplicarSuperMoldesR15(piezas) {
    if (!r15Activo || !NestingTextil.crearSuperMoldes) {
      return { piezasParaMotor: piezas, superMoldesMap: {}, metricas: null };
    }

    var resultado = NestingTextil.crearSuperMoldes(piezas, canvas, configR15);

    if (resultado.metricas && resultado.metricas.moldes_juntados > 0) {
      onLog('🔗 R15: ' + resultado.metricas.moldes_juntados + ' de ' + resultado.metricas.total_piezas + ' moldes acoplados en ' + resultado.metricas.super_moldes_creados + ' Super-Molde(s). Corte compartido: ' + resultado.metricas.longitud_compartida_m + ' m.');
    } else {
      onLog('🔗 R15: No se encontraron bordes alineables con la configuración actual.');
    }

    return resultado;
  }

  /**
   * R15: Desempaqueta Super-Moldes del resultado y anexa métricas R15 al layout.
   */
  function aplicarDesempaquetadoR15(layoutResult, superMoldesMap) {
    return aplicarDesempaquetadoR15Helper(layoutResult, superMoldesMap, r15Activo);
  }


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
      var promCapacidad;
      if (params.infoCapacidadPrevia) {
        promCapacidad = Promise.resolve(params.infoCapacidadPrevia);
      } else {
        promCapacidad = NestingTextil.buscarCapacidadMaxima({
          moldesProducto: moldesProducto,
          canvas: canvas,
          productoId: productoId,
          fabricId: fabricId,
          motor: motor,
          cache: cache,
          limitePedido: cantidadTotal,
          config: config,
          onProgreso: onLog
        });
      }

      promCapacidad
      .then(function(infoCapacidad) {
        var capacidadC = (typeof infoCapacidad === 'object' && infoCapacidad.capacidad !== undefined) ? infoCapacidad.capacidad : infoCapacidad;
        var layoutEstandarYaCalculado = (typeof infoCapacidad === 'object' && infoCapacidad.resultadoLayout) ? infoCapacidad.resultadoLayout : null;

        if (capacidadC <= 0) {
          reject(new Error('No cabe ni 1 set completo de ' + productoId + ' en el lienzo de ' + canvas.ancho + 'x' + canvas.alto));
          return;
        }

        var plantillas = [];

        // ═══ MODO REDONDEO / SINCRONIZACIÓN MCM ═══
        var repeticionesEstandar, sobrantePrendas;
        if (params.unidadesSincronizadas !== undefined && params.unidadesSincronizadas > 0) {
          // Sincronización MCM multi-lienzo
          repeticionesEstandar = Math.round(params.unidadesSincronizadas / capacidadC);
          sobrantePrendas = 0; // Cero residuales
          var totalPrendasProducidas = repeticionesEstandar * capacidadC;
          var demasiaPrendas = totalPrendasProducidas - cantidadTotal;

          onLog('📐 SINCRONIZACIÓN MCM MULTI-LIENZO ACTIVA (Tela "' + fabricId + '"):');
          onLog('  • Plantilla Estándar: ' + capacidadC + ' sets × ' + repeticionesEstandar + ' capas = ' + totalPrendasProducidas + ' conjuntos producidos.');
          onLog('  • Meta MCM: ' + params.unidadesSincronizadas + ' prendas completas (+' + demasiaPrendas + ' demasía útil).');
          onLog('  • Plantilla Residual: OMITIDA (ambos lienzos al 100% de capacidad).');
        } else if (modoRedondeo) {
          repeticionesEstandar = Math.ceil(cantidadTotal / capacidadC);
          sobrantePrendas = 0; // Eliminamos la plantilla residual
          var totalPrendasProducidas = repeticionesEstandar * capacidadC;
          var demasiaPrendas = totalPrendasProducidas - cantidadTotal;

          onLog('📐 MODO REDONDEO DE LIENZO ACTIVO:');
          onLog('  • Plantilla Estándar: ' + capacidadC + ' sets × ' + repeticionesEstandar + ' capas = ' + totalPrendasProducidas + ' prendas producidas.');
          onLog('  • Pedido original: ' + cantidadTotal + ' prendas → Producidas: ' + totalPrendasProducidas + ' prendas (+' + demasiaPrendas + ' extra por redondeo).');
          onLog('  • Plantilla Residual: OMITIDA (modo redondeo activo).');
        } else {
          repeticionesEstandar = Math.floor(cantidadTotal / capacidadC);
          sobrantePrendas = cantidadTotal % capacidadC;

          onLog('📐 Plan de Corte Multi-Lienzo:');
          onLog('  • Plantilla Estándar: ' + capacidadC + ' sets × ' + repeticionesEstandar + ' repeticiones = ' + (repeticionesEstandar * capacidadC) + ' prendas.');
          if (sobrantePrendas > 0) {
            onLog('  • Plantilla Residual: ' + sobrantePrendas + ' prendas faltantes × 1 lienzo físico.');
          }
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
            var resolveMeta = {
              producto: productoId,
              capacidad_maxima_lienzo: capacidadC,
              unidades_solicitadas: cantidadTotal,
              total_lienzos_fisicos: repeticionesEstandar,
              total_plantillas: 1,
              sobrante: 0,
              plantillas: plantillas
            };

            // Adjuntar metadatos de redondeo o sincronización MCM si aplica
            if (params.unidadesSincronizadas !== undefined && params.unidadesSincronizadas > 0) {
              resolveMeta.total_unidades_producidas = repeticionesEstandar * capacidadC;
              resolveMeta.demasia_unidades = (repeticionesEstandar * capacidadC) - cantidadTotal;
              resolveMeta.modo_redondeo = true;
              resolveMeta.sincronizacion_mcm = true;
              resolveMeta.unidades_sincronizadas = params.unidadesSincronizadas;
              onLog('⚡ Sincronización MCM completada para tela "' + fabricId + '": ' + resolveMeta.total_unidades_producidas + ' conjuntos producidos (' + cantidadTotal + ' solicitadas, +' + resolveMeta.demasia_unidades + ' extra).');
            } else if (modoRedondeo) {
              resolveMeta.total_unidades_producidas = repeticionesEstandar * capacidadC;
              resolveMeta.demasia_unidades = (repeticionesEstandar * capacidadC) - cantidadTotal;
              resolveMeta.modo_redondeo = true;
              onLog('⚡ Modo Redondeo: Plantilla Estándar completada. ' + resolveMeta.total_unidades_producidas + ' prendas producidas (' + cantidadTotal + ' solicitadas, +' + resolveMeta.demasia_unidades + ' extra).');
            } else {
              onLog('⚡ Plantilla Estándar lista inmediatamente. Proceso completado.');
            }

            resolve(resolveMeta);
            return;
          }

          onLog('⏳ Calculando Plantilla Residual (' + sobrantePrendas + ' prendas faltantes)...');

          var piezasResidual = expandirPiezasParaSets(moldesProducto, sobrantePrendas);

          // R15: Pre-acoplamiento de Super-Moldes para la plantilla residual
          var r15Residual = aplicarSuperMoldesR15(piezasResidual);
          var piezasResidualFinal = r15Residual.piezasParaMotor;

          var claveResidual = cache ? cache.generarClaveProducto(productoId, sobrantePrendas, fabricId + (r15Activo ? '_r15' : '')) : null;

          motor.nestear(piezasResidualFinal, canvas, { claveCache: claveResidual, iteracionesMax: iteracionesMotor })
            .then(function(resResidual) {
              // R15: Desempaquetar Super-Moldes y calcular métricas
              resResidual = aplicarDesempaquetadoR15(resResidual, r15Residual.superMoldesMap);
              if (r15Residual.metricas) resResidual.metricas_r15_pre = r15Residual.metricas;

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
          var smMapEstandar = (infoCapacidad && infoCapacidad.superMoldesMap) || (layoutEstandarYaCalculado && layoutEstandarYaCalculado.superMoldesMap);
          layoutEstandarYaCalculado = aplicarDesempaquetadoR15(layoutEstandarYaCalculado, smMapEstandar);
          if (infoCapacidad && infoCapacidad.metricasR15) {
            layoutEstandarYaCalculado.metricas_r15_pre = infoCapacidad.metricasR15;
          }
          registrarPlantillaEstandar(layoutEstandarYaCalculado);
        } else {
          var piezasEstandar = expandirPiezasParaSets(moldesProducto, capacidadC);

          // R15: Pre-acoplamiento de Super-Moldes para la plantilla estándar
          var r15Estandar = aplicarSuperMoldesR15(piezasEstandar);
          var piezasEstandarFinal = r15Estandar.piezasParaMotor;

          var claveEstandar = cache ? cache.generarClaveProducto(productoId, capacidadC, fabricId + (r15Activo ? '_r15' : '')) : null;
          motor.nestear(piezasEstandarFinal, canvas, { claveCache: claveEstandar, iteracionesMax: iteracionesMotor })
            .then(function(resEstandar) {
              // R15: Desempaquetar y anexar métricas
              resEstandar = aplicarDesempaquetadoR15(resEstandar, r15Estandar.superMoldesMap);
              if (r15Estandar.metricas) resEstandar.metricas_r15_pre = r15Estandar.metricas;
              registrarPlantillaEstandar(resEstandar);
            })
            .catch(reject);
        }
      })
      .catch(reject);
    }

    // ═══ MODO REDONDEO / SINCRONIZACIÓN MCM: Siempre saltar Paso 0 para buscar capacidad máxima C ═══
    if (modoRedondeo || (params.unidadesSincronizadas !== undefined && params.unidadesSincronizadas > 0) || params.infoCapacidadPrevia) {
      if (params.infoCapacidadPrevia) {
        onLog('📐 Utilizando capacidad validada previa C = ' + params.infoCapacidadPrevia.capacidad + ' para tela "' + fabricId + '".');
      } else {
        onLog('📐 MODO REDONDEO DE LIENZO: Omitiendo Paso 0 (intento directo) para buscar capacidad máxima C del lienzo completo.');
        onLog('🔍 Paso 1: Buscando capacidad máxima por lienzo...');
      }
      ejecutarBusquedaMultiLienzo();
    }
    // ═══ PASO 0: INTENTO DIRECTO SOLO SI EL ÁREA DEL PEDIDO ES VIABLE EN 1 LIENZO ═══
    else if (areaTotalPedido <= areaLienzo * factorMaximoDirecto) {
      onLog('🔍 Paso 0: Verificando si el pedido completo (' + cantidadTotal + ' prendas de "' + productoId + '") cabe en 1 solo lienzo...');

      var piezasPedidoTotal = expandirPiezasParaSets(moldesProducto, cantidadTotal);

      // R15: Pre-acoplamiento de Super-Moldes para intento directo
      var r15Directo = aplicarSuperMoldesR15(piezasPedidoTotal);
      var piezasDirectasFinal = r15Directo.piezasParaMotor;

      var claveDirecta = cache ? cache.generarClaveProducto(productoId, cantidadTotal, fabricId + (r15Activo ? '_r15' : '')) : null;

      motor.nestear(piezasDirectasFinal, canvas, { claveCache: claveDirecta, iteracionesMax: iteracionesMotor })
        .then(function(resDirecto) {
          if (resDirecto.fitsCompletely) {
            // R15: Desempaquetar Super-Moldes y calcular métricas
            resDirecto = aplicarDesempaquetadoR15(resDirecto, r15Directo.superMoldesMap);
            if (r15Directo.metricas) resDirecto.metricas_r15_pre = r15Directo.metricas;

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

/**
 * 2da Etapa: Búsqueda Automática de Capacidad de Relleno (Prioridad 2)
 * 
 * Determina de forma 100% autónoma cuántos sets completos del producto de Prioridad 2
 * caben en los espacios disponibles de cada plantilla (estándar y residual),
 * respetando el criterio de parada de búsqueda y la regla del 30%.
 * 
 * Si hubo corte ≥30%, el espacio de relleno se restringe estrictamente antes
 * de la línea de corte (la tela devuelta al rollo no se rellena).
 * 
 * @param {Object} params
 * @param {Array} params.plantillas - Plantillas generadas por el ancla
 * @param {string} params.productoAnclaId - ID del producto ancla
 * @param {Array} params.moldesAncla - Moldes del producto ancla
 * @param {string} params.productoRellenoId - ID del producto de relleno (Prioridad 2)
 * @param {Array} params.moldesRelleno - Moldes del producto de relleno
 * @param {Object} params.canvas - Dimensiones del lienzo
 * @param {Object} params.motor - Motor de nesting
 * @param {Object} params.config - Configuración del motor (incluye criterio de parada)
 * @param {Function} params.onLog - Función de logging
 * @returns {Promise<Object>} Resultado del relleno con layouts combinados por plantilla
 */
NestingTextil.ejecutarEtapaRelleno = function(params) {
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
  var maxPruebasCapacidad = config.maxSearchIterationsRelleno || 15; // Criterio de parada (máx sets probados)

  // ═══ R15: Configuración de Super-Moldes para la 2da etapa ═══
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
      var rots = (config && config.rotacionesRelleno === 2)
        ? (m.rotaciones_permitidas || [0, 180])
        : calcularArrayRotaciones(config && config.rotacionesRelleno, [0, 90, 180, 270]);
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

  return new Promise(function(resolve) {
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

      // Definir el lienzo efectivo para el relleno
      var canvasEfectivo = {
        ancho: canvas.ancho,
        alto: canvas.alto
      };

      // Si hubo corte >= 30%, el espacio de relleno no puede superar la línea vertical de corte
      if (evalFranja.corte_30 && evalFranja.punto_corte_mm > 0) {
        canvasEfectivo.ancho = evalFranja.punto_corte_mm;
        onLog('  • [' + pl.template_id + ']: Espacio de relleno delimitado hasta X = ' + evalFranja.punto_corte_mm + ' mm (corte vertical 30%).');
      } else {
        onLog('  • [' + pl.template_id + ']: Espacio completo disponible para relleno (' + setsAncla + ' ' + productoAnclaId + 's de ancla).');
      }

      // Preparar piezas de Ancla (Prioridad 1) con Super-Moldes si R15 está activo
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

      // Búsqueda adaptativa de capacidad de relleno K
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

        // Relleno: aplicar Super-Moldes solo si el usuario activó la casilla (r15_relleno_activo)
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
              var layoutDesempaquetado = aplicarDesempaquetadoR15Helper(resComb, superMoldesMapCombinado, r15Activo);
              layoutDesempaquetado.superMoldesMap = superMoldesMapCombinado;
              mejorK = kCandidato;
              mejorLayoutCombinado = layoutDesempaquetado;

              if (!buscarMaximo) {
                onLog('      ✓ ' + kCandidato + ' sets de relleno caben exitosamente.');
                finalizarPlantilla(mejorK, mejorLayoutCombinado);
              } else {
                onLog('      ✓ ' + kCandidato + ' sets sí caben en los huecos libres.');
                // Probar siguiente cantidad mayor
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
          .catch(function() {
            finalizarPlantilla(mejorK, mejorLayoutCombinado);
          });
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

      // Iniciar búsqueda
      if (buscarMaximo) {
        probarK(1);
      } else {
        probarK(targetFijo);
      }
    }

    procesarSiguientePlantilla();
  });
};

window.NestingTextil = NestingTextil;

