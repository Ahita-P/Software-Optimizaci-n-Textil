(function(root) {
  'use strict';
  var nt = root.NestingTextil = root.NestingTextil || {};
  function clone(value, seen) {
    if (!value || typeof value !== 'object') return value;
    if (typeof value.cloneNode === 'function') return value.cloneNode(true);
    seen = seen || new WeakMap();
    if (seen.has(value)) return seen.get(value);
    var result = Array.isArray(value) ? [] : {};
    seen.set(value, result);
    Object.keys(value).forEach(function(key) { result[key] = clone(value[key], seen); });
    return result;
  }
  function rules(config) {
    config = config || {};
    return Object.keys(config).sort().filter(function(key) {
      return !['signal','geometryMemo','onProgreso','onLog','claveCache'].includes(key) && typeof config[key] !== 'function';
    }).map(function(key) { return [key, config[key]]; });
  }
  function composition(pieces) {
    return pieces.map(function(p) {
      return [p.id ?? p.molde_id, p.quantity ?? p.cantidad_total ?? p.cantidad ?? 1, p.qty_per_unit ?? 1,
        p.svg_path ?? p.svgPath, p.poligono, p.ancho_mm ?? p.ancho, p.alto_mm ?? p.alto,
        p.rotaciones_permitidas ?? p.allowed_rotations_deg ?? p.allowed_rotations,
        !!p.permitir_espejo, p.color, p.fabric_id, p.fixedPosition];
    });
  }
  nt.crearCacheLayouts = function(options) {
    var layouts = new Map(), capacities = new Map(), hits=0, misses=0;
    var maxEntries = options && options.maxEntries !== undefined ? options.maxEntries : 64;
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 0) throw new Error('Presupuesto de caché inválido.');
    function put(map, key, value) {
      if (!maxEntries) return;
      map.delete(key);
      while (map.size >= maxEntries) map.delete(map.keys().next().value);
      map.set(key, clone(value));
    }
    function get(map, key) {
      if (!map.has(key)) { misses++; return null; }
      hits++; var value=map.get(key); map.delete(key); map.set(key,value); return clone(value);
    }
    return {
      generarClave:function(pieces, fabric, canvas, config) {
        return JSON.stringify([fabric, canvas.width ?? canvas.ancho, canvas.height ?? canvas.alto, canvas.tipo, composition(pieces), rules(config)]);
      },
      generarClaveProducto:function(product, quantity, fabric, config) { return JSON.stringify([product,quantity,fabric,rules(config)]); },
      obtener:function(key) { return get(layouts,key); },
      guardar:function(key,value) { put(layouts,key,value); },
      existe:function(key) { return layouts.has(key); },
      obtenerCapacidad:function(product,key) { return get(capacities, JSON.stringify([product,key])); },
      guardarCapacidad:function(product,key,value) { put(capacities, JSON.stringify([product,key]),value); },
      estadisticas:function() { return { entradas_layouts:layouts.size, entradas_capacidades:capacities.size, aciertos:hits, fallos:misses }; },
      limpiar:function() { layouts.clear(); capacities.clear(); hits=0; misses=0; }
    };
  };
  nt.layoutCacheInput = function(pieces, canvas, fabric, config) {
    return JSON.stringify([fabric,canvas.ancho,canvas.alto,canvas.tipo,composition(pieces),rules(config)]);
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = { create:nt.crearCacheLayouts, input:nt.layoutCacheInput };
})(typeof globalThis !== 'undefined' ? globalThis : this);
