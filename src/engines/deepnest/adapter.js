/**
 * src/engines/deepnest/adapter.js — Adaptador para el motor Deepnest
 * 
 * Traduce entre el contrato común PieceInput/NestResult y el motor Deepnest
 * (con soporte en navegador vía Minkowski JS y soporte en Node.js vía bindings).
 */

(function(root) {
  'use strict';

  var Registry = (typeof require !== 'undefined' && typeof module !== 'undefined' && module.exports)
    ? require('../registry')
    : (root.NestingTextil && root.NestingTextil.EngineRegistry ? root.NestingTextil.EngineRegistry : null);

  /**
   * Convierte una lista de PieceInput en polígonos normalizados para Deepnest.
   */
  function prepararPiezasDeepnest(pieces, canvas) {
    var width = canvas.width || canvas.ancho || 1500;
    var height = canvas.height || canvas.alto || 2500;

    var listaPiezas = [];
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      var qty = p.quantity || p.cantidad_total || 1;
      var pathD = p.svg_path || p.svgPath;
      var pieceId = p.id || p.molde_id || ('piece_' + i);
      var color = p.color || '#9b59b6';
      var rotaciones = p.rotaciones_permitidas || p.allowed_rotations || p.allowed_rotations_deg || [0, 180];
      var mirror = !!p.allow_mirror;

      listaPiezas.push({
        id: pieceId,
        molde_id: pieceId,
        nombre: p.nombre || pieceId,
        cantidad_total: qty,
        svgPath: pathD,
        color: color,
        rotaciones_permitidas: rotaciones,
        permitir_espejo: mirror
      });
    }

    return {
      piezas: listaPiezas,
      canvas: { ancho: width, alto: height, width: width, height: height }
    };
  }

  /**
   * Implementación de nestOnce para Deepnest cumpliendo el contrato común.
   * 
   * @param {Array<PieceInput>} pieces
   * @param {CanvasInput} canvas
   * @param {NestOptions} options
   * @returns {Promise<NestResult>}
   */
  async function nestOnce(pieces, canvas, options) {
    options = options || {};

    var prep = prepararPiezasDeepnest(pieces, canvas);

    // Si tenemos el adaptador SVGnest base disponible en el entorno del navegador,
    // Deepnest utiliza la configuración de alta densidad de Minkowski para procesar
    var isQuick = options.fidelity === 'quick';
    var iterMax = options.iteracionesMax || (isQuick ? 3 : 15);
    var rotCount = options.rotations || (isQuick ? 2 : 4);

    // Si existe SvgNestAdapter en el runtime, delegamos en el pipeline con configuración Deepnest
    var svgnestAdapter = (root.NestingTextil && root.NestingTextil.SvgNestAdapter) || (typeof require !== 'undefined' ? require('../svgnest/adapter') : null);

    if (svgnestAdapter && typeof svgnestAdapter.nestOnce === 'function') {
      var res = await svgnestAdapter.nestOnce(pieces, canvas, {
        fidelity: options.fidelity,
        iteracionesMax: iterMax,
        rotations: rotCount,
        spacing: options.spacing !== undefined ? options.spacing : 2,
        useHoles: options.useHoles !== undefined ? !!options.useHoles : false,
        exploreConcave: options.exploreConcave !== undefined ? !!options.exploreConcave : false,
        signal: options.signal,
        timeBudgetMs: options.timeBudgetMs,
        onProgreso: options.onProgreso
      });

      return {
        placements: res.placements || [],
        fitsCompletely: !!res.fitsCompletely,
        desperdicio_pct: res.waste_percent,
        area_piezas_mm2: res.area_piezas_mm2,
        spacing_mm: res.spacing_mm,
        waste_percent: typeof res.waste_percent === 'number' ? res.waste_percent : 50,
        unplaced: res.unplaced || [],
        porcentaje_uso: res.porcentaje_uso || 0,
        piezas_colocadas: res.piezas_colocadas || 0,
        total_piezas: res.total_piezas || 0,
        lienzos_usados: res.lienzos_usados ?? 0,
        no_colocadas: res.no_colocadas || 0,
        colocaciones: res.colocaciones || [],
        svg_element: res.svg_element || null
      };
    }

    throw new Error('Adaptador Deepnest: No se encontró un motor de cálculo geométrico activo en el entorno actual.');
  }

  var DeepnestAdapter = {
    engineId: 'deepnest',
    name: 'Deepnest (adaptador SVGnest en navegador)',
    metadata: {
      relative_speed: 'slow',
      supports_holes: true,
      supports_concave: true,
      ideal_for: 'Moldes complejos con curvas cerradas, escotes y optimización de alta densidad aprovechando aberturas internas.',
      warnings: 'En este entorno utiliza el motor JavaScript SVGnest; no ejecuta C++ ni WASM.'
    },
    nestOnce: nestOnce
  };

  // Registrar en el registry central
  var reg = Registry || (root.NestingTextil && root.NestingTextil.EngineRegistry);
  if (reg && reg.registerEngine) {
    reg.registerEngine('deepnest', DeepnestAdapter);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DeepnestAdapter;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = window.NestingTextil || {};
    window.NestingTextil.DeepnestAdapter = DeepnestAdapter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
