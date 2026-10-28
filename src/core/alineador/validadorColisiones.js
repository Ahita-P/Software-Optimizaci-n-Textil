/**
 * validadorColisiones.js — Validación de solapamiento con ClipperLib y BBox para Super-Moldes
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

  /**
   * Obtiene la instancia activa de ClipperLib (entorno navegador o Node).
   */
  function obtenerClipperLib() {
    return (typeof window !== 'undefined' && window.ClipperLib) || 
           (typeof ClipperLib !== 'undefined' ? ClipperLib : null) ||
           (typeof require !== 'undefined' ? (function(){ 
             try { return require('../../../SVGnest-master/util/clipper'); } 
             catch(e){ 
               try { return require('../../SVGnest-master/util/clipper'); } 
               catch(e2){ return null; } 
             } 
           })() : null);
  }

  /**
   * Calcula el bounding box de un conjunto de vértices transformados.
   */
  function calcularBBox(vertices, rotacion_deg, tx, ty) {
    var minX = Infinity, maxX = -Infinity;
    var minY = Infinity, maxY = -Infinity;
    var rotP = (getGeom().rotarPunto) || NestingTextil.rotarPunto;

    for (var i = 0; i < vertices.length; i++) {
      var p = rotP(vertices[i].x, vertices[i].y, rotacion_deg);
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
    var parseVerts = (getGeom().parsearVerticesSvg) || NestingTextil.parsearVerticesSvg;

    for (var i = 0; i < superMolde.componentes.length; i++) {
      var comp = superMolde.componentes[i];
      var vertices = parseVerts(comp.svgPath);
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
   * Verificación simple de solapamiento entre dos bounding boxes.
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
   * Usa la misma tolerancia de área que el validador del plano final (0.1 mm²).
   */
  function poligonosSeSolapan(verticesA, rotA, txA, tyA, verticesB, rotB, txB, tyB, clipperLib) {
    clipperLib = clipperLib || obtenerClipperLib();
    if (!clipperLib) {
      var bboxA = calcularBBox(verticesA, rotA, txA, tyA);
      var bboxB = calcularBBox(verticesB, rotB, txB, tyB);
      return seSolapanBBox(bboxA, bboxB);
    }

    var rotP = (getGeom().rotarPunto) || NestingTextil.rotarPunto;
    var scale = 1000;
    var polyA = [];
    for (var i = 0; i < verticesA.length; i++) {
      var pA = rotP(verticesA[i].x, verticesA[i].y, rotA);
      polyA.push({ X: Math.round((pA.x + txA) * scale), Y: Math.round((pA.y + tyA) * scale) });
    }

    var polyB = [];
    for (var j = 0; j < verticesB.length; j++) {
      var pB = rotP(verticesB[j].x, verticesB[j].y, rotB);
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

      return totalAreaMm2 > 0.1;
    } catch (e) {
      var bA = calcularBBox(verticesA, rotA, txA, tyA);
      var bB = calcularBBox(verticesB, rotB, txB, tyB);
      return seSolapanBBox(bA, bB);
    }
  }

  /**
   * Calcula el vector de traslación para acoplar el borde B al borde A
   * de forma que queden colineales y adyacentes cara a cara.
   */
  function calcularVectorAcoplamiento(bordeA, bordeB_local, rotB_deg) {
    var rotP = (getGeom().rotarPunto) || NestingTextil.rotarPunto;
    var bInicio = rotP(bordeB_local.inicio.x, bordeB_local.inicio.y, rotB_deg);
    var bFin = rotP(bordeB_local.fin.x, bordeB_local.fin.y, rotB_deg);

    var cAx = (bordeA.inicio.x + bordeA.fin.x) / 2;
    var cAy = (bordeA.inicio.y + bordeA.fin.y) / 2;

    var cBx = (bInicio.x + bFin.x) / 2;
    var cBy = (bInicio.y + bFin.y) / 2;

    var dx = cAx - cBx;
    var dy = cAy - cBy;

    return { dx: dx, dy: dy };
  }

  // Paths use the same 1000 integer units per millimetre as the final verifier.
  function prepararSeparacion(paths,spacing,lib) {
    lib=lib||obtenerClipperLib();
    if(!lib||!Number.isFinite(spacing)||spacing<0)throw Error('Separación geométrica inválida.');
    var expanded=paths;
    if(spacing>0){
      expanded=[];
      var offset=new lib.ClipperOffset(2,10);
      offset.AddPaths(paths,lib.JoinType.jtRound,lib.EndType.etClosedPolygon);
      offset.Execute(expanded,Math.max(0,spacing/2-.001)*1000);
    }
    if(!expanded.length)throw Error('No se pudo comprobar la separación del molde.');
    var bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
    expanded.forEach(p=>p.forEach(v=>{
      bounds.minX=Math.min(bounds.minX,v.X);bounds.maxX=Math.max(bounds.maxX,v.X);
      bounds.minY=Math.min(bounds.minY,v.Y);bounds.maxY=Math.max(bounds.maxY,v.Y);
    }));
    return {paths:expanded,bounds};
  }
  function invadenSeparacion(a,b,lib) {
    if(!seSolapanBBox(a.bounds,b.bounds))return false;
    lib=lib||obtenerClipperLib();
    var operation=new lib.Clipper(),intersection=[];
    operation.AddPaths(a.paths,lib.PolyType.ptSubject,true);
    operation.AddPaths(b.paths,lib.PolyType.ptClip,true);
    if(!operation.Execute(lib.ClipType.ctIntersection,intersection,lib.PolyFillType.pftNonZero,lib.PolyFillType.pftNonZero))
      throw Error('No se pudo verificar la distancia entre moldes.');
    return Math.abs(intersection.reduce((n,p)=>n+lib.Clipper.Area(p),0))/1e6>.01;
  }

  var exportObj = {
    prepararSeparacion:prepararSeparacion,
    invadenSeparacion:invadenSeparacion,
    obtenerClipperLib: obtenerClipperLib,
    calcularBBox: calcularBBox,
    calcularBBoxSuperMolde: calcularBBoxSuperMolde,
    seSolapanBBox: seSolapanBBox,
    poligonosSeSolapan: poligonosSeSolapan,
    calcularVectorAcoplamiento: calcularVectorAcoplamiento
  };

  NestingTextil.validadorColisiones = exportObj;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportObj;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
