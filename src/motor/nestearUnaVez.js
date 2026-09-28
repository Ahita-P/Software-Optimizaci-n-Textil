/**
 * nestearUnaVez.js — Fase 0 (Capa 0)
 * 
 * Wrapper sobre SVGnest. Es el ÚNICO punto de contacto con el motor geométrico.
 * Soporta ejecución síncrona local (file://), modos de baja fidelidad (búsqueda rápida)
 * y alta fidelidad (plantillas finales).
 */

var NestingTextil = window.NestingTextil || {};

NestingTextil.crearMotorNesting = function(opciones) {
  opciones = opciones || {};
  var cache = opciones.cache || null;
  var iteracionesMaxDefault = opciones.iteracionesMax || 15;

  var configBase = {
    spacing: 2,
    rotations: 4,
    populationSize: 10,
    mutationRate: 10,
    useHoles: false,
    exploreConcave: false
  };

  if (opciones.configSvgNest) {
    for (var k in opciones.configSvgNest) {
      if (opciones.configSvgNest.hasOwnProperty(k)) {
        configBase[k] = opciones.configSvgNest[k];
      }
    }
  }

  var invocacionesReales = 0;

  /**
   * Genera el SVG con estilos y colores para SVGnest.
   */
  function construirSvg(piezas, canvas) {
    var svgParts = [];
    svgParts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + canvas.ancho + '" height="' + canvas.alto + '" viewBox="0 0 ' + canvas.ancho + ' ' + canvas.alto + '">');

    // Bin (lienzo contenedor de tela)
    svgParts.push('  <rect id="bin" x="0" y="0" width="' + canvas.ancho + '" height="' + canvas.alto + '" fill="#ffffff" stroke="#2c3e50" stroke-width="3"/>');

    var contadorId = 0;
    for (var i = 0; i < piezas.length; i++) {
      var pieza = piezas[i];
      var cantidad = pieza.cantidad_total || pieza.cantidad || 1;
      var color = pieza.color || '#3498db';
      var moldeId = pieza.molde_id || pieza.id || ('pieza_' + i);
      var rotPerm = pieza.rotaciones_permitidas || pieza.allowed_rotations || pieza.allowed_rotations_deg || null;
      var rotAttr = (rotPerm && rotPerm.length) ? (' data-rotations="' + rotPerm.join(',') + '"') : '';

      for (var j = 0; j < cantidad; j++) {
        contadorId++;
        var elemId = 'p_' + contadorId + '_' + moldeId;

        svgParts.push('  <g id="g_' + elemId + '"' + rotAttr + '>');

        if (pieza.svgPath) {
          svgParts.push('    <path id="' + elemId + '" d="' + pieza.svgPath + '" fill="none" stroke="' + color + '" stroke-width="2" data-molde="' + moldeId + '"' + rotAttr + '/>');
        } else if (pieza.poligono && pieza.poligono.length > 0) {
          var pts = [];
          for (var k = 0; k < pieza.poligono.length; k++) {
            pts.push(pieza.poligono[k].x + ',' + pieza.poligono[k].y);
          }
          svgParts.push('    <polygon id="' + elemId + '" points="' + pts.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2" data-molde="' + moldeId + '"' + rotAttr + '/>');
        } else {
          var w = pieza.ancho || 200;
          var h = pieza.alto || 200;
          svgParts.push('    <rect id="' + elemId + '" x="10" y="10" width="' + w + '" height="' + h + '" fill="none" stroke="' + color + '" stroke-width="2" data-molde="' + moldeId + '"' + rotAttr + '/>');
        }

        svgParts.push('  </g>');
      }
    }

    svgParts.push('</svg>');
    return svgParts.join('\n');
  }

  /**
   * Ejecuta el nesting de una composición en un canvas.
   * 
   * @param {Array} piezas - Lista de piezas
   * @param {Object} canvas - {ancho, alto}
   * @param {Object} opcionesNesteo - {claveCache, configSvgNest, iteracionesMax, onProgreso}
   */
  function nestear(piezas, canvas, opcionesNesteo) {
    opcionesNesteo = opcionesNesteo || {};
    if (opciones.signal && opciones.signal.aborted) { var e = new Error('Optimización cancelada.'); e.name = 'AbortError'; return Promise.reject(e); }
    var claveCache = opcionesNesteo.claveCache || null;
    if (claveCache && cache) {
      var cacheado = cache.obtener(claveCache);
      if (cacheado) {
        return Promise.resolve(cacheado);
      }
    }

    var engineId = opcionesNesteo.engine || opciones.engine || 'svgnest';
    var rotCount = (opcionesNesteo.rotations !== undefined) ? opcionesNesteo.rotations : ((opcionesNesteo.configSvgNest && opcionesNesteo.configSvgNest.rotations) || configBase.rotations);
    var iterMax = opcionesNesteo.iteracionesMax || iteracionesMaxDefault;

    if (NestingTextil.nestOnce) {
      invocacionesReales++;
      var opts = {
        engine: engineId,
        fidelity: opcionesNesteo.fidelity || 'quick',
        iteracionesMax: iterMax,
        spacing: opcionesNesteo.spacing !== undefined ? opcionesNesteo.spacing : configBase.spacing,
        rotations: rotCount,
        signal: opciones.signal,
        timeBudgetMs: opciones.timeBudgetMs,
        useHoles: opcionesNesteo.useHoles ?? configBase.useHoles,
        exploreConcave: opcionesNesteo.exploreConcave ?? configBase.exploreConcave,
        onProgreso: opcionesNesteo.onProgreso
      };

      return NestingTextil.nestOnce(piezas, canvas, opts)
        .then(function(res) {
          if (claveCache && cache) {
            cache.guardar(claveCache, res);
          }
          return res;
        });
    }

    return new Promise(function(resolve, reject) {

      var svgString = construirSvg(piezas, canvas);
      var svgElement;
      try {
        svgElement = window.SvgNest.parsesvg(svgString);
      } catch (e) {
        reject(new Error('Error parseando geometría SVG: ' + e.message));
        return;
      }

      var binElement = svgElement.querySelector('rect#bin') || svgElement.querySelector('rect');
      if (!binElement) {
        reject(new Error('No se encontró el bin contenedor'));
        return;
      }
      window.SvgNest.setbin(binElement);

      // Combinar configuración para esta corrida específica
      var configActual = {};
      for (var k in configBase) {
        if (configBase.hasOwnProperty(k)) configActual[k] = configBase[k];
      }
      if (opcionesNesteo.configSvgNest) {
        for (var o in opcionesNesteo.configSvgNest) {
          if (opcionesNesteo.configSvgNest.hasOwnProperty(o)) {
            configActual[o] = opcionesNesteo.configSvgNest[o];
          }
        }
      }
      if (opcionesNesteo.rotations !== undefined) {
        configActual.rotations = opcionesNesteo.rotations;
      }
      if (opcionesNesteo.spacing !== undefined) {
        configActual.spacing = opcionesNesteo.spacing;
      }

      window.SvgNest.config(configActual);

      invocacionesReales++;
      var mejorResultado = null;
      var iterSinMejora = 0;
      var totalPiezasRequeridas = piezas.reduce(function(acc, p){ return acc + (p.cantidad_total || p.cantidad || 1); }, 0);

      window.SvgNest.start(
        function(progreso) {
          if (opcionesNesteo.onProgreso) {
            opcionesNesteo.onProgreso(progreso);
          }
        },
        function(svgList, porcentajeUso, piezasColocadas, totalPiezas) {
          var numColocadas = piezasColocadas || 0;
          var numTotal = totalPiezas || totalPiezasRequeridas;

          if (!svgList || svgList.length === 0) {
            iterSinMejora++;
          } else {
            var uso = porcentajeUso || 0;
            var desperdicio = Math.max(0, (1 - uso) * 100);

            if (mejorResultado === null || uso > mejorResultado.porcentaje_uso || numColocadas > mejorResultado.piezas_colocadas) {
              iterSinMejora = 0;
              var fits = (svgList.length === 1 && numColocadas === numTotal && numTotal > 0);

              mejorResultado = {
                svg_resultados: svgList,
                porcentaje_uso: uso,
                desperdicio_pct: desperdicio,
                piezas_colocadas: numColocadas,
                total_piezas: numTotal,
                no_colocadas: numTotal - numColocadas,
                lienzos_usados: svgList.length,
                fitsCompletely: fits
              };
            } else {
              iterSinMejora++;
            }
          }

          if (iterSinMejora >= iterMax) {
            window.SvgNest.stop();

            if (!mejorResultado) {
              mejorResultado = {
                svg_resultados: [],
                porcentaje_uso: 0,
                desperdicio_pct: 100,
                piezas_colocadas: 0,
                total_piezas: totalPiezasRequeridas,
                no_colocadas: totalPiezasRequeridas,
                lienzos_usados: 0,
                fitsCompletely: false
              };
            }

            if (claveCache && cache) {
              cache.guardar(claveCache, mejorResultado);
            }

            resolve(mejorResultado);
          }
        }
      );
    });
  }

  function estadisticas() {
    return {
      invocaciones_reales: invocacionesReales,
      cache: cache ? cache.estadisticas() : null
    };
  }

  return {
    nestear: nestear,
    construirSvg: construirSvg,
    estadisticas: estadisticas
  };
};

window.NestingTextil = NestingTextil;
