/**
 * src/core/alineadorBordes.js — Validación de supermoldes para la disposición armónica R15
 * 
 * Fachada principal modularizada del alineador de bordes y corte compartido (Common Line Cutting).
 * Delega la lógica especializada a submódulos en src/core/alineador/:
 * 
 * 1. geometriaSvg.js: Primitivas Bézier, muestreo de curvas y transformaciones geométricas.
 * 2. detectorBordes.js: Detección de segmentos lineales, fusión colineal y extracción de bordes rectos.
 * 3. validadorColisiones.js: Bounding Box y validación exacta de colisiones físicas con ClipperLib.
 * 4. acopladorSuperMoldes.js: Selección geométrica de parejas, cascada acotada y alternativas flexibles.
 * 5. desempaquetadorSuperMoldes.js: Síntesis SVG combinada, desempaquetado de componentes y métricas.
 * 6. politicaSuperMoldes.js / envolventeSuperMolde.js: Giros legales, bordes expuestos y envolventes conservadoras.
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  var geomMod = null;
  var detMod = null;
  var colMod = null;
  var desMod = null;
  var acopMod = null;

  if (typeof require === 'function') {
    try { geomMod = require('./alineador/geometriaSvg'); } catch(e) {}
    try { detMod = require('./alineador/detectorBordes'); } catch(e) {}
    try { colMod = require('./alineador/validadorColisiones'); } catch(e) {}
    try { desMod = require('./alineador/desempaquetadorSuperMoldes'); } catch(e) {}
    try { acopMod = require('./alineador/acopladorSuperMoldes'); } catch(e) {}
  }

  function getGeom() { return geomMod || NestingTextil.geometriaSvg || {}; }
  function getDet() { return detMod || NestingTextil.detectorBordes || {}; }
  function getCol() { return colMod || NestingTextil.validadorColisiones || {}; }
  function getDes() { return desMod || NestingTextil.desempaquetadorSuperMoldes || {}; }
  function getAcop() { return acopMod || NestingTextil.acopladorSuperMoldes || {}; }

  var CONFIG_DEFAULT = {
    min_edge_length_mm: 50,
    min_edge_ratio: 0.70,
    tolerance_angle_deg: 1.0,
    activar_cascada: true
  };

  // Delegaciones directas
  function parsearVerticesSvg(svgPath, sampleCurves) {
    var fn = (getGeom().parsearVerticesSvg) || NestingTextil.parsearVerticesSvg;
    return fn ? fn(svgPath, sampleCurves) : [];
  }

  function detectarSegmentosLineales(svgPath) {
    var fn = (getDet().detectarSegmentosLineales) || NestingTextil.detectarSegmentosLineales;
    return fn ? fn(svgPath) : [];
  }

  function fusionarSegmentosColineales(segmentos, tolDeg) {
    var fn = (getDet().fusionarSegmentosColineales) || NestingTextil.fusionarSegmentosColineales;
    return fn ? fn(segmentos, tolDeg) : (segmentos || []);
  }

  function extraerBordesRectos(svgPath, minLengthMm) {
    var fn = (getDet().extraerBordesRectos) || NestingTextil.extraerBordesRectos;
    return fn ? fn(svgPath, minLengthMm) : [];
  }

  function generarParesCandidatos(piezasExpandidas, config) {
    var fn = (getAcop().generarParesCandidatos) || NestingTextil.generarParesCandidatos;
    return fn ? fn(piezasExpandidas, config) : [];
  }

  function crearSuperMoldes(piezas, canvas, config) {
    var fn = (getAcop().crearSuperMoldes) || NestingTextil.crearSuperMoldes;
    if (fn) return fn(piezas, canvas, config);
    return {
      piezasParaMotor: piezas,
      superMoldesMap: {},
      metricas: { moldes_juntados: 0, total_piezas: (piezas || []).length, longitud_compartida_mm: 0, lineas_compartidas: [] }
    };
  }

  function construirSvgSuperMolde(superMolde) {
    var fn = (getDes().construirSvgSuperMolde) || NestingTextil.construirSvgSuperMolde;
    return fn ? fn(superMolde) : '';
  }

  function desempaquetarSuperMoldes(resultado, superMoldesMap) {
    var fn = (getDes().desempaquetarSuperMoldes) || NestingTextil.desempaquetarSuperMoldes;
    return fn ? fn(resultado, superMoldesMap) : { lineas_compartidas_absolutas: [], moldes_juntados: 0 };
  }

  function calcularMetricasCorteCompartido(infoDesempaquetado) {
    var fn = (getDes().calcularMetricasCorteCompartido) || NestingTextil.calcularMetricasCorteCompartido;
    return fn ? fn(infoDesempaquetado) : {
      moldes_juntados: 0,
      super_moldes_creados: 0,
      longitud_compartida_mm: 0,
      longitud_compartida_m: 0,
      lineas_compartidas_absolutas: []
    };
  }

  var alineadorBordes = {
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

  NestingTextil.alineadorBordes = alineadorBordes;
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
    module.exports = alineadorBordes;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
