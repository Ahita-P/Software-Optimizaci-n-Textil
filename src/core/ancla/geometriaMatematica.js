/**
 * src/core/ancla/geometriaMatematica.js — Utilidades Matemáticas y Geometría de Moldes
 * 
 * Funciones de cálculo numérico (MCD, MCM), distribución de rotaciones angulares,
 * cálculo de área vectorial para moldes y desempaquetado R15.
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};
  var areas = new Map();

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
    if (![a,b].every(function(n) { return Number.isSafeInteger(n) && n > 0; })) throw new Error('El MCM necesita capacidades enteras positivas.');
    var result = (a / calcularMCD(a,b)) * b;
    if (!Number.isSafeInteger(result)) throw new Error('El MCM supera el rango numérico seguro.');
    return result;
  }

  /**
   * Mínimo Común Múltiplo de un array de enteros.
   */
  function calcularMCMArray(arr) {
    if (!Array.isArray(arr) || !arr.length || !arr.every(function(n) { return Number.isSafeInteger(n) && n > 0; })) throw new Error('Faltan capacidades enteras positivas para sincronizar las telas.');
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
    var geomUtil = (typeof window !== 'undefined' && window.GeometryUtil) || 
      (typeof root !== 'undefined' && root.GeometryUtil) || null;
    var svgParser = (typeof window !== 'undefined' && window.SvgParser) || 
      (typeof root !== 'undefined' && root.SvgParser) || null;
    var tolerance = root.SvgNest && root.SvgNest.config ? root.SvgNest.config().curveTolerance : null;
    var key = JSON.stringify([molde.poligono, molde.svgPath, tolerance]);
    if (areas.has(key)) return areas.get(key);
    function remember(area) {
      if (!Number.isFinite(area) || area <= 0) throw new Error('No se pudo medir el contorno del molde ' + (molde.id || molde.molde_id || '') + '.');
      if (areas.size >= 256) areas.delete(areas.keys().next().value);
      areas.set(key,area); return area;
    }

    if (molde.poligono && Array.isArray(molde.poligono) && molde.poligono.length > 2 && geomUtil) {
      var a = Math.abs(geomUtil.polygonArea(molde.poligono));
      return remember(a);
    }

    if (molde.svgPath && svgParser && geomUtil) {
      try {
        var path = root.document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',molde.svgPath);
        var poly = svgParser.polygonify(path);
        if (poly && poly.length > 2) {
          var a = Math.abs(geomUtil.polygonArea(poly));
          return remember(a);
        }
      } catch (e) { throw new Error('No se pudo medir el molde ' + (molde.id || molde.molde_id || '') + ': ' + e.message); }
    }

    throw new Error('Falta una geometría medible para el molde ' + (molde.id || molde.molde_id || '') + '.');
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
    if(layoutResult.r15_desempaquetado)return layoutResult;

    if (NestingTextil.desempaquetarSuperMoldes) {
      layoutResult.superMoldesMap=superMoldesMap;
      var infoDesempaquetado = NestingTextil.desempaquetarSuperMoldes(layoutResult, superMoldesMap);
      layoutResult.r15_desempaquetado=true;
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
