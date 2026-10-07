/* Compatibility ID for the SVGnest holes profile, retained for saved configurations. */
(function(root) {
  'use strict';
  var commonjs = typeof module !== 'undefined' && module.exports;
  var registry = commonjs ? require('../registry') : root.NestingTextil?.EngineRegistry;

  async function nestOnce(pieces, canvas, options) {
    options = options || {};
    var base = root.NestingTextil?.SvgNestAdapter || (commonjs ? require('../svgnest/adapter') : null);
    if (!base || typeof base.nestOnce !== 'function') {
      throw new Error('SVGnest no está disponible para ejecutar el modo con huecos.');
    }
    var quick = options.fidelity === 'quick';
    return base.nestOnce(pieces, canvas, Object.assign({}, options, {
      iteracionesMax: options.iteracionesMax ?? (quick ? 3 : 15),
      rotations: options.rotations ?? (quick ? 2 : 4),
      spacing: options.spacing ?? 2,
      useHoles: options.useHoles ?? true,
      exploreConcave: options.exploreConcave ?? false
    }));
  }

  var adapter = {
    engineId: 'deepnest',
    name: 'SVGnest · con huecos',
    metadata: {
      backend: 'svgnest-js',
      native: false,
      default_use_holes: true,
      supports_holes: true,
      supports_concave: true,
      ideal_for: 'Busca posiciones también dentro de aberturas reales de los moldes, respetando sus giros y la separación de corte.',
      warnings: 'El identificador deepnest es un perfil de compatibilidad de SVGnest; no ejecuta el Deepnest original.'
    },
    nestOnce: nestOnce
  };
  if (registry) registry.registerEngine('deepnest', adapter);
  if (commonjs) module.exports = adapter;
  if (typeof window !== 'undefined') {
    window.NestingTextil = window.NestingTextil || {};
    window.NestingTextil.DeepnestAdapter = adapter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
