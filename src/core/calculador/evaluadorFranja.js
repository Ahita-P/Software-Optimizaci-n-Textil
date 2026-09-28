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
    return box ? Math.min(height, Math.max(0, Math.ceil((box.maxY + (sheet.resultado.spacing_mm || 0) + 0.1) * 1000) / 1000)) : height;
  }
  function evaluarFranja30Porciento(sheet) {
    var width = sheet.canvas.ancho || sheet.canvas.width;
    var height = sheet.canvas.alto || sheet.canvas.height;
    var used = calcularLargoMaximoUsado(sheet);
    var remaining = Math.max(0, height - used);
    var percent = remaining / height * 100;
    var area = remaining * width / 1e6;
    var cut = remaining >= 15 && percent >= 30;
    return {
      eje_corte: 'y', largo_lienzo_mm: height, largo_usado_mm: used,
      franja_sobrante_mm: remaining, franja_pct: Number(percent.toFixed(2)),
      area_franja_m2: area, corte_30: cut, punto_corte_mm: cut ? used : null,
      area_devuelta_m2: cut ? area : 0,
      area_espacio_relleno_franja_m2: cut ? 0 : area,
      espacio_relleno_incluye_franja: !cut && remaining >= 15
    };
  }
  var api = { calcularBoundingBoxGlobalPiezas: calcularBoundingBoxGlobalPiezas, calcularLargoMaximoUsado: calcularLargoMaximoUsado, evaluarFranja30Porciento: evaluarFranja30Porciento };
  Object.assign(nt, api); nt.evaluadorFranja = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
