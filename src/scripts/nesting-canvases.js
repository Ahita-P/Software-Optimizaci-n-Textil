/* Independent canvas settings. No packing-engine or catalog mutations. */
(function (root) {
  'use strict';
  function createCanvas(telaId, ancho, largo) {
    return { telaId: telaId, ancho: ancho, largo: largo, padding: 2, lateral: 2, superior: 2, inferior: 2, tipo: 'rollo', hilo: 'largo', respetarHilo: true, usarOrillos: true };
  }
  function createState() {
    return { active: 'principal', secondaryEnabled: false, principal: createCanvas('', 150, 250), secundaria: createCanvas('', 150, 250) };
  }
  function geometry(canvas) {
    var width = canvas.ancho - (canvas.usarOrillos ? canvas.lateral * 2 : 0) - canvas.padding;
    var height = canvas.largo - canvas.superior - canvas.inferior - canvas.padding;
    return { ancho: Math.max(0, width), largo: Math.max(0, height), area: Math.max(0, width) * Math.max(0, height) / 10000 };
  }
  function validate(canvas) {
    if (!Number.isFinite(canvas.ancho) || canvas.ancho < 50 || canvas.ancho > 400) return 'El ancho debe estar entre 50 y 400 cm.';
    if (!Number.isFinite(canvas.largo) || canvas.largo < 50 || canvas.largo > 5000) return 'El largo debe estar entre 50 y 5000 cm.';
    if (['padding', 'lateral', 'superior', 'inferior'].some(function (key) { return !Number.isFinite(canvas[key]) || canvas[key] < 0 || canvas[key] > 10; })) return 'La separación y los márgenes deben estar entre 0 y 10 cm.';
    var usable = geometry(canvas);
    if (usable.ancho < 20 || usable.largo < 20) return 'Los márgenes deben dejar al menos 20 × 20 cm útiles.';
    return '';
  }
  function buildInput(state, fabrics, catalog, includeSecondary) {
    var result = { telas: {}, materialCatalog: Object.assign({}, catalog) };
    var keys=Array.isArray(includeSecondary)?[...new Set(includeSecondary)]:(includeSecondary ? ['principal', 'secundaria'] : ['principal']);
    if(!keys.length || keys.some(function(k){return !['principal','secundaria'].includes(k);}))throw new Error('Faltan destinos de corte activos.');
    keys.forEach(function(key) {
      var config = state[key];
      var error = validate(config);
      if (error) throw new Error(error);
      var fabric = fabrics.find(function(item) { return item.id === config.telaId; });
      if (!fabric) throw new Error('Selecciona una tela disponible para cada lienzo.');
      var useful = geometry(config);
      var widthMm = Number((useful.ancho * 10).toFixed(6));
      var heightMm = Number((useful.largo * 10).toFixed(6));
      result.telas[key] = { material_id: fabric.material_id, ancho: widthMm, alto: heightMm, largo_lienzo: heightMm,
        ancho_bruto_mm:config.ancho*10,margen_largo_mm:(config.largo-useful.largo)*10 };
      var previous = result.materialCatalog[fabric.material_id] || {};
      result.materialCatalog[fabric.material_id] = Object.assign({}, previous, {
        nombre: fabric.nombre,
        densidad_kg_m2: fabric.gramaje_g / 1000,
        precio_por_m2: Number.isFinite(fabric.costo_m2) ? fabric.costo_m2 : fabric.precio_m / fabric.ancho_m,
        ancho_rollo: config.ancho * 10,
        longitud_maxima_rollo: Math.max(previous.longitud_maxima_rollo || 0, config.largo * 10, (fabric.largo_cm || 0) * 10)
      });
    });
    return result;
  }
  var api = { createState: createState, geometry: geometry, validate: validate, buildInput: buildInput };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DoliopCanvases = api;
})(typeof window !== 'undefined' ? window : globalThis);
