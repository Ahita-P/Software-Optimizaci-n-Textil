/**
 * constructorReporte.js — Fase 7 (Capa 5)
 * 
 * Construye el reporte final del sistema: combina los sheets de todos los grupos
 * de tela en un solo resultado, y calcula product_completion mirando todos los
 * grupos en conjunto.
 */

var NestingTextil = window.NestingTextil || {};

/**
 * Calcula la completitud de cada producto solicitado.
 * Un producto completo requiere piezas suficientes de TODOS sus moldes,
 * sin importar de qué grupo de tela provengan.
 * 
 * completable = min( piezas_ubicadas(molde_i) / qty_per_unit(molde_i) ) para todos los moldes
 * 
 * @param {Object} definicionesProductos - Catálogo de productos
 * @param {Array} orden - [{producto, cantidad}]
 * @param {Array} todosLosSheets - Sheets de todos los grupos de tela combinados
 * @param {Array} piezasNoColocadas - Piezas que no se ubicaron
 * @returns {Array} [{producto, solicitado, completable, molde_limitante}]
 */
NestingTextil.calcularCompletitud = function(definicionesProductos, orden, todosLosSheets, piezasNoColocadas) {
  var resultado = [];

  for (var i = 0; i < orden.length; i++) {
    var item = orden[i];
    var definicion = definicionesProductos[item.producto];

    if (!definicion) {
      resultado.push({
        producto: item.producto,
        solicitado: item.cantidad,
        completable: 0,
        molde_limitante: 'producto_no_definido'
      });
      continue;
    }

    var minCompletable = Infinity;
    var moldeLimitante = null;

    for (var j = 0; j < definicion.moldes.length; j++) {
      var molde = definicion.moldes[j];
      var totalUbicado = 0;
      todosLosSheets.forEach(function(sheet) {
        if (sheet.fabric_id !== (molde.fabric_id || 'principal') || !sheet.resultado) return;
        var counts = 0, svg = sheet.resultado.svg_element;
        if (svg && typeof svg.querySelectorAll === 'function') {
          Array.from(svg.querySelectorAll('[data-piece-id], [data-molde]')).forEach(function(piece) {
            if ((piece.style && piece.style.display === 'none') || piece.classList.contains('hole')) return;
            var id = piece.getAttribute('data-molde') || piece.getAttribute('data-piece-id');
            if (id === molde.id) counts++;
          });
        } else {
          counts = (sheet.resultado.placements || []).filter(function(p) { return p.piece_id === molde.id; }).length;
        }
        totalUbicado += counts * sheet.repeticiones;
      });

      var completable = Math.floor(totalUbicado / molde.qty_per_unit);
      if (completable < minCompletable) {
        minCompletable = completable;
        moldeLimitante = molde.id;
      }
    }

    resultado.push({
      producto: item.producto,
      solicitado: item.cantidad,
      completable: minCompletable === Infinity ? 0 : minCompletable,
      molde_limitante: minCompletable < item.cantidad ? moldeLimitante : null
    });
  }

  return resultado;
};

/**
 * Construye el resultado final combinando todos los grupos de tela.
 * 
 * @param {Array} resultadosPorTela - [{fabric_id, plantillas[], piezas_no_colocadas[]}]
 * @param {Object} definicionesProductos
 * @param {Array} orden
 * @returns {Object} Resultado final con el formato de salida esperado
 */
NestingTextil.construirResultadoFinal = function(resultadosPorTela, definicionesProductos, orden, materialCatalog, fabricsConfig) {
  var sheets = [];
  var piezasNoColocadas = [];
  var totalLienzos = 0;
  var totalPlantillas = 0;

  var catalogoSeguro = materialCatalog || (NestingTextil.datosSemilla && NestingTextil.datosSemilla.materialCatalog) || {};
  var telasSeguras = fabricsConfig || (NestingTextil.datosSemilla && NestingTextil.datosSemilla.telas) || {};

  for (var i = 0; i < resultadosPorTela.length; i++) {
    var grupo = resultadosPorTela[i];

    if (grupo.plantillas) {
      for (var j = 0; j < grupo.plantillas.length; j++) {
        var plantilla = grupo.plantillas[j];
        sheets.push({
          fabric_id: grupo.fabric_id,
          template_id: plantilla.template_id,
          repeticiones: plantilla.repeticiones,
          unidades_por_plantilla: plantilla.unidades_por_plantilla,
          total_unidades_producidas: plantilla.total_unidades_producidas,
          desperdicio_pct: plantilla.resultado ? plantilla.resultado.desperdicio_pct : null,
          waste_percent: (plantilla.resultado && typeof plantilla.resultado.waste_percent === 'number') ? plantilla.resultado.waste_percent : (plantilla.resultado && plantilla.resultado.desperdicio_pct ? plantilla.resultado.desperdicio_pct : null),
          tipo: plantilla.tipo,
          resultado: plantilla.resultado,
          resultado_relleno: plantilla.resultado_relleno || null,
          evaluacion_franja: plantilla.evaluacion_franja || null,
          canvas: grupo.canvas
        });
        totalPlantillas++;
        totalLienzos += plantilla.repeticiones;
      }
    }

    if (grupo.piezas_no_colocadas) {
      piezasNoColocadas = piezasNoColocadas.concat(grupo.piezas_no_colocadas);
    }
  }

  var completitud = NestingTextil.calcularCompletitud(
    definicionesProductos, orden, sheets, piezasNoColocadas
  );

  // Generar reporte de materiales según R11
  var reportesMateriales = [];
  if (NestingTextil.generarReporteMateriales) {
    reportesMateriales = NestingTextil.generarReporteMateriales({
      sheets: sheets,
      materialCatalog: catalogoSeguro,
      fabricsConfig: telasSeguras
    });
  }

  return {
    sheets: sheets,
    piezas_no_colocadas: piezasNoColocadas,
    total_lienzos_fisicos: totalLienzos,
    total_plantillas: totalPlantillas,
    completitud_productos: completitud,
    product_completion: completitud, // alias para especificación R8
    material_report: reportesMateriales
  };
};

window.NestingTextil = NestingTextil;
