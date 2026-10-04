(function(root) {
  'use strict';
  var nt = root.NestingTextil = root.NestingTextil || {};

  function boundedCache(options) {
    options = options || {};
    var maxEntries = options.maxEntries ?? 2048;
    var maxBytes = options.maxBytes ?? 32 * 1024 * 1024;
    var entries = new Map(), bytes = 0, hits = 0, misses = 0, evictions = 0;
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 0 || !Number.isSafeInteger(maxBytes) || maxBytes < 0) {
      throw new Error('Presupuesto de caché inválido.');
    }
    return {
      get: function(key) {
        var entry = entries.get(key);
        if (!entry) { misses++; return undefined; }
        hits++; entries.delete(key); entries.set(key, entry);
        return entry.value;
      },
      set: function(key, value) {
        var size = 2 * (key.length + JSON.stringify(value).length);
        var previous = entries.get(key);
        if (previous) { bytes -= previous.size; entries.delete(key); }
        if (!maxEntries || size > maxBytes) return;
        while (entries.size >= maxEntries || bytes + size > maxBytes) {
          var oldest = entries.keys().next().value;
          bytes -= entries.get(oldest).size; entries.delete(oldest); evictions++;
        }
        entries.set(key, { value: value, size: size }); bytes += size;
      },
      clear: function() { entries.clear(); bytes = 0; },
      stats: function() { return { entries:entries.size, bytes:bytes, hits:hits, misses:misses, evictions:evictions }; }
    };
  }

  // Exact coordinates, order and holes matter: the NFP uses the first vertex as its origin.
  function contour(polygon) {
    return [polygon.map(function(p) { return [p.x, p.y]; }), (polygon.children || []).map(contour)];
  }

  function createGeometryMemo(options) {
    var cache = boundedCache(options), signatures = new WeakMap(), ids = new Map();
    var requested = 0, computed = 0, duplicates = 0, reused = 0, timings = {};
    function signature(polygon) {
      var value = signatures.get(polygon);
      if (value === undefined) { value = JSON.stringify(contour(polygon)); signatures.set(polygon, value); }
      return value;
    }
    return {
      begin: function() { signatures = new WeakMap(); ids = new Map(); },
      end: function() { signatures = new WeakMap(); ids.clear(); },
      clear: function() { cache.clear(); signatures = new WeakMap(); ids.clear(); },
      noteStage: function(stage, ms) { timings[stage] = (timings[stage] || 0) + ms; },
      stats: function() {
        return Object.assign(cache.stats(), { requested:requested, computed:computed, duplicates:duplicates, reused:reused, timings_ms:Object.assign({},timings) });
      },
      prepare: function(paths, bin, rotations, config, previous) {
        paths.forEach(function(p) {
          var shape = signature(p);
          if (!ids.has(shape)) ids.set(shape, ids.size);
          p.nfp_id = ids.get(shape);
        });
        var pairs = [], next = Object.create(null), pending = new Map();
        var rules = JSON.stringify([config.spacing, config.curveTolerance, config.clipperScale, !!config.useHoles, !!config.exploreConcave]);
        function request(a, b, inside, ar, br) {
          requested++;
          var key = { A:inside ? -1 : a.nfp_id, B:b.nfp_id, inside:inside, Arotation:ar, Brotation:br };
          var localKey = JSON.stringify(key);
          if (Object.prototype.hasOwnProperty.call(next, localKey) || pending.has(localKey)) { duplicates++; return; }
          if (Object.prototype.hasOwnProperty.call(previous, localKey)) { next[localKey] = previous[localKey]; reused++; return; }
          var persistentKey = JSON.stringify([signature(a), signature(b), inside, ar, br, rules]);
          var cached = cache.get(persistentKey);
          if (cached !== undefined) { next[localKey] = cached; reused++; return; }
          pending.set(localKey, persistentKey);
          pairs.push({ A:a, B:b, key:key }); computed++;
        }
        paths.forEach(function(part, i) {
          request(bin, part, true, 0, rotations[i]);
          for (var j=0; j<i; j++) request(paths[j], part, false, rotations[j], rotations[i]);
        });
        return {
          pairs:pairs, cache:next,
          accept: function(nfp) {
            if (!nfp || !nfp.value) return;
            var localKey = JSON.stringify(nfp.key), persistentKey = pending.get(localKey);
            next[localKey] = nfp.value;
            if (persistentKey !== undefined) cache.set(persistentKey, nfp.value);
          }
        };
      }
    };
  }
  nt.createBoundedCache = boundedCache;
  nt.createGeometryMemo = createGeometryMemo;
  if (typeof module !== 'undefined' && module.exports) module.exports = { boundedCache:boundedCache, createGeometryMemo:createGeometryMemo, contour:contour };
})(typeof globalThis !== 'undefined' ? globalThis : this);
