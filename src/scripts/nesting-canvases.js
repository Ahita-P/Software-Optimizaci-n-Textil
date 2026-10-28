/* Independent canvas settings. No packing-engine or catalog mutations. */
(function (root) {
  'use strict';
  function createCanvas(telaId, ancho, largo) {
    return { measurement:'gross', telaId: telaId, rollId:'', ancho: ancho, largo: largo, padding: 0, lateral: 2, superior: 2, inferior: 2, tipo: 'rollo', hilo: 'largo', respetarHilo: true, usarOrillos: true };
  }
  function createState() {
    return { active: 'principal', secondaryEnabled: false, principal: createCanvas('', 150, 250), secundaria: createCanvas('', 150, 250) };
  }
  function assigned(state,molds,secondaryIds) {
    var secondary=new Set((secondaryIds||[]).map(String));
    var counts={principal:0,secundaria:0};
    (molds||[]).forEach(m=>counts[secondary.has(String(m.id??m.molde_id))?'secundaria':'principal']++);
    var keys=Object.keys(counts).filter(key=>counts[key]>0);
    if(!keys.length)keys=['principal'];
    state.secondaryEnabled=counts.secundaria>0;
    if(!keys.includes(state.active))state.active=keys[0];
    return {counts,keys};
  }
  function geometry(canvas) {
    var width = canvas.ancho - (canvas.measurement==='useful' ? 0 : canvas.usarOrillos ? canvas.lateral*2 : 0);
    var height = canvas.largo - (canvas.measurement==='useful' ? 0 : canvas.superior+canvas.inferior);
    return { ancho: Math.max(0, width), largo: Math.max(0, height), area: Math.max(0, width) * Math.max(0, height) / 10000 };
  }
  function gross(canvas) {
    return canvas.measurement==='useful'
      ? {ancho:canvas.ancho+(canvas.usarOrillos?canvas.lateral:0),largo:canvas.largo+canvas.superior+canvas.inferior}
      : {ancho:canvas.ancho,largo:canvas.largo};
  }
  function forEditing(canvas) {
    var next=Object.assign({},canvas);
    if(canvas.measurement==='useful') {
      Object.assign(next,gross(canvas));
      next.lateral=canvas.lateral/2;
    }
    next.measurement='gross';
    return next;
  }
  function validate(canvas) {
    if (!Number.isFinite(canvas.ancho) || canvas.ancho < 50 || canvas.ancho > 400) return 'El ancho debe estar entre 50 y 400 cm.';
    if (!Number.isFinite(canvas.largo) || canvas.largo < 50 || canvas.largo > 5000) return 'El largo debe estar entre 50 y 5000 cm.';
    if (!Number.isFinite(canvas.padding)||canvas.padding<0) return 'La separación debe ser mayor o igual que cero.';
    if (['lateral', 'superior', 'inferior'].some(function (key) { return !Number.isFinite(canvas[key]) || canvas[key] < 0 || canvas[key] > 10; })) return 'Los márgenes deben estar entre 0 y 10 cm.';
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
      var physical=gross(config);
      var roll=fabric.rolls?.find(function(r){return String(r.id)===String(config.rollId);});
      var rollWidth=fabric.rolls?(roll?Number(roll.anchoRollo)*10:null):(fabric.ancho_cm==null?null:fabric.ancho_cm*10);
      var rollLength=fabric.rolls?(roll?Number(roll.longDisponible)*1000:0):(fabric.largo_cm||0)*10;
      result.telas[key] = { material_id: fabric.material_id, tipo:config.tipo, ancho: widthMm, alto: heightMm, largo_lienzo: heightMm,
        ancho_bruto_mm:physical.ancho*10,margen_largo_mm:(physical.largo-useful.largo)*10,
        rollo_id:roll?Number(roll.id):null,ancho_rollo_mm:rollWidth,longitud_disponible_rollo_mm:rollLength };
      var previous = result.materialCatalog[fabric.material_id] || {};
      result.materialCatalog[fabric.material_id] = Object.assign({}, previous, {
        nombre: fabric.nombre,
        densidad_kg_m2: fabric.gramaje_g / 1000,
        precio_por_m2: Number.isFinite(fabric.costo_m2) ? fabric.costo_m2 : fabric.precio_m / fabric.ancho_m,
        ancho_rollo: rollWidth,
        longitud_maxima_rollo: rollLength
      });
    });
    return result;
  }
  var api = { createState: createState, assigned:assigned, geometry: geometry, gross:gross, forEditing:forEditing, validate: validate, buildInput: buildInput };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DoliopCanvases = api;
})(typeof window !== 'undefined' ? window : globalThis);
