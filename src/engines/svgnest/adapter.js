/**
 * src/engines/svgnest/adapter.js — Adaptador para el motor SVGnest
 * 
 * Traduce entre el contrato común PieceInput/NestResult y el motor SVGnest.
 */

(function(root) {
  'use strict';

  var Registry = (typeof require !== 'undefined' && typeof module !== 'undefined' && module.exports)
    ? require('../registry')
    : (root.NestingTextil && root.NestingTextil.EngineRegistry ? root.NestingTextil.EngineRegistry : null);

  /**
   * Genera el SVG contenedor con offsets espaciales para SVGnest.
   */
  function construirSvgParaSvgNest(pieces, canvas) {
    var width = canvas.width || canvas.ancho || 1500;
    var height = canvas.height || canvas.alto || 2500;

    var svgParts = [];
    svgParts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">');
    svgParts.push('  <rect id="bin" x="0" y="0" width="' + width + '" height="' + height + '" fill="#ffffff" stroke="#2c3e50" stroke-width="3"/>');

    var contador = 0;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      var qty = p.quantity || p.cantidad_total || 1;
      var pathD = p.svg_path || p.svgPath;
      var pieceId = p.id || p.molde_id || ('piece_' + i);
      var color = p.color || '#3498db';

      var rotPerm = p.rotaciones_permitidas || p.allowed_rotations || p.allowed_rotations_deg || null;
      var rotAttr = (rotPerm && rotPerm.length) ? (' data-rotations="' + rotPerm.join(',') + '"') : '';

      for (var j = 0; j < qty; j++) {
        contador++;
        var elemId = 'p_' + contador + '_' + pieceId;

        svgParts.push('  <g id="g_' + elemId + '"' + rotAttr + '>');
        if (pathD) {
          svgParts.push('    <path id="' + elemId + '" d="' + pathD + '" fill="' + color + '" fill-opacity="0.25" stroke="' + color + '" stroke-width="2" data-piece-id="' + pieceId + '"' + rotAttr + '/>');
        } else {
          var w = p.width || 200;
          var h = p.height || 200;
          svgParts.push('    <rect id="' + elemId + '" x="0" y="0" width="' + w + '" height="' + h + '" fill="' + color + '" fill-opacity="0.25" stroke="' + color + '" stroke-width="2" data-piece-id="' + pieceId + '"' + rotAttr + '/>');
        }
        svgParts.push('  </g>');
      }
    }

    svgParts.push('</svg>');
    return {
      svgString: svgParts.join('\n'),
      totalPiezasRequeridas: contador
    };
  }

  /**
   * Implementación de nestOnce para SVGnest cumpliendo el contrato común.
   * 
   * @param {Array<PieceInput>} pieces
   * @param {CanvasInput} canvas
   * @param {NestOptions} options
   * @returns {Promise<NestResult>}
   */
  function nestOnce(pieces, canvas, options) {
    options = options || {};

    return new Promise(function(resolve, reject) {
      if (typeof window === 'undefined' || !window.SvgNest) {
        reject(new Error('SVGnest no está inicializado en el entorno global (window.SvgNest no disponible).'));
        return;
      }

      var width = canvas.width || canvas.ancho || 1500;
      var height = canvas.height || canvas.alto || 2500;
      var canvasNorm = { ancho: width, alto: height, width: width, height: height };

      var infoSvg = construirSvgParaSvgNest(pieces, canvasNorm);
      var svgElement;

      try {
        svgElement = window.SvgNest.parsesvg(infoSvg.svgString);
      } catch (e) {
        reject(new Error('Error parseando geometría en adaptador SVGnest: ' + e.message));
        return;
      }

      var binElement = svgElement.querySelector('rect#bin') || svgElement.querySelector('rect');
      if (!binElement) {
        reject(new Error('Adaptador SVGnest: No se encontró el bin contenedor en el SVG.'));
        return;
      }
      window.SvgNest.setbin(binElement);

      // Configuración de fidelidad
      var isQuick = options.fidelity === 'quick';
      var iterMax = options.iteracionesMax || (isQuick ? 3 : 15);
      var rotCount = options.rotations || (isQuick ? 2 : 4);

      var nestConfig = {
        spacing: options.spacing !== undefined ? options.spacing : 2,
        rotations: rotCount,
        populationSize: isQuick ? 6 : 10,
        mutationRate: 10,
        useHoles: options.useHoles !== undefined ? !!options.useHoles : false,
        exploreConcave: options.exploreConcave !== undefined ? !!options.exploreConcave : false,
        iteracionesMax: iterMax
      };

      window.SvgNest.config(nestConfig);

      var mejorResultado = null;
      var iterSinMejora = 0;
      var totalPiezas = infoSvg.totalPiezasRequeridas;

      window.SvgNest.start(
        function(progreso) {
          if (options.onProgreso) options.onProgreso(progreso);
        },
        function(svgList, porcentajeUso, piezasColocadas, totalPz) {
          var numColocadas = piezasColocadas || 0;
          var numTotal = totalPz || totalPiezas;

          if (!svgList || svgList.length === 0) {
            iterSinMejora++;
          } else {
            var uso = porcentajeUso || 0;
            if (mejorResultado === null || uso > mejorResultado.porcentaje_uso || numColocadas > mejorResultado.piezas_colocadas) {
              iterSinMejora = 0;
              var fits = (svgList.length === 1 && numColocadas === numTotal && numTotal > 0);

              // Extraer placements normalizados
              var placements = [];
              var svgFinal = svgList[0];
              var grupos = svgFinal.querySelectorAll('g');
              for (var g = 0; g < grupos.length; g++) {
                var elemG = grupos[g];
                var trans = elemG.getAttribute('transform');
                if (!trans) continue;
                var pathChild = elemG.querySelector('[data-piece-id]') || elemG.querySelector('path') || elemG.querySelector('rect');
                var pieceId = pathChild ? (pathChild.getAttribute('data-piece-id') || pathChild.getAttribute('id') || 'p_' + g) : 'p_' + g;

                var posX = 0, posY = 0, rotDeg = 0;
                var matchTrans = trans.match(/translate\(\s*([\d.-]+)[\s,]+([\d.-]+)\s*\)/);
                if (matchTrans) {
                  posX = parseFloat(matchTrans[1]) || 0;
                  posY = parseFloat(matchTrans[2]) || 0;
                }
                var matchRot = trans.match(/rotate\(\s*([\d.-]+)\s*\)/);
                if (matchRot) {
                  rotDeg = parseFloat(matchRot[1]) || 0;
                }

                placements.push({
                  piece_id: pieceId,
                  x: posX,
                  y: posY,
                  rotation_deg: rotDeg,
                  mirrored: false
                });
              }

              // Calcular unplaced IDs
              var unplaced = [];
              if (numColocadas < numTotal) {
                var colocadasCount = placements.length;
                for (var u = colocadasCount; u < numTotal; u++) {
                  unplaced.push('unplaced_' + u);
                }
              }

              mejorResultado = {
                placements: placements,
                fitsCompletely: fits,
                waste_percent: Math.max(0, Math.min(100, (1 - uso) * 100)),
                unplaced: unplaced,
                porcentaje_uso: uso,
                piezas_colocadas: numColocadas,
                total_piezas: numTotal,
                lienzos_usados: svgList.length,
                no_colocadas: Math.max(0, numTotal - numColocadas),
                colocaciones: svgList,
                svg_element: svgList[0]
              };
            } else {
              iterSinMejora++;
            }
          }

          // Criterio de parada
          if (iterSinMejora >= iterMax) {
            window.SvgNest.stop();
            if (mejorResultado) {
              resolve(mejorResultado);
            } else {
              resolve({
                placements: [],
                fitsCompletely: false,
                waste_percent: 100,
                unplaced: pieces.map(function(p){ return p.id || 'unknown'; }),
                porcentaje_uso: 0,
                piezas_colocadas: 0,
                total_piezas: totalPiezas,
                lienzos_usados: 0,
                no_colocadas: totalPiezas
              });
            }
          }
        }
      );
    });
  }

  var SvgNestAdapter = {
    engineId: 'svgnest',
    name: 'SVGnest (Javascript Nativo)',
    metadata: {
      relative_speed: 'fast',
      supports_holes: false,
      supports_concave: false,
      ideal_for: 'Producción rápida, lotes grandes, piezas convexas y pruebas ágiles.',
      warnings: 'No aprovecha aberturas internas de piezas grandes.'
    },
    nestOnce: nestOnce
  };

  // Registrar automáticamente en el registry si está disponible
  var reg = Registry || (root.NestingTextil && root.NestingTextil.EngineRegistry);
  if (reg && reg.registerEngine) {
    reg.registerEngine('svgnest', SvgNestAdapter);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SvgNestAdapter;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = window.NestingTextil || {};
    window.NestingTextil.SvgNestAdapter = SvgNestAdapter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
