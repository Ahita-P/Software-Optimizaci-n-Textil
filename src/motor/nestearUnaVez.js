(function(root) {
  'use strict';
  var nt = root.NestingTextil = root.NestingTextil || {};
  var orientation = root.NestingOrientation || (typeof require==='function'?require('./orientacion'):null);
  var search = root.NestingSearch || (typeof require==='function'?require('./busquedaGenetica'):null);
  nt.crearMotorNesting = function(options) {
    options = options || {};
    var cache = options.cache || nt.crearCacheLayouts();
    var geometryMemo = nt.createGeometryMemo(options.geometryCache);
    var metadata = nt.EngineRegistry?.getEngineMetadata(options.engine || 'svgnest');
    var defaults = Object.assign({ spacing:2, rotations:4, populationSize:10, mutationRate:10, useHoles:metadata?.default_use_holes ?? false, exploreConcave:false }, options.configSvgNest);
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
      var policy;
      try {policy=orientation.policy(effective.orientacion_acomodo,canvas);}catch(error){return Promise.reject(error);}
      effective.placementOrientation=policy.edge;
      effective.placementObjective=policy.objective;
      effective.searchVersion=search?.version||'general-1';
      // Descriptive labels are not sufficient to prove a layout can be reused.
      var key = cache.generarClave(pieces, run.fabricId || '', canvas, effective);
      var cached = cache.obtener(key);
      if (cached) return Promise.resolve(cached);
      var {iteracionesMax,searchPhase,initialSearch,incumbent,...familyConfig}=effective;
      var familyKey='incumbent|'+cache.generarClave(pieces,run.fabricId||'',canvas,familyConfig);
      var previous=cache.obtener(familyKey);
      if(previous?.fitsCompletely){effective.incumbent=previous;effective.initialSearch=previous.search_state||[];}
      calls++;
      var start = performance.now();
      return nt.nestOnce(pieces, canvas, effective).then(function(result) {
        elapsed += performance.now() - start;
        // A heuristic failure remains retryable; cache only confirmed complete layouts.
        if (result.fitsCompletely) {cache.guardar(key, result);cache.guardar(familyKey,result);}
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
