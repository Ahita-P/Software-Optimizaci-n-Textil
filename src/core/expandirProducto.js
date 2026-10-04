/**
 * expandirProducto.js — Fase 1 (Capa 1)
 * 
 * Expande una orden de productos a una lista plana de moldes con cantidades totales.
 * Cada entrada de la orden {producto, cantidad} se traduce a N entradas de moldes,
 * donde cada molde lleva: cantidad total = orden.cantidad × molde.qty_per_unit,
 * más toda la metadata del producto y molde de origen.
 * 
 * NO contiene lógica hardcodeada — itera sobre las estructuras de datos dinámicamente.
 */

var NestingTextil = window.NestingTextil || {};

/**
 * Expande una orden de productos a una lista plana de moldes expandidos.
 * 
 * @param {Object} definicionesProductos - Catálogo: {nombreProducto: {prioridad, moldes[]}}
 * @param {Array} orden - [{producto: string, cantidad: number}]
 * @returns {Array} Lista plana de moldes expandidos, cada uno con:
 *   - molde_id: string
 *   - producto_id: string
 *   - cantidad_total: number (orden.cantidad × molde.qty_per_unit)
 *   - qty_per_unit: number (del molde original, para cálculos de completitud)
 *   - prioridad: number (heredada del producto)
 *   - fabric_id: string
 *   - rotaciones_permitidas: number[]
 *   - permitir_espejo: boolean
 * @throws {Error} Si un producto de la orden no existe en las definiciones
 */
NestingTextil.expandirOrden = function(definicionesProductos, orden) {
  if (!definicionesProductos || typeof definicionesProductos !== 'object') {
    throw new Error('definicionesProductos es requerido y debe ser un objeto');
  }
  if (!Array.isArray(orden) || orden.length === 0) {
    throw new Error('orden es requerido y debe ser un array no vacío');
  }

  var resultado = [];

  for (var i = 0; i < orden.length; i++) {
    var item = orden[i];

    if (!item.producto || !Number.isSafeInteger(item.cantidad) || item.cantidad <= 0) {
      throw new Error('Cada item de la orden debe tener {producto: string, cantidad: number > 0}');
    }

    var definicion = definicionesProductos[item.producto];
    if (!definicion) {
      throw new Error('Producto "' + item.producto + '" no encontrado en definicionesProductos');
    }

    if (!Array.isArray(definicion.moldes) || definicion.moldes.length === 0) {
      throw new Error('Producto "' + item.producto + '" no tiene moldes definidos');
    }

    for (var j = 0; j < definicion.moldes.length; j++) {
      var molde = definicion.moldes[j];
      if (!Number.isSafeInteger(molde.qty_per_unit) || molde.qty_per_unit < 1) throw new Error('Cantidad por prenda inválida: ' + molde.id);
      if (!Number.isSafeInteger(item.cantidad * molde.qty_per_unit)) throw new Error('La cantidad de paneles excede el rango numérico seguro: '+molde.id);
      if (!molde.svgPath && !(molde.poligono && molde.poligono.length >= 3)) throw new Error('Falta geometría de corte: ' + molde.id);

      resultado.push({
        molde_id: molde.id,
        producto_id: item.producto,
        cantidad_total: item.cantidad * molde.qty_per_unit,
        qty_per_unit: molde.qty_per_unit,
        prioridad: definicion.prioridad,
        fabric_id: molde.fabric_id,
        rotaciones_permitidas: molde.rotaciones_permitidas.slice(), // copia defensiva
        permitir_espejo: molde.permitir_espejo
      });
    }
  }

  return resultado;
};

/**
 * Valida que solo exista 1 producto de prioridad 1 (ancla) en la orden expandida.
 * Regla de ancla única: nunca 2 productos de prioridad 1 combinándose.
 * 
 * @param {Array} moldesExpandidos - Resultado de expandirOrden
 * @returns {{valido: boolean, ancla: string|null, error: string|null}}
 */
NestingTextil.validarAnclaUnica = function(moldesExpandidos) {
  var productosPrioridad1 = {};

  for (var i = 0; i < moldesExpandidos.length; i++) {
    var molde = moldesExpandidos[i];
    if (molde.prioridad === 1) {
      productosPrioridad1[molde.producto_id] = true;
    }
  }

  var anclas = Object.keys(productosPrioridad1);

  if (anclas.length === 0) {
    return {
      valido: false,
      ancla: null,
      error: 'No se encontró ningún producto de prioridad 1 (ancla)'
    };
  }

  if (anclas.length > 1) {
    return {
      valido: false,
      ancla: null,
      error: 'Se encontraron ' + anclas.length + ' productos de prioridad 1 (' + anclas.join(', ') + '). Solo puede haber 1 ancla por ejecución.'
    };
  }

  return {
    valido: true,
    ancla: anclas[0],
    error: null
  };
};

window.NestingTextil = NestingTextil;
