/**
 * src/engines/registry.js — Registro Central de Motores de Nesting
 * 
 * Permite registrar y obtener motores de nesting intercambiables
 * desacoplados de la lógica de producción textil.
 */

(function(root) {
  'use strict';

  var ENGINES = {};

  /**
   * Registra un nuevo adaptador de motor.
   * @param {string} engineId - Identificador único (ej: 'svgnest', 'deepnest')
   * @param {Object} adapter - Objeto que implementa { nestOnce: function(pieces, canvas, options) }
   *   Puede incluir metadata con backend, capacidades y configuración predeterminada.
   */
  function registerEngine(engineId, adapter) {
    if (!engineId || typeof engineId !== 'string') {
      throw new Error('registerEngine: engineId debe ser un string no vacío');
    }
    if (!adapter || typeof adapter.nestOnce !== 'function') {
      throw new Error('registerEngine: El adaptador para "' + engineId + '" debe implementar la función nestOnce()');
    }
    ENGINES[engineId.toLowerCase()] = adapter;
  }

  /**
   * Obtiene el adaptador de un motor registrado.
   * @param {string} engineId - Identificador del motor
   * @returns {Object} Adaptador del motor
   */
  function getEngine(engineId) {
    var key = (engineId || 'svgnest').toLowerCase();
    var engine = ENGINES[key];
    if (!engine) {
      var disponibles = Object.keys(ENGINES).join(', ');
      throw new Error('Motor de nesting desconocido: "' + engineId + '". Motores disponibles: [' + disponibles + ']');
    }
    return engine;
  }

  /**
   * Retorna la lista de IDs de motores registrados.
   * @returns {string[]}
   */
  function getAvailableEngines() {
    return Object.keys(ENGINES);
  }

  /**
   * Retorna los metadatos de capacidades de un motor específico.
   * @param {string} engineId - Identificador del motor
   * @returns {Object|null} Metadatos o null si no existe
   */
  function getEngineMetadata(engineId) {
    var key = (engineId || '').toLowerCase();
    var engine = ENGINES[key];
    if (!engine) return null;
    return engine.metadata || null;
  }

  /**
   * Retorna un diccionario con los metadatos de todos los motores registrados.
   * @returns {Object} { engineId: { name, metadata } }
   */
  function getAllEnginesMetadata() {
    var result = {};
    var keys = Object.keys(ENGINES);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var eng = ENGINES[k];
      result[k] = {
        name: eng.name || k,
        engineId: eng.engineId || k,
        metadata: eng.metadata || null
      };
    }
    return result;
  }

  function describeExecution(engineId, options) {
    var engine = getEngine(engineId), meta = engine.metadata || {};
    var holes = options?.useHoles ?? meta.default_use_holes;
    return {
      adapter: engine.engineId || engineId,
      backend: meta.backend || null,
      native: meta.native ?? null,
      use_holes: holes ?? null,
      display_name: meta.backend === 'svgnest-js' ? (holes ? 'SVGnest · con huecos' : 'SVGnest · estándar') : (engine.name || engineId)
    };
  }

  var EngineRegistry = {
    ENGINES: ENGINES,
    registerEngine: registerEngine,
    getEngine: getEngine,
    getAvailableEngines: getAvailableEngines,
    getEngineMetadata: getEngineMetadata,
    getAllEnginesMetadata: getAllEnginesMetadata,
    describeExecution: describeExecution
  };

  // Soporte para CommonJS (Node.js) y Navegador (window.NestingTextil)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = EngineRegistry;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = window.NestingTextil || {};
    window.NestingTextil.EngineRegistry = EngineRegistry;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
