/* SVG units are millimetres. Never infer a cut from a utilization percentage. */
(function(root) {
  'use strict';
  var nt = root.NestingTextil = root.NestingTextil || {};
  function calcularBoundingBoxGlobalPiezas(sheet) {
    var source = sheet && sheet.resultado && sheet.resultado.svg_element;
    if (!source || typeof document === 'undefined') return null;
    var svg = source.cloneNode(true);
    svg.removeAttribute('style');
    svg.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;overflow:visible';
    document.body.appendChild(svg);
    try {
      var rootMatrix = svg.getCTM().inverse();
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, count = 0;
      // Bounding boxes of curves are conservative after rotation: never cut into a mold.
      svg.querySelectorAll('g path, g polygon, g rect, g circle, g ellipse').forEach(function(shape) {
        if (shape.classList.contains('hole') || shape.style.display === 'none') return;
        var box = shape.getBBox();
        if (!(box.width > 0 && box.height > 0)) return;
        var matrix = rootMatrix.multiply(shape.getCTM());
        [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]].forEach(function(p) {
          var point = svg.createSVGPoint(); point.x = p[0]; point.y = p[1];
          point = point.matrixTransform(matrix);
          minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
          maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
        });
        count++;
      });
      return count ? { minX: minX, minY: minY, maxX: maxX, maxY: maxY, width: maxX-minX, height: maxY-minY, totalPiezas: count } : null;
    } finally { svg.remove(); }
  }
  function calcularLargoMaximoUsado(sheet) {
    var height = sheet.canvas.alto || sheet.canvas.height;
    var box = calcularBoundingBoxGlobalPiezas(sheet);
    return box ? Math.min(height, Math.max(0, Math.ceil((box.maxY + (sheet.resultado.spacing_mm || 0)) * 1000) / 1000)) : height;
  }
  function validarUmbralDevolucion(value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) throw new Error('El umbral de devolución debe estar entre 0% y 100%.');
    return value;
  }
  function calcularDevolucionFranja(width, height, used, threshold, options) {
    options=options||{};
    var layers=options.capas??1;
    if(!Number.isSafeInteger(layers)||layers<1)throw new Error('La cantidad de capas debe ser un entero positivo.');
    threshold = validarUmbralDevolucion(threshold ?? 0);
    if (![width,height].every(function(n) { return Number.isFinite(n) && n > 0; }) || !Number.isFinite(used) || used < 0 || used > height) throw new Error('Dimensiones inválidas para evaluar la franja de tela.');
    var remaining = Math.max(0, height - used);
    var percent = remaining / height * 100;
    var area = remaining * width / 1e6;
    var allowed=(options.solo_una_capa!==true||layers===1) && options.tipo!=='fijo';
    var cut = allowed && remaining > 0 && percent >= threshold;
    return {
      eje_corte: 'y', largo_lienzo_mm: height, largo_usado_mm: used,
      franja_sobrante_mm: remaining, franja_pct: Number(percent.toFixed(2)),
      area_franja_m2: area, umbral_devolucion_pct:threshold, corte_devolucion:cut,
      capas:layers,devolucion_permitida:allowed,
      corte_30: cut, punto_corte_mm: cut ? used : null,
      area_devuelta_m2: cut ? area : 0,
      area_espacio_relleno_franja_m2: cut ? 0 : area,
      espacio_relleno_incluye_franja: !cut && remaining > 0
    };
  }
  function evaluarFranjaDevolucion(sheet, config) {
    config = config || {};
    return calcularDevolucionFranja(sheet.canvas.ancho || sheet.canvas.width, sheet.canvas.alto || sheet.canvas.height,
      sheet.canvas.tipo==='fijo'?(sheet.canvas.alto||sheet.canvas.height):calcularLargoMaximoUsado(sheet), config.franja_devolucion_min_pct ?? 0,
      {capas:sheet.repeticiones??sheet.repetitions??1,tipo:sheet.canvas.tipo,solo_una_capa:config.franja_solo_una_capa===true});
  }
  // Keep the saved-plan field and legacy API compatible; their names do not fix the threshold.
  function evaluarFranja30Porciento(sheet, anchoRolloMm, config) { return evaluarFranjaDevolucion(sheet,config); }
  var api = { calcularBoundingBoxGlobalPiezas: calcularBoundingBoxGlobalPiezas, calcularLargoMaximoUsado: calcularLargoMaximoUsado,
    validarUmbralDevolucion:validarUmbralDevolucion, calcularDevolucionFranja:calcularDevolucionFranja,
    evaluarFranjaDevolucion:evaluarFranjaDevolucion, evaluarFranja30Porciento: evaluarFranja30Porciento };
  Object.assign(nt, api); nt.evaluadorFranja = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
