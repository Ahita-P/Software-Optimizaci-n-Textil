/**
 * src/core/calculador/generadorEscenariosSvg.js — Renderizado DOM SVG Nativo de Escenarios
 * 
 * Construye los elementos DOM SVG para los 3 escenarios visuales:
 * - Escenario 1: Bruto (Solo Ancla)
 * - Escenario 2: Análisis (Fondo amarillo de huecos + Línea roja de corte ≥30%)
 * - Escenario 3: Final (Ancla + Piezas de relleno ubicadas + Líneas verdes de corte compartido R15)
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  /**
   * Construye el elemento DOM SVG nativo para un escenario específico (1, 2 o 3).
   * Clona directamente el SVG nativo devuelto por el motor activo (deepnest o svgnest)
   * garantizando que el viewBox y las piezas coincidan con precisión absoluta sin desbordes.
   * 
   * @param {Object} sheet - Plantilla con resultado y canvas
   * @param {number} numEscenario - 1 (Bruto), 2 (Análisis) o 3 (Final)
   * @param {Object} layoutRelleno - Resultado del relleno (opcional para Escenario 3)
   * @returns {SVGElement} Elemento SVG listo para incrustar en el DOM
   */
  function construirSvgEscenario(sheet, numEscenario, layoutRelleno) {
    if (typeof document === 'undefined') {
      return null;
    }

    var canvas = sheet.canvas || { ancho: 1500, alto: 2500 };
    var ancho = canvas.ancho || canvas.width || 1500;
    var alto = canvas.alto || canvas.height || 2500;
    var evalFranja = sheet.evaluacion_franja || 
      (NestingTextil.evaluarFranja30Porciento ? NestingTextil.evaluarFranja30Porciento(sheet, ancho) : { corte_30: false, punto_corte_mm: null, franja_pct: 0 });

    var NS = "http://www.w3.org/2000/svg";

    // Base SVG: Si es Escenario 3 y hay layout combinado, usar el SVG combinado del motor.
    var baseSvg = null;
    if (numEscenario === 3 && layoutRelleno && layoutRelleno.resultado_combinado && layoutRelleno.resultado_combinado.svg_element) {
      baseSvg = layoutRelleno.resultado_combinado.svg_element;
    } else if (sheet.resultado && sheet.resultado.svg_element) {
      baseSvg = sheet.resultado.svg_element;
    }

    var svg;
    if (baseSvg && typeof baseSvg.cloneNode === 'function') {
      svg = baseSvg.cloneNode(true);
      svg.setAttribute("style", "max-width: 100%; max-height: 260px; height: auto; border-radius: 4px;");
    } else {
      // Fallback para entornos de test unitario sin SVG del motor
      svg = document.createElementNS(NS, "svg");
      svg.setAttribute("xmlns", NS);
      svg.setAttribute("width", ancho);
      svg.setAttribute("height", alto);
      svg.setAttribute("viewBox", "0 0 " + ancho + " " + alto);
      svg.setAttribute("style", "max-width: 100%; max-height: 260px; height: auto; border-radius: 4px;");

      var binRect = document.createElementNS(NS, "rect");
      binRect.setAttribute("id", "bin_bg");
      binRect.setAttribute("x", "0");
      binRect.setAttribute("y", "0");
      binRect.setAttribute("width", ancho);
      binRect.setAttribute("height", alto);
      binRect.setAttribute("fill", "#ffffff");
      binRect.setAttribute("stroke", "#334155");
      binRect.setAttribute("stroke-width", "2");
      svg.appendChild(binRect);
    }

    // Obtener dimensiones reales del viewBox del SVG
    var viewBoxAttr = svg.getAttribute("viewBox");
    var vbWidth = ancho;
    var vbHeight = alto;
    if (viewBoxAttr) {
      var parts = viewBoxAttr.split(/[\s,]+/);
      if (parts.length === 4) {
        vbWidth = parseFloat(parts[2]) || ancho;
        vbHeight = parseFloat(parts[3]) || alto;
      }
    }

    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("style", "max-width: 100%; max-height: 280px; height: auto; border-radius: 4px; aspect-ratio: " + vbWidth + " / " + vbHeight + ";");

    var puntoCorteX = evalFranja.punto_corte_mm || vbWidth;

    if (numEscenario === 1) {
      // ═══ ESCENARIO 1: Solo Ancla ═══
      return svg;
    } else if (numEscenario === 2) {
      // ═══ ESCENARIO 2: Análisis de Espacio ═══
      var rectAmarillo = document.createElementNS(NS, "rect");
      rectAmarillo.setAttribute("id", "espacio_relleno_amarillo");
      rectAmarillo.setAttribute("x", "0");
      rectAmarillo.setAttribute("y", "0");
      rectAmarillo.setAttribute("width", evalFranja.corte_30 ? puntoCorteX : vbWidth);
      rectAmarillo.setAttribute("height", vbHeight);
      rectAmarillo.setAttribute("fill", "#fef08a");
      rectAmarillo.setAttribute("fill-opacity", "0.45");

      var primerG = svg.querySelector('g');
      if (primerG) {
        svg.insertBefore(rectAmarillo, primerG);
      } else {
        svg.appendChild(rectAmarillo);
      }

      // Si hubo corte ≥30%: Línea roja VERTICAL en X = puntoCorteX
      if (evalFranja.corte_30 && evalFranja.punto_corte_mm) {
        var lineaCorte = document.createElementNS(NS, "line");
        lineaCorte.setAttribute("id", "linea_corte_30");
        lineaCorte.setAttribute("x1", puntoCorteX);
        lineaCorte.setAttribute("y1", "0");
        lineaCorte.setAttribute("x2", puntoCorteX);
        lineaCorte.setAttribute("y2", vbHeight);
        lineaCorte.setAttribute("stroke", "#ef4444");
        lineaCorte.setAttribute("stroke-width", "8");
        lineaCorte.setAttribute("stroke-dasharray", "24,16");
        svg.appendChild(lineaCorte);

        var textoDevuelta = document.createElementNS(NS, "text");
        textoDevuelta.setAttribute("x", puntoCorteX + Math.max(40, (vbWidth - puntoCorteX) / 2));
        textoDevuelta.setAttribute("y", vbHeight / 2);
        textoDevuelta.setAttribute("text-anchor", "middle");
        textoDevuelta.setAttribute("dominant-baseline", "middle");
        textoDevuelta.setAttribute("fill", "#94a3b8");
        textoDevuelta.setAttribute("font-size", "28");
        textoDevuelta.setAttribute("font-weight", "600");
        textoDevuelta.setAttribute("font-family", "sans-serif");
        textoDevuelta.textContent = "Tela devuelta al rollo (" + evalFranja.franja_pct + "%)";
        svg.appendChild(textoDevuelta);
      }
    } else if (numEscenario === 3) {
      // ═══ ESCENARIO 3: Resultado Final (Ancla + Relleno) ═══
      if (evalFranja.corte_30 && evalFranja.punto_corte_mm) {
        var lineaCorte3 = document.createElementNS(NS, "line");
        lineaCorte3.setAttribute("id", "linea_corte_30");
        lineaCorte3.setAttribute("x1", puntoCorteX);
        lineaCorte3.setAttribute("y1", "0");
        lineaCorte3.setAttribute("x2", puntoCorteX);
        lineaCorte3.setAttribute("y2", vbHeight);
        lineaCorte3.setAttribute("stroke", "#ef4444");
        lineaCorte3.setAttribute("stroke-width", "8");
        lineaCorte3.setAttribute("stroke-dasharray", "24,16");
        svg.appendChild(lineaCorte3);
      }

      // R15: Líneas de corte compartido
      var metricasR15 = null;
      if (sheet.resultado && sheet.resultado.metricas_r15) {
        metricasR15 = sheet.resultado.metricas_r15;
      } else if (sheet.resultado && sheet.resultado.metricas_r15_pre) {
        metricasR15 = sheet.resultado.metricas_r15_pre;
      }
      if (layoutRelleno && layoutRelleno.resultado_combinado && layoutRelleno.resultado_combinado.metricas_r15) {
        metricasR15 = layoutRelleno.resultado_combinado.metricas_r15;
      }

      if (metricasR15 && metricasR15.lineas_compartidas_absolutas && metricasR15.lineas_compartidas_absolutas.length > 0) {
        var lineas = metricasR15.lineas_compartidas_absolutas;
        for (var lci = 0; lci < lineas.length; lci++) {
          var lc = lineas[lci];
          var lineaVerde = document.createElementNS(NS, "line");
          lineaVerde.setAttribute("x1", Math.round(lc.x1));
          lineaVerde.setAttribute("y1", Math.round(lc.y1));
          lineaVerde.setAttribute("x2", Math.round(lc.x2));
          lineaVerde.setAttribute("y2", Math.round(lc.y2));
          lineaVerde.setAttribute("stroke", "#10b981");
          lineaVerde.setAttribute("stroke-width", "3");
          lineaVerde.setAttribute("stroke-linecap", "round");
          lineaVerde.setAttribute("data-tipo", "corte-compartido-r15");
          svg.appendChild(lineaVerde);
        }
      }
    }

    return svg;
  }

  /**
   * Genera los metadatos de los 3 escenarios visuales por cada plantilla.
   */
  function generarMetadatosEscenarios(sheet, evalFranja, resultadoRelleno) {
    return {
      escenario_1_bruto: {
        descripcion: 'Resultado bruto del nesteo del producto ancla',
        piezas_ancla: true,
        piezas_relleno: false,
        linea_corte_roja: false,
        sombreado_amarillo: false
      },
      escenario_2_analisis: {
        descripcion: 'Análisis de espacio disponible para la 2da etapa',
        piezas_ancla: true,
        piezas_relleno: false,
        linea_corte_roja: evalFranja.corte_30,
        punto_corte_mm: evalFranja.punto_corte_mm,
        sombreado_amarillo: true,
        zona_sombreado: evalFranja.corte_30 ? 'solo_huecos_internos' : 'huecos_internos_y_franja',
        franja_pct: evalFranja.franja_pct
      },
      escenario_3_final: {
        descripcion: 'Resultado final con piezas del producto de relleno',
        piezas_ancla: true,
        piezas_relleno: !!(resultadoRelleno && (resultadoRelleno.unidades_colocadas > 0 || resultadoRelleno.unidades_colocadas_por_lienzo > 0)),
        linea_corte_roja: evalFranja.corte_30,
        punto_corte_mm: evalFranja.punto_corte_mm,
        sombreado_amarillo: true,
        unidades_relleno_colocadas: resultadoRelleno ? (resultadoRelleno.unidades_colocadas_por_lienzo || resultadoRelleno.unidades_colocadas || 0) : 0,
        producto_relleno_id: resultadoRelleno ? resultadoRelleno.producto_id : null
      }
    };
  }

  NestingTextil.generadorEscenariosSvg = {
    construirSvgEscenario: construirSvgEscenario,
    generarMetadatosEscenarios: generarMetadatosEscenarios
  };
  NestingTextil.construirSvgEscenario = construirSvgEscenario;
  NestingTextil.generarMetadatosEscenarios = generarMetadatosEscenarios;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      construirSvgEscenario: construirSvgEscenario,
      generarMetadatosEscenarios: generarMetadatosEscenarios
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
