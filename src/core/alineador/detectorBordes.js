/**
 * detectorBordes.js — Extracción y fusión colineal de bordes rectos textiles
 * 
 * Submódulo de src/core/alineadorBordes.js
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  var geom = null;
  if (typeof require === 'function') {
    try { geom = require('./geometriaSvg'); } catch(e) {}
  }

  function getGeom() {
    return geom || NestingTextil.geometriaSvg || {};
  }

  var EPSILON = 1e-6;
  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  var CONFIG_DEFAULT = {
    min_edge_length_mm: 50,
    tolerance_angle_deg: 1.0
  };

  /**
   * Determina si un segmento entre dos vértices proviene de un comando 
   * lineal (L, H, V, Z, M implícito) o de un comando curvo (C, Q, S, A).
   * 
   * @param {string} svgPath
   * @returns {Array<boolean>} esLineal[i] = true si el segmento vértice[i] -> vértice[i+1] es lineal
   */
  function detectarSegmentosLineales(svgPath) {
    if (!svgPath || typeof svgPath !== 'string') return [];

    var lineales = [];
    var tokens = svgPath.match(/[a-df-zA-DF-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g);
    if (!tokens) return [];

    var i = 0;
    var cmd = '';

    while (i < tokens.length) {
      var t = tokens[i];

      if (/[a-zA-Z]/.test(t)) {
        cmd = t;
        i++;

        if (cmd === 'M' || cmd === 'm') {
          i++; i++; // x, y
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++;
            lineales.push(true);
          }
        } else if (cmd === 'L' || cmd === 'l') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++;
            lineales.push(true);
          }
        } else if (cmd === 'H' || cmd === 'h') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++;
            lineales.push(true);
          }
        } else if (cmd === 'V' || cmd === 'v') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++;
            lineales.push(true);
          }
        } else if (cmd === 'Z' || cmd === 'z') {
          lineales.push(true);
        } else if (cmd === 'C' || cmd === 'c') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++; // cp1
            i++; i++; // cp2
            i++; i++; // endpoint
            lineales.push(false);
          }
        } else if (cmd === 'Q' || cmd === 'q') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++;
            i++; i++;
            lineales.push(false);
          }
        } else if (cmd === 'S' || cmd === 's') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++;
            i++; i++;
            lineales.push(false);
          }
        } else {
          i++;
          lineales.push(false);
        }
      } else {
        i++;
      }
    }

    return lineales;
  }

  /**
   * Fusiona segmentos colineales contiguos que tengan la misma orientación (tolerancia angular).
   * Maneja tanto segmentos intermedios (piquetes, marcas de centro CAD) como el cierre cíclico (wrap-around Z).
   * 
   * @param {Array<Object>} segmentos - Lista de segmentos { inicio, fin, dx, dy, longitud, esLineal }
   * @param {number} [tolDeg=1.0] - Tolerancia angular en grados
   * @returns {Array<Object>} Segmentos consolidados
   */
  function fusionarSegmentosColineales(segmentos, tolDeg) {
    if (!segmentos || segmentos.length < 2) return segmentos || [];
    tolDeg = tolDeg || 1.0;
    var minCos = Math.cos(tolDeg * DEG_TO_RAD);

    var fusionados = [];
    var actual = Object.assign({}, segmentos[0]);

    for (var i = 1; i < segmentos.length; i++) {
      var sig = segmentos[i];

      if (actual.esLineal && sig.esLineal && actual.longitud > EPSILON && sig.longitud > EPSILON) {
        var u1x = actual.dx / actual.longitud;
        var u1y = actual.dy / actual.longitud;
        var u2x = sig.dx / sig.longitud;
        var u2y = sig.dy / sig.longitud;
        var dot = u1x * u2x + u1y * u2y;

        if (dot >= minCos) {
          actual.fin = { x: sig.fin.x, y: sig.fin.y };
          actual.dx = actual.fin.x - actual.inicio.x;
          actual.dy = actual.fin.y - actual.inicio.y;
          actual.longitud = Math.sqrt(actual.dx * actual.dx + actual.dy * actual.dy);
          continue;
        }
      }

      fusionados.push(actual);
      actual = Object.assign({}, sig);
    }
    fusionados.push(actual);

    // Verificar cierre wrap-around
    if (fusionados.length >= 2) {
      var primero = fusionados[0];
      var ultimo = fusionados[fusionados.length - 1];

      if (primero.esLineal && ultimo.esLineal && primero.longitud > EPSILON && ultimo.longitud > EPSILON) {
        var distTouch = Math.hypot(ultimo.fin.x - primero.inicio.x, ultimo.fin.y - primero.inicio.y);
        if (distTouch < 0.2) {
          var uPx = primero.dx / primero.longitud;
          var uPy = primero.dy / primero.longitud;
          var uUx = ultimo.dx / ultimo.longitud;
          var uUy = ultimo.dy / ultimo.longitud;
          var dotWrap = uPx * uUx + uPy * uUy;

          if (dotWrap >= minCos) {
            primero.inicio = { x: ultimo.inicio.x, y: ultimo.inicio.y };
            primero.dx = primero.fin.x - primero.inicio.x;
            primero.dy = primero.fin.y - primero.inicio.y;
            primero.longitud = Math.sqrt(primero.dx * primero.dx + primero.dy * primero.dy);
            fusionados.pop();
          }
        }
      }
    }

    return fusionados;
  }

  /**
   * Extrae todos los bordes rectos de un svgPath que superen la longitud mínima.
   * 
   * @param {string} svgPath - Cadena SVG path del molde
   * @param {number} minLengthMm - Longitud mínima en mm para considerar alineable
   * @returns {Array<Object>} Lista de bordes: { inicio, fin, longitud, angulo_rad, angulo_deg, normal }
   */
  function extraerBordesRectos(svgPath, minLengthMm) {
    minLengthMm = minLengthMm || CONFIG_DEFAULT.min_edge_length_mm;

    var parseVertices = (getGeom().parsearVerticesSvg) || NestingTextil.parsearVerticesSvg;
    var vertices = parseVertices(svgPath, false);
    if (vertices.length < 2) return [];
    var signedArea=vertices.reduce(function(sum,p,i){var q=vertices[(i+1)%vertices.length];return sum+p.x*q.y-q.x*p.y;},0);
    var winding=signedArea<0?-1:1;

    var lineales = detectarSegmentosLineales(svgPath);

    // 1. Construir segmentos primitivos entre vértices
    var segmentosPrimitivos = [];
    var numSegmentos = vertices.length - 1;

    for (var i = 0; i < numSegmentos; i++) {
      var a = vertices[i];
      var b = vertices[i + 1];

      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var longitud = Math.sqrt(dx * dx + dy * dy);
      var esLineal = (i < lineales.length) ? (lineales[i] !== false) : true;

      segmentosPrimitivos.push({
        inicio: { x: a.x, y: a.y },
        fin: { x: b.x, y: b.y },
        dx: dx,
        dy: dy,
        longitud: longitud,
        esLineal: esLineal,
        indice_segmento: i
      });
    }

    // 2. Consolidar segmentos colineales contiguos
    var segmentosConsolidados = fusionarSegmentosColineales(segmentosPrimitivos, 1.0);

    // 3. Filtrar los que superen la longitud mínima
    var bordes = [];
    for (var j = 0; j < segmentosConsolidados.length; j++) {
      var seg = segmentosConsolidados[j];
      if (!seg.esLineal) continue;
      if (seg.longitud < minLengthMm) continue;

      var angulo_rad = Math.atan2(seg.dy, seg.dx);
      var angulo_deg = angulo_rad * RAD_TO_DEG;

      // Normal exterior
      var nx = winding * seg.dy / seg.longitud;
      var ny = -winding * seg.dx / seg.longitud;

      bordes.push({
        inicio: { x: seg.inicio.x, y: seg.inicio.y },
        fin: { x: seg.fin.x, y: seg.fin.y },
        longitud: seg.longitud,
        angulo_rad: angulo_rad,
        angulo_deg: angulo_deg,
        normal: { x: nx, y: ny },
        indice_segmento: seg.indice_segmento
      });
    }

    bordes.sort(function(a, b) { return b.longitud - a.longitud; });
    return bordes;
  }

  var exportObj = {
    detectarSegmentosLineales: detectarSegmentosLineales,
    fusionarSegmentosColineales: fusionarSegmentosColineales,
    extraerBordesRectos: extraerBordesRectos
  };

  NestingTextil.detectorBordes = exportObj;
  NestingTextil.extraerBordesRectos = extraerBordesRectos;
  NestingTextil.fusionarSegmentosColineales = fusionarSegmentosColineales;
  NestingTextil.detectarSegmentosLineales = detectarSegmentosLineales;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportObj;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
