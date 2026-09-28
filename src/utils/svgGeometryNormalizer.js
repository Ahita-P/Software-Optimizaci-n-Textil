/**
 * src/utils/svgGeometryNormalizer.js
 * Normalizador Geométrico y Sanitizador de SVGs Textiles.
 * 
 * - Detecta y compensa inversiones de coordenadas CAD (eje Y invertido, matrix(1 0 0 -1 ...)).
 * - Elimina metadatos pesados y perfiles ICC embebidos en base64 para reducir archivos de 5MB a ~2KB.
 * - Extrae siluetas vectoriales precisas (path d y viewBox) para el motor de Nesting.
 */

(function (root) {
  'use strict';

  /**
   * Detecta si un string SVG contiene transformaciones de reflejo vertical en Y.
   * Típico en exportaciones de CAD textil (Optitex, Lectra, Audaces, Gerber, Illustrator CAD).
   */
  function detectarInversionY(svgString) {
    if (!svgString) return false;
    var str = String(svgString);

    // 1. matrix(a, b, c, d, e, f) donde d es negativo
    var matrixMatches = str.match(/matrix\s*\(\s*[-+]?[0-9]*\.?[0-9]+\s*,\s*[-+]?[0-9]*\.?[0-9]+\s*,\s*[-+]?[0-9]*\.?[0-9]+\s*,\s*([-+]?[0-9]*\.?[0-9]+)/gi);
    if (matrixMatches) {
      for (var i = 0; i < matrixMatches.length; i++) {
        var parts = matrixMatches[i].replace(/matrix\s*\(/i, '').split(/[\s,]+/);
        if (parts.length >= 4) {
          var valD = parseFloat(parts[3]);
          if (!isNaN(valD) && valD < 0) return true;
        }
      }
    }

    // 2. scale(x, y) donde y es negativo
    var scaleMatches = str.match(/scale\s*\(\s*[-+]?[0-9]*\.?[0-9]+\s*,\s*([-+]?[0-9]*\.?[0-9]+)\s*\)/gi);
    if (scaleMatches) {
      for (var j = 0; j < scaleMatches.length; j++) {
        var sParts = scaleMatches[j].replace(/scale\s*\(/i, '').replace(/\)/, '').split(/[\s,]+/);
        if (sParts.length >= 2) {
          var sy = parseFloat(sParts[1]);
          if (!isNaN(sy) && sy < 0) return true;
        }
      }
    }

    return false;
  }

  /**
   * Extrae la matriz de transformación si existe en el SVG.
   */
  function extraerMatrixY(svgString) {
    if (!svgString) return null;
    var m = svgString.match(/matrix\s*\(\s*([-+]?[0-9]*\.?[0-9]+)[\s,]+([-+]?[0-9]*\.?[0-9]+)[\s,]+([-+]?[0-9]*\.?[0-9]+)[\s,]+([-+]?[0-9]*\.?[0-9]+)[\s,]+([-+]?[0-9]*\.?[0-9]+)[\s,]+([-+]?[0-9]*\.?[0-9]+)\s*\)/i);
    if (m) {
      return {
        a: parseFloat(m[1]),
        b: parseFloat(m[2]),
        c: parseFloat(m[3]),
        d: parseFloat(m[4]),
        e: parseFloat(m[5]),
        f: parseFloat(m[6])
      };
    }
    return null;
  }

  /**
   * Limpia metadatos, perfiles de color ICC embebidos en base64 y tags innecesarios.
   */
  function limpiarMetadatosSvg(svgString) {
    if (!svgString) return '';
    var str = String(svgString);

    // Remover etiquetas de perfiles de color (<color-profile ... />, <color-profile>...</color-profile>)
    str = str.replace(/<color-profile[\s\S]*?(\/>|<\/color-profile>)/gi, '');

    // Remover etiquetas de metadatos (<metadata[\s\S]*?<\/metadata>)
    str = str.replace(/<metadata[\s\S]*?<\/metadata>/gi, '');

    // Remover definiciones vacías o innecesarias
    str = str.replace(/<defs>\s*<\/defs>/gi, '');

    // Remover comentarios XML
    str = str.replace(/<!--[\s\S]*?-->/g, '');

    // Remover namespaces o atributos redundantes de Inkscape / Sodipodi
    str = str.replace(/\s*(?:inkscape|sodipodi|sketch):[a-z0-9_-]+="[^"]*"/gi, '');

    return str.trim();
  }

  /**
   * Extrae la geometría limpia del SVG (viewBox, path d, dimensiones aproximadas).
   */
  function extraerGeometriaLimpia(svgString) {
    var limpio = limpiarMetadatosSvg(svgString);
    var viewBox = '';
    var pathD = '';
    var widthCm = 40.0;
    var heightCm = 50.0;

    var matchVb = limpio.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
    if (matchVb) {
      viewBox = matchVb[1].trim();
      var vbParts = viewBox.split(/[\s,]+/).map(Number);
      if (vbParts.length === 4 && vbParts[2] > 0 && vbParts[3] > 0) {
        widthCm = Math.round((vbParts[2] / 10) * 10) / 10;
        heightCm = Math.round((vbParts[3] / 10) * 10) / 10;
      }
    }

    // Extraer el path principal o concatenar
    var matchD = limpio.match(/\bd\s*=\s*["']([^"']+)["']/i);
    if (matchD) {
      pathD = matchD[1].trim();
    }

    var matchW = limpio.match(/\bwidth\s*=\s*["']([0-9.]+)\s*(cm|mm|in|pt|px)?["']/i);
    var matchH = limpio.match(/\bheight\s*=\s*["']([0-9.]+)\s*(cm|mm|in|pt|px)?["']/i);
    if (matchW) {
      var wVal = parseFloat(matchW[1]);
      var unitW = (matchW[2] || 'px').toLowerCase();
      if (unitW === 'cm') widthCm = wVal;
      else if (unitW === 'mm') widthCm = wVal / 10;
      else if (unitW === 'in') widthCm = wVal * 2.54;
    }
    if (matchH) {
      var hVal = parseFloat(matchH[1]);
      var unitH = (matchH[2] || 'px').toLowerCase();
      if (unitH === 'cm') heightCm = hVal;
      else if (unitH === 'mm') heightCm = hVal / 10;
      else if (unitH === 'in') heightCm = hVal * 2.54;
    }

    return {
      viewBox: viewBox,
      pathD: pathD,
      widthCm: widthCm,
      heightCm: heightCm,
      svgLimpio: limpio
    };
  }

  /**
   * Normaliza completamente un SVG textil:
   * 1. Elimina metadatos e ICC.
   * 2. Detecta si contiene inversión vertical.
   * 3. Garantiza que el SVG y su viewBox se orienten hacia arriba.
   */
  function normalizarSvgTextil(svgString, opciones) {
    opciones = opciones || {};
    var color = opciones.color || '#38bdf8';
    var estaInvertido = detectarInversionY(svgString);
    var geo = extraerGeometriaLimpia(svgString);
    var limpio = geo.svgLimpio;

    var viewBox = geo.viewBox;
    if (!viewBox) {
      viewBox = '0 0 ' + Math.round(geo.widthCm * 10) + ' ' + Math.round(geo.heightCm * 10);
    }

    var pathD = geo.pathD;
    var vbParts = viewBox.split(/[\s,]+/).map(Number);
    var vbHeight = vbParts.length === 4 ? vbParts[3] : (geo.heightCm * 10);

    // Si está invertido con transform en un grupo, conservar la transformación en el grupo renderizado
    // o asegurar que se dibuje correctamente al derecho
    var svgNormalizado = '';
    if (estaInvertido) {
      // Re-encapsular limpiamente con el grupo de transformación que contrarresta la inversión
      var mat = extraerMatrixY(svgString);
      var transStr = mat ? 'matrix(' + mat.a + ' ' + mat.b + ' ' + mat.c + ' ' + mat.d + ' ' + mat.e + ' ' + mat.f + ')' : 'matrix(1 0 0 -1 0 ' + vbHeight + ')';
      svgNormalizado = '<svg viewBox="' + viewBox + '" preserveAspectRatio="xMidYMid meet" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<g transform="' + transStr + '">' +
          '<path d="' + pathD + '" fill="rgba(56,189,248,0.12)" stroke="' + color + '" stroke-width="2"/>' +
        '</g>' +
      '</svg>';
    } else {
      svgNormalizado = '<svg viewBox="' + viewBox + '" preserveAspectRatio="xMidYMid meet" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="' + pathD + '" fill="rgba(56,189,248,0.12)" stroke="' + color + '" stroke-width="2"/>' +
      '</svg>';
    }

    return {
      estaInvertido: estaInvertido,
      svgShape: svgNormalizado,
      svgPath: pathD,
      svgViewBox: viewBox,
      widthCm: geo.widthCm,
      heightCm: geo.heightCm
    };
  }

  var Normalizer = {
    detectarInversionY: detectarInversionY,
    limpiarMetadatosSvg: limpiarMetadatosSvg,
    extraerGeometriaLimpia: extraerGeometriaLimpia,
    normalizarSvgTextil: normalizarSvgTextil
  };

  root.DoliOpSvgNormalizer = Normalizer;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Normalizer;
  }
})(typeof window !== 'undefined' ? window : globalThis);
