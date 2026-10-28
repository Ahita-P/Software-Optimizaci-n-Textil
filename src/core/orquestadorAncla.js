/* Confirms complete P1 layouts, compares R15 alternatives and reuses the best capacity.
 * Produces one standard template and, without rounding, at most one residual per fabric. */

var NestingTextil = (typeof window !== 'undefined' && window.NestingTextil) || (typeof global !== 'undefined' && global.NestingTextil) || {};

// ═══════════════════════════════════════════════════════════════
// SUBMÓDULO: GEOMETRÍA Y MATEMÁTICAS (geometriaMatematica.js)
// ═══════════════════════════════════════════════════════════════
var _geomModule = null;
if (typeof require === 'function') {
  try { _geomModule = require('./ancla/geometriaMatematica'); } catch(e) {}
}

var calcularMCD = NestingTextil.calcularMCD || (_geomModule && _geomModule.calcularMCD);
var calcularMCM = NestingTextil.calcularMCM || (_geomModule && _geomModule.calcularMCM);
var calcularMCMArray = NestingTextil.calcularMCMArray || (_geomModule && _geomModule.calcularMCMArray);
var calcularArrayRotaciones = NestingTextil.calcularArrayRotaciones || (_geomModule && _geomModule.calcularArrayRotaciones);
var calcularAreaMolde = NestingTextil.calcularAreaMolde || (_geomModule && _geomModule.calcularAreaMolde);
var calcularAreaPorUnidad = NestingTextil.calcularAreaPorUnidad || (_geomModule && _geomModule.calcularAreaPorUnidad);
var aplicarDesempaquetadoR15Helper = NestingTextil.aplicarDesempaquetadoR15 || (_geomModule && _geomModule.aplicarDesempaquetadoR15);


// ═══════════════════════════════════════════════════════════════
// SUBMÓDULO: BÚSQUEDA ADAPTATIVA DE CAPACIDAD (buscadorCapacidad.js)
// ═══════════════════════════════════════════════════════════════
var _buscModule = null;
if (typeof require === 'function') {
  try { _buscModule = require('./ancla/buscadorCapacidad'); } catch(e) {}
}

var _realBuscarCapacidad = (NestingTextil.buscadorCapacidad && NestingTextil.buscadorCapacidad.buscarCapacidadMaxima) ||
                           (NestingTextil.buscarCapacidadMaxima !== undefined ? NestingTextil.buscarCapacidadMaxima : null) ||
                           (_buscModule && _buscModule.buscarCapacidadMaxima);

var buscarCapacidadMaxima = function(params) {
  var fn = (NestingTextil.buscadorCapacidad && NestingTextil.buscadorCapacidad.buscarCapacidadMaxima) ||
           _realBuscarCapacidad ||
           (_buscModule && _buscModule.buscarCapacidadMaxima);
  if (fn) {
    return fn(params);
  }
  return Promise.reject(new Error('Módulo buscadorCapacidad no disponible'));
};
NestingTextil.buscarCapacidadMaxima = _realBuscarCapacidad || buscarCapacidadMaxima;


/**
 * Orquestador de ancla textil:
 * 1. Intento directo: conserva el acomodo si todo el pedido cabe en un lienzo.
 * 2. Si excede 1 lienzo, busca capacidad máxima con tope en cantidadTotal y genera multi-lienzo.
 */
