/**
 * src/core/alineadorBordes.js — Regla R15: Pre-acoplamiento Aglomerativo de Super-Moldes
 * 
 * Implementa la lógica de Common Line Cutting (corte compartido) mediante 
 * fusión de piezas ANTES del motor de nesting:
 * 
 * 1. Extracción de bordes rectos de geometría SVG (cualquier pendiente).
 * 2. Emparejamiento primario: pares óptimos por mayor longitud compartida.
 * 3. Acoplamiento en cascada: sobrantes se adosan a Super-Moldes existentes.
 * 4. Desempaquetado post-nesting: restauración de coordenadas individuales.
 * 5. Métricas de corte compartido y segmentos para trazado SVG.
 * 
 * Restricciones inviolables:
 * - Jamás se aplica una rotación que no esté en allowed_rotations_deg del molde.
 * - Cero solapamiento (validación con ClipperLib si disponible).
 * - El Super-Molde nunca excede las dimensiones del lienzo (canvas).
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  // ═══════════════════════════════════════════════════════════════
  // CONSTANTES Y PARÁMETROS POR DEFECTO
  // ═══════════════════════════════════════════════════════════════

  var CONFIG_DEFAULT = {
    min_edge_length_mm: 50,        // Longitud mínima para considerar un borde recto alineable (50mm cubre entrepiernas de enterizos)
    min_edge_ratio: 0.70,          // Proporción mínima entre longitudes de bordes (min/max >= 0.70)
    tolerance_angle_deg: 1.0,      // Tolerancia angular para paralelismo (grados)
    activar_cascada: true          // Si true, intenta acoplar sobrantes al Super-Molde
  };

  var EPSILON = 1e-6;
  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  // ═══════════════════════════════════════════════════════════════
  // 1. EXTRACCIÓN DE BORDES RECTOS DE UN svgPath
  // ═══════════════════════════════════════════════════════════════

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
    var tokens = svgPath.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+/g);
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
   * Determina si un segmento entre dos vértices proviene de un comando 
   * lineal (L, H, V, Z, M implícito) o de un comando curvo (C, Q, S, A).
   * 
   * Estrategia: re-tokeniza el path y para cada segmento idx->idx+1 determina
   * qué comando lo generó. Los segmentos producidos por C/c son curvas y se descartan.
   * 
   * @param {string} svgPath
   * @returns {Array<boolean>} esLineal[i] = true si el segmento vértice[i] -> vértice[i+1] es lineal
   */
  function detectarSegmentosLineales(svgPath) {
    if (!svgPath || typeof svgPath !== 'string') return [];

    var lineales = [];
    var tokens = svgPath.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+/g);
    if (!tokens) return [];

    var i = 0;
    var cmd = '';

    while (i < tokens.length) {
      var t = tokens[i];

      if (/[a-zA-Z]/.test(t)) {
        cmd = t;
        i++;

        if (cmd === 'M' || cmd === 'm') {
          // Primer vértice del moveTo (no genera segmento)
          i++; i++; // x, y
          // Pares implícitos después de M se tratan como L (lineales)
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++;
            lineales.push(true); // segmento implícito L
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
          lineales.push(true); // cierre es lineal
        } else if (cmd === 'C' || cmd === 'c') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++; // cp1
            i++; i++; // cp2
            i++; i++; // endpoint
            lineales.push(false); // curva
          }
        } else if (cmd === 'Q' || cmd === 'q') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++; // cp
            i++; i++; // endpoint
            lineales.push(false);
          }
        } else if (cmd === 'S' || cmd === 's') {
          while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
            i++; i++; // cp2
            i++; i++; // endpoint
            lineales.push(false);
          }
        } else {
          // A, T, etc.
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
          // Son colineales con la misma dirección: extender actual hasta sig.fin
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

    // Verificar cierre wrap-around (último segmento con primer segmento si el polígono es cerrado)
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
            // Fusionar último con primero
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
   * Solo se consideran segmentos producidos por comandos lineales (L, H, V, Z),
   * NO los producidos por curvas (C, Q, S, A).
   * Fusiona previamente segmentos colineales contiguos (piquetes / muescas CAD)
   * para reconstituir costuras rectas completas al 100%.
   * 
   * @param {string} svgPath - Cadena SVG path del molde
   * @param {number} minLengthMm - Longitud mínima en mm para considerar alineable
   * @returns {Array<Object>} Lista de bordes: { inicio, fin, longitud, angulo_rad, angulo_deg, normal }
   */
  function extraerBordesRectos(svgPath, minLengthMm) {
    minLengthMm = minLengthMm || CONFIG_DEFAULT.min_edge_length_mm;

    var vertices = parsearVerticesSvg(svgPath, false);
    if (vertices.length < 2) return [];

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

      // Normal exterior (asumiendo orientación antihoraria del polígono)
      var nx = seg.dy / seg.longitud;
      var ny = -seg.dx / seg.longitud;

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

    // Ordenar de mayor a menor longitud para priorizar los bordes más largos
    bordes.sort(function(a, b) { return b.longitud - a.longitud; });

    return bordes;
  }

  // ═══════════════════════════════════════════════════════════════
  // 2. UTILIDADES GEOMÉTRICAS
  // ═══════════════════════════════════════════════════════════════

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
    tolerancia_deg = tolerancia_deg || CONFIG_DEFAULT.tolerance_angle_deg;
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
   * Calcula el bounding box de un conjunto de vértices transformados.
   */
  function calcularBBox(vertices, rotacion_deg, tx, ty) {
    var minX = Infinity, maxX = -Infinity;
    var minY = Infinity, maxY = -Infinity;

    for (var i = 0; i < vertices.length; i++) {
      var p = rotarPunto(vertices[i].x, vertices[i].y, rotacion_deg);
      p.x += tx; p.y += ty;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, 
             width: maxX - minX, height: maxY - minY };
  }

  /**
   * Calcula el bounding box de un Super-Molde (unión de todos sus componentes).
   */
  function calcularBBoxSuperMolde(superMolde) {
    var minX = Infinity, maxX = -Infinity;
    var minY = Infinity, maxY = -Infinity;

    for (var i = 0; i < superMolde.componentes.length; i++) {
      var comp = superMolde.componentes[i];
      var vertices = parsearVerticesSvg(comp.svgPath);
      var bbox = calcularBBox(vertices, comp.rotacion_deg || 0, comp.offset_x || 0, comp.offset_y || 0);
      if (bbox.minX < minX) minX = bbox.minX;
      if (bbox.maxX > maxX) maxX = bbox.maxX;
      if (bbox.minY < minY) minY = bbox.minY;
      if (bbox.maxY > maxY) maxY = bbox.maxY;
    }

    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, 
             width: maxX - minX, height: maxY - minY };
  }

  /**
   * Obtiene la instancia activa de ClipperLib (entorno navegador o Node).
   */
  function obtenerClipperLib() {
    return (typeof window !== 'undefined' && window.ClipperLib) || 
           (typeof ClipperLib !== 'undefined' ? ClipperLib : null) ||
           (typeof require !== 'undefined' ? (function(){ try { return require('../../SVGnest-master/util/clipper'); } catch(e){ try { return require('../SVGnest-master/util/clipper'); } catch(e2){ return null; } } })() : null);
  }

  /**
   * Verificación simple de solapamiento entre dos polígonos convexos 
   * usando Separating Axis Theorem (SAT) simplificado sobre bounding boxes.
   * Retorna true si se solapan.
   */
  function seSolapanBBox(bbox1, bbox2) {
    return !(bbox1.maxX <= bbox2.minX + EPSILON ||
             bbox2.maxX <= bbox1.minX + EPSILON ||
             bbox1.maxY <= bbox2.minY + EPSILON ||
             bbox2.maxY <= bbox1.minY + EPSILON);
  }

  /**
   * Verificación exacta de solapamiento físico entre dos polígonos usando ClipperLib.
   * Si ClipperLib no está disponible, realiza fallback seguro a seSolapanBBox.
   * Permite acoplamientos con cualquier inclinación/pendiente (rectas oblicuas)
   * sin falsos positivos causados por el bounding box ortogonal.
   * Retorna true si el área de intersección real es mayor a 1.0 mm².
   */
  function poligonosSeSolapan(verticesA, rotA, txA, tyA, verticesB, rotB, txB, tyB, clipperLib) {
    clipperLib = clipperLib || obtenerClipperLib();
    if (!clipperLib) {
      var bboxA = calcularBBox(verticesA, rotA, txA, tyA);
      var bboxB = calcularBBox(verticesB, rotB, txB, tyB);
      return seSolapanBBox(bboxA, bboxB);
    }

    var scale = 1000;
    var polyA = [];
    for (var i = 0; i < verticesA.length; i++) {
      var pA = rotarPunto(verticesA[i].x, verticesA[i].y, rotA);
      polyA.push({ X: Math.round((pA.x + txA) * scale), Y: Math.round((pA.y + tyA) * scale) });
    }

    var polyB = [];
    for (var j = 0; j < verticesB.length; j++) {
      var pB = rotarPunto(verticesB[j].x, verticesB[j].y, rotB);
      polyB.push({ X: Math.round((pB.x + txB) * scale), Y: Math.round((pB.y + tyB) * scale) });
    }

    try {
      var clipper = new clipperLib.Clipper();
      clipper.AddPath(polyA, clipperLib.PolyType.ptSubject, true);
      clipper.AddPath(polyB, clipperLib.PolyType.ptClip, true);
      var solution = new clipperLib.Paths();
      var success = clipper.Execute(
        clipperLib.ClipType.ctIntersection,
        solution,
        clipperLib.PolyFillType.pftNonZero,
        clipperLib.PolyFillType.pftNonZero
      );

      if (!success || solution.length === 0) return false;

      var totalAreaMm2 = 0;
      for (var k = 0; k < solution.length; k++) {
        totalAreaMm2 += Math.abs(clipperLib.Clipper.Area(solution[k])) / (scale * scale);
      }

      return totalAreaMm2 > 1.0;
    } catch (e) {
      var bA = calcularBBox(verticesA, rotA, txA, tyA);
      var bB = calcularBBox(verticesB, rotB, txB, tyB);
      return seSolapanBBox(bA, bB);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // 3. EMPAREJAMIENTO PRIMARIO (Pares Óptimos de Super-Moldes)
  // ═══════════════════════════════════════════════════════════════

  /**
   * Calcula el vector de traslación para acoplar el borde B al borde A
   * de forma que queden colineales y adyacentes cara a cara.
   * 
   * @param {Object} bordeA - Borde de la pieza A (en coordenadas globales)
   * @param {Object} bordeB - Borde de la pieza B (en coordenadas locales)
   * @param {number} rotB_deg - Rotación aplicada a la pieza B
   * @returns {{dx: number, dy: number}} Vector de traslación para la pieza B
   */
  function calcularVectorAcoplamiento(bordeA, bordeB_local, rotB_deg) {
    // Transformar bordeB a coordenadas con la rotación aplicada (sin traslación)
    var bInicio = rotarPunto(bordeB_local.inicio.x, bordeB_local.inicio.y, rotB_deg);
    var bFin = rotarPunto(bordeB_local.fin.x, bordeB_local.fin.y, rotB_deg);

    // Centro del borde A
    var cAx = (bordeA.inicio.x + bordeA.fin.x) / 2;
    var cAy = (bordeA.inicio.y + bordeA.fin.y) / 2;

    // Centro del borde B rotado (sin traslación)
    var cBx = (bInicio.x + bFin.x) / 2;
    var cBy = (bInicio.y + bFin.y) / 2;

    // Vector de traslación: mover el centro de B al centro de A
    // más un desplazamiento por la normal del borde A (para que queden adyacentes, no superpuestos)
    var dx = cAx - cBx;
    var dy = cAy - cBy;

    return { dx: dx, dy: dy };
  }

  /**
   * Genera todos los pares candidatos de bordes alineables entre piezas del mismo tipo
   * o de tipos complementarios, ordenados por mayor ahorro de corte.
   * 
   * @param {Array} piezasExpandidas - Lista de piezas individuales con svgPath, molde_id, etc.
   * @param {Object} config - Configuración de R15
   * @returns {Array} Lista de pares candidatos ordenados por mayor longitud compartida
   */
  function generarParesCandidatos(piezasExpandidas, config) {
    config = config || CONFIG_DEFAULT;
    var minEdge = config.min_edge_length_mm || CONFIG_DEFAULT.min_edge_length_mm;
    var tolAngle = config.tolerance_angle_deg || CONFIG_DEFAULT.tolerance_angle_deg;
    var minRatio = (config.min_edge_ratio !== undefined) ? config.min_edge_ratio : CONFIG_DEFAULT.min_edge_ratio;

    // Pre-calcular bordes rectos de cada pieza
    var bordesPorPieza = [];
    for (var i = 0; i < piezasExpandidas.length; i++) {
      var p = piezasExpandidas[i];
      var bordes = extraerBordesRectos(p.svgPath, minEdge);
      bordesPorPieza.push({
        pieza: p,
        indice: i,
        bordes: bordes
      });
    }

    var pares = [];

    for (var a = 0; a < bordesPorPieza.length; a++) {
      for (var b = a + 1; b < bordesPorPieza.length; b++) {
        var infoA = bordesPorPieza[a];
        var infoB = bordesPorPieza[b];

        // Para cada combinación de bordes entre pieza A y pieza B
        for (var ea = 0; ea < infoA.bordes.length; ea++) {
          for (var eb = 0; eb < infoB.bordes.length; eb++) {
            var bordeA = infoA.bordes[ea];
            var bordeB = infoB.bordes[eb];

            // 1. Validar compatibilidad de longitud: no acoplar bordes de tamaños dispares (ej. 40mm con 400mm)
            var minL = Math.min(bordeA.longitud, bordeB.longitud);
            var maxL = Math.max(bordeA.longitud, bordeB.longitud);
            if (maxL > 0 && (minL / maxL) < minRatio) continue;

            // Verificar paralelismo en la orientación actual y con las rotaciones permitidas de la pieza B
            var rotacionesB = infoB.pieza.rotaciones_permitidas || [0, 180];

            for (var r = 0; r < rotacionesB.length; r++) {
              var rotB = rotacionesB[r];

              // Ángulo del borde B al aplicar la rotación
              var anguloB_rotado = bordeB.angulo_deg + rotB;

              if (sonParalelos(bordeA.angulo_deg, anguloB_rotado, tolAngle)) {
                // 2. Validar que las normales exteriores sean opuestas (cara a cara exterior)
                // Evita que las siluetas apunten hacia el mismo lado y se penetren
                var nB_rot = rotarPunto(bordeB.normal.x, bordeB.normal.y, rotB);
                var dotNormal = (bordeA.normal.x * nB_rot.x) + (bordeA.normal.y * nB_rot.y);
                if (dotNormal > -0.85) continue;

                var longitudCompartida = minL;

                pares.push({
                  indice_pieza_a: a,
                  indice_pieza_b: b,
                  borde_a: bordeA,
                  borde_b: bordeB,
                  rotacion_b_deg: rotB,
                  longitud_compartida: longitudCompartida,
                  angulo_alineacion_deg: bordeA.angulo_deg
                });
              }
            }
          }
        }
      }
    }

    // Ordenar por mayor longitud compartida (Greedy)
    pares.sort(function(a, b) { return b.longitud_compartida - a.longitud_compartida; });

    return pares;
  }

  // ═══════════════════════════════════════════════════════════════
  // 4. CREACIÓN DE SUPER-MOLDES
  // ═══════════════════════════════════════════════════════════════

  /**
   * Crea Super-Moldes a partir de una lista de piezas individuales expandidas.
   * 
   * Flujo:
   * 1. Expande las piezas (cada cantidad_total genera una instancia individual).
   * 2. Genera pares candidatos ordenados por mayor longitud compartida.
   * 3. Emparejamiento primario: fusiona pares de a 2 (Greedy).
   * 4. Acoplamiento en cascada: intenta adosar sobrantes a Super-Moldes existentes.
   * 
   * @param {Array} piezas - Lista de tipos de pieza con cantidad_total, svgPath, etc.
   * @param {Object} canvas - { ancho, alto }
   * @param {Object} config - Configuración de R15
   * @returns {Object} { 
   *   piezasParaMotor: Array (Super-Moldes como bloque + piezas sueltas),
   *   superMoldesMap: Object (mapa de superMoldeId -> info de componentes),
   *   metricas: Object (moldes_juntados, total_piezas, longitud_compartida_mm)
   * }
   */
  function crearSuperMoldes(piezas, canvas, config) {
    config = config || {};
    var minEdge = config.min_edge_length_mm || CONFIG_DEFAULT.min_edge_length_mm;
    var activarCascada = config.activar_cascada !== undefined ? config.activar_cascada : CONFIG_DEFAULT.activar_cascada;
    var prefijoId = config.prefijo_id || (config.producto_id ? ('SM_' + config.producto_id + '_') : 'SM_');

    // ── Paso 1: Expandir piezas a instancias individuales ──
    var instancias = [];
    for (var i = 0; i < piezas.length; i++) {
      var p = piezas[i];
      var qty = p.cantidad_total || 1;
      for (var j = 0; j < qty; j++) {
        instancias.push({
          molde_id: p.molde_id || p.id,
          nombre: p.nombre || p.molde_id || p.id,
          svgPath: p.svgPath || '',
          color: p.color || '#3498db',
          rotaciones_permitidas: p.rotaciones_permitidas || [0, 180],
          permitir_espejo: !!p.permitir_espejo,
          instancia_idx: j,
          id_unico: (p.molde_id || p.id) + '_inst_' + j
        });
      }
    }

    var totalPiezas = instancias.length;

    // Si no hay piezas con svgPath o son muy pocas, retornar directamente
    if (totalPiezas < 2) {
      return {
        piezasParaMotor: piezas,
        superMoldesMap: {},
        metricas: { moldes_juntados: 0, total_piezas: totalPiezas, longitud_compartida_mm: 0, lineas_compartidas: [] }
      };
    }

    // ── Paso 2: Generar pares candidatos ──
    var paresCandidatos = generarParesCandidatos(instancias, config);

    // ── Paso 3: Emparejamiento primario (Greedy de a 2) ──
    var usada = {};  // índice de instancia -> true si ya fue acoplada
    var superMoldes = [];  // Lista de Super-Moldes creados
    var superMoldeId = 0;

    for (var pi = 0; pi < paresCandidatos.length; pi++) {
      var par = paresCandidatos[pi];
      var idxA = par.indice_pieza_a;
      var idxB = par.indice_pieza_b;

      // Si alguna pieza ya fue usada, saltar
      if (usada[idxA] || usada[idxB]) continue;

      var piezaA = instancias[idxA];
      var piezaB = instancias[idxB];

      // Verificar que ambas piezas tengan svgPath válido
      if (!piezaA.svgPath || !piezaB.svgPath) continue;

      // Calcular vector de acoplamiento
      var bordeA = par.borde_a;
      var bordeB = par.borde_b;
      var rotB = par.rotacion_b_deg;

      var vector = calcularVectorAcoplamiento(bordeA, bordeB, rotB);

      // Verificar que el Super-Molde resultante quepa en el lienzo
      var verticesA = parsearVerticesSvg(piezaA.svgPath);
      var verticesB = parsearVerticesSvg(piezaB.svgPath);

      var bboxA = calcularBBox(verticesA, 0, 0, 0);
      var bboxB = calcularBBox(verticesB, rotB, vector.dx, vector.dy);

      var smMinX = Math.min(bboxA.minX, bboxB.minX);
      var smMaxX = Math.max(bboxA.maxX, bboxB.maxX);
      var smMinY = Math.min(bboxA.minY, bboxB.minY);
      var smMaxY = Math.max(bboxA.maxY, bboxB.maxY);
      var smWidth = smMaxX - smMinX;
      var smHeight = smMaxY - smMinY;

      // Si el Super-Molde excede las dimensiones del lienzo, descartar
      if (smWidth > canvas.ancho || smHeight > canvas.alto) continue;

      // Verificar que NO se solapen físicamente usando intersección poligonal exacta (ClipperLib)
      var clipper = obtenerClipperLib();
      if (poligonosSeSolapan(verticesA, 0, 0, 0, verticesB, rotB, vector.dx, vector.dy, clipper)) {
        continue; // Hay solapamiento geométrico real, descartar par
      }

      // ¡Par válido! Crear Super-Molde
      var smId = prefijoId + superMoldeId;
      superMoldeId++;

      // Calcular offset para normalizar el Super-Molde (que empiece en 0,0)
      var finalBboxA = calcularBBox(verticesA, 0, 0, 0);
      var finalBboxB = calcularBBox(verticesB, rotB, vector.dx, vector.dy);
      var smOriginX = Math.min(finalBboxA.minX, finalBboxB.minX);
      var smOriginY = Math.min(finalBboxA.minY, finalBboxB.minY);

        // Calcular segmento exacto de contacto compartido (100% de la longitud común)
        var lenA = bordeA.longitud;
        var minL = par.longitud_compartida || Math.min(lenA, bordeB.longitud);
        var cAx = (bordeA.inicio.x + bordeA.fin.x) / 2;
        var cAy = (bordeA.inicio.y + bordeA.fin.y) / 2;
        var ux = (bordeA.fin.x - bordeA.inicio.x) / (lenA || 1);
        var uy = (bordeA.fin.y - bordeA.inicio.y) / (lenA || 1);
        var halfL = minL / 2;

        var pInicioComp = { x: cAx - ux * halfL - smOriginX, y: cAy - uy * halfL - smOriginY };
        var pFinComp = { x: cAx + ux * halfL - smOriginX, y: cAy + uy * halfL - smOriginY };

        var sm = {
        id: smId,
        tipo: 'super_molde',
        componentes: [
          {
            molde_id: piezaA.molde_id,
            id_unico: piezaA.id_unico,
            nombre: piezaA.nombre,
            svgPath: piezaA.svgPath,
            color: piezaA.color,
            rotacion_deg: 0,
            offset_x: -smOriginX,
            offset_y: -smOriginY,
            rotaciones_permitidas: piezaA.rotaciones_permitidas
          },
          {
            molde_id: piezaB.molde_id,
            id_unico: piezaB.id_unico,
            nombre: piezaB.nombre,
            svgPath: piezaB.svgPath,
            color: piezaB.color,
            rotacion_deg: rotB,
            offset_x: vector.dx - smOriginX,
            offset_y: vector.dy - smOriginY,
            rotaciones_permitidas: piezaB.rotaciones_permitidas
          }
        ],
        lineas_compartidas: [{
          inicio: pInicioComp,
          fin: pFinComp,
          longitud: minL
        }],
        // Calcular las rotaciones permitidas del Super-Molde como la intersección de sus componentes
        rotaciones_permitidas: interseccionRotaciones(
          piezaA.rotaciones_permitidas,
          piezaB.rotaciones_permitidas
        )
      };

      superMoldes.push(sm);
      usada[idxA] = true;
      usada[idxB] = true;
    }

    // ── Paso 4: Acoplamiento en cascada de sobrantes ──
    if (activarCascada && superMoldes.length > 0) {
      for (var si = 0; si < superMoldes.length; si++) {
        var smActual = superMoldes[si];

        for (var ui = 0; ui < instancias.length; ui++) {
          if (usada[ui]) continue;

          var sobrante = instancias[ui];
          if (!sobrante.svgPath) continue;

          var bordesSobrante = extraerBordesRectos(sobrante.svgPath, minEdge);
          if (bordesSobrante.length === 0) continue;

          // Obtener bordes exteriores del Super-Molde actual
          var bordesSM = obtenerBordesExteriorSuperMolde(smActual, minEdge);

          var mejorAcople = null;
          var mejorAhorro = 0;

          for (var bs = 0; bs < bordesSM.length; bs++) {
            for (var bo = 0; bo < bordesSobrante.length; bo++) {
              var rotsSobrante = sobrante.rotaciones_permitidas || [0, 180];
              for (var rs = 0; rs < rotsSobrante.length; rs++) {
                var rotSob = rotsSobrante[rs];
                var angSob = bordesSobrante[bo].angulo_deg + rotSob;

                if (sonParalelos(bordesSM[bs].angulo_deg, angSob, config.tolerance_angle_deg || CONFIG_DEFAULT.tolerance_angle_deg)) {
                  var ahorro = Math.min(bordesSM[bs].longitud, bordesSobrante[bo].longitud);
                  var maxLen = Math.max(bordesSM[bs].longitud, bordesSobrante[bo].longitud);
                  var minRat = (config.min_edge_ratio !== undefined) ? config.min_edge_ratio : CONFIG_DEFAULT.min_edge_ratio;
                  if (maxLen > 0 && (ahorro / maxLen) < minRat) continue;

                  var nSob_rot = rotarPunto(bordesSobrante[bo].normal.x, bordesSobrante[bo].normal.y, rotSob);
                  var dotNorm = (bordesSM[bs].normal.x * nSob_rot.x) + (bordesSM[bs].normal.y * nSob_rot.y);
                  if (dotNorm > -0.85) continue;

                  if (ahorro > mejorAhorro) {
                    var vecAcople = calcularVectorAcoplamiento(bordesSM[bs], bordesSobrante[bo], rotSob);
                    
                    // Verificar que quepa en el lienzo
                    var verticesSob = parsearVerticesSvg(sobrante.svgPath);
                    var bboxSob = calcularBBox(verticesSob, rotSob, vecAcople.dx, vecAcople.dy);
                    var bboxSM = calcularBBoxSuperMolde(smActual);

                    var unionWidth = Math.max(bboxSM.maxX, bboxSob.maxX) - Math.min(bboxSM.minX, bboxSob.minX);
                    var unionHeight = Math.max(bboxSM.maxY, bboxSob.maxY) - Math.min(bboxSM.minY, bboxSob.minY);

                    if (unionWidth <= canvas.ancho && unionHeight <= canvas.alto) {
                      // Verificar no solapamiento con cada componente del SM mediante ClipperLib
                      var seSolapa = false;
                      var clipperCas = obtenerClipperLib();
                      for (var ci = 0; ci < smActual.componentes.length; ci++) {
                        var comp = smActual.componentes[ci];
                        var vertComp = parsearVerticesSvg(comp.svgPath);
                        if (poligonosSeSolapan(vertComp, comp.rotacion_deg || 0, comp.offset_x || 0, comp.offset_y || 0,
                                               verticesSob, rotSob, vecAcople.dx, vecAcople.dy, clipperCas)) {
                          seSolapa = true;
                          break;
                        }
                      }

                      if (!seSolapa) {
                        mejorAhorro = ahorro;
                        mejorAcople = {
                          borde_sm: bordesSM[bs],
                          borde_sobrante: bordesSobrante[bo],
                          rotacion_deg: rotSob,
                          vector: vecAcople,
                          longitud_compartida: ahorro
                        };
                      }
                    }
                  }
                }
              }
            }
          }

          // Si encontramos un acople válido, incorporar al Super-Molde
          if (mejorAcople) {
            smActual.componentes.push({
              molde_id: sobrante.molde_id,
              id_unico: sobrante.id_unico,
              nombre: sobrante.nombre,
              svgPath: sobrante.svgPath,
              color: sobrante.color,
              rotacion_deg: mejorAcople.rotacion_deg,
              offset_x: mejorAcople.vector.dx,
              offset_y: mejorAcople.vector.dy,
              rotaciones_permitidas: sobrante.rotaciones_permitidas
            });

            var lenBSM = mejorAcople.borde_sm.longitud;
            var minLCas = mejorAcople.longitud_compartida;
            var cAxCas = (mejorAcople.borde_sm.inicio.x + mejorAcople.borde_sm.fin.x) / 2;
            var cAyCas = (mejorAcople.borde_sm.inicio.y + mejorAcople.borde_sm.fin.y) / 2;
            var uxCas = (mejorAcople.borde_sm.fin.x - mejorAcople.borde_sm.inicio.x) / (lenBSM || 1);
            var uyCas = (mejorAcople.borde_sm.fin.y - mejorAcople.borde_sm.inicio.y) / (lenBSM || 1);
            var halfLCas = minLCas / 2;

            smActual.lineas_compartidas.push({
              inicio: { x: cAxCas - uxCas * halfLCas, y: cAyCas - uyCas * halfLCas },
              fin: { x: cAxCas + uxCas * halfLCas, y: cAyCas + uyCas * halfLCas },
              longitud: minLCas
            });

            // Recalcular rotaciones permitidas del SM
            smActual.rotaciones_permitidas = interseccionRotaciones(
              smActual.rotaciones_permitidas,
              sobrante.rotaciones_permitidas
            );

            usada[ui] = true;
          }
        }
      }
    }

    // ── Paso 5: Construir la lista final para el motor ──
    var piezasParaMotor = [];
    var superMoldesMap = {};

    // Agregar Super-Moldes como bloques sólidos
    for (var smi = 0; smi < superMoldes.length; smi++) {
      var smFinal = superMoldes[smi];
      var svgCombinado = construirSvgSuperMolde(smFinal);
      var bboxFinal = calcularBBoxSuperMolde(smFinal);

      piezasParaMotor.push({
        molde_id: smFinal.id,
        nombre: 'Super-Molde (' + smFinal.componentes.length + ' piezas)',
        cantidad_total: 1,
        qty_per_unit: 1,
        svgPath: svgCombinado,
        color: smFinal.componentes[0].color,
        rotaciones_permitidas: smFinal.rotaciones_permitidas,
        permitir_espejo: false,
        es_super_molde: true,
        super_molde_id: smFinal.id
      });

      superMoldesMap[smFinal.id] = smFinal;
    }

    // Agregar piezas sueltas (no usadas)
    var piezasSueltasPorMolde = {};
    for (var ui2 = 0; ui2 < instancias.length; ui2++) {
      if (usada[ui2]) continue;
      var inst = instancias[ui2];
      var key = inst.molde_id;
      if (!piezasSueltasPorMolde[key]) {
        piezasSueltasPorMolde[key] = {
          molde_id: inst.molde_id,
          nombre: inst.nombre,
          svgPath: inst.svgPath,
          color: inst.color,
          rotaciones_permitidas: inst.rotaciones_permitidas,
          permitir_espejo: inst.permitir_espejo,
          cantidad_total: 0,
          qty_per_unit: 1
        };
      }
      piezasSueltasPorMolde[key].cantidad_total++;
    }

    var keysSueltas = Object.keys(piezasSueltasPorMolde);
    for (var ks = 0; ks < keysSueltas.length; ks++) {
      piezasParaMotor.push(piezasSueltasPorMolde[keysSueltas[ks]]);
    }

    // ── Métricas ──
    var moldesJuntados = 0;
    var longitudCompartidaTotal = 0;
    var lineasCompartidasGlobal = [];

    for (var mi = 0; mi < superMoldes.length; mi++) {
      moldesJuntados += superMoldes[mi].componentes.length;
      for (var li = 0; li < superMoldes[mi].lineas_compartidas.length; li++) {
        longitudCompartidaTotal += superMoldes[mi].lineas_compartidas[li].longitud;
        lineasCompartidasGlobal.push(superMoldes[mi].lineas_compartidas[li]);
      }
    }

    return {
      piezasParaMotor: piezasParaMotor,
      superMoldesMap: superMoldesMap,
      metricas: {
        moldes_juntados: moldesJuntados,
        total_piezas: totalPiezas,
        longitud_compartida_mm: Math.round(longitudCompartidaTotal),
        longitud_compartida_m: Number((longitudCompartidaTotal / 1000).toFixed(2)),
        super_moldes_creados: superMoldes.length,
        lineas_compartidas: lineasCompartidasGlobal
      }
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // 5. UTILIDADES DE SUPER-MOLDES
  // ═══════════════════════════════════════════════════════════════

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

  /**
   * Obtiene los bordes rectos exteriores de un Super-Molde.
   * Estos son los bordes de los componentes individuales transformados a coordenadas del SM.
   */
  function obtenerBordesExteriorSuperMolde(superMolde, minEdge) {
    var bordes = [];
    for (var i = 0; i < superMolde.componentes.length; i++) {
      var comp = superMolde.componentes[i];
      var bordesComp = extraerBordesRectos(comp.svgPath, minEdge);
      for (var b = 0; b < bordesComp.length; b++) {
        var bordeTransformado = transformarBorde(
          bordesComp[b],
          comp.rotacion_deg || 0,
          comp.offset_x || 0,
          comp.offset_y || 0
        );
        bordes.push(bordeTransformado);
      }
    }
    return bordes;
  }

  /**
   * Construye un svgPath combinado que represente todas las piezas del Super-Molde.
   * Este path es lo que el motor verá como "una sola pieza".
   */
  function construirSvgSuperMolde(superMolde) {
    var partes = [];
    var poligonos = [];

    for (var i = 0; i < superMolde.componentes.length; i++) {
      var comp = superMolde.componentes[i];
      var vertices = parsearVerticesSvg(comp.svgPath);
      var rotDeg = comp.rotacion_deg || 0;
      var tx = comp.offset_x || 0;
      var ty = comp.offset_y || 0;

      if (vertices.length < 2) continue;

      // Transformar todos los vértices
      var transformados = [];
      for (var v = 0; v < vertices.length; v++) {
        var p = rotarPunto(vertices[v].x, vertices[v].y, rotDeg);
        transformados.push({ x: p.x + tx, y: p.y + ty });
      }

      poligonos.push(transformados);

      // Construir sub-path con M y L
      var subPath = 'M ' + transformados[0].x.toFixed(1) + ' ' + transformados[0].y.toFixed(1);
      for (var t = 1; t < transformados.length; t++) {
        subPath += ' L ' + transformados[t].x.toFixed(1) + ' ' + transformados[t].y.toFixed(1);
      }
      subPath += ' Z';
      partes.push(subPath);
    }

    // Intentar unión limpia de contornos mediante ClipperLib para entregar un solo polígono cerrado al motor
    var clipperLib = (typeof window !== 'undefined' && window.ClipperLib) || 
                     (typeof ClipperLib !== 'undefined' ? ClipperLib : null) ||
                     (typeof require !== 'undefined' ? (function(){ try { return require('../../SVGnest-master/util/clipper'); } catch(e){ try { return require('../SVGnest-master/util/clipper'); } catch(e2){ return null; } } })() : null);
    if (clipperLib && poligonos.length > 1) {
      try {
        var scale = 1000;
        // 1. Morphological closing: expandir levemente (+0.2mm = 200 unidades) para soldar
        //    las caras en contacto y absorber cualquier discrepancia de coma flotante.
        var co = new clipperLib.ClipperOffset();
        for (var pi = 0; pi < poligonos.length; pi++) {
          var cPath = poligonos[pi].map(function(pt) {
            return { X: Math.round(pt.x * scale), Y: Math.round(pt.y * scale) };
          });
          co.AddPath(cPath, clipperLib.JoinType.jtMiter, clipperLib.EndType.etClosedPolygon);
        }
        var expanded = new clipperLib.Paths();
        co.Execute(expanded, 200); // +0.2 mm

        // 2. Desinflar de regreso (-0.2mm = -200 unidades) para restaurar dimensiones milimétricas exactas
        var co2 = new clipperLib.ClipperOffset();
        co2.AddPaths(expanded, clipperLib.JoinType.jtMiter, clipperLib.EndType.etClosedPolygon);
        var deflated = new clipperLib.Paths();
        co2.Execute(deflated, -200);

        var candidata = (deflated && deflated.length > 0) ? deflated : null;

        // Fallback: si el offset no arrojó caminos, intentar ctUnion directa
        if (!candidata || candidata.length === 0) {
          var clipper = new clipperLib.Clipper();
          for (var pj = 0; pj < poligonos.length; pj++) {
            var clipP = poligonos[pj].map(function(pt) {
              return { X: Math.round(pt.x * scale), Y: Math.round(pt.y * scale) };
            });
            clipper.AddPath(clipP, pj === 0 ? clipperLib.PolyType.ptSubject : clipperLib.PolyType.ptClip, true);
          }
          var solution = new clipperLib.Paths();
          var success = clipper.Execute(
            clipperLib.ClipType.ctUnion,
            solution,
            clipperLib.PolyFillType.pftNonZero,
            clipperLib.PolyFillType.pftNonZero
          );
          if (success && solution.length > 0) {
            candidata = solution;
          }
        }

        if (candidata && candidata.length > 0) {
          // Ordenar por área descendente para tomar el contorno exterior envolvente
          candidata.sort(function(ca, cb) {
            return Math.abs(clipperLib.Clipper.Area(cb)) - Math.abs(clipperLib.Clipper.Area(ca));
          });

          var outer = candidata[0];
          var pathUnificado = 'M ' + (outer[0].X / scale).toFixed(1) + ' ' + (outer[0].Y / scale).toFixed(1);
          for (var sj = 1; sj < outer.length; sj++) {
            pathUnificado += ' L ' + (outer[sj].X / scale).toFixed(1) + ' ' + (outer[sj].Y / scale).toFixed(1);
          }
          pathUnificado += ' Z';
          return pathUnificado;
        }
      } catch (e) {
        // En caso de error numérico, usar fallback
      }
    }

    return partes.join(' ');
  }

  // ═══════════════════════════════════════════════════════════════
  // 6. DESEMPAQUETADO POST-NESTING
  // ═══════════════════════════════════════════════════════════════

  /**
   * Después de que el motor coloca los Super-Moldes en el lienzo,
   * esta función "abre" cada Super-Molde y calcula la posición absoluta
   * de cada pieza individual dentro del lienzo final.
   * 
   * @param {Object} resultado - Resultado del motor de nesting con svg_element
   * @param {Object} superMoldesMap - Mapa de super_molde_id -> info de componentes
   * @returns {Object} { lineas_compartidas_absolutas: Array, moldes_juntados: number }
   */
  function desempaquetarSuperMoldes(resultado, superMoldesMap) {
    if (!superMoldesMap || Object.keys(superMoldesMap).length === 0) {
      return {
        lineas_compartidas_absolutas: [],
        moldes_juntados: 0
      };
    }

    var lineasAbsolutas = [];
    var moldesJuntados = 0;
    var smIds = Object.keys(superMoldesMap);
    var superMoldesProcesados = {};

    // 1. Leer las posiciones del SVG del resultado para mapear los Super-Moldes
    // a sus coordenadas finales en el lienzo y desempaquetar sus componentes visuales
    if (resultado && resultado.svg_element) {
      var grupos = resultado.svg_element.querySelectorAll ? resultado.svg_element.querySelectorAll('g') : [];

      for (var g = 0; g < grupos.length; g++) {
        var grupo = grupos[g];
        if (!grupo.getAttribute || !grupo.getAttribute('transform')) continue;
        if (grupo.getAttribute('data-desempaquetado') === 'true') continue;
        var elemInterior = grupo.querySelector('[data-molde]') || grupo.querySelector('[data-piece-id]') || grupo.querySelector('path') || grupo.querySelector('polygon') || grupo.querySelector('rect');
        if (!elemInterior) continue;

        var dataId = (elemInterior.getAttribute('data-molde') || '') + ' ' +
                     (elemInterior.getAttribute('data-piece-id') || '') + ' ' +
                     (elemInterior.getAttribute('id') || '') + ' ' +
                     (grupo.getAttribute('id') || '');

        // Verificar si este grupo corresponde a un Super-Molde
        var exactKey = elemInterior.getAttribute('data-piece-id') || elemInterior.getAttribute('data-molde');
        var smIdMatch = (exactKey && superMoldesMap[exactKey]) ? exactKey : null;

        if (!smIdMatch) {
          for (var s = 0; s < smIds.length; s++) {
            var regex = new RegExp('\\b' + smIds[s].replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\b');
            if (regex.test(dataId)) {
              smIdMatch = smIds[s];
              break;
            }
          }
        }

        if (!smIdMatch) continue;

        var sm = superMoldesMap[smIdMatch];
        if (!superMoldesProcesados[smIdMatch]) {
          moldesJuntados += sm.componentes.length;
          superMoldesProcesados[smIdMatch] = true;
        }

        // Extraer la transformación del grupo en el lienzo
        var transform = grupo.getAttribute('transform') || '';
        var matchTrans = transform.match(/translate\(\s*([\d.-]+)[\s,]+([\d.-]+)\s*\)/);
        var gx = matchTrans ? parseFloat(matchTrans[1]) : 0;
        var gy = matchTrans ? parseFloat(matchTrans[2]) : 0;

        var matchRot = transform.match(/rotate\(\s*([\d.-]+)\s*\)/);
        var gRotDeg = matchRot ? parseFloat(matchRot[1]) : 0;

        // Transformar las líneas compartidas a coordenadas absolutas
        for (var l = 0; l < sm.lineas_compartidas.length; l++) {
          var linea = sm.lineas_compartidas[l];
          var p1 = rotarPunto(linea.inicio.x, linea.inicio.y, gRotDeg);
          var p2 = rotarPunto(linea.fin.x, linea.fin.y, gRotDeg);

          lineasAbsolutas.push({
            x1: p1.x + gx,
            y1: p1.y + gy,
            x2: p2.x + gx,
            y2: p2.y + gy,
            longitud: linea.longitud
          });
        }

        // Desempaquetar visualmente los componentes individuales dentro del grupo SVG
        try {
          if (typeof document !== 'undefined' && document.createElementNS) {
            var NS = 'http://www.w3.org/2000/svg';
            // Ocultar el contorno unificado del super-molde
            elemInterior.style.display = 'none';

            // Insertar cada pieza componente con su color respectivo y sus curvas intactas
            for (var cIdx = 0; cIdx < sm.componentes.length; cIdx++) {
              var comp = sm.componentes[cIdx];
              var pathComp = document.createElementNS(NS, 'path');
              pathComp.setAttribute('d', comp.svgPath);
              var compTx = comp.offset_x || 0;
              var compTy = comp.offset_y || 0;
              var compRot = comp.rotacion_deg || 0;
              var compTrans = '';
              if (compTx || compTy) compTrans += 'translate(' + compTx.toFixed(1) + ' ' + compTy.toFixed(1) + ') ';
              if (compRot) compTrans += 'rotate(' + compRot + ')';
              if (compTrans) pathComp.setAttribute('transform', compTrans.trim());
              pathComp.setAttribute('fill', 'none');
              pathComp.setAttribute('stroke', comp.color || '#3498db');
              pathComp.setAttribute('stroke-width', '2.5');
              pathComp.setAttribute('data-molde', comp.molde_id);
              pathComp.setAttribute('data-supermolde', smIdMatch);
              grupo.appendChild(pathComp);
            }

            // Dibujar la línea de corte compartido en verde sobre la unión
            for (var lc = 0; lc < sm.lineas_compartidas.length; lc++) {
              var linLocal = sm.lineas_compartidas[lc];
              var lineEl = document.createElementNS(NS, 'line');
              lineEl.setAttribute('x1', linLocal.inicio.x);
              lineEl.setAttribute('y1', linLocal.inicio.y);
              lineEl.setAttribute('x2', linLocal.fin.x);
              lineEl.setAttribute('y2', linLocal.fin.y);
              lineEl.setAttribute('stroke', '#10b981');
              lineEl.setAttribute('stroke-width', '4');
              lineEl.setAttribute('stroke-dasharray', '8,4');
              lineEl.setAttribute('class', 'linea-corte-compartido');
              grupo.appendChild(lineEl);
            }
            if (grupo.setAttribute) grupo.setAttribute('data-desempaquetado', 'true');
          }
        } catch (eVis) {
          // Continuar si hay limitaciones de entorno DOM
        }
      }
    }

    // 2. Respaldo directo desde resultado.placements si no se extrajeron líneas del SVG
    if (lineasAbsolutas.length === 0 && resultado && resultado.placements && Array.isArray(resultado.placements)) {
      for (var pi = 0; pi < resultado.placements.length; pi++) {
        var pl = resultado.placements[pi];
        var pId = pl.piece_id || '';
        var smMatchPl = null;
        for (var sKey in superMoldesMap) {
          if (pId.indexOf(sKey) !== -1) {
            smMatchPl = superMoldesMap[sKey];
            break;
          }
        }
        if (smMatchPl) {
          if (!superMoldesProcesados[smMatchPl.id]) {
            moldesJuntados += smMatchPl.componentes.length;
            superMoldesProcesados[smMatchPl.id] = true;
          }
          var plX = pl.x || 0;
          var plY = pl.y || 0;
          var plRot = pl.rotation_deg || 0;
          for (var l2 = 0; l2 < smMatchPl.lineas_compartidas.length; l2++) {
            var lin2 = smMatchPl.lineas_compartidas[l2];
            var rp1 = rotarPunto(lin2.inicio.x, lin2.inicio.y, plRot);
            var rp2 = rotarPunto(lin2.fin.x, lin2.fin.y, plRot);
            lineasAbsolutas.push({
              x1: rp1.x + plX,
              y1: rp1.y + plY,
              x2: rp2.x + plX,
              y2: rp2.y + plY,
              longitud: lin2.longitud
            });
          }
        }
      }
    }

    // 3. Respaldo directo desde superMoldesMap si el layout no proveyó selectores DOM
    if (moldesJuntados === 0 && smIds.length > 0) {
      for (var s2 = 0; s2 < smIds.length; s2++) {
        var smObj = superMoldesMap[smIds[s2]];
        if (smObj && smObj.componentes) {
          moldesJuntados += smObj.componentes.length;
          for (var l3 = 0; l3 < smObj.lineas_compartidas.length; l3++) {
            lineasAbsolutas.push({
              x1: smObj.lineas_compartidas[l3].inicio.x,
              y1: smObj.lineas_compartidas[l3].inicio.y,
              x2: smObj.lineas_compartidas[l3].fin.x,
              y2: smObj.lineas_compartidas[l3].fin.y,
              longitud: smObj.lineas_compartidas[l3].longitud
            });
          }
        }
      }
    }

    return {
      lineas_compartidas_absolutas: lineasAbsolutas,
      moldes_juntados: moldesJuntados,
      super_moldes_creados: smIds.length
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // 7. MÉTRICAS DE CORTE COMPARTIDO
  // ═══════════════════════════════════════════════════════════════

  /**
   * Calcula las métricas consolidadas de corte compartido.
   * 
   * @param {Object} infoDesempaquetado - Resultado de desempaquetarSuperMoldes
   * @returns {Object} Métricas para la UI y reportes
   */
  function calcularMetricasCorteCompartido(infoDesempaquetado) {
    if (!infoDesempaquetado) {
      return {
        moldes_juntados: 0,
        super_moldes_creados: 0,
        longitud_compartida_mm: 0,
        longitud_compartida_m: 0,
        lineas_compartidas_absolutas: []
      };
    }

    var longitudTotal = 0;
    var lineas = infoDesempaquetado.lineas_compartidas_absolutas || [];
    for (var i = 0; i < lineas.length; i++) {
      longitudTotal += lineas[i].longitud;
    }

    return {
      moldes_juntados: infoDesempaquetado.moldes_juntados || 0,
      super_moldes_creados: infoDesempaquetado.super_moldes_creados || (lineas.length > 0 ? Math.ceil(lineas.length) : 0),
      longitud_compartida_mm: Math.round(longitudTotal),
      longitud_compartida_m: Number((longitudTotal / 1000).toFixed(2)),
      lineas_compartidas_absolutas: lineas
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // EXPORTS
  // ═══════════════════════════════════════════════════════════════

  NestingTextil.extraerBordesRectos = extraerBordesRectos;
  NestingTextil.fusionarSegmentosColineales = fusionarSegmentosColineales;
  NestingTextil.detectarSegmentosLineales = detectarSegmentosLineales;
  NestingTextil.parsearVerticesSvg = parsearVerticesSvg;
  NestingTextil.generarParesCandidatos = generarParesCandidatos;
  NestingTextil.construirSvgSuperMolde = construirSvgSuperMolde;
  NestingTextil.crearSuperMoldes = crearSuperMoldes;
  NestingTextil.desempaquetarSuperMoldes = desempaquetarSuperMoldes;
  NestingTextil.calcularMetricasCorteCompartido = calcularMetricasCorteCompartido;
  NestingTextil.CONFIG_R15_DEFAULT = CONFIG_DEFAULT;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      extraerBordesRectos: extraerBordesRectos,
      fusionarSegmentosColineales: fusionarSegmentosColineales,
      detectarSegmentosLineales: detectarSegmentosLineales,
      parsearVerticesSvg: parsearVerticesSvg,
      generarParesCandidatos: generarParesCandidatos,
      construirSvgSuperMolde: construirSvgSuperMolde,
      crearSuperMoldes: crearSuperMoldes,
      desempaquetarSuperMoldes: desempaquetarSuperMoldes,
      calcularMetricasCorteCompartido: calcularMetricasCorteCompartido,
      CONFIG_R15_DEFAULT: CONFIG_DEFAULT
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
