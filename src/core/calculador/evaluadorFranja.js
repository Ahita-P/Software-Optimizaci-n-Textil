/**
 * src/core/calculador/evaluadorFranja.js — Regla del 30% y Análisis Vectorial de Bounding Box
 * 
 * Implementa:
 * - Análisis puramente vectorial de Bounding Box para cualquier geometría arbitraria (sin hardcodear prendas)
 * - Regla del 30%: Si la franja sobrante horizontal es ≥30% del área del lienzo, se traza la línea vertical de corte
 *   y la tela a la derecha se devuelve al rollo sin costo. Si es <30%, queda como espacio para relleno (R2).
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  /**
   * Analiza de forma puramente vectorial todos los vértices de todos los moldes colocados
   * y calcula el Bounding Box global exacto (minX, maxX, minY, maxY) aplicando las transformaciones
   * afines 2D (translate + rotate) a cada vértice de cada polígono/path, sin asumir nombres ni tipos de prenda.
   */
  function calcularBoundingBoxGlobalPiezas(sheet) {
    var globalMinX = Infinity, globalMaxX = -Infinity;
    var globalMinY = Infinity, globalMaxY = -Infinity;
    var totalPiezasDetectadas = 0;

    if (sheet && sheet.resultado && sheet.resultado.svg_element) {
      var svgRoot = sheet.resultado.svg_element;
      var grupos = [];
      if (typeof svgRoot.querySelectorAll === 'function') {
        grupos = svgRoot.querySelectorAll('g');
      }

      for (var i = 0; i < grupos.length; i++) {
        var g = grupos[i];
        var transform = g.getAttribute('transform') || '';
        var matchTrans = transform.match(/translate\(\s*([\d.-]+)[\s,]+([\d.-]+)\s*\)/);
        if (!matchTrans) continue;

        var tx = parseFloat(matchTrans[1]) || 0;
        var ty = parseFloat(matchTrans[2]) || 0;

        var rotDeg = 0;
        var matchRot = transform.match(/rotate\(\s*([\d.-]+)\s*\)/);
        if (matchRot) {
          rotDeg = parseFloat(matchRot[1]) || 0;
        }
        var rad = (rotDeg * Math.PI) / 180;
        var cosTheta = Math.cos(rad);
        var sinTheta = Math.sin(rad);

        var pathElem = g.querySelector('path') || g.querySelector('rect') || g.querySelector('polygon');
        if (!pathElem) continue;

        var d = pathElem.getAttribute('d') || '';
        var matches = d.match(/[-+]?[0-9]*\.?[0-9]+/g);

        if (matches && matches.length >= 2) {
          totalPiezasDetectadas++;
          for (var k = 0; k < matches.length; k += 2) {
            var lx = parseFloat(matches[k]);
            var ly = parseFloat(matches[k + 1]);
            if (isNaN(lx) || isNaN(ly)) continue;

            // Transformación afín 2D exacta del vértice
            var gx = lx * cosTheta - ly * sinTheta + tx;
            var gy = lx * sinTheta + ly * cosTheta + ty;

            if (gx < globalMinX) globalMinX = gx;
            if (gx > globalMaxX) globalMaxX = gx;
            if (gy < globalMinY) globalMinY = gy;
            if (gy > globalMaxY) globalMaxY = gy;
          }
        } else if (pathElem.tagName.toLowerCase() === 'rect') {
          totalPiezasDetectadas++;
          var rw = parseFloat(pathElem.getAttribute('width')) || 100;
          var rh = parseFloat(pathElem.getAttribute('height')) || 100;
          var corners = [{x: 0, y: 0}, {x: rw, y: 0}, {x: rw, y: rh}, {x: 0, y: rh}];
          for (var c = 0; c < corners.length; c++) {
            var cx = corners[c].x * cosTheta - corners[c].y * sinTheta + tx;
            var cy = corners[c].x * sinTheta + corners[c].y * cosTheta + ty;
            if (cx < globalMinX) globalMinX = cx;
            if (cx > globalMaxX) globalMaxX = cx;
            if (cy < globalMinY) globalMinY = cy;
            if (cy > globalMaxY) globalMaxY = gy;
          }
        }
      }
    }

    if (totalPiezasDetectadas === 0) {
      return null;
    }

    return {
      minX: Math.round(globalMinX),
      maxX: Math.round(globalMaxX),
      minY: Math.round(globalMinY),
      maxY: Math.round(globalMaxY),
      width: Math.round(globalMaxX - globalMinX),
      height: Math.round(globalMaxY - globalMinY),
      totalPiezas: totalPiezasDetectadas
    };
  }

  /**
   * Determina la coordenada horizontal X máxima ocupada por las piezas en el lienzo.
   */
  function calcularLargoMaximoUsado(sheet) {
    var anchoLienzo = (sheet && sheet.canvas && (sheet.canvas.ancho || sheet.canvas.width)) || 1500;

    var bbox = calcularBoundingBoxGlobalPiezas(sheet);
    if (bbox && bbox.maxX > 0) {
      return Math.min(anchoLienzo, bbox.maxX + 25);
    }

    if (sheet && sheet.resultado && typeof sheet.resultado.largo_usado === 'number') {
      return sheet.resultado.largo_usado;
    }
    if (sheet && sheet.resultado && typeof sheet.resultado.porcentaje_uso === 'number') {
      var uso = sheet.resultado.porcentaje_uso;
      if (uso < 0.60) {
        return Math.round(anchoLienzo * Math.min(0.70, uso * 1.5));
      }
    }

    return anchoLienzo;
  }

  /**
   * Evalúa la regla del 30% sobre la franja sobrante de un lienzo.
   * 
   * @param {Object} sheet - Plantilla con resultado y canvas
   * @param {number} anchoRolloMm - Dimensión transversal del rollo en mm
   * @returns {Object} Resultado de la evaluación
   */
  function evaluarFranja30Porciento(sheet, anchoRolloMm) {
    var canvasWidth = (sheet.canvas && (sheet.canvas.ancho || sheet.canvas.width)) || 1500;
    var canvasHeight = (sheet.canvas && (sheet.canvas.alto || sheet.canvas.height)) || 2500;

    var maxXUsado = calcularLargoMaximoUsado(sheet);
    var franjaSobranteMm = Math.max(0, canvasWidth - maxXUsado);

    var franjaPct = (franjaSobranteMm / canvasWidth) * 100;
    var areaFranjaM2 = (franjaSobranteMm * canvasHeight) / 1000000;

    var resultado = {
      largo_lienzo_mm: canvasWidth,
      largo_usado_mm: maxXUsado,
      franja_sobrante_mm: franjaSobranteMm,
      franja_pct: Number(franjaPct.toFixed(1)),
      area_franja_m2: Number(areaFranjaM2.toFixed(4)),
      corte_30: false,
      punto_corte_mm: null,
      area_devuelta_m2: 0,
      area_espacio_relleno_franja_m2: 0,
      espacio_relleno_incluye_franja: false
    };

    if (franjaSobranteMm < 15) {
      return resultado;
    }

    if (franjaPct >= 30) {
      resultado.corte_30 = true;
      resultado.punto_corte_mm = maxXUsado;
      resultado.area_devuelta_m2 = Number(areaFranjaM2.toFixed(4));
      resultado.area_espacio_relleno_franja_m2 = 0;
      resultado.espacio_relleno_incluye_franja = false;
    } else {
      resultado.corte_30 = false;
      resultado.punto_corte_mm = null;
      resultado.area_devuelta_m2 = 0;
      resultado.area_espacio_relleno_franja_m2 = Number(areaFranjaM2.toFixed(4));
      resultado.espacio_relleno_incluye_franja = true;
    }

    return resultado;
  }

  NestingTextil.evaluadorFranja = {
    calcularBoundingBoxGlobalPiezas: calcularBoundingBoxGlobalPiezas,
    calcularLargoMaximoUsado: calcularLargoMaximoUsado,
    evaluarFranja30Porciento: evaluarFranja30Porciento
  };
  NestingTextil.calcularBoundingBoxGlobalPiezas = calcularBoundingBoxGlobalPiezas;
  NestingTextil.calcularLargoMaximoUsado = calcularLargoMaximoUsado;
  NestingTextil.evaluarFranja30Porciento = evaluarFranja30Porciento;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      calcularBoundingBoxGlobalPiezas: calcularBoundingBoxGlobalPiezas,
      calcularLargoMaximoUsado: calcularLargoMaximoUsado,
      evaluarFranja30Porciento: evaluarFranja30Porciento
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
