/**
 * desempaquetadorSuperMoldes.js — Construcción de SVG combinado, desempaquetado y métricas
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

  /**
   * Construye un svgPath combinado que represente todas las piezas del Super-Molde.
   * Este path es lo que el motor verá como "una sola pieza".
   */
  function construirSvgSuperMolde(superMolde, points) {
    var build=typeof require==='function'?require('./envolventeSuperMolde'):NestingTextil.construirEnvolventeSuperMolde;
    return build(superMolde,points);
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
        var matrix=grupo.transform?.baseVal?.consolidate()?.matrix;
        function absolute(point){
          if(matrix)return {x:matrix.a*point.x+matrix.c*point.y+matrix.e,y:matrix.b*point.x+matrix.d*point.y+matrix.f};
          var p=rotP(point.x,point.y,gRotDeg);return {x:p.x+gx,y:p.y+gy};
        }

        for (var l = 0; l < sm.lineas_compartidas.length; l++) {
          var linea = sm.lineas_compartidas[l];
          if(linea.spacing_mm>0)continue;
          var p1 = absolute(linea.inicio);
          var p2 = absolute(linea.fin);

          lineasAbsolutas.push({
            x1: p1.x,
            y1: p1.y,
            x2: p2.x,
            y2: p2.y,
              longitud: linea.longitud,referencia:!!linea.referencia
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
              if(linLocal.spacing_mm>0)continue;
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
              if(linLocal.referencia)lineEl.setAttribute('data-r15-reference','true');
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
        var smMatchPl = superMoldesMap[pId];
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
            if(lin2.spacing_mm>0)continue;
            var rp1 = rotP(lin2.inicio.x, lin2.inicio.y, plRot);
            var rp2 = rotP(lin2.fin.x, lin2.fin.y, plRot);
            lineasAbsolutas.push({
              x1: rp1.x + plX,
              y1: rp1.y + plY,
              x2: rp2.x + plX,
              y2: rp2.y + plY,
              longitud: lin2.longitud,referencia:!!lin2.referencia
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
      longitud_compartida_mm: longitudTotal,
      longitud_compartida_m: longitudTotal / 1000,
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
