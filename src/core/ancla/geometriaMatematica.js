/**
 * src/core/ancla/geometriaMatematica.js — Utilidades Matemáticas y Geometría de Moldes
 * 
 * Funciones de cálculo numérico (MCD, MCM), distribución de rotaciones angulares,
 * cálculo de área vectorial para moldes y desempaquetado R15.
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  /**
   * Máximo Común Divisor (Algoritmo de Euclides).
   */
  function calcularMCD(a, b) {
    a = Math.abs(Math.round(a || 0));
    b = Math.abs(Math.round(b || 0));
    while (b) {
      var t = b;
      b = a % b;
      a = t;
    }
    return a || 1;
  }

  /**
   * Mínimo Común Múltiplo de dos enteros.
   */
  function calcularMCM(a, b) {
    a = Math.abs(Math.round(a || 0));
    b = Math.abs(Math.round(b || 0));
    if (!a || !b) return a || b || 1;
    return Math.round((a * b) / calcularMCD(a, b));
  }

  /**
   * Mínimo Común Múltiplo de un array de enteros.
   */
  function calcularMCMArray(arr) {
    if (!arr || !arr.length) return 1;
    var res = arr[0];
    for (var i = 1; i < arr.length; i++) {
      res = calcularMCM(res, arr[i]);
    }
    return res;
  }

  /**
   * Genera el array de rotaciones angulares según los grados de libertad deseados.
   */
  function calcularArrayRotaciones(numRots, fallback) {
    if (numRots === 2) return [0, 180];
    if (numRots === 4) return [0, 90, 180, 270];
    if (numRots === 8) return [0, 45, 90, 135, 180, 225, 270, 315];
    if (numRots === 12) return [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
    if (numRots === 24) {
      var rots24 = [];
      for (var a = 0; a < 360; a += 15) rots24.push(a);
      return rots24;
    }
    if (typeof numRots === 'number' && numRots > 0) {
      var step = 360 / numRots;
      var res = [];
      for (var s = 0; s < 360; s += step) res.push(Math.round(s));
      return res;
    }
    return fallback || [0, 180];
  }

  /**
   * Calcula el área geométrica de un molde en unidades cuadradas (mm²/px²).
   */
  function calcularAreaMolde(molde) {
    if (molde.areaCalculada) {
      return molde.areaCalculada;
    }

    var geomUtil = (typeof window !== 'undefined' && window.GeometryUtil) || 
      (typeof root !== 'undefined' && root.GeometryUtil) || null;
    var svgParser = (typeof window !== 'undefined' && window.SvgParser) || 
      (typeof root !== 'undefined' && root.SvgParser) || null;

    if (molde.poligono && Array.isArray(molde.poligono) && molde.poligono.length > 2 && geomUtil) {
      var a = Math.abs(geomUtil.polygonArea(molde.poligono));
      molde.areaCalculada = a;
      return a;
    }

    if (molde.svgPath && svgParser && geomUtil) {
      try {
        var dummySvg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="' + molde.svgPath + '"/></svg>';
        var parsed = svgParser.load(dummySvg);
        var poly = svgParser.polygonify(parsed.childNodes[0]);
        if (poly && poly.length > 2) {
          var a = Math.abs(geomUtil.polygonArea(poly));
          molde.areaCalculada = a;
          return a;
        }
      } catch (e) {}
    }

    var w = molde.ancho || 350;
    var h = molde.alto || 450;
    var a = w * h * 0.75;
    molde.areaCalculada = a;
    return a;
  }

  /**
   * Calcula el área total requerida por una sola unidad completa del producto.
   */
  function calcularAreaPorUnidad(moldesProducto) {
    var areaTotal = 0;
    for (var i = 0; i < moldesProducto.length; i++) {
      var m = moldesProducto[i];
      var qty = m.qty_per_unit || 1;
      var areaM = calcularAreaMolde(m);
      areaTotal += areaM * qty;
    }
    return areaTotal;
  }

  /**
   * R15: Desempaqueta Super-Moldes del resultado y anexa métricas R15 al layout.
   */
  function aplicarDesempaquetadoR15Helper(layoutResult, superMoldesMap, r15Activo) {
    if (!r15Activo || !superMoldesMap || Object.keys(superMoldesMap).length === 0 || !layoutResult) {
      return layoutResult;
    }

    if (NestingTextil.desempaquetarSuperMoldes) {
      var infoDesempaquetado = NestingTextil.desempaquetarSuperMoldes(layoutResult, superMoldesMap);
      if (NestingTextil.calcularMetricasCorteCompartido) {
        layoutResult.metricas_r15 = NestingTextil.calcularMetricasCorteCompartido(infoDesempaquetado);
      }
    }

    return layoutResult;
  }

  NestingTextil.calcularMCD = calcularMCD;
  NestingTextil.calcularMCM = calcularMCM;
  NestingTextil.calcularMCMArray = calcularMCMArray;
  NestingTextil.calcularArrayRotaciones = calcularArrayRotaciones;
  NestingTextil.calcularAreaMolde = calcularAreaMolde;
  NestingTextil.calcularAreaPorUnidad = calcularAreaPorUnidad;
  NestingTextil.aplicarDesempaquetadoR15 = aplicarDesempaquetadoR15Helper;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      calcularMCD: calcularMCD,
      calcularMCM: calcularMCM,
      calcularMCMArray: calcularMCMArray,
      calcularArrayRotaciones: calcularArrayRotaciones,
      calcularAreaMolde: calcularAreaMolde,
      calcularAreaPorUnidad: calcularAreaPorUnidad,
      aplicarDesempaquetadoR15: aplicarDesempaquetadoR15Helper
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
