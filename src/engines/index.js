/**
 * src/engines/index.js — Punto de Entrada Único de Nesting (Facade)
 * 
 * Expone la función nestOnce() y el validador estricto de contrato validateNestResult().
 * Ningún módulo de producción textil conoce los detalles de los motores individuales.
 */

(function(root) {
  'use strict';

  var Registry = (typeof require !== 'undefined' && typeof module !== 'undefined' && module.exports)
    ? require('./registry')
    : (root.NestingTextil && root.NestingTextil.EngineRegistry ? root.NestingTextil.EngineRegistry : null);

  /**
   * Valida estrictamente que el resultado devuelto por un adaptador cumpla el contrato formal.
   * @param {Object} result - Objeto a validar
   * @throws {Error} Si el resultado no cumple la especificación formal
   */
  function validateNestResult(result) {
    if (!result || typeof result !== 'object') {
      throw new Error('validateNestResult: El motor debe devolver un objeto resultado válido.');
    }

    if (!Array.isArray(result.placements)) {
      throw new Error('validateNestResult: El campo "placements" debe ser un Array.');
    }

    for (var i = 0; i < result.placements.length; i++) {
      var p = result.placements[i];
      if (!p || typeof p !== 'object') {
        throw new Error('validateNestResult: placements[' + i + '] no es un objeto válido.');
      }
      if (typeof p.piece_id !== 'string') {
        throw new Error('validateNestResult: placements[' + i + '].piece_id debe ser un string.');
      }
      if (typeof p.x !== 'number' || isNaN(p.x)) {
        throw new Error('validateNestResult: placements[' + i + '].x debe ser un número válido.');
      }
      if (typeof p.y !== 'number' || isNaN(p.y)) {
        throw new Error('validateNestResult: placements[' + i + '].y debe ser un número válido.');
      }
      if (typeof p.rotation_deg !== 'number' || isNaN(p.rotation_deg)) {
        throw new Error('validateNestResult: placements[' + i + '].rotation_deg debe ser un número.');
      }
      if (typeof p.mirrored !== 'boolean') {
        throw new Error('validateNestResult: placements[' + i + '].mirrored debe ser un booleano.');
      }
    }

    if (typeof result.fitsCompletely !== 'boolean') {
      throw new Error('validateNestResult: El campo "fitsCompletely" debe ser un booleano.');
    }

    if (typeof result.waste_percent !== 'number' || isNaN(result.waste_percent)) {
      throw new Error('validateNestResult: El campo "waste_percent" debe ser un número numérico (0-100).');
    }

    if (!Array.isArray(result.unplaced)) {
      throw new Error('validateNestResult: El campo "unplaced" debe ser un Array de IDs.');
    }

    return true;
  }

  /**
   * Punto de entrada único para ejecutar el nesting de un lote de piezas en un lienzo.
   * 
   * @param {Array<PieceInput>} pieces - Lista de piezas con id, svg_path, quantity, allowed_rotations_deg, allow_mirror
   * @param {CanvasInput} canvas - { width, height }
   * @param {NestOptions} options - { engine, fidelity, timeBudgetMs, ... }
   * @returns {Promise<NestResult>}
   */
  async function nestOnce(pieces, canvas, options) {
    options = options || {};
    var reg = Registry || (root.NestingTextil && root.NestingTextil.EngineRegistry);
    if (!reg) {
      throw new Error('nestOnce: EngineRegistry no está disponible en el entorno actual.');
    }

    var engineId = options.engine || 'svgnest';
    var engine = reg.getEngine(engineId);

    var result = await engine.nestOnce(pieces, canvas, options);
    validateNestResult(result);
    return result;
  }

  var EngineFacade = {
    nestOnce: nestOnce,
    validateNestResult: validateNestResult
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = EngineFacade;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = window.NestingTextil || {};
    window.NestingTextil.nestOnce = nestOnce;
    window.NestingTextil.validateNestResult = validateNestResult;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