function calcularPlantillasAnclaBase(params) {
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
    priorizar_borde_largo:true,
    spacing_mm:config.spacing??motor.configuracion?.spacing??2,
    min_edge_length_mm: config.r15_min_edge_length_mm ?? 50,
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
      onLog('R15: '+resultado.metricas.moldes_juntados+' moldes alineados en '+resultado.metricas.super_moldes_creados+' grupos. '+
        (configR15.spacing_mm>0?'Separación mínima: '+configR15.spacing_mm/10+' cm.':'Corte compartido: '+resultado.metricas.longitud_compartida_m.toFixed(3)+' m.'));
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
  function probarAcomodo(piezas,prepared,key,compare){
    var options={claveCache:key,iteracionesMax:iteracionesMotor,orientacion_acomodo:config.orientacion_acomodo};
    if(NestingTextil.evaluarAcomodos)return NestingTextil.evaluarAcomodos({piezas,preparado:prepared,canvas,motor,config,
      compararCompletos:compare,onLog,opcionesMotor:options});
    return motor.nestear(prepared.piezasParaMotor,canvas,options).then(layout=>({layout,prepared}));
  }

  return new Promise(function(resolve, reject) {

    var areaLienzo = canvas.ancho * canvas.alto;
    var areaUnidad = NestingTextil.calcularAreaPorUnidad(moldesProducto);
    var areaTotalPedido = areaUnidad * cantidadTotal;
    var factorMaximoDirecto = 1; // Only area exceeding the sheet rules out a direct complete order.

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
          onLog('  • Plantilla Estándar: ' + capacidadC + ' sets × ' + repeticionesEstandar + ' capas = ' + (repeticionesEstandar * capacidadC) + ' prendas.');
          if (sobrantePrendas > 0) {
            onLog('  • Plantilla Residual: ' + sobrantePrendas + ' prendas faltantes × 1 lienzo físico.');
          }
        }

        function registrarPlantillaEstandar(layoutResult) {
          if (!layoutResult || !layoutResult.fitsCompletely) throw new Error('La plantilla estándar no contiene todos los moldes requeridos.');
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

          var claveResidual = cache ? cache.generarClaveProducto(productoId, sobrantePrendas, fabricId + (r15Activo ? '_r15' : '')) : null;

          probarAcomodo(piezasResidual,r15Residual,claveResidual,true)
            .then(function(candidate) {
              var resResidual=candidate.layout,r15Residual=candidate.prepared;
              if (!resResidual.fitsCompletely) {
                // The confirmed standard already proves that any complete subset fits.
                resResidual=NestingTextil.retenerUnidades(layoutResult,moldesProducto,sobrantePrendas);
                r15Residual={superMoldesMap:layoutResult.superMoldesMap||{},metricas:null};
              }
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
              onLog('🎉 Corte completado: ' + totalLienzos + ' capas de tela en total para cumplir exactamente ' + cantidadTotal + ' prendas de ' + productoId + '.');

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

          var claveEstandar = cache ? cache.generarClaveProducto(productoId, capacidadC, fabricId + (r15Activo ? '_r15' : '')) : null;
          probarAcomodo(piezasEstandar,r15Estandar,claveEstandar,false)
            .then(function(candidate) {
              var resEstandar=candidate.layout,r15Estandar=candidate.prepared;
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

      var claveDirecta = cache ? cache.generarClaveProducto(productoId, cantidadTotal, fabricId + (r15Activo ? '_r15' : '')) : null;

      probarAcomodo(piezasPedidoTotal,r15Directo,claveDirecta,true)
        .then(function(candidate) {
          var resDirecto=candidate.layout,r15Directo=candidate.prepared;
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
        .catch(reject);
    } else {
      // El pedido es masivo (ej: 100 polos = 400 piezas): Se salta el Paso 0 en 0 ms
      onLog('📐 El pedido de ' + cantidadTotal + ' prendas excede la capacidad de 1 lienzo (Área pedido: ' + Math.round(areaTotalPedido) + ' mm² vs Lienzo: ' + areaLienzo + ' mm²).');
      onLog('🔍 Paso 1: Buscando capacidad máxima por lienzo...');
      ejecutarBusquedaMultiLienzo();
    }
  });
}
NestingTextil.calcularPlantillasAncla=function(params){
  var guard=NestingTextil.EncajePlan||(typeof require==='function'?require('./ancla/proteccionEncaje'):null);
  if(guard?.enabled(params.config)&&!params.infoCapacidadPrevia)return guard.protect(params,calcularPlantillasAnclaBase);
  return calcularPlantillasAnclaBase(params);
};

// ═══════════════════════════════════════════════════════════════
// SUBMÓDULO: 2DA ETAPA DE RELLENO EN HUECOS (orquestadorRelleno.js)
// ═══════════════════════════════════════════════════════════════
var _rellenoModule = null;
if (typeof require === 'function') {
  try { _rellenoModule = require('./ancla/orquestadorRelleno'); } catch(e) {}
}

var _realEjecutarRelleno = (NestingTextil.orquestadorRelleno && NestingTextil.orquestadorRelleno.ejecutarEtapaRelleno) ||
                          (NestingTextil.ejecutarEtapaRelleno !== undefined ? NestingTextil.ejecutarEtapaRelleno : null) ||
                          (_rellenoModule && _rellenoModule.ejecutarEtapaRelleno);

function ejecutarEtapaRelleno(params) {
  var fn = (NestingTextil.orquestadorRelleno && NestingTextil.orquestadorRelleno.ejecutarEtapaRelleno) ||
           _realEjecutarRelleno ||
           (_rellenoModule && _rellenoModule.ejecutarEtapaRelleno);
  if (fn) {
    return fn(params);
  }
  return Promise.resolve({ producto_relleno_id: null, total_unidades_colocadas: 0, detalle_por_plantilla: [] });
}
NestingTextil.ejecutarEtapaRelleno = _realEjecutarRelleno || ejecutarEtapaRelleno;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    calcularPlantillasAncla: NestingTextil.calcularPlantillasAncla,
    buscarCapacidadMaxima: NestingTextil.buscarCapacidadMaxima,
    ejecutarEtapaRelleno: NestingTextil.ejecutarEtapaRelleno,
    calcularMCD: calcularMCD,
    calcularMCM: calcularMCM,
    calcularMCMArray: calcularMCMArray,
    calcularArrayRotaciones: calcularArrayRotaciones,
    calcularAreaMolde: calcularAreaMolde,
    calcularAreaPorUnidad: calcularAreaPorUnidad,
    aplicarDesempaquetadoR15: aplicarDesempaquetadoR15Helper
  };
}
if (typeof window !== 'undefined') {
  window.NestingTextil = NestingTextil;
}

