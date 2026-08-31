/**
 * src/core/calculadorMateriales.js — Regla R11: Catálogo de Materiales, Costeo y Análisis Físico
 * 
 * Calcula el desglose profundo de materiales en:
 * - Porcentajes (%)
 * - Metros lineales (m)
 * - Kilogramos de masa (kg)
 * - Costos monetarios ($ USD)
 * 
 * Separa de forma estricta:
 * 1. Material Útil (Prendas efectivas + Franja recta recuperable para stock)
 * 2. Residuos y Merma Real (Huecos irregulares no aprovechables)
 * 3. Desglose analítico por cada plantilla física
 * 4. Control y métricas de inventario de rollo
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  /**
   * Determina el largo máximo en mm ocupado por las piezas en el lienzo
   * para evaluar si queda una franja limpia rectangular de ancho completo al final.
   */
  function calcularLargoMaximoUsado(sheet) {
    var largoTotal = (sheet.canvas && (sheet.canvas.alto || sheet.canvas.height)) || 2500;
    
    if (sheet.resultado && sheet.resultado.svg_element && typeof sheet.resultado.svg_element.querySelectorAll === 'function') {
      var grupos = sheet.resultado.svg_element.querySelectorAll('g');
      var maxCoordY = 0;
      for (var i = 0; i < grupos.length; i++) {
        var g = grupos[i];
        var transform = g.getAttribute('transform') || '';
        var match = transform.match(/translate\(\s*([\d.-]+)[\s,]+([\d.-]+)\s*\)/);
        if (match) {
          var y = parseFloat(match[2]) || 0;
          var piezaH = 450;
          if (y + piezaH > maxCoordY) {
            maxCoordY = y + piezaH;
          }
        }
      }
      if (maxCoordY > 0 && maxCoordY < largoTotal) {
        return Math.min(largoTotal, maxCoordY);
      }
    }

    var uso = (sheet.resultado && typeof sheet.resultado.porcentaje_uso === 'number') ? sheet.resultado.porcentaje_uso : 0.65;
    if (uso < 0.40) {
      return Math.round(largoTotal * (uso * 1.6));
    }
    return largoTotal;
  }

  /**
   * Genera el reporte exhaustivo de materiales para todas las telas procesadas.
   * 
   * @param {Object} params
   * @param {Array} params.sheets - Lista de plantillas generadas
   * @param {Object} params.materialCatalog - Catálogo de materiales
   * @param {Object} params.fabricsConfig - Configuración de telas de la orden
   * @returns {Array} Array con el reporte detallado de cada tela (material_report)
   */
  function generarReporteMateriales(params) {
    params = params || {};
    var sheets = params.sheets || [];
    var catalog = params.materialCatalog || (NestingTextil.datosSemilla && NestingTextil.datosSemilla.materialCatalog) || {};
    var fabrics = params.fabricsConfig || (NestingTextil.datosSemilla && NestingTextil.datosSemilla.telas) || {};

    // Agrupar sheets por fabric_id
    var sheetsPorTela = {};
    for (var i = 0; i < sheets.length; i++) {
      var s = sheets[i];
      var fId = s.fabric_id || 'principal';
      if (!sheetsPorTela[fId]) {
        sheetsPorTela[fId] = [];
      }
      sheetsPorTela[fId].push(s);
    }

    var reportes = [];

    for (var fabricId in sheetsPorTela) {
      if (!sheetsPorTela.hasOwnProperty(fabricId)) continue;

      var telaSheets = sheetsPorTela[fabricId];
      var telaConf = fabrics[fabricId] || {};
      var materialId = telaConf.material_id || 'algodon_24_1';
      var mat = catalog[materialId] || {
        nombre: 'Material Estándar',
        densidad_kg_m2: 0.18,
        precio_por_m2: 12.0,
        ancho_rollo: 1500,
        longitud_maxima_rollo: 15000
      };

      var anchoRolloMm = mat.ancho_rollo || (telaConf.ancho || 1500);
      var anchoRolloM = anchoRolloMm / 1000;
      var densidad = mat.densidad_kg_m2 || 0.18;
      var precioM2 = mat.precio_por_m2 || 12.0;
      var maxRolloMm = mat.longitud_maxima_rollo || 15000;
      var maxRolloM = maxRolloMm / 1000;

      var longitudTotalConsumidaMm = 0;
      var areaTotalConsumidaM2 = 0;
      var areaPiezasColocadasM2 = 0;
      var areaRemanenteRecuperadoM2 = 0;
      var longitudRemanenteRecuperadaMm = 0;

      var desglosePlantillas = [];

      for (var j = 0; j < telaSheets.length; j++) {
        var sh = telaSheets[j];
        var reps = sh.repetitions || sh.repeticiones || 1;
        var largoLienzoMm = (sh.canvas && (sh.canvas.alto || sh.canvas.height)) || telaConf.largo_lienzo || 2500;
        var largoLienzoM = largoLienzoMm / 1000;

        // Longitud y área bruta
        var largoLoteMm = largoLienzoMm * reps;
        var largoLoteM = largoLienzoM * reps;
        longitudTotalConsumidaMm += largoLoteMm;

        var areaLienzoUnitM2 = (anchoRolloMm * largoLienzoMm) / 1000000;
        var areaLoteM2 = areaLienzoUnitM2 * reps;
        areaTotalConsumidaM2 += areaLoteM2;

        // Área real de piezas
        var pctUso = (sh.resultado && typeof sh.resultado.porcentaje_uso === 'number') ? sh.resultado.porcentaje_uso : (1 - (sh.waste_percent || 30) / 100);
        var areaPiezasLoteM2 = areaLoteM2 * pctUso;
        areaPiezasColocadasM2 += areaPiezasLoteM2;

        // Detección de franja limpia recuperable (Corte recto)
        var largoUsadoMm = calcularLargoMaximoUsado(sh);
        var margenSobranteMm = largoLienzoMm - largoUsadoMm;
        var areaFranjaUnitM2 = 0;
        var areaFranjaLoteM2 = 0;
        var franjaDimensiones = null;

        if (margenSobranteMm >= 100) { // Franja de al menos 10cm de ancho completo
          areaFranjaUnitM2 = (anchoRolloMm * margenSobranteMm) / 1000000;
          areaFranjaLoteM2 = areaFranjaUnitM2 * reps;
          areaRemanenteRecuperadoM2 += areaFranjaLoteM2;
          longitudRemanenteRecuperadaMm += (margenSobranteMm * reps);
          franjaDimensiones = anchoRolloMm + ' mm × ' + margenSobranteMm + ' mm (Largo)';
        }

        var areaMermaLoteM2 = Math.max(0, areaLoteM2 - areaPiezasLoteM2 - areaFranjaLoteM2);

        // Desglose individual de esta plantilla
        desglosePlantillas.push({
          template_id: sh.template_id || ('Plantilla_' + (j + 1)),
          tipo: sh.tipo || 'estándar',
          repeticiones_fisicas: reps,
          unidades_por_lienzo: sh.unidades_por_plantilla || 0,
          total_prendas_producidas: (sh.unidades_por_plantilla || 0) * reps,
          dimensiones_lienzo_mm: anchoRolloMm + ' × ' + largoLienzoMm,
          longitud_consumida_m: Number(largoLoteM.toFixed(2)),
          area_total_m2: Number(areaLoteM2.toFixed(3)),
          peso_total_kg: Number((areaLoteM2 * densidad).toFixed(3)),
          costo_total_usd: Number((areaLoteM2 * precioM2).toFixed(2)),

          // Bloque útil
          piezas_utiles: {
            area_m2: Number(areaPiezasLoteM2.toFixed(3)),
            longitud_equiv_m: Number((areaPiezasLoteM2 / anchoRolloM).toFixed(2)),
            peso_kg: Number((areaPiezasLoteM2 * densidad).toFixed(3)),
            porcentaje: Number((pctUso * 100).toFixed(1))
          },

          // Franja recuperable
          franja_recuperable: {
            existe: areaFranjaLoteM2 > 0,
            dimensiones: franjaDimensiones,
            longitud_m: Number(((margenSobranteMm * reps) / 1000).toFixed(2)),
            area_m2: Number(areaFranjaLoteM2.toFixed(3)),
            peso_kg: Number((areaFranjaLoteM2 * densidad).toFixed(3)),
            porcentaje: Number(((areaFranjaLoteM2 / areaLoteM2) * 100).toFixed(1))
          },

          // Merma real
          merma_real: {
            area_m2: Number(areaMermaLoteM2.toFixed(3)),
            longitud_equiv_m: Number((areaMermaLoteM2 / anchoRolloM).toFixed(2)),
            peso_kg: Number((areaMermaLoteM2 * densidad).toFixed(3)),
            porcentaje: Number(((areaMermaLoteM2 / areaLoteM2) * 100).toFixed(1))
          },

          eficiencia_neta_pct: Number((((areaPiezasLoteM2 + areaFranjaLoteM2) / areaLoteM2) * 100).toFixed(1))
        });
      }

      // Desperdicio real global (huecos no recuperables)
      var areaDesperdicioRealM2 = Math.max(0, areaTotalConsumidaM2 - areaPiezasColocadasM2 - areaRemanenteRecuperadoM2);
      var areaAprovechableTotalM2 = areaPiezasColocadasM2 + areaRemanenteRecuperadoM2;

      // Metrajes lineales equivalentes
      var longitudTotalConsumidaM = longitudTotalConsumidaMm / 1000;
      var longitudPiezasEquivM = areaPiezasColocadasM2 / anchoRolloM;
      var longitudRemanenteRecuperadaM = longitudRemanenteRecuperadaMm / 1000;
      var longitudDesperdicioEquivM = areaDesperdicioRealM2 / anchoRolloM;
      var longitudAprovechableTotalM = longitudPiezasEquivM + longitudRemanenteRecuperadaM;

      // Balances en Masa (kg)
      var pesoTotalConsumidoKg = areaTotalConsumidaM2 * densidad;
      var kgUsados = areaPiezasColocadasM2 * densidad;
      var kgRemanenteRecuperado = areaRemanenteRecuperadoM2 * densidad;
      var kgDesperdicioReal = areaDesperdicioRealM2 * densidad;
      var kgAprovechableTotal = kgUsados + kgRemanenteRecuperado;

      // Balances en Costos ($ USD)
      var costoTotal = areaTotalConsumidaM2 * precioM2;
      var costoPiezasUtiles = areaPiezasColocadasM2 * precioM2;
      var valorRemanenteRecuperado = areaRemanenteRecuperadoM2 * precioM2;
      var costoDesperdicioReal = areaDesperdicioRealM2 * precioM2;

      // Porcentajes globales
      var pctPiezasUtiles = (areaPiezasColocadasM2 / areaTotalConsumidaM2) * 100;
      var pctRemanenteRecuperado = (areaRemanenteRecuperadoM2 / areaTotalConsumidaM2) * 100;
      var pctDesperdicioReal = (areaDesperdicioRealM2 / areaTotalConsumidaM2) * 100;
      var pctAprovechableTotal = (areaAprovechableTotalM2 / areaTotalConsumidaM2) * 100;

      // Consumo y estado del rollo
      var pctConsumoRollo = (longitudTotalConsumidaMm / maxRolloMm) * 100;
      var longitudRemanenteRolloM = Math.max(0, maxRolloM - longitudTotalConsumidaM);
      var pctRemanenteRollo = Math.max(0, 100 - pctConsumoRollo);

      var advertencia = null;
      if (pctConsumoRollo > 100) {
        advertencia = '⚠️ AVISO: El metraje requerido (' + longitudTotalConsumidaM.toFixed(1) + ' m) supera la longitud total del rollo (' + maxRolloM.toFixed(1) + ' m). Se requiere más de 1 rollo de tela.';
      } else if (pctConsumoRollo >= 80) {
        advertencia = 'Consumo de rollo supera el 80% (' + pctConsumoRollo.toFixed(1) + '%). Verificar stock disponible.';
      }

      reportes.push({
        fabric_id: fabricId,
        material_id: materialId,
        material_nombre: mat.nombre,
        densidad_kg_m2: densidad,
        precio_por_m2: precioM2,
        ancho_rollo_mm: anchoRolloMm,
        ancho_rollo_m: anchoRolloM,

        // 1. TOTAL CORTADO (100%)
        total_cortado: {
          porcentaje: 100.0,
          area_m2: Number(areaTotalConsumidaM2.toFixed(3)),
          longitud_m: Number(longitudTotalConsumidaM.toFixed(2)),
          peso_kg: Number(pesoTotalConsumidoKg.toFixed(3)),
          costo_usd: Number(costoTotal.toFixed(2))
        },

        // 2. BLOQUE DE MATERIAL ÚTIL / APROVECHABLE
        material_util: {
          prendas_efectivas: {
            porcentaje: Number(pctPiezasUtiles.toFixed(1)),
            area_m2: Number(areaPiezasColocadasM2.toFixed(3)),
            longitud_m: Number(longitudPiezasEquivM.toFixed(2)),
            peso_kg: Number(kgUsados.toFixed(3)),
            costo_usd: Number(costoPiezasUtiles.toFixed(2))
          },
          remanente_recuperado: {
            porcentaje: Number(pctRemanenteRecuperado.toFixed(1)),
            area_m2: Number(areaRemanenteRecuperadoM2.toFixed(3)),
            longitud_m: Number(longitudRemanenteRecuperadaM.toFixed(2)),
            peso_kg: Number(kgRemanenteRecuperado.toFixed(3)),
            costo_usd: Number(valorRemanenteRecuperado.toFixed(2))
          },
          subtotal_aprovechable: {
            porcentaje: Number(pctAprovechableTotal.toFixed(1)),
            area_m2: Number(areaAprovechableTotalM2.toFixed(3)),
            longitud_m: Number(longitudAprovechableTotalM.toFixed(2)),
            peso_kg: Number(kgAprovechableTotal.toFixed(3)),
            costo_usd: Number((costoPiezasUtiles + valorRemanenteRecuperado).toFixed(2))
          }
        },

        // 3. BLOQUE DE RESIDUOS Y MERMA REAL (No recuperable)
        residuos_merma: {
          porcentaje: Number(pctDesperdicioReal.toFixed(1)),
          area_m2: Number(areaDesperdicioRealM2.toFixed(3)),
          longitud_m: Number(longitudDesperdicioEquivM.toFixed(2)),
          peso_kg: Number(kgDesperdicioReal.toFixed(3)),
          costo_usd: Number(costoDesperdicioReal.toFixed(2))
        },

        // 4. ESTADO DEL ROLLO Y DISPONIBILIDAD
        estado_rollo: {
          longitud_total_rollo_m: Number(maxRolloM.toFixed(2)),
          longitud_consumida_m: Number(longitudTotalConsumidaM.toFixed(2)),
          porcentaje_consumo: Number(pctConsumoRollo.toFixed(1)),
          longitud_remanente_rollo_m: Number(longitudRemanenteRolloM.toFixed(2)),
          porcentaje_remanente: Number(pctRemanenteRollo.toFixed(1)),
          advertencia: advertencia
        },

        // 5. DESGLOSE POR PLANTILLA INDIVIDUAL
        desglose_plantillas: desglosePlantillas,

        // Campos legados para compatibilidad estricta
        area_total_consumida_m2: Number(areaTotalConsumidaM2.toFixed(3)),
        area_piezas_colocadas_m2: Number(areaPiezasColocadasM2.toFixed(3)),
        area_remanente_recuperado_m2: Number(areaRemanenteRecuperadoM2.toFixed(3)),
        area_desperdicio_real_m2: Number(areaDesperdicioRealM2.toFixed(3)),
        kg_usados: Number(kgUsados.toFixed(3)),
        kg_desperdicio_real: Number(kgDesperdicioReal.toFixed(3)),
        kg_remanente_recuperado: Number(kgRemanenteRecuperado.toFixed(3)),
        costo_total: Number(costoTotal.toFixed(2)),
        longitud_total_consumida_mm: longitudTotalConsumidaMm,
        longitud_total_consumida_m: Number(longitudTotalConsumidaM.toFixed(2)),
        longitud_maxima_rollo_m: Number(maxRolloM.toFixed(2)),
        porcentaje_consumo_rollo: Number(pctConsumoRollo.toFixed(1)),
        advertencia_rollo: advertencia
      });
    }

    return reportes;
  }

  NestingTextil.calcularLargoMaximoUsado = calcularLargoMaximoUsado;
  NestingTextil.generarReporteMateriales = generarReporteMateriales;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      calcularLargoMaximoUsado: calcularLargoMaximoUsado,
      generarReporteMateriales: generarReporteMateriales
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
