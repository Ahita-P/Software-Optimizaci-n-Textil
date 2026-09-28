/**
 * src/datos/gestor/conversorUnidadesSvg.js — Parser y Normalizador Universal de SVG
 * 
 * Funciones de análisis vectorial para archivos SVG (CorelDRAW, Illustrator, CAD textil):
 * - Extracción y normalización de dimensiones (cm, mm, in, pt, px)
 * - Autodetección de DPI y unidades físicas
 * - Cálculo de Bounding Box exacto para paths, polygons y rectángulos
 * - Escalado uniforme isótropo N x N para preservación de geometría
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  /**
   * Calcula el bounding box real exacto de un path SVG interpretando comandos y coordenadas.
   */
  function calcularBBoxPath(d) {
    if (!d) return null;
    if (typeof document !== 'undefined' && document.body) {
      var svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      var path = document.createElementNS(svg.namespaceURI,'path'); path.setAttribute('d',d);svg.appendChild(path);
      svg.style.cssText='position:fixed;left:-100000px;visibility:hidden';document.body.appendChild(svg);
      try { var b=path.getBBox();return {x:b.x,y:b.y,w:b.width,h:b.height}; } finally {svg.remove();}
    }
    var tokens = d.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?/g);
    if (!tokens || tokens.length === 0) return null;

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    var curX = 0, curY = 0;
    var i = 0;
    var cmd = '';

    while (i < tokens.length) {
      var t = tokens[i];
      if (/[a-zA-Z]/.test(t)) {
        cmd = t;
        i++;
        continue;
      }
      var isRelative = (cmd === cmd.toLowerCase());
      var upper = cmd.toUpperCase();

      if (upper === 'H') {
        var xVal = parseFloat(t);
        curX = isRelative ? (curX + xVal) : xVal;
        minX = Math.min(minX, curX);
        maxX = Math.max(maxX, curX);
        i++;
      } else if (upper === 'V') {
        var yVal = parseFloat(t);
        curY = isRelative ? (curY + yVal) : yVal;
        minY = Math.min(minY, curY);
        maxY = Math.max(maxY, curY);
        i++;
      } else if (upper === 'A') {
        i += 5;
        if (i < tokens.length) {
          var ax = parseFloat(tokens[i++]);
          var ay = parseFloat(tokens[i++]);
          curX = isRelative ? (curX + ax) : ax;
          curY = isRelative ? (curY + ay) : ay;
          minX = Math.min(minX, curX);
          maxX = Math.max(maxX, curX);
          minY = Math.min(minY, curY);
          maxY = Math.max(maxY, curY);
        }
      } else {
        var px = parseFloat(t); i++;
        var py = (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) ? parseFloat(tokens[i++]) : curY;
        curX = isRelative ? (curX + px) : px;
        curY = isRelative ? (curY + py) : py;
        minX = Math.min(minX, curX);
        maxX = Math.max(maxX, curX);
        minY = Math.min(minY, curY);
        maxY = Math.max(maxY, curY);
      }
    }

    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  /**
   * Calcula bounding box de un string de points (polygon/polyline).
   */
  function calcularBBoxPoints(pts) {
    var coords = pts.trim().split(/[\s,]+/);
    if (coords.length < 4) return null;

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < coords.length - 1; i += 2) {
      var x = parseFloat(coords[i]);
      var y = parseFloat(coords[i + 1]);
      if (isNaN(x) || isNaN(y)) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }

    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  /**
   * Aplica factores de escala independientes en X e Y a las coordenadas de un svgPath.
   */
  function aplicarEscalaPath(svgPath, escalaX, escalaY) {
    var tokens = svgPath.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?/g);
    if (!tokens) return svgPath;

    var resultado = [];
    var i = 0;
    var cmd = '';

    while (i < tokens.length) {
      var t = tokens[i];
      if (/[a-zA-Z]/.test(t)) {
        cmd = t;
        resultado.push(cmd);
        i++;
        continue;
      }

      var upper = cmd.toUpperCase();
      if (upper === 'H') {
        var val = parseFloat(t) * escalaX;
        resultado.push(Math.round(val * 100) / 100);
        i++;
      } else if (upper === 'V') {
        var val = parseFloat(t) * escalaY;
        resultado.push(Math.round(val * 100) / 100);
        i++;
      } else if (upper === 'A') {
        var rx = parseFloat(tokens[i]) * escalaX; i++;
        var ry = parseFloat(tokens[i]) * escalaY; i++;
        var rot = tokens[i]; i++;
        var large = tokens[i]; i++;
        var sweep = tokens[i]; i++;
        var x = parseFloat(tokens[i]) * escalaX; i++;
        var y = parseFloat(tokens[i]) * escalaY; i++;
        resultado.push(
          Math.round(rx * 100) / 100,
          Math.round(ry * 100) / 100,
          rot, large, sweep,
          Math.round(x * 100) / 100,
          Math.round(y * 100) / 100
        );
      } else {
        var x = parseFloat(tokens[i]) * escalaX; i++;
        var y = (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) ? (parseFloat(tokens[i]) * escalaY) : 0;
        if (i <= tokens.length && !/[a-zA-Z]/.test(tokens[i - 1])) {
          resultado.push(Math.round(x * 100) / 100);
          resultado.push(Math.round(y * 100) / 100);
          i++;
        } else {
          resultado.push(Math.round(x * 100) / 100);
        }
      }
    }

    return resultado.join(' ');
  }

  /**
   * Escala un path SVG con proporción ESTRICTAMENTE UNIFORME (N x N).
   */
  function escalarPathAMedida(svgPath, anchoDeseadoMm, altoDeseadoMm) {
    if (!svgPath) return svgPath;
    var bbox = calcularBBoxPath(svgPath);
    if (!bbox || bbox.w <= 0 || bbox.h <= 0) return svgPath;

    var escala = 1;
    if (anchoDeseadoMm && bbox.w > 0) {
      escala = anchoDeseadoMm / bbox.w;
    } else if (altoDeseadoMm && bbox.h > 0) {
      escala = altoDeseadoMm / bbox.h;
    }

    if (Math.abs(escala - 1) < 0.001) {
      return svgPath;
    }

    return aplicarEscalaPath(svgPath, escala, escala);
  }

  /**
   * Extrae las dimensiones de un string SVG y las normaliza a centímetros (cm) y milímetros (mm).
   */
  function extraerDimensionesSVG(svgString) {
    var svgEl = null;
    if (typeof DOMParser !== 'undefined') {
      var parser = new DOMParser();
      var doc = parser.parseFromString(svgString, 'image/svg+xml');
      svgEl = doc.querySelector('svg');
    } else {
      var matchW = svgString.match(/width=["']([^"']+)["']/i);
      var matchH = svgString.match(/height=["']([^"']+)["']/i);
      var matchVB = svgString.match(/viewBox=["']([^"']+)["']/i);
      var matchPaths = [];
      var rePath = /<path[^>]*d=["']([^"']+)["']/gi, pM;
      while ((pM = rePath.exec(svgString)) !== null) matchPaths.push(pM[1]);
      svgEl = {
        getAttribute: function(attr) {
          if (attr === 'width') return matchW ? matchW[1] : null;
          if (attr === 'height') return matchH ? matchH[1] : null;
          if (attr === 'viewBox') return matchVB ? matchVB[1] : null;
          return null;
        },
        querySelectorAll: function() {
          return matchPaths.map(function(d) {
            return {
              tagName: 'path',
              getAttribute: function(a) { return a === 'd' ? d : null; }
            };
          });
        }
      };
    }

    if (!svgEl) {
      throw new Error('El archivo no contiene un elemento <svg> válido.');
    }

    var resultado = {
      ancho: 0,
      alto: 0,
      ancho_cm: 0,
      alto_cm: 0,
      ancho_mm: 0,
      alto_mm: 0,
      viewBox: '',
      paths: [],
      unidad: 'cm',
      boundingBox: null
    };

    var elementos = svgEl.querySelectorAll('path, polygon, polyline, rect, circle, ellipse');
    var pathStrings = [];
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (var i = 0; i < elementos.length; i++) {
      var el = elementos[i];
      var tag = el.tagName.toLowerCase();

      if (tag === 'path') {
        var d = el.getAttribute('d');
        if (d) {
          pathStrings.push(d);
          var bbox = calcularBBoxPath(d);
          if (bbox) {
            minX = Math.min(minX, bbox.x);
            minY = Math.min(minY, bbox.y);
            maxX = Math.max(maxX, bbox.x + bbox.w);
            maxY = Math.max(maxY, bbox.y + bbox.h);
          }
        }
      } else if (tag === 'polygon' || tag === 'polyline') {
        var pts = el.getAttribute('points');
        if (pts) {
          pathStrings.push('POLYGON:' + pts);
          var bboxP = calcularBBoxPoints(pts);
          if (bboxP) {
            minX = Math.min(minX, bboxP.x);
            minY = Math.min(minY, bboxP.y);
            maxX = Math.max(maxX, bboxP.x + bboxP.w);
            maxY = Math.max(maxY, bboxP.y + bboxP.h);
          }
        }
      } else if (tag === 'rect') {
        var rx = parseFloat(el.getAttribute('x') || 0);
        var ry = parseFloat(el.getAttribute('y') || 0);
        var rw = parseFloat(el.getAttribute('width') || 0);
        var rh = parseFloat(el.getAttribute('height') || 0);
        if (rw > 0 && rh > 0 && el.getAttribute('id') !== 'bin') {
          minX = Math.min(minX, rx);
          minY = Math.min(minY, ry);
          maxX = Math.max(maxX, rx + rw);
          maxY = Math.max(maxY, ry + rh);
        }
      } else if (tag === 'circle') {
        var cx = parseFloat(el.getAttribute('cx') || 0);
        var cy = parseFloat(el.getAttribute('cy') || 0);
        var cr = parseFloat(el.getAttribute('r') || 0);
        minX = Math.min(minX, cx - cr);
        minY = Math.min(minY, cy - cr);
        maxX = Math.max(maxX, cx + cr);
        maxY = Math.max(maxY, cy + cr);
      } else if (tag === 'ellipse') {
        var ecx = parseFloat(el.getAttribute('cx') || 0);
        var ecy = parseFloat(el.getAttribute('cy') || 0);
        var erx = parseFloat(el.getAttribute('rx') || 0);
        var ery = parseFloat(el.getAttribute('ry') || 0);
        minX = Math.min(minX, ecx - erx);
        minY = Math.min(minY, ecy - ery);
        maxX = Math.max(maxX, ecx + erx);
        maxY = Math.max(maxY, ecy + ery);
      }
    }

    resultado.paths = pathStrings;

    var tieneBBox = (minX < Infinity && maxX > -Infinity && (maxX - minX) > 0);
    if (tieneBBox) {
      resultado.boundingBox = {
        x: Math.round(minX * 100) / 100,
        y: Math.round(minY * 100) / 100,
        w: Math.round((maxX - minX) * 100) / 100,
        h: Math.round((maxY - minY) * 100) / 100
      };
    }

    var vb = svgEl.getAttribute('viewBox');
    var vbW = 0, vbH = 0;
    if (vb) {
      var partes = vb.trim().split(/[\s,]+/);
      if (partes.length === 4) {
        resultado.viewBox = vb;
        vbW = parseFloat(partes[2]) || 0;
        vbH = parseFloat(partes[3]) || 0;
      }
    }

    var rawW = svgEl.getAttribute('width') || '';
    var rawH = svgEl.getAttribute('height') || '';

    var parseDim = function(raw) {
      if (!raw) return null;
      var match = String(raw).trim().match(/^([\d.]+)\s*(mm|cm|in|px|pt)?$/i);
      if (!match) return null;
      var val = parseFloat(match[1]);
      if (isNaN(val) || val <= 0) return null;
      return { valor: val, unidad: (match[2] || '').toLowerCase() };
    };

    var dimW = parseDim(rawW);
    var dimH = parseDim(rawH);

    var anchoCm = 0;
    var altoCm = 0;

    if (dimW && dimH) {
      var u = dimW.unidad || dimH.unidad || '';
      if (u === 'cm') {
        anchoCm = dimW.valor;
        altoCm = dimH.valor;
      } else if (u === 'mm') {
        anchoCm = dimW.valor / 10;
        altoCm = dimH.valor / 10;
      } else if (u === 'in') {
        anchoCm = dimW.valor * 2.54;
        altoCm = dimH.valor * 2.54;
      } else if (u === 'pt') {
        anchoCm = (dimW.valor * 2.54) / 72;
        altoCm = (dimH.valor * 2.54) / 72;
      } else if (u === 'px' || dimW.valor > 400 || dimH.valor > 400) {
        anchoCm = (dimW.valor / 96) * 2.54;
        altoCm = (dimH.valor / 96) * 2.54;
      } else {
        anchoCm = dimW.valor / 10;
        altoCm = dimH.valor / 10;
      }
    } else if (vbW > 0 && vbH > 0) {
      if (tieneBBox && resultado.boundingBox.w > 0) {
        if (resultado.boundingBox.w > 400 || resultado.boundingBox.h > 400) {
          anchoCm = (resultado.boundingBox.w / 96) * 2.54;
          altoCm = (resultado.boundingBox.h / 96) * 2.54;
        } else {
          anchoCm = resultado.boundingBox.w / 10;
          altoCm = resultado.boundingBox.h / 10;
        }
      } else if (vbW > 400 || vbH > 400) {
        anchoCm = (vbW / 96) * 2.54;
        altoCm = (vbH / 96) * 2.54;
      } else {
        anchoCm = vbW / 10;
        altoCm = vbH / 10;
      }
    } else if (tieneBBox) {
      if (resultado.boundingBox.w > 400 || resultado.boundingBox.h > 400) {
        anchoCm = (resultado.boundingBox.w / 96) * 2.54;
        altoCm = (resultado.boundingBox.h / 96) * 2.54;
      } else {
        anchoCm = resultado.boundingBox.w / 10;
        altoCm = resultado.boundingBox.h / 10;
      }
    }

    anchoCm = Math.round(anchoCm * 100) / 100;
    altoCm = Math.round(altoCm * 100) / 100;

    resultado.ancho_cm = anchoCm;
    resultado.alto_cm = altoCm;
    resultado.ancho_mm = Math.round(anchoCm * 10 * 100) / 100;
    resultado.alto_mm = Math.round(altoCm * 10 * 100) / 100;

    resultado.ancho = anchoCm;
    resultado.alto = altoCm;
    resultado.unidad = 'cm';

    if (!resultado.viewBox && resultado.ancho_mm && resultado.alto_mm) {
      resultado.viewBox = '0 0 ' + resultado.ancho_mm + ' ' + resultado.alto_mm;
    }

    return resultado;
  }

  NestingTextil.extraerDimensionesSVG = extraerDimensionesSVG;
  NestingTextil.escalarPathAMedida = escalarPathAMedida;
  NestingTextil.calcularBBoxPath = calcularBBoxPath;
  NestingTextil.calcularBBoxPoints = calcularBBoxPoints;
  NestingTextil.aplicarEscalaPath = aplicarEscalaPath;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      extraerDimensionesSVG: extraerDimensionesSVG,
      escalarPathAMedida: escalarPathAMedida,
      calcularBBoxPath: calcularBBoxPath,
      calcularBBoxPoints: calcularBBoxPoints,
      aplicarEscalaPath: aplicarEscalaPath
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
