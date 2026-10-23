/**
 * src/core/calculadorMateriales.js — R11: Catálogo de Materiales, Costeo y Reportes
 * Orquestador de costeo, merma y rendimientos textiles. Delega análisis geométrico
 * a evaluadorFranja.js y renderizado visual a generadorEscenariosSvg.js.
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  // ═══════════════════════════════════════════════════════════════
  // Horizontal strip evaluation is shared by geometry, reporting and inventory planning.
  // ═══════════════════════════════════════════════════════════════
  var _franjaModule = null;
  if (typeof require === 'function') {
    try { _franjaModule = require('./calculador/evaluadorFranja'); } catch(e) {}
  }

  function getFranja() {
    return _franjaModule || NestingTextil.evaluadorFranja || {};
  }

  function calcularBoundingBoxGlobalPiezas(sheet) {
    var fn = getFranja().calcularBoundingBoxGlobalPiezas;
    if (fn) return fn(sheet);
    if (NestingTextil.calcularBoundingBoxGlobalPiezas && NestingTextil.calcularBoundingBoxGlobalPiezas !== calcularBoundingBoxGlobalPiezas) {
      return NestingTextil.calcularBoundingBoxGlobalPiezas(sheet);
    }
    return null;
  }

  function calcularLargoMaximoUsado(sheet) {
    var fn = getFranja().calcularLargoMaximoUsado;
    if (fn) return fn(sheet);
    if (NestingTextil.calcularLargoMaximoUsado && NestingTextil.calcularLargoMaximoUsado !== calcularLargoMaximoUsado) {
      return NestingTextil.calcularLargoMaximoUsado(sheet);
    }
    throw new Error('El evaluador geométrico de la franja no está disponible.');
  }

  function evaluarFranja30Porciento(sheet, anchoRolloMm, config) {
    var fn = getFranja().evaluarFranja30Porciento;
    if (fn) return fn(sheet, anchoRolloMm, config);
    if (NestingTextil.evaluarFranja30Porciento && NestingTextil.evaluarFranja30Porciento !== evaluarFranja30Porciento) {
      return NestingTextil.evaluarFranja30Porciento(sheet, anchoRolloMm, config);
    }
    throw new Error('El evaluador geométrico de la franja no está disponible.');
  }

  // ═══════════════════════════════════════════════════════════════
  // RENDERIZADO DOM SVG DE ESCENARIOS (Módulo generadorEscenariosSvg.js)
  // ═══════════════════════════════════════════════════════════════
  var _svgEscenariosModule = null;
  if (typeof require === 'function') {
    try { _svgEscenariosModule = require('./calculador/generadorEscenariosSvg'); } catch(e) {}
  }

  function getSvgEscenarios() {
    return _svgEscenariosModule || NestingTextil.generadorEscenariosSvg || {};
  }

  function construirSvgEscenario(sheet, numEscenario, layoutRelleno) {
    var fn = getSvgEscenarios().construirSvgEscenario;
    if (fn) return fn(sheet, numEscenario, layoutRelleno);
    if (NestingTextil.construirSvgEscenario && NestingTextil.construirSvgEscenario !== construirSvgEscenario) {
      return NestingTextil.construirSvgEscenario(sheet, numEscenario, layoutRelleno);
    }
    return null;
  }

  function generarMetadatosEscenarios(sheet, evalFranja, resultadoRelleno) {
    var fn = getSvgEscenarios().generarMetadatosEscenarios;
    if (fn) return fn(sheet, evalFranja, resultadoRelleno);
    if (NestingTextil.generarMetadatosEscenarios && NestingTextil.generarMetadatosEscenarios !== generarMetadatosEscenarios) {
      return NestingTextil.generarMetadatosEscenarios(sheet, evalFranja, resultadoRelleno);
    }
    return {
      escenario_1_bruto: { descripcion: 'Resultado bruto del nesteo del producto ancla', piezas_ancla: true, piezas_relleno: false },
      escenario_2_analisis: { descripcion: 'Análisis de espacio disponible para la 2da etapa', piezas_ancla: true, piezas_relleno: false, linea_corte_roja: !!(evalFranja && evalFranja.corte_30) },
      escenario_3_final: { descripcion: 'Resultado final con piezas del producto de relleno', piezas_ancla: true, piezas_relleno: !!(resultadoRelleno && resultadoRelleno.unidades_colocadas > 0) }
    };
  }


  /**
   * Genera el reporte exhaustivo de materiales para todas las telas procesadas.
   */
  function generarReporteMateriales(params) {
    params = params || {};
    var sheets = params.sheets || [];
    var catalog = params.materialCatalog || {};
    var fabrics = params.fabricsConfig || {};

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
      var materialId=telaConf.material_id,mat=catalog[materialId];
      if(!params.allowMissingMaterial&&(!mat||!(mat.densidad_kg_m2>0)||!Number.isFinite(mat.precio_por_m2)||mat.precio_por_m2<0))throw new Error('Faltan datos del material registrado para '+fabricId+'.');
      mat=mat||{nombre:'Material sin especificar'};
      var anchoRolloMm=telaConf.ancho_rollo_mm ?? mat.ancho_rollo ?? telaConf.ancho_bruto_mm ?? telaConf.ancho;
      var anchoRolloM = anchoRolloMm / 1000;
      var densidad = mat.densidad_kg_m2 ?? 0;
      var precioM2 = mat.precio_por_m2 ?? 0;
      var maxRolloMm = telaConf.longitud_disponible_rollo_mm ?? mat.longitud_maxima_rollo ?? 0;
      var maxRolloM = maxRolloMm / 1000;

      var longitudBrutaMm = 0;
      var longitudFisicaMm = 0;
      var areaBrutaM2 = 0;
      var areaDevueltaAlRolloM2 = 0;
      var areaPiezasColocadasM2 = 0; // Prendas Ancla (Principales)
      var areaRellenoTotalM2 = 0;    // Prendas Relleno (Gorros)
      var unidadesRellenoTotal = 0;
      var productoRellenoId = null;

      var moldesJuntadosTotal = 0;
      var superMoldesTotal = 0;
      var longitudCompartidaTotalM = 0;
      var referenciaInterna = false;

      var desglosePlantillas = [];

      for (var j = 0; j < telaSheets.length; j++) {
        var sh = telaSheets[j];
        var reps = sh.repetitions || sh.repeticiones || 1;
        var canvasWidth = (sh.canvas && (sh.canvas.ancho || sh.canvas.width)) || telaConf.ancho;
        var canvasHeight = (sh.canvas && (sh.canvas.alto || sh.canvas.height)) || telaConf.alto;

        var areaLienzoUnitM2 = (canvasWidth * canvasHeight) / 1000000;
        var combinedLayout = sh.resultado_relleno && sh.resultado_relleno.resultado_combinado;
        var evalFranja = sh.evaluacion_franja || evaluarFranja30Porciento(Object.assign({},sh,{resultado:combinedLayout || sh.resultado}), anchoRolloMm);

        var areaDevueltaUnitM2 = evalFranja.area_devuelta_m2;
        var areaDevueltaLoteM2 = areaDevueltaUnitM2 * reps;
        areaDevueltaAlRolloM2 += areaDevueltaLoteM2;

        var areaConsumidaUnitM2 = areaLienzoUnitM2 - areaDevueltaUnitM2;
        var areaConsumidaLoteM2 = areaConsumidaUnitM2 * reps;

        var largoCortadoMm = evalFranja.corte_30 ? evalFranja.punto_corte_mm : canvasHeight;
        var largoCortadoLoteMm = largoCortadoMm * reps;

        longitudBrutaMm += largoCortadoLoteMm;
        longitudFisicaMm += (largoCortadoMm+(telaConf.margen_largo_mm||0))*reps;
        areaBrutaM2 += areaConsumidaLoteM2;

        var pctUso = (sh.resultado && typeof sh.resultado.porcentaje_uso === 'number') 
          ? sh.resultado.porcentaje_uso 
          : (1 - (sh.waste_percent ?? 100) / 100);
        var areaPiezasUnitM2 = Number.isFinite(sh.resultado?.area_piezas_mm2) ? sh.resultado.area_piezas_mm2/1e6 : areaLienzoUnitM2 * pctUso;
        var areaPiezasLoteM2 = areaPiezasUnitM2 * reps;
        areaPiezasColocadasM2 += areaPiezasLoteM2;

        // ═══ Relleno (Prioridad 2 / Gorros) ═══
        var resRelleno = sh.resultado_relleno;
        var unidadesRellenoLienzo = 0;
        var unidadesRellenoLote = 0;
        var areaRellenoUnitM2 = 0;
        var areaRellenoLoteM2 = 0;

        if (resRelleno && (resRelleno.unidades_colocadas_por_lienzo > 0 || resRelleno.total_unidades_producidas > 0)) {
          unidadesRellenoLienzo = resRelleno.unidades_colocadas_por_lienzo || 0;
          unidadesRellenoLote = resRelleno.total_unidades_producidas || (unidadesRellenoLienzo * reps);
          productoRellenoId = resRelleno.producto_id || productoRellenoId;

          if (resRelleno.resultado_combinado && Number.isFinite(resRelleno.resultado_combinado.area_piezas_mm2)) {
            areaRellenoUnitM2 = Math.max(0, resRelleno.resultado_combinado.area_piezas_mm2 / 1e6 - areaPiezasUnitM2);
            areaRellenoLoteM2 = areaRellenoUnitM2 * reps;
          } else if (resRelleno.area_total_lote_m2 > 0) {
            areaRellenoLoteM2 = resRelleno.area_total_lote_m2;
            areaRellenoUnitM2 = resRelleno.area_por_lienzo_m2 || (areaRellenoLoteM2 / reps);
          } else if (resRelleno.area_unitaria_m2 > 0) {
            areaRellenoUnitM2 = unidadesRellenoLienzo * resRelleno.area_unitaria_m2;
            areaRellenoLoteM2 = unidadesRellenoLote * resRelleno.area_unitaria_m2;
          } else if (resRelleno.resultado_combinado && typeof resRelleno.resultado_combinado.porcentaje_uso === 'number') {
            var pctComb = resRelleno.resultado_combinado.porcentaje_uso;
            var areaCombUnitM2 = areaConsumidaUnitM2 * pctComb;
            areaRellenoUnitM2 = Math.max(0, areaCombUnitM2 - areaPiezasUnitM2);
            areaRellenoLoteM2 = areaRellenoUnitM2 * reps;
          }
        }

        areaRellenoTotalM2 += areaRellenoLoteM2;
        unidadesRellenoTotal += unidadesRellenoLote;

        // Residuo bruto (espacio blanco solo con ancla)
        var areaResiduoBrutoLoteM2 = Math.max(0, areaConsumidaLoteM2 - areaPiezasLoteM2);
        var pctResiduoBruto = areaConsumidaLoteM2 > 0 ? (areaResiduoBrutoLoteM2 / areaConsumidaLoteM2) * 100 : 0;
        var pctUsoBruto = areaConsumidaLoteM2 > 0 ? (areaPiezasLoteM2 / areaConsumidaLoteM2) * 100 : 0;

        // Residuo final (espacio blanco real tras ubicar relleno)
        var areaResiduoFinalLoteM2 = Math.max(0, areaResiduoBrutoLoteM2 - areaRellenoLoteM2);
        var pctResiduoFinal = areaConsumidaLoteM2 > 0 ? (areaResiduoFinalLoteM2 / areaConsumidaLoteM2) * 100 : 0;
        var areaPiezasTotalLoteM2 = areaPiezasLoteM2 + areaRellenoLoteM2;
        var pctUsoFinal = areaConsumidaLoteM2 > 0 ? (areaPiezasTotalLoteM2 / areaConsumidaLoteM2) * 100 : 0;

        var largoCortadoLoteM = largoCortadoLoteMm / 1000;

        // ═══ R15: Métricas de corte compartido de esta plantilla ═══
        var metR15 = null;
        if (sh.resultado && sh.resultado.metricas_r15 && (sh.resultado.metricas_r15.moldes_juntados > 0 || (sh.resultado.metricas_r15.lineas_compartidas_absolutas && sh.resultado.metricas_r15.lineas_compartidas_absolutas.length > 0))) {
          metR15 = sh.resultado.metricas_r15;
        } else if (sh.resultado && sh.resultado.metricas_r15_pre && sh.resultado.metricas_r15_pre.moldes_juntados > 0) {
          metR15 = sh.resultado.metricas_r15_pre;
        } else if (sh.resultado && sh.resultado.metricas_r15) {
          metR15 = sh.resultado.metricas_r15;
        }
        if (metR15) {
          moldesJuntadosTotal += (metR15.moldes_juntados || 0) * reps;
          superMoldesTotal += (metR15.super_moldes_creados || 0) * reps;
          longitudCompartidaTotalM += (metR15.longitud_compartida_m || 0) * reps;
          referenciaInterna=referenciaInterna||(metR15.lineas_compartidas_absolutas||[]).some(l=>l.referencia);
        }

        desglosePlantillas.push({
          template_id: sh.template_id || ('Plantilla_' + (j + 1)),
          tipo: sh.tipo || 'estándar',
          repeticiones_fisicas: reps,
          unidades_por_lienzo: sh.unidades_por_plantilla || 0,
          total_prendas_producidas: (sh.unidades_por_plantilla || 0) * reps,
          dimensiones_lienzo_mm: canvasWidth + ' × ' + canvasHeight,
          longitud_consumida_m: Number(largoCortadoLoteM.toFixed(2)),
          area_total_m2: Number(areaConsumidaLoteM2.toFixed(3)),
          peso_total_kg: Number((areaConsumidaLoteM2 * densidad).toFixed(3)),
          costo_total_usd: Number((areaConsumidaLoteM2 * precioM2).toFixed(2)),

          metricas_r15: metR15 ? {
            moldes_juntados: metR15.moldes_juntados || 0,
            super_moldes_creados: metR15.super_moldes_creados || 0,
            longitud_compartida_m: metR15.longitud_compartida_m || 0
          } : null,

          piezas_utiles: {
            area_m2: Number(areaPiezasLoteM2.toFixed(3)),
            longitud_equiv_m: Number((areaPiezasLoteM2 / anchoRolloM).toFixed(2)),
            peso_kg: Number((areaPiezasLoteM2 * densidad).toFixed(3)),
            porcentaje: Number(pctUsoBruto.toFixed(1))
          },

          resultado_bruto: {
            area_util_m2: Number(areaPiezasLoteM2.toFixed(3)),
            porcentaje_uso: Number(pctUsoBruto.toFixed(1)),
            area_residuo_blanco_m2: Number(areaResiduoBrutoLoteM2.toFixed(3)),
            porcentaje_residuo_blanco: Number(pctResiduoBruto.toFixed(1)),
            peso_residuo_kg: Number((areaResiduoBrutoLoteM2 * densidad).toFixed(3)),
            costo_residuo_usd: Number((areaResiduoBrutoLoteM2 * precioM2).toFixed(2))
          },

          resultado_final: {
            area_util_total_m2: Number(areaPiezasTotalLoteM2.toFixed(3)),
            porcentaje_uso_total: Number(pctUsoFinal.toFixed(1)),
            area_residuo_blanco_m2: Number(areaResiduoFinalLoteM2.toFixed(3)),
            porcentaje_residuo_blanco: Number(pctResiduoFinal.toFixed(1)),
            peso_residuo_kg: Number((areaResiduoFinalLoteM2 * densidad).toFixed(3)),
            costo_residuo_usd: Number((areaResiduoFinalLoteM2 * precioM2).toFixed(2)),
            unidades_relleno: unidadesRellenoLote,
            unidades_relleno_lienzo: unidadesRellenoLienzo,
            area_relleno_m2: Number(areaRellenoLoteM2.toFixed(3)),
            incremento_aprovechamiento_pct: Number((pctUsoFinal - pctUsoBruto).toFixed(1))
          },

          evaluacion_franja: {
            capas:reps,devolucion_permitida:evalFranja.devolucion_permitida,
            umbral_devolucion_pct: evalFranja.umbral_devolucion_pct,
            franja_sobrante_mm: evalFranja.franja_sobrante_mm,
            franja_pct: evalFranja.franja_pct,
            corte_30: evalFranja.corte_30,
            punto_corte_mm: evalFranja.punto_corte_mm,
            area_devuelta_m2: Number(areaDevueltaLoteM2.toFixed(3)),
            area_devuelta_kg: Number((areaDevueltaLoteM2 * densidad).toFixed(3)),
            espacio_relleno_franja_m2: Number((evalFranja.area_espacio_relleno_franja_m2 * reps).toFixed(3)),
            espacio_relleno_incluye_franja: evalFranja.espacio_relleno_incluye_franja
          },

          merma_real: {
            area_m2: Number(areaResiduoFinalLoteM2.toFixed(3)),
            longitud_equiv_m: Number((areaResiduoFinalLoteM2 / anchoRolloM).toFixed(2)),
            peso_kg: Number((areaResiduoFinalLoteM2 * densidad).toFixed(3)),
            porcentaje: Number(pctResiduoFinal.toFixed(1))
          },

          eficiencia_neta_pct: Number(pctUsoFinal.toFixed(1)),
          escenarios: generarMetadatosEscenarios(sh, evalFranja, sh.resultado_relleno || null)
        });
      }

      var areaTotalConsumidaM2 = areaBrutaM2;
      var areaResiduoBrutoGlobalM2 = Math.max(0, areaTotalConsumidaM2 - areaPiezasColocadasM2);
      var areaResiduoFinalGlobalM2 = Math.max(0, areaResiduoBrutoGlobalM2 - areaRellenoTotalM2);
      var areaPiezasTotalGlobalM2 = areaPiezasColocadasM2 + areaRellenoTotalM2;

      var longitudTotalConsumidaM = longitudBrutaMm / 1000;
      var longitudPiezasAnclaEquivM = areaPiezasColocadasM2 / anchoRolloM;
      var longitudPiezasRellenoEquivM = areaRellenoTotalM2 / anchoRolloM;
      var longitudPiezasTotalEquivM = areaPiezasTotalGlobalM2 / anchoRolloM;
      var longitudResiduoFinalEquivM = areaResiduoFinalGlobalM2 / anchoRolloM;
      var longitudResiduoBrutoEquivM = areaResiduoBrutoGlobalM2 / anchoRolloM;

      var pesoTotalConsumidoKg = areaTotalConsumidaM2 * densidad;
      var kgAncla = areaPiezasColocadasM2 * densidad;
      var kgRelleno = areaRellenoTotalM2 * densidad;
      var kgTotalUtiles = areaPiezasTotalGlobalM2 * densidad;
      var kgResiduoBruto = areaResiduoBrutoGlobalM2 * densidad;
      var kgResiduoFinal = areaResiduoFinalGlobalM2 * densidad;
      var kgDevueltoAlRollo = areaDevueltaAlRolloM2 * densidad;

      var costoTotal = areaTotalConsumidaM2 * precioM2;
      var costoAncla = areaPiezasColocadasM2 * precioM2;
      var valorRelleno = areaRellenoTotalM2 * precioM2;
      var costoTotalUtiles = areaPiezasTotalGlobalM2 * precioM2;
      var costoResiduoBruto = areaResiduoBrutoGlobalM2 * precioM2;
      var costoResiduoFinal = areaResiduoFinalGlobalM2 * precioM2;
      var valorDevueltoAlRollo = areaDevueltaAlRolloM2 * precioM2;

      var pctPiezasAncla = areaTotalConsumidaM2 > 0 ? (areaPiezasColocadasM2 / areaTotalConsumidaM2) * 100 : 0;
      var pctPiezasRelleno = areaTotalConsumidaM2 > 0 ? (areaRellenoTotalM2 / areaTotalConsumidaM2) * 100 : 0;
      var pctTotalUtiles = areaTotalConsumidaM2 > 0 ? (areaPiezasTotalGlobalM2 / areaTotalConsumidaM2) * 100 : 0;
      var pctResiduoBrutoGlobal = areaTotalConsumidaM2 > 0 ? (areaResiduoBrutoGlobalM2 / areaTotalConsumidaM2) * 100 : 0;
      var pctResiduoFinalGlobal = areaTotalConsumidaM2 > 0 ? (areaResiduoFinalGlobalM2 / areaTotalConsumidaM2) * 100 : 0;

      var pctConsumoRollo = maxRolloMm>0?(longitudFisicaMm / maxRolloMm) * 100:0;
      var longitudRemanenteRolloM = Math.max(0, maxRolloM - longitudFisicaMm/1000);
      var pctRemanenteRollo = maxRolloMm>0?Math.max(0, 100 - pctConsumoRollo):0;

      var advertencia = null;
      if(maxRolloMm<=0){
        advertencia='No hay metraje disponible en un rollo vinculado. Registra o selecciona un rollo antes de confirmar el corte.';
      } else if (pctConsumoRollo > 100) {
        advertencia = '⚠️ AVISO: El metraje requerido (' + (longitudFisicaMm/1000).toFixed(1) + ' m) supera la longitud total del rollo (' + maxRolloM.toFixed(1) + ' m). Se requiere más de 1 rollo de tela.';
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

        total_cortado: {
          porcentaje: 100.0,
          area_m2: Number(areaTotalConsumidaM2.toFixed(3)),
          longitud_m: Number(longitudTotalConsumidaM.toFixed(2)),
          peso_kg: Number(pesoTotalConsumidoKg.toFixed(3)),
          costo_usd: Number(costoTotal.toFixed(2))
        },

        material_util: {
          prendas_efectivas: {
            porcentaje: Number(pctPiezasAncla.toFixed(1)),
            area_m2: Number(areaPiezasColocadasM2.toFixed(3)),
            longitud_m: Number(longitudPiezasAnclaEquivM.toFixed(2)),
            peso_kg: Number(kgAncla.toFixed(3)),
            costo_usd: Number(costoAncla.toFixed(2))
          },
          remanente_recuperado: {
            porcentaje: Number(pctPiezasRelleno.toFixed(1)),
            area_m2: Number(areaRellenoTotalM2.toFixed(3)),
            longitud_m: Number(longitudPiezasRellenoEquivM.toFixed(2)),
            peso_kg: Number(kgRelleno.toFixed(3)),
            costo_usd: Number(valorRelleno.toFixed(2)),
            unidades_producidas: unidadesRellenoTotal,
            producto_id: productoRellenoId
          },
          subtotal_aprovechable: {
            porcentaje: Number(pctTotalUtiles.toFixed(1)),
            area_m2: Number(areaPiezasTotalGlobalM2.toFixed(3)),
            longitud_m: Number(longitudPiezasTotalEquivM.toFixed(2)),
            peso_kg: Number(kgTotalUtiles.toFixed(3)),
            costo_usd: Number(costoTotalUtiles.toFixed(2))
          }
        },

        residuos_merma: {
          porcentaje: Number(pctResiduoFinalGlobal.toFixed(1)),
          area_m2: Number(areaResiduoFinalGlobalM2.toFixed(3)),
          longitud_m: Number(longitudResiduoFinalEquivM.toFixed(2)),
          peso_kg: Number(kgResiduoFinal.toFixed(3)),
          costo_usd: Number(costoResiduoFinal.toFixed(2))
        },

        comparativa_eficiencia: {
          residuo_bruto: {
            porcentaje: Number(pctResiduoBrutoGlobal.toFixed(1)),
            area_m2: Number(areaResiduoBrutoGlobalM2.toFixed(3)),
            longitud_m: Number(longitudResiduoBrutoEquivM.toFixed(2)),
            peso_kg: Number(kgResiduoBruto.toFixed(3)),
            costo_usd: Number(costoResiduoBruto.toFixed(2)),
            aprovechamiento_bruto_pct: Number(pctPiezasAncla.toFixed(1))
          },
          residuo_final: {
            porcentaje: Number(pctResiduoFinalGlobal.toFixed(1)),
            area_m2: Number(areaResiduoFinalGlobalM2.toFixed(3)),
            longitud_m: Number(longitudResiduoFinalEquivM.toFixed(2)),
            peso_kg: Number(kgResiduoFinal.toFixed(3)),
            costo_usd: Number(costoResiduoFinal.toFixed(2)),
            aprovechamiento_final_pct: Number(pctTotalUtiles.toFixed(1))
          },
          recuperacion: {
            area_recuperada_m2: Number(areaRellenoTotalM2.toFixed(3)),
            peso_recuperado_kg: Number(kgRelleno.toFixed(3)),
            valor_recuperado_usd: Number(valorRelleno.toFixed(2)),
            incremento_aprovechamiento_pct: Number(pctPiezasRelleno.toFixed(1)),
            tasa_rescate_desperdicio_pct: areaResiduoBrutoGlobalM2 > 0 ? Number(((areaRellenoTotalM2 / areaResiduoBrutoGlobalM2) * 100).toFixed(1)) : 0,
            unidades_relleno_producidas: unidadesRellenoTotal,
            producto_relleno_id: productoRellenoId
          }
        },

        devuelto_al_rollo: {
          area_m2: Number(areaDevueltaAlRolloM2.toFixed(3)),
          longitud_m: Number((areaDevueltaAlRolloM2 / anchoRolloM).toFixed(2)),
          peso_kg: Number(kgDevueltoAlRollo.toFixed(3)),
          valor_no_cobrado_usd: Number(valorDevueltoAlRollo.toFixed(2))
        },

        estado_rollo: {
          longitud_total_rollo_m: Number(maxRolloM.toFixed(2)),
          longitud_consumida_m: Number((longitudFisicaMm/1000).toFixed(3)),
          porcentaje_consumo: Number(pctConsumoRollo.toFixed(1)),
          longitud_remanente_rollo_m: Number(longitudRemanenteRolloM.toFixed(2)),
          porcentaje_remanente: Number(pctRemanenteRollo.toFixed(1)),
          advertencia: advertencia
        },

        corte_compartido_r15: {
          referencia_interna:referenciaInterna,
          moldes_juntados: moldesJuntadosTotal,
          super_moldes_creados: superMoldesTotal,
          longitud_compartida_m: Number(longitudCompartidaTotalM.toFixed(2))
        },

        desglose_plantillas: desglosePlantillas,

        area_devuelta_al_rollo_m2: Number(areaDevueltaAlRolloM2.toFixed(3)),
        area_total_consumida_m2: Number(areaTotalConsumidaM2.toFixed(3)),
        area_piezas_colocadas_m2: Number(areaPiezasColocadasM2.toFixed(3)),
        area_remanente_recuperado_m2: Number((areaRellenoTotalM2 > 0 ? areaRellenoTotalM2 : areaDevueltaAlRolloM2).toFixed(3)),
        area_desperdicio_real_m2: Number(areaResiduoFinalGlobalM2.toFixed(3)),
        kg_usados: Number(kgAncla.toFixed(3)),
        kg_desperdicio_real: Number(kgResiduoFinal.toFixed(3)),
        kg_remanente_recuperado: Number(((areaRellenoTotalM2 > 0 ? areaRellenoTotalM2 : areaDevueltaAlRolloM2) * densidad).toFixed(3)),
        costo_total: Number(costoTotal.toFixed(2)),
        longitud_total_consumida_mm: longitudBrutaMm,
        longitud_fisica_mm: longitudFisicaMm,
        longitud_total_consumida_m: Number(longitudTotalConsumidaM.toFixed(2)),
        longitud_maxima_rollo_m: Number(maxRolloM.toFixed(2)),
        porcentaje_consumo_rollo: Number(pctConsumoRollo.toFixed(1)),
        advertencia_rollo: advertencia
      });
    }

    return reportes;
  }

  NestingTextil.calcularBoundingBoxGlobalPiezas = calcularBoundingBoxGlobalPiezas;
  NestingTextil.calcularLargoMaximoUsado = calcularLargoMaximoUsado;
  NestingTextil.evaluarFranja30Porciento = evaluarFranja30Porciento;
  NestingTextil.construirSvgEscenario = construirSvgEscenario;
  NestingTextil.generarMetadatosEscenarios = generarMetadatosEscenarios;
  NestingTextil.generarReporteMateriales = generarReporteMateriales;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      calcularBoundingBoxGlobalPiezas: calcularBoundingBoxGlobalPiezas,
      calcularLargoMaximoUsado: calcularLargoMaximoUsado,
      evaluarFranja30Porciento: evaluarFranja30Porciento,
      construirSvgEscenario: construirSvgEscenario,
      generarMetadatosEscenarios: generarMetadatosEscenarios,
      generarReporteMateriales: generarReporteMateriales
    };
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
