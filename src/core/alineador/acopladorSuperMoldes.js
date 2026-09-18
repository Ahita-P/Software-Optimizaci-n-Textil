/**
 * acopladorSuperMoldes.js — Algoritmo Greedy de emparejamiento y cascada para Super-Moldes
 * 
 * Submódulo de src/core/alineadorBordes.js
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  var geom = null;
  var det = null;
  var col = null;
  var des = null;

  if (typeof require === 'function') {
    try { geom = require('./geometriaSvg'); } catch(e) {}
    try { det = require('./detectorBordes'); } catch(e) {}
    try { col = require('./validadorColisiones'); } catch(e) {}
    try { des = require('./desempaquetadorSuperMoldes'); } catch(e) {}
  }

  function getGeom() { return geom || NestingTextil.geometriaSvg || {}; }
  function getDet() { return det || NestingTextil.detectorBordes || {}; }
  function getCol() { return col || NestingTextil.validadorColisiones || {}; }
  function getDes() { return des || NestingTextil.desempaquetadorSuperMoldes || {}; }

  var CONFIG_DEFAULT = {
    min_edge_length_mm: 50,
    min_edge_ratio: 0.70,
    tolerance_angle_deg: 1.0,
    activar_cascada: true
  };

  /**
   * Genera todos los pares candidatos de bordes alineables entre piezas del mismo tipo
   * o de tipos complementarios, ordenados por mayor ahorro de corte.
   */
  function generarParesCandidatos(piezasExpandidas, config) {
    config = config || CONFIG_DEFAULT;
    var minEdge = config.min_edge_length_mm || CONFIG_DEFAULT.min_edge_length_mm;
    var tolAngle = config.tolerance_angle_deg || CONFIG_DEFAULT.tolerance_angle_deg;
    var minRatio = (config.min_edge_ratio !== undefined) ? config.min_edge_ratio : CONFIG_DEFAULT.min_edge_ratio;

    var extraerBordes = (getDet().extraerBordesRectos) || NestingTextil.extraerBordesRectos;
    var sonParalelos = (getGeom().sonParalelos) || NestingTextil.geometriaSvg.sonParalelos;
    var rotP = (getGeom().rotarPunto) || NestingTextil.rotarPunto;

    var bordesPorPieza = [];
    for (var i = 0; i < piezasExpandidas.length; i++) {
      var p = piezasExpandidas[i];
      var bordes = extraerBordes(p.svgPath, minEdge);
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

        for (var ea = 0; ea < infoA.bordes.length; ea++) {
          for (var eb = 0; eb < infoB.bordes.length; eb++) {
            var bordeA = infoA.bordes[ea];
            var bordeB = infoB.bordes[eb];

            var minL = Math.min(bordeA.longitud, bordeB.longitud);
            var maxL = Math.max(bordeA.longitud, bordeB.longitud);
            if (maxL > 0 && (minL / maxL) < minRatio) continue;

            var rotacionesB = infoB.pieza.rotaciones_permitidas || [0, 180];

            for (var r = 0; r < rotacionesB.length; r++) {
              var rotB = rotacionesB[r];
              var anguloB_rotado = bordeB.angulo_deg + rotB;

              if (sonParalelos(bordeA.angulo_deg, anguloB_rotado, tolAngle)) {
                var nB_rot = rotP(bordeB.normal.x, bordeB.normal.y, rotB);
                var dotNormal = (bordeA.normal.x * nB_rot.x) + (bordeA.normal.y * nB_rot.y);
                if (dotNormal > -0.85) continue;

                pares.push({
                  indice_pieza_a: a,
                  indice_pieza_b: b,
                  borde_a: bordeA,
                  borde_b: bordeB,
                  rotacion_b_deg: rotB,
                  longitud_compartida: minL,
                  angulo_alineacion_deg: bordeA.angulo_deg
                });
              }
            }
          }
        }
      }
    }

    pares.sort(function(a, b) { return b.longitud_compartida - a.longitud_compartida; });
    return pares;
  }

  /**
   * Obtiene los bordes rectos exteriores de un Super-Molde.
   */
  function obtenerBordesExteriorSuperMolde(superMolde, minEdge) {
    var bordes = [];
    var extraerBordes = (getDet().extraerBordesRectos) || NestingTextil.extraerBordesRectos;
    var transfBorde = (getGeom().transformarBorde) || NestingTextil.geometriaSvg.transformarBorde;

    for (var i = 0; i < superMolde.componentes.length; i++) {
      var comp = superMolde.componentes[i];
      var bordesComp = extraerBordes(comp.svgPath, minEdge);
      for (var b = 0; b < bordesComp.length; b++) {
        var bordeTransformado = transfBorde(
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
   * Crea Super-Moldes a partir de una lista de piezas individuales expandidas.
   */
  function crearSuperMoldes(piezas, canvas, config) {
    config = config || {};
    var minEdge = config.min_edge_length_mm || CONFIG_DEFAULT.min_edge_length_mm;
    var activarCascada = config.activar_cascada !== undefined ? config.activar_cascada : CONFIG_DEFAULT.activar_cascada;
    var prefijoId = config.prefijo_id || (config.producto_id ? ('SM_' + config.producto_id + '_') : 'SM_');

    var parseVerts = (getGeom().parsearVerticesSvg) || NestingTextil.parsearVerticesSvg;
    var rotP = (getGeom().rotarPunto) || NestingTextil.rotarPunto;
    var sonParalelos = (getGeom().sonParalelos) || NestingTextil.geometriaSvg.sonParalelos;
    var interRot = (getGeom().interseccionRotaciones) || NestingTextil.geometriaSvg.interseccionRotaciones;
    var extraerBordes = (getDet().extraerBordesRectos) || NestingTextil.extraerBordesRectos;

    var calcBBox = (getCol().calcularBBox) || NestingTextil.validadorColisiones.calcularBBox;
    var calcBBoxSM = (getCol().calcularBBoxSuperMolde) || NestingTextil.validadorColisiones.calcularBBoxSuperMolde;
    var poligonosSeSolapan = (getCol().poligonosSeSolapan) || NestingTextil.validadorColisiones.poligonosSeSolapan;
    var getClipper = (getCol().obtenerClipperLib) || NestingTextil.validadorColisiones.obtenerClipperLib;
    var calcVecAcople = (getCol().calcularVectorAcoplamiento) || NestingTextil.validadorColisiones.calcularVectorAcoplamiento;

    var construirSvgSM = (getDes().construirSvgSuperMolde) || NestingTextil.construirSvgSuperMolde;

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
    var usada = {};
    var superMoldes = [];
    var superMoldeId = 0;

    for (var pi = 0; pi < paresCandidatos.length; pi++) {
      var par = paresCandidatos[pi];
      var idxA = par.indice_pieza_a;
      var idxB = par.indice_pieza_b;

      if (usada[idxA] || usada[idxB]) continue;

      var piezaA = instancias[idxA];
      var piezaB = instancias[idxB];

      if (!piezaA.svgPath || !piezaB.svgPath) continue;

      var bordeA = par.borde_a;
      var bordeB = par.borde_b;
      var rotB = par.rotacion_b_deg;

      var vector = calcVecAcople(bordeA, bordeB, rotB);

      var verticesA = parseVerts(piezaA.svgPath);
      var verticesB = parseVerts(piezaB.svgPath);

      var bboxA = calcBBox(verticesA, 0, 0, 0);
      var bboxB = calcBBox(verticesB, rotB, vector.dx, vector.dy);

      var smMinX = Math.min(bboxA.minX, bboxB.minX);
      var smMaxX = Math.max(bboxA.maxX, bboxB.maxX);
      var smMinY = Math.min(bboxA.minY, bboxB.minY);
      var smMaxY = Math.max(bboxA.maxY, bboxB.maxY);
      var smWidth = smMaxX - smMinX;
      var smHeight = smMaxY - smMinY;

      if (smWidth > canvas.ancho || smHeight > canvas.alto) continue;

      var clipper = getClipper();
      if (poligonosSeSolapan(verticesA, 0, 0, 0, verticesB, rotB, vector.dx, vector.dy, clipper)) {
        continue;
      }

      var smId = prefijoId + superMoldeId;
      superMoldeId++;

      var smOriginX = Math.min(bboxA.minX, bboxB.minX);
      var smOriginY = Math.min(bboxA.minY, bboxB.minY);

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
        rotaciones_permitidas: interRot(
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

          var bordesSobrante = extraerBordes(sobrante.svgPath, minEdge);
          if (bordesSobrante.length === 0) continue;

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

                  var nSob_rot = rotP(bordesSobrante[bo].normal.x, bordesSobrante[bo].normal.y, rotSob);
                  var dotNorm = (bordesSM[bs].normal.x * nSob_rot.x) + (bordesSM[bs].normal.y * nSob_rot.y);
                  if (dotNorm > -0.85) continue;

                  if (ahorro > mejorAhorro) {
                    var vecAcople = calcVecAcople(bordesSM[bs], bordesSobrante[bo], rotSob);
                    
                    var verticesSob = parseVerts(sobrante.svgPath);
                    var bboxSob = calcBBox(verticesSob, rotSob, vecAcople.dx, vecAcople.dy);
                    var bboxSM = calcBBoxSM(smActual);

                    var unionWidth = Math.max(bboxSM.maxX, bboxSob.maxX) - Math.min(bboxSM.minX, bboxSob.minX);
                    var unionHeight = Math.max(bboxSM.maxY, bboxSob.maxY) - Math.min(bboxSM.minY, bboxSob.minY);

                    if (unionWidth <= canvas.ancho && unionHeight <= canvas.alto) {
                      var seSolapa = false;
                      var clipperCas = getClipper();
                      for (var ci = 0; ci < smActual.componentes.length; ci++) {
                        var comp = smActual.componentes[ci];
                        var vertComp = parseVerts(comp.svgPath);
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

            smActual.rotaciones_permitidas = interRot(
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

    for (var smi = 0; smi < superMoldes.length; smi++) {
      var smFinal = superMoldes[smi];
      var svgCombinado = construirSvgSM(smFinal);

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

  var exportObj = {
    CONFIG_DEFAULT: CONFIG_DEFAULT,
    generarParesCandidatos: generarParesCandidatos,
    obtenerBordesExteriorSuperMolde: obtenerBordesExteriorSuperMolde,
    crearSuperMoldes: crearSuperMoldes
  };

  NestingTextil.acopladorSuperMoldes = exportObj;
  NestingTextil.crearSuperMoldes = crearSuperMoldes;
  NestingTextil.generarParesCandidatos = generarParesCandidatos;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportObj;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
