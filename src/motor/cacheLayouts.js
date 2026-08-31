/**
 * cacheLayouts.js — Fase 0 (parte de Capa 0)
 * 
 * Caché de layouts de nesting y capacidades por producto y lienzo.
 * Guarda resultados de composiciones y valores de capacidad máxima calculados.
 */

var NestingTextil = window.NestingTextil || {};

NestingTextil.crearCacheLayouts = function() {
  var cacheLayouts = {};
  var cacheCapacidades = {};
  var aciertos = 0;
  var fallos = 0;

  /**
   * Genera una clave determinística para una composición de piezas + canvas.
   */
  function generarClave(piezas, fabricId, canvas, modoCalidad) {
    var composicion = [];
    for (var i = 0; i < piezas.length; i++) {
      var p = piezas[i];
      composicion.push(p.molde_id + ':' + (p.cantidad_total || p.cantidad || 1));
    }
    composicion.sort();

    var clave = fabricId + '|' + composicion.join(',');
    if (canvas) {
      clave += '|' + canvas.ancho + 'x' + canvas.alto;
    }
    if (modoCalidad) {
      clave += '|' + modoCalidad;
    }
    return clave;
  }

  function generarClaveProducto(productoId, cantidadUnidades, fabricId, modoCalidad) {
    return 'producto|' + productoId + '|' + cantidadUnidades + '|' + fabricId + (modoCalidad ? '|' + modoCalidad : '');
  }

  function obtener(clave) {
    if (cacheLayouts.hasOwnProperty(clave)) {
      aciertos++;
      return cacheLayouts[clave];
    }
    fallos++;
    return null;
  }

  function guardar(clave, resultado) {
    cacheLayouts[clave] = resultado;
  }

  function existe(clave) {
    return cacheLayouts.hasOwnProperty(clave);
  }

  // ═══ CACHÉ DE CAPACIDADES MÁXIMAS ═══
  function obtenerCapacidad(productoId, canvasKey) {
    var k = productoId + '@' + canvasKey;
    if (cacheCapacidades.hasOwnProperty(k)) {
      aciertos++;
      return cacheCapacidades[k];
    }
    return null;
  }

  function guardarCapacidad(productoId, canvasKey, capacidad) {
    var k = productoId + '@' + canvasKey;
    cacheCapacidades[k] = capacidad;
  }

  function estadisticas() {
    return {
      entradas_layouts: Object.keys(cacheLayouts).length,
      entradas_capacidades: Object.keys(cacheCapacidades).length,
      aciertos: aciertos,
      fallos: fallos
    };
  }

  function limpiar() {
    cacheLayouts = {};
    cacheCapacidades = {};
    aciertos = 0;
    fallos = 0;
  }

  return {
    obtener: obtener,
    guardar: guardar,
    existe: existe,
    obtenerCapacidad: obtenerCapacidad,
    guardarCapacidad: guardarCapacidad,
    generarClave: generarClave,
    generarClaveProducto: generarClaveProducto,
    estadisticas: estadisticas,
    limpiar: limpiar
  };
};

window.NestingTextil = NestingTextil;
