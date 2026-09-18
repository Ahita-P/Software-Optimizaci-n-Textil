/**
 * almacenMoldesEditados.js — Gestión de persistencia de moldes editados y tallas
 * 
 * Centraliza el almacenamiento local (localStorage) de las modificaciones de moldes
 * y el estado de tallas activas por producto.
 */

(function(root) {
  'use strict';

  var NestingTextil = root.NestingTextil || {};

  var _tallaActiva = {};
  var CLAVE_MOLDES_EDITADOS = 'nestingTextil_moldes_editados';

  var almacenMoldesEditados = {
    CLAVE_MOLDES_EDITADOS: CLAVE_MOLDES_EDITADOS,

    /**
     * Carga los moldes editados guardados en localStorage.
     * @returns {Object}
     */
    cargarMoldesEditados: function() {
      try {
        if (typeof localStorage !== 'undefined') {
          var d = localStorage.getItem(CLAVE_MOLDES_EDITADOS);
          if (d) return JSON.parse(d);
        }
      } catch (e) {
        console.warn('No se pudieron cargar moldes editados:', e);
      }
      return {};
    },

    /**
     * Guarda un molde editado en localStorage.
     */
    guardarMoldeEditado: function(productoId, talla, moldeId, datosEditados) {
      try {
        if (typeof localStorage !== 'undefined') {
          var todos = this.cargarMoldesEditados();
          var key = productoId + '__' + (talla || 'unica') + '__' + moldeId;
          todos[key] = datosEditados;
          localStorage.setItem(CLAVE_MOLDES_EDITADOS, JSON.stringify(todos));
        }
      } catch (e) {
        console.warn('No se pudo guardar molde editado:', e);
      }
    },

    /**
     * Retorna las tallas disponibles para un producto.
     * @param {string} productoId
     * @returns {string[]}
     */
    obtenerTallasDeProducto: function(productoId) {
      if (NestingTextil.catalogoCarpetas && NestingTextil.catalogoCarpetas[productoId]) {
        var c = NestingTextil.catalogoCarpetas[productoId];
        if (c.tallasDisponibles && c.tallasDisponibles.length > 0) {
          return c.tallasDisponibles;
        }
        return Object.keys(c.tallas || {});
      }
      return ['Única'];
    },

    /**
     * Obtiene la talla activa actual para un producto.
     * @param {string} productoId
     * @returns {string}
     */
    obtenerTallaActiva: function(productoId) {
      if (_tallaActiva[productoId]) {
        return _tallaActiva[productoId];
      }
      if (NestingTextil.catalogoCarpetas && NestingTextil.catalogoCarpetas[productoId]) {
        var c = NestingTextil.catalogoCarpetas[productoId];
        return c.tallaPorDefecto || (c.tallasDisponibles ? c.tallasDisponibles[0] : 'T-M');
      }
      return 'Única';
    },

    /**
     * Establece la talla activa para un producto.
     * @param {string} productoId
     * @param {string} talla
     */
    establecerTallaActiva: function(productoId, talla) {
      _tallaActiva[productoId] = talla;
    },

    /**
     * Retorna la lista de moldes de un producto para una talla dada (aplicando ediciones guardadas).
     * @param {string} productoId
     * @param {string} talla
     * @param {Function} [obtenerTodosFn] - Callback opcional para obtener todos los productos
     * @returns {Array}
     */
    obtenerMoldesPorTalla: function(productoId, talla, obtenerTodosFn) {
      talla = talla || this.obtenerTallaActiva(productoId);
      var moldesBase = [];

      if (NestingTextil.catalogoCarpetas && NestingTextil.catalogoCarpetas[productoId]) {
        var cProd = NestingTextil.catalogoCarpetas[productoId];
        if (cProd.tallas && cProd.tallas[talla] && cProd.tallas[talla].moldes) {
          moldesBase = cProd.tallas[talla].moldes;
        }
      } else {
        var todos = null;
        if (typeof obtenerTodosFn === 'function') {
          todos = obtenerTodosFn();
        } else if (NestingTextil.gestorProductos && NestingTextil.gestorProductos.obtenerTodosLosProductos) {
          todos = NestingTextil.gestorProductos.obtenerTodosLosProductos();
        }
        if (todos && todos[productoId] && todos[productoId].moldes) {
          moldesBase = todos[productoId].moldes;
        }
      }

      var editados = this.cargarMoldesEditados();
      var resultado = [];

      for (var i = 0; i < moldesBase.length; i++) {
        var m = Object.assign({}, moldesBase[i]);
        var keyEdit = productoId + '__' + (talla || 'unica') + '__' + m.id;
        if (editados[keyEdit]) {
          Object.assign(m, editados[keyEdit]);
        }
        resultado.push(m);
      }

      return resultado;
    },

    /**
     * Retorna todos los productos: carpeta Moldes/ + semilla + usuario.
     * @returns {Object} Mapa {id: producto}
     */
    obtenerTodosLosProductos: function() {
      var todos = {};

      // 1. Productos pre-indexados de la carpeta Moldes/
      if (NestingTextil.catalogoCarpetas) {
        for (var cKey in NestingTextil.catalogoCarpetas) {
          if (!NestingTextil.catalogoCarpetas.hasOwnProperty(cKey)) continue;
          var cProd = NestingTextil.catalogoCarpetas[cKey];
          var tActiva = this.obtenerTallaActiva(cKey);
          var moldesActivos = this.obtenerMoldesPorTalla(cKey, tActiva);

          todos[cKey] = {
            id: cKey,
            nombre: cProd.nombre,
            prioridad: cProd.prioridad || 1,
            descripcion: cProd.descripcion,
            _esCarpeta: true,
            _esSemilla: false,
            tallaActiva: tActiva,
            tallasDisponibles: cProd.tallasDisponibles || Object.keys(cProd.tallas || {}),
            tallas: cProd.tallas,
            moldes: moldesActivos
          };
        }
      }

      // 2. Productos semilla del sistema
      var semilla = NestingTextil.datosSemilla ? NestingTextil.datosSemilla.definicionesProductos : {};
      for (var sKey in semilla) {
        if (semilla.hasOwnProperty(sKey)) {
          if (!todos[sKey]) {
            todos[sKey] = semilla[sKey];
            todos[sKey]._esSemilla = true;
            todos[sKey]._esCarpeta = false;
          }
        }
      }

      // 3. Productos creados manualmente por el usuario
      var usuario = NestingTextil.almacenamiento ? NestingTextil.almacenamiento.cargarProductosUsuario() : {};
      for (var uKey in usuario) {
        if (usuario.hasOwnProperty(uKey)) {
          todos[uKey] = usuario[uKey];
          todos[uKey]._esSemilla = false;
          todos[uKey]._esCarpeta = false;
        }
      }

      return todos;
    },

    /**
     * Genera la descripción visual de un producto para mostrar en el <select>.
     * @param {string} id
     * @param {Object} prod
     * @returns {string}
     */
    generarEtiquetaSelect: function(id, prod) {
      var moldesDesc = [];
      if (prod.moldes) {
        for (var i = 0; i < prod.moldes.length; i++) {
          var m = prod.moldes[i];
          moldesDesc.push(m.qty_per_unit + ' ' + m.nombre);
        }
      }
      var tag = '';
      if (prod._esCarpeta) {
        tag = ' [Carpeta: ' + (prod.tallaActiva || 'Estándar') + ']';
      } else if (prod._esSemilla === false) {
        tag = ' [Usuario]';
      }
      return prod.nombre + ' (' + moldesDesc.join(' + ') + ')' + tag;
    }
  };

  NestingTextil.almacenMoldesEditados = almacenMoldesEditados;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = almacenMoldesEditados;
  }
  if (typeof window !== 'undefined') {
    window.NestingTextil = NestingTextil;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
