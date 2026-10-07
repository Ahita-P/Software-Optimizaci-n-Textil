/**
 * particionarPorTela.js — Fase 2 (Capa 2)
 * 
 * Agrupa los moldes expandidos (resultado de Fase 1) según su fabric_id.
 * Cada grupo lleva su propio canvas (dimensiones del lienzo de esa tela).
 * 
 * Esta fase NO decide nada de nesting — solo separa el problema en sub-problemas
 * independientes. Las Fases 3-6 se ejecutan una vez por grupo de tela.
 */

var NestingTextil = window.NestingTextil || {};

/**
 * Particiona los moldes expandidos en grupos por fabric_id.
 * 
 * @param {Array} moldesExpandidos - Lista de moldes (resultado de expandirOrden)
 * @param {Object} telas - {fabric_id: {ancho, alto}}
 * @returns {Array} Grupos: [{fabric_id, canvas: {ancho, alto}, moldes[]}]
 * @throws {Error} Si un molde referencia un fabric_id que no existe en telas
 */
NestingTextil.particionarPorTela = function(moldesExpandidos, telas) {
  if (!Array.isArray(moldesExpandidos) || moldesExpandidos.length === 0) {
    throw new Error('moldesExpandidos es requerido y debe ser un array no vacío');
  }
  if (!telas || typeof telas !== 'object') {
    throw new Error('telas es requerido y debe ser un objeto');
  }

  // Agrupar por fabric_id
  var grupos = {};

  for (var i = 0; i < moldesExpandidos.length; i++) {
    var molde = moldesExpandidos[i];
    var fabricId = molde.fabric_id;

    if (!telas[fabricId]) {
      throw new Error(
        'El molde "' + molde.molde_id + '" referencia fabric_id "' + fabricId +
        '" que no existe en la definición de telas. Telas disponibles: ' +
        Object.keys(telas).join(', ')
      );
    }

    if (!grupos[fabricId]) {
      grupos[fabricId] = [];
    }
    grupos[fabricId].push(molde);
  }

  // Convertir a array de grupos con canvas
  var resultado = [];
  var fabricIds = Object.keys(grupos);

  for (var j = 0; j < fabricIds.length; j++) {
    var fid = fabricIds[j];
    resultado.push({
      fabric_id: fid,
      canvas: {
        ancho: telas[fid].ancho,
        alto: telas[fid].alto,
        tipo: telas[fid].tipo || 'rollo'
      },
      moldes: grupos[fid]
    });
  }

  return resultado;
};

/**
 * Obtiene un resumen de la partición para depuración/UI.
 * 
 * @param {Array} gruposTela - Resultado de particionarPorTela
 * @returns {Array} [{fabric_id, num_moldes, num_productos, canvas}]
 */
NestingTextil.resumenParticion = function(gruposTela) {
  var resumen = [];

  for (var i = 0; i < gruposTela.length; i++) {
    var grupo = gruposTela[i];
    var productos = {};
    var totalPiezas = 0;

    for (var j = 0; j < grupo.moldes.length; j++) {
      var molde = grupo.moldes[j];
      productos[molde.producto_id] = true;
      totalPiezas += molde.cantidad_total;
    }

    resumen.push({
      fabric_id: grupo.fabric_id,
      num_tipos_molde: grupo.moldes.length,
      total_piezas: totalPiezas,
      productos: Object.keys(productos),
      canvas: grupo.canvas
    });
  }

  return resumen;
};

window.NestingTextil = NestingTextil;
