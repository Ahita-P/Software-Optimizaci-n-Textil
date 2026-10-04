/**
 * desempaquetadorSuperMoldes.js — Construcción de SVG combinado, desempaquetado y métricas
 * 
 * Submódulo de src/core/alineadorBordes.js
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  var geom = null;
  var col = null;
  if (typeof require === 'function') {
    try { geom = require('./geometriaSvg'); } catch(e) {}
    try { col = require('./validadorColisiones'); } catch(e) {}
  }

  function getGeom() {
    return geom || NestingTextil.geometriaSvg || {};
  }

  function getCol() {
    return col || NestingTextil.validadorColisiones || {};
  }

  function getClipperLib() {
    if (getCol().obtenerClipperLib) return getCol().obtenerClipperLib();
    return (typeof window !== 'undefined' && window.ClipperLib) || 
           (typeof ClipperLib !== 'undefined' ? ClipperLib : null);
  }

  /**
   * Construye un svgPath combinado que represente todas las piezas del Super-Molde.
   * Este path es lo que el motor verá como "una sola pieza".
   */
  function construirSvgSuperMolde(superMolde) {
    var partes = [];
    var poligonos = [];
    var parseVerts = (getGeom().parsearVerticesSvg) || NestingTextil.parsearVerticesSvg;
    var rotP = (getGeom().rotarPunto) || NestingTextil.rotarPunto;

    for (var i = 0; i < superMolde.componentes.length; i++) {
      var comp = superMolde.componentes[i];
      var vertices = parseVerts(comp.svgPath);
      var rotDeg = comp.rotacion_deg || 0;
      var tx = comp.offset_x || 0;
      var ty = comp.offset_y || 0;

      if (vertices.length < 2) continue;

      var transformados = [];
      for (var v = 0; v < vertices.length; v++) {
        var p = rotP(vertices[v].x, vertices[v].y, rotDeg);
        transformados.push({ x: p.x + tx, y: p.y + ty });
      }

      poligonos.push(transformados);

      var subPath = 'M ' + transformados[0].x.toFixed(1) + ' ' + transformados[0].y.toFixed(1);
      for (var t = 1; t < transformados.length; t++) {
        subPath += ' L ' + transformados[t].x.toFixed(1) + ' ' + transformados[t].y.toFixed(1);
      }
      subPath += ' Z';
      partes.push(subPath);
    }

    var clipperLib = getClipperLib();
    if (clipperLib && poligonos.length > 1) {
      try {
        var scale = 1000;
        var co = new clipperLib.ClipperOffset();
        for (var pi = 0; pi < poligonos.length; pi++) {
          var cPath = poligonos[pi].map(function(pt) {
            return { X: Math.round(pt.x * scale), Y: Math.round(pt.y * scale) };
          });
          co.AddPath(cPath, clipperLib.JoinType.jtMiter, clipperLib.EndType.etClosedPolygon);
        }
        var expanded = new clipperLib.Paths();
        co.Execute(expanded, 200); // +0.2 mm

        var co2 = new clipperLib.ClipperOffset();
        co2.AddPaths(expanded, clipperLib.JoinType.jtMiter, clipperLib.EndType.etClosedPolygon);
        var deflated = new clipperLib.Paths();
        co2.Execute(deflated, -200);

        var candidata = (deflated && deflated.length > 0) ? deflated : null;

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
      } catch (e) {}
    }

    return partes.join(' ');
  }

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

    var rotP = (getGeom().rotarPunto) || NestingTextil.rotarPunto;
    var lineasAbsolutas = [];
    var moldesJuntados = 0;
    var smIds = Object.keys(superMoldesMap);
    var superMoldesProcesados = {};

    // 1. Leer las posiciones del SVG del resultado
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

        var transform = grupo.getAttribute('transform') || '';
        var matchTrans = transform.match(/translate\(\s*([\d.-]+)[\s,]+([\d.-]+)\s*\)/);
        var gx = matchTrans ? parseFloat(matchTrans[1]) : 0;
        var gy = matchTrans ? parseFloat(matchTrans[2]) : 0;

        var matchRot = transform.match(/rotate\(\s*([\d.-]+)\s*\)/);
        var gRotDeg = matchRot ? parseFloat(matchRot[1]) : 0;

        for (var l = 0; l < sm.lineas_compartidas.length; l++) {
          var linea = sm.lineas_compartidas[l];
          var p1 = rotP(linea.inicio.x, linea.inicio.y, gRotDeg);
          var p2 = rotP(linea.fin.x, linea.fin.y, gRotDeg);

          lineasAbsolutas.push({
            x1: p1.x + gx,
            y1: p1.y + gy,
            x2: p2.x + gx,
            y2: p2.y + gy,
            longitud: linea.longitud
          });
        }

        try {
          if (typeof document !== 'undefined' && document.createElementNS) {
            var NS = 'http://www.w3.org/2000/svg';
            elemInterior.style.display = 'none';

            for (var cIdx = 0; cIdx < sm.componentes.length; cIdx++) {
              var comp = sm.componentes[cIdx];
              var pathComp = document.createElementNS(NS, 'path');
              pathComp.setAttribute('d', comp.svgPath);
              var compTx = comp.offset_x || 0;
              var compTy = comp.offset_y || 0;
              var compRot = comp.rotacion_deg || 0;
              var compTrans = '';
              if (compTx || compTy) compTrans += 'translate(' + compTx + ' ' + compTy + ') ';
              if (compRot) compTrans += 'rotate(' + compRot + ')';
              if (compTrans) pathComp.setAttribute('transform', compTrans.trim());
              pathComp.setAttribute('fill', 'none');
              pathComp.setAttribute('stroke', comp.color || '#3498db');
              pathComp.setAttribute('stroke-width', '2.5');
              pathComp.setAttribute('data-molde', comp.molde_id);
              pathComp.setAttribute('data-supermolde', smIdMatch);
              pathComp.setAttribute('data-r15-instance', comp.id_unico);
              grupo.appendChild(pathComp);
            }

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
              lineEl.setAttribute('data-r15-components', JSON.stringify(linLocal.componentes || []));
              grupo.appendChild(lineEl);
            }
            if (grupo.setAttribute) grupo.setAttribute('data-desempaquetado', 'true');
          }
        } catch (eVis) {}
      }
    }

    // 2. Respaldo directo desde resultado.placements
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
            var rp1 = rotP(lin2.inicio.x, lin2.inicio.y, plRot);
            var rp2 = rotP(lin2.fin.x, lin2.fin.y, plRot);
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

    // 3. Respaldo directo desde superMoldesMap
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

  var exportObj = {
    construirSvgSuperMolde: construirSvgSuperMolde,
    desempaquetarSuperMoldes: desempaquetarSuperMoldes,
    calcularMetricasCorteCompartido: calcularMetricasCorteCompartido
  };

  NestingTextil.desempaquetadorSuperMoldes = exportObj;
  NestingTextil.construirSvgSuperMolde = construirSvgSuperMolde;
  NestingTextil.desempaquetarSuperMoldes = desempaquetarSuperMoldes;
  NestingTextil.calcularMetricasCorteCompartido = calcularMetricasCorteCompartido;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportObj;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
