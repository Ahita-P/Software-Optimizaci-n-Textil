(function(root) {
  'use strict';
  var nt = root.NestingTextil = root.NestingTextil || {};
  nt.crearMotorNesting = function(options) {
    options = options || {};
    var cache = options.cache || nt.crearCacheLayouts();
    var geometryMemo = nt.createGeometryMemo(options.geometryCache);
    var defaults = Object.assign({ spacing:2, rotations:4, populationSize:10, mutationRate:10, useHoles:false, exploreConcave:false }, options.configSvgNest);
    var calls = 0, elapsed = 0;
    function nestear(pieces, canvas, run) {
      run = run || {};
      var signal = run.signal || options.signal;
      if (signal && signal.aborted) {
        var error = new Error('Optimización cancelada.'); error.name='AbortError'; return Promise.reject(error);
      }
      var effective = Object.assign({}, defaults, run.configSvgNest, run, {
        engine:run.engine || options.engine || 'svgnest',
        iteracionesMax:run.iteracionesMax ?? options.iteracionesMax ?? 15,
        signal:signal, geometryMemo:geometryMemo
      });
      // Descriptive labels are not sufficient to prove a layout can be reused.
      var key = cache.generarClave(pieces, run.fabricId || '', canvas, effective);
      var cached = cache.obtener(key);
      if (cached) return Promise.resolve(cached);
      calls++;
      var start = performance.now();
      return nt.nestOnce(pieces, canvas, effective).then(function(result) {
        elapsed += performance.now() - start;
        // A heuristic failure remains retryable; cache only confirmed complete layouts.
        if (result.fitsCompletely) cache.guardar(key, result);
        return result;
      });
    }
    return {
      nestear:nestear, cache:cache,
      configuracion:Object.freeze(Object.assign({}, defaults, {engine:options.engine || 'svgnest',iteracionesMax:options.iteracionesMax ?? 15})),
      construirSvg:function(pieces, canvas) { return nt.SvgNestAdapter.buildInput(pieces, canvas).svg; },
      estadisticas:function() { return { invocaciones_reales:calls, tiempo_motor_ms:Math.round(elapsed), cache:cache.estadisticas(), geometria:geometryMemo.stats() }; }
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
