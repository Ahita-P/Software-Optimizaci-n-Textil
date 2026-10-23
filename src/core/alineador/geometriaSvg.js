/**
 * geometriaSvg.js — Primitivas geométricas y transformación vectorial SVG para alineador
 * 
 * Submódulo de src/core/alineadorBordes.js
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  var EPSILON = 1e-6;
  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  /**
   * Calcula un punto en una curva de Bezier cúbica en el parámetro t in [0, 1].
   */
  function puntoBezierCubico(p0, p1, p2, p3, t) {
    var u = 1 - t;
    var tt = t * t;
    var uu = u * u;
    var uuu = uu * u;
    var ttt = tt * t;
    return {
      x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
      y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y
    };
  }

  /**
   * Calcula un punto en una curva de Bezier cuadrática en el parámetro t in [0, 1].
   */
  function puntoBezierCuadratico(p0, p1, p2, t) {
    var u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
    };
  }

  /**
   * Parsea un svgPath y extrae todos los vértices como coordenadas absolutas.
   * Soporta: M, L, H, V, C, Q, Z (absolutos y relativos).
   * Cuando sampleCurves es true (por defecto para colisiones y uniones),
   * muestrea puntos a lo largo de las curvas para reflejar fielmente la silueta textil.
   * 
   * @param {string} svgPath - Cadena SVG path
   * @param {boolean} [sampleCurves=true] - Si true, muestrea puntos a lo largo de curvas
   * @returns {Array<{x: number, y: number}>} Lista de vértices en orden
   */
  function parsearVerticesSvg(svgPath, sampleCurves) {
    if (sampleCurves === undefined) sampleCurves = true;
    if (!svgPath || typeof svgPath !== 'string') return [];

    var vertices = [];
    var curX = 0, curY = 0;
    var startX = 0, startY = 0;

    // Tokenizar: separar letras de números
    var tokens = svgPath.match(/[a-df-zA-DF-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g);
    if (!tokens) return [];

    var i = 0;
    var cmd = '';

    while (i < tokens.length) {
      var t = tokens[i];

      if (/[a-zA-Z]/.test(t)) {
        cmd = t;
        i++;

        if (cmd === 'M') {
          curX = parseFloat(tokens[i]); i++;
          curY = parseFloat(tokens[i]); i++;
          startX = curX; startY = curY;
          vertices.push({ x: curX, y: curY });
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curX = parseFloat(tokens[i]); i++;
            curY = parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'm') {
          curX += parseFloat(tokens[i]); i++;
          curY += parseFloat(tokens[i]); i++;
          startX = curX; startY = curY;
          vertices.push({ x: curX, y: curY });
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curX += parseFloat(tokens[i]); i++;
            curY += parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'L') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curX = parseFloat(tokens[i]); i++;
            curY = parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'l') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curX += parseFloat(tokens[i]); i++;
            curY += parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'H') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curX = parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'h') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curX += parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'V') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curY = parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'v') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            curY += parseFloat(tokens[i]); i++;
            vertices.push({ x: curX, y: curY });
          }
        } else if (cmd === 'Z' || cmd === 'z') {
          if (Math.abs(curX - startX) > EPSILON || Math.abs(curY - startY) > EPSILON) {
            vertices.push({ x: startX, y: startY });
          }
          curX = startX;
          curY = startY;
        } else if (cmd === 'C') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            var p0 = { x: curX, y: curY };
            var p1 = { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
            var p2 = { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
            var p3 = { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
            if (sampleCurves) {
              var steps = 8;
              for (var s = 1; s <= steps; s++) {
                vertices.push(puntoBezierCubico(p0, p1, p2, p3, s / steps));
              }
            } else {
              vertices.push(p3);
            }
            curX = p3.x;
            curY = p3.y;
          }
        } else if (cmd === 'c') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            var p0rel = { x: curX, y: curY };
            var p1rel = { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) }; i += 2;
            var p2rel = { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) }; i += 2;
            var p3rel = { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) }; i += 2;
            if (sampleCurves) {
              var stepsRel = 8;
              for (var sr = 1; sr <= stepsRel; sr++) {
                vertices.push(puntoBezierCubico(p0rel, p1rel, p2rel, p3rel, sr / stepsRel));
              }
            } else {
              vertices.push(p3rel);
            }
            curX = p3rel.x;
            curY = p3rel.y;
          }
        } else if (cmd === 'Q' || cmd === 'q') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            var q0 = { x: curX, y: curY };
            var isRel = (cmd === 'q');
            var q1 = isRel ? { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) } : { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
            var q2 = isRel ? { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) } : { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
            if (sampleCurves) {
              var stepsQ = 6;
              for (var sq = 1; sq <= stepsQ; sq++) {
                vertices.push(puntoBezierCuadratico(q0, q1, q2, sq / stepsQ));
              }
            } else {
              vertices.push(q2);
            }
            curX = q2.x;
            curY = q2.y;
          }
        } else {
          i++;
        }
      } else {
        i++;
      }
    }

    return vertices;
  }

  /**
   * Normaliza un ángulo al rango [0, 360).
   */
  function normalizarAngulo(deg) {
    deg = deg % 360;
    if (deg < 0) deg += 360;
    return deg;
  }

  /**
   * Verifica si dos bordes son paralelos (misma dirección o dirección opuesta).
   */
  function sonParalelos(angulo1_deg, angulo2_deg, tolerancia_deg) {
    tolerancia_deg = tolerancia_deg || 1.0;
    var a1 = normalizarAngulo(angulo1_deg);
    var a2 = normalizarAngulo(angulo2_deg);

    var diff = Math.abs(a1 - a2);
    if (diff > 180) diff = 360 - diff;

    // Paralelos: diferencia ≈ 0° o ≈ 180°
    return (diff <= tolerancia_deg) || (Math.abs(diff - 180) <= tolerancia_deg);
  }

  /**
   * Rota un punto (px, py) alrededor del origen por el ángulo dado en grados.
   */
  function rotarPunto(px, py, angulo_deg) {
    var rad = angulo_deg * DEG_TO_RAD;
    var cos = Math.cos(rad);
    var sin = Math.sin(rad);
    return {
      x: px * cos - py * sin,
      y: px * sin + py * cos
    };
  }

  /**
   * Aplica una transformación (rotación + traslación) a un borde.
   * Retorna el borde en coordenadas globales.
   */
  function transformarBorde(borde, rotacion_deg, tx, ty) {
    var p1 = rotarPunto(borde.inicio.x, borde.inicio.y, rotacion_deg);
    var p2 = rotarPunto(borde.fin.x, borde.fin.y, rotacion_deg);

    p1.x += tx; p1.y += ty;
    p2.x += tx; p2.y += ty;

    var dx = p2.x - p1.x;
    var dy = p2.y - p1.y;
    var longitud = Math.sqrt(dx * dx + dy * dy);
    var angulo_rad = Math.atan2(dy, dx);

    return {
      inicio: p1,
      fin: p2,
      longitud: longitud,
      angulo_rad: angulo_rad,
      angulo_deg: angulo_rad * RAD_TO_DEG,
      normal: { x: dy / longitud, y: -dx / longitud }
    };
  }

  /**
   * Calcula la intersección de dos arrays de rotaciones permitidas.
   */
  function interseccionRotaciones(rotsA, rotsB) {
    if (!rotsA || !rotsB) return [0, 180];
    var resultado = [];
    for (var i = 0; i < rotsA.length; i++) {
      for (var j = 0; j < rotsB.length; j++) {
        if (rotsA[i] === rotsB[j]) {
          resultado.push(rotsA[i]);
        }
      }
    }
    return resultado.length > 0 ? resultado : [0];
  }

  var exportObj = {
    EPSILON: EPSILON,
    DEG_TO_RAD: DEG_TO_RAD,
    RAD_TO_DEG: RAD_TO_DEG,
    puntoBezierCubico: puntoBezierCubico,
    puntoBezierCuadratico: puntoBezierCuadratico,
    parsearVerticesSvg: parsearVerticesSvg,
    normalizarAngulo: normalizarAngulo,
    sonParalelos: sonParalelos,
    rotarPunto: rotarPunto,
    transformarBorde: transformarBorde,
    interseccionRotaciones: interseccionRotaciones
  };

  NestingTextil.geometriaSvg = exportObj;
  NestingTextil.parsearVerticesSvg = parsearVerticesSvg;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportObj;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
