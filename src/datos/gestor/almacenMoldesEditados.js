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

  function normalizarMolde(m) {
    if (!m) return null;
    var ancho_cm = Number(m.ancho_cm ?? m.width_cm ?? (m.ancho_mm / 10));
    var alto_cm = Number(m.alto_cm ?? m.height_cm ?? (m.alto_mm / 10));
    var ancho_mm = Number(m.ancho_mm) || Math.round(ancho_cm * 10 * 100) / 100;
    var alto_mm = Number(m.alto_mm) || Math.round(alto_cm * 10 * 100) / 100;

    var svgPath = m.svgPath || '';
    var svgViewBox = m.svgViewBox || '';

    if (!svgPath && m.svgShape) {
      var matchD = m.svgShape.match(/\bd\s*=\s*["']([^"']+)["']/i);
      if (matchD) svgPath = matchD[1];
      var matchVb = m.svgShape.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
      if (matchVb) svgViewBox = matchVb[1];
    }

    if (!svgViewBox && svgPath) {
      svgViewBox = '0 0 ' + ancho_mm + ' ' + alto_mm;
    }

    return {
      id: m.id,
      nombre: m.nombre || m.name || 'Molde',
      archivo_origen: m.archivo_origen || m.file || (m.id + '.svg'),
      qty_per_unit: Number(m.qty_per_unit ?? m.qty ?? 1),
      fabric_id: m.fabric_id || 'principal',
      rotaciones_permitidas: Array.isArray(m.rotaciones_permitidas) ? m.rotaciones_permitidas : (Array.isArray(m.rotaciones) ? m.rotaciones : [0, 180]),
      permitir_espejo: Boolean(m.permitir_espejo),
      color: m.color || '#38bdf8',
      svgPath: svgPath,
      svgViewBox: svgViewBox,
      ancho_cm: ancho_cm,
      alto_cm: alto_cm,
      ancho_mm: ancho_mm,
      alto_mm: alto_mm,
      name: m.name || m.nombre || 'Molde',
      qty: Number(m.qty || m.qty_per_unit || 1),
      width_cm: ancho_cm,
      height_cm: alto_cm,
      rotaciones: Array.isArray(m.rotaciones) ? m.rotaciones : (Array.isArray(m.rotaciones_permitidas) ? m.rotaciones_permitidas : [0, 180]),
      svgShape: m.svgShape || (svgPath ? ('<svg viewBox="' + svgViewBox + '" fill="none"><path d="' + svgPath + '" fill="rgba(56,189,248,0.12)" stroke="' + (m.color || '#38bdf8') + '" stroke-width="2"/></svg>') : '')
    };
  }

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

          // Sincronizar bidireccionalmente con el catálogo central de productos
          var raw = localStorage.getItem('doliop_products_catalog');
          if (raw) {
            var lista = JSON.parse(raw);
            var prod = lista.find(function(p) { return p.id === productoId; });
            if (prod && prod.moldesPorTalla) {
              var targetTalla = talla || 'T-M';
              var moldes = prod.moldesPorTalla[targetTalla];
              if (!moldes && prod.sizes && prod.sizes.length > 0) {
                targetTalla = prod.sizes[0];
                moldes = prod.moldesPorTalla[targetTalla];
              }
              if (Array.isArray(moldes)) {
                var m = moldes.find(function(x) { return x.id === moldeId; });
                if (m) {
                  if (datosEditados.qty_per_unit !== undefined || datosEditados.qty !== undefined) {
                    var q = Number(datosEditados.qty_per_unit !== undefined ? datosEditados.qty_per_unit : datosEditados.qty);
                    m.qty_per_unit = q;
                    m.qty = q;
                  }
                  if (datosEditados.ancho_cm !== undefined || datosEditados.width_cm !== undefined) {
                    var w = Number(datosEditados.ancho_cm !== undefined ? datosEditados.ancho_cm : datosEditados.width_cm);
                    m.ancho_cm = w;
                    m.width_cm = w;
                    m.ancho_mm = Math.round(w * 10 * 100) / 100;
                  }
                  if (datosEditados.alto_cm !== undefined || datosEditados.height_cm !== undefined) {
                    var h = Number(datosEditados.alto_cm !== undefined ? datosEditados.alto_cm : datosEditados.height_cm);
                    m.alto_cm = h;
                    m.height_cm = h;
                    m.alto_mm = Math.round(h * 10 * 100) / 100;
                  }
                  if (datosEditados.rotaciones_permitidas || datosEditados.rotaciones) {
                    var r = datosEditados.rotaciones_permitidas || datosEditados.rotaciones;
                    m.rotaciones_permitidas = r;
                    m.rotaciones = r;
                  }
                  if (datosEditados.color) m.color = datosEditados.color;
                  if (datosEditados.fabric_id) m.fabric_id = datosEditados.fabric_id;
                  if (datosEditados.permitir_espejo !== undefined) m.permitir_espejo = Boolean(datosEditados.permitir_espejo);
                  localStorage.setItem('doliop_products_catalog', JSON.stringify(lista));
                }
              }
            }
          }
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
      try {
        var raw = typeof localStorage !== 'undefined' ? localStorage.getItem('doliop_products_catalog') : null;
        if (raw) {
          var lista = JSON.parse(raw);
          var prod = lista.find(function(p) { return p.id === productoId; });
          if (prod && Array.isArray(prod.sizes) && prod.sizes.length > 0) {
            return prod.sizes;
          }
        }
      } catch(e) {}
      if (NestingTextil.catalogoCarpetas && NestingTextil.catalogoCarpetas[productoId]) {
        var c = NestingTextil.catalogoCarpetas[productoId];
        if (c.tallasDisponibles && c.tallasDisponibles.length > 0) {
          return c.tallasDisponibles;
        }
        return Object.keys(c.tallas || {});
      }
      return ['T-M'];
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
      var tallas = this.obtenerTallasDeProducto(productoId);
      if (tallas.indexOf('T-M') !== -1) return 'T-M';
      return tallas[0] || 'T-M';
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
      var editados = this.cargarMoldesEditados();

      // 1. Buscar en el catálogo unificado DoliOp
      try {
        var raw = typeof localStorage !== 'undefined' ? localStorage.getItem('doliop_products_catalog') : null;
        if (raw) {
          var lista = JSON.parse(raw);
          var prod = lista.find(function(p) { return p.id === productoId; });
          if (prod && prod.moldesPorTalla) {
            var moldes = prod.moldesPorTalla[talla] || [];
            if (moldes.length === 0) {
              for (var t in prod.moldesPorTalla) {
                if (prod.moldesPorTalla[t] && prod.moldesPorTalla[t].length > 0) {
                  moldes = prod.moldesPorTalla[t];
                  break;
                }
              }
            }
            if (moldes.length > 0) {
              return moldes.map(function(m) {
                var copy = Object.assign({}, m);
                var keyEdit = productoId + '__' + (talla || 'unica') + '__' + copy.id;
                if (editados[keyEdit]) {
                  Object.assign(copy, editados[keyEdit]);
                }
                return normalizarMolde(copy);
              });
            }
          }
        }
      } catch (e) {}

      // 2. Fallback de moldes editados / carpetas si existiesen
      var moldesBase = [];
      if (NestingTextil.catalogoCarpetas && NestingTextil.catalogoCarpetas[productoId]) {
        var cProd = NestingTextil.catalogoCarpetas[productoId];
        if (cProd.tallas && cProd.tallas[talla] && cProd.tallas[talla].moldes) {
          moldesBase = cProd.tallas[talla].moldes;
        }
      }

      var resultado = [];
      for (var i = 0; i < moldesBase.length; i++) {
        var m = Object.assign({}, moldesBase[i]);
        var keyEdit = productoId + '__' + (talla || 'unica') + '__' + m.id;
        if (editados[keyEdit]) {
          Object.assign(m, editados[keyEdit]);
        }
        resultado.push(normalizarMolde(m));
      }
      return resultado;
    },

    /**
     * Retorna todos los productos: Catálogo unificado DoliOp Studio.
     * Sincronizado en tiempo real con doliop-productos.html.
     * @returns {Object} Mapa {id: producto}
     */
    obtenerTodosLosProductos: function() {
      var todos = {};

      // 1. Catálogo unificado de DoliOp Studio
      var catalogoDoliop = [];
      try {
        if (root.DoliOpDB && typeof root.DoliOpDB.getProductsSync === 'function') {
          catalogoDoliop = root.DoliOpDB.getProductsSync();
        } else if (typeof localStorage !== 'undefined') {
          var raw = localStorage.getItem('doliop_products_catalog');
          if (raw) catalogoDoliop = JSON.parse(raw);
        }
      } catch (e) {
        console.warn('Error leyendo catálogo DoliOp para Nesting:', e);
      }

      if (Array.isArray(catalogoDoliop) && catalogoDoliop.length > 0) {
        for (var i = 0; i < catalogoDoliop.length; i++) {
          var p = catalogoDoliop[i];
          var pId = p.id;
          var tActiva = this.obtenerTallaActiva(pId) || (p.sizes && p.sizes[0]) || 'T-M';
          var moldesActivos = this.obtenerMoldesPorTalla(pId, tActiva);

          var tallasMap = {};
          (p.sizes || ['T-M']).forEach(function(s) {
            var mList = (p.moldesPorTalla && p.moldesPorTalla[s]) ? p.moldesPorTalla[s] : [];
            tallasMap[s] = {
              nombre: s,
              moldes: mList.map(normalizarMolde)
            };
          });

          todos[pId] = {
            id: pId,
            nombre: p.name,
            sku: p.sku || ('SKU-' + pId),
            categoria: p.category || 'Deportivo',
            prioridad: p.priority || 1,
            descripcion: p.description || '',
            _esCarpeta: false,
            _esSemilla: false,
            _esDoliop: true,
            tallaActiva: tActiva,
            tallasDisponibles: p.sizes || Object.keys(tallasMap),
            tallas: tallasMap,
            moldes: moldesActivos,
            garmentSvg: p.garmentSvg
          };
        }
        return todos;
      }

      // Si el catálogo está limpio, devuelve vacío (Zero-Data)
      return {};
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
