/**
 * gestorProductos.js — Módulo de Gestión de Productos y Moldes SVG
 * 
 * CRUD completo para productos del usuario con carga de moldes SVG.
 * Preserva dimensiones originales del SVG para cálculos internos.
 * Los SVGs se escalan solo visualmente en la UI, nunca en los datos.
 * 
 * Genera objetos compatibles con la estructura de datosSemilla.js:
 * {nombre, prioridad, descripcion, moldes: [{id, nombre, qty_per_unit, svgPath, ...}]}
 */

var root = typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this);
var NestingTextil = root.NestingTextil || {};

var _svgConvModule = null;
var _almacenMoldesModule = null;
if (typeof require === 'function') {
  try { _svgConvModule = require('./gestor/conversorUnidadesSvg'); } catch(e) {}
  try { _almacenMoldesModule = require('./gestor/almacenMoldesEditados'); } catch(e) {}
}

NestingTextil.gestorProductos = {

  /**
   * Extrae las dimensiones de un string SVG y las normaliza a centímetros (cm) y milímetros (mm).
   * Delega al submódulo conversorUnidadesSvg.js.
   */
  extraerDimensionesSVG: function(svgString) {
    if (NestingTextil.extraerDimensionesSVG && NestingTextil.extraerDimensionesSVG !== this.extraerDimensionesSVG) {
      return NestingTextil.extraerDimensionesSVG(svgString);
    }
    if (_svgConvModule && _svgConvModule.extraerDimensionesSVG) {
      return _svgConvModule.extraerDimensionesSVG(svgString);
    }
    throw new Error('Módulo conversorUnidadesSvg no disponible');
  },

  /**
   * Calcula el bounding box real exacto de un path SVG interpretando comandos y coordenadas.
   * Delega a conversorUnidadesSvg.js.
   * @private
   */
  _calcularBBoxPath: function(d) {
    if (NestingTextil.calcularBBoxPath) return NestingTextil.calcularBBoxPath(d);
    if (_svgConvModule && _svgConvModule.calcularBBoxPath) return _svgConvModule.calcularBBoxPath(d);
    return null;
  },

  /**
   * Calcula bounding box de un string de points (polygon/polyline).
   * Delega a conversorUnidadesSvg.js.
   * @private
   */
  _calcularBBoxPoints: function(pts) {
    if (NestingTextil.calcularBBoxPoints) return NestingTextil.calcularBBoxPoints(pts);
    if (_svgConvModule && _svgConvModule.calcularBBoxPoints) return _svgConvModule.calcularBBoxPoints(pts);
    return null;
  },

  /**
   * Escala un path SVG con proporción ESTRICTAMENTE UNIFORME (N x N)
   * para que sus dimensiones se ajusten a la escala milimétrica textil real.
   * Delega a conversorUnidadesSvg.js.
   * 
   * @param {string} svgPath - String de comando 'd' del SVG
   * @param {number} anchoDeseadoMm - Ancho deseado en milímetros
   * @param {number} altoDeseadoMm - Alto deseado en milímetros
   * @returns {string} svgPath escalado numéricamente con proporción N x N
   */
  escalarPathAMedida: function(svgPath, anchoDeseadoMm, altoDeseadoMm) {
    if (NestingTextil.escalarPathAMedida) return NestingTextil.escalarPathAMedida(svgPath, anchoDeseadoMm, altoDeseadoMm);
    if (_svgConvModule && _svgConvModule.escalarPathAMedida) return _svgConvModule.escalarPathAMedida(svgPath, anchoDeseadoMm, altoDeseadoMm);
    return svgPath;
  },

  /**
   * Aplica factores de escala independientes en X e Y a las coordenadas de un svgPath.
   * Delega a conversorUnidadesSvg.js.
   * @private
   */
  _aplicarEscalaPath: function(svgPath, escalaX, escalaY) {
    if (NestingTextil.aplicarEscalaPath) return NestingTextil.aplicarEscalaPath(svgPath, escalaX, escalaY);
    if (_svgConvModule && _svgConvModule.aplicarEscalaPath) return _svgConvModule.aplicarEscalaPath(svgPath, escalaX, escalaY);
    return svgPath;
  },

  /**
   * Genera un ID seguro a partir de un nombre.
   * @param {string} nombre
   * @returns {string}
   */
  _generarId: function(nombre) {
    return nombre
      .replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ\s]/g, '')
      .replace(/\s+/g, '_')
      .substring(0, 30);
  },

  /**
   * Crea un nuevo producto vacío (sin moldes).
   * 
   * @param {string} nombre - Nombre del producto
   * @param {string} descripcion - Descripción opcional
   * @param {number} prioridad - 1 (principal) o 2 (relleno)
   * @returns {Object} Producto creado con estructura compatible con datosSemilla
   */
  crearProducto: function(nombre, descripcion, prioridad) {
    if (!nombre || nombre.trim().length === 0) {
      throw new Error('El nombre del producto es obligatorio.');
    }

    prioridad = parseInt(prioridad) || 1;
    if (prioridad !== 1 && prioridad !== 2) prioridad = 1;

    var id = this._generarId(nombre.trim());

    // Verificar que no exista
    var existentes = NestingTextil.almacenamiento.cargarProductosUsuario();
    if (existentes[id]) {
      throw new Error('Ya existe un producto con el ID "' + id + '". Usa otro nombre.');
    }

    // Verificar que no colisione con semilla
    if (NestingTextil.datosSemilla.definicionesProductos[id]) {
      throw new Error('El nombre "' + id + '" coincide con un producto del sistema. Usa otro nombre.');
    }

    var producto = {
      nombre: nombre.trim(),
      prioridad: prioridad,
      descripcion: descripcion || '',
      esUsuario: true,
      moldes: []
    };

    existentes[id] = producto;
    NestingTextil.almacenamiento.guardarProductosUsuario(existentes);

    return { id: id, producto: producto };
  },

  /**
   * Agrega un molde SVG a un producto del usuario.
   * Garantiza que las dimensiones reales en cm y la geometría en mm sean exactas para el corte.
   * 
   * @param {string} productoId - ID del producto
   * @param {string} svgString - Contenido del archivo SVG
   * @param {Object} opciones - {nombre, qty_per_unit, color, rotaciones, ancho_cm, alto_cm}
   * @returns {Object} Molde creado con dimensiones en cm y coordenadas en mm
   */
  agregarMolde: function(productoId, svgString, opciones) {
    opciones = opciones || {};

    var productos = NestingTextil.almacenamiento.cargarProductosUsuario();
    var producto = productos[productoId];

    if (!producto) {
      throw new Error('Producto "' + productoId + '" no encontrado en los productos del usuario.');
    }

    // Parsear el SVG
    var dims = this.extraerDimensionesSVG(svgString);

    if (!dims.ancho && !dims.ancho_cm) {
      throw new Error('No se pudieron determinar las dimensiones del SVG. Asegúrate de que tenga viewBox o width/height.');
    }

    // Extraer el primer path/polygon encontrado para usar como svgPath
    var svgPath = '';
    if (dims.paths.length > 0) {
      var primerPath = dims.paths[0];
      if (primerPath.indexOf('POLYGON:') === 0) {
        // Convertir points de polygon a path M...L...Z
        var pts = primerPath.replace('POLYGON:', '').trim().split(/[\s,]+/);
        var pathParts = [];
        for (var i = 0; i < pts.length - 1; i += 2) {
          pathParts.push((i === 0 ? 'M ' : 'L ') + pts[i] + ' ' + pts[i + 1]);
        }
        pathParts.push('Z');
        svgPath = pathParts.join(' ');
      } else {
        svgPath = primerPath;
      }
    }

    if (!svgPath) {
      throw new Error('El SVG no contiene ningún path, polígono ni forma geométrica válida.');
    }

    // Determinar dimensiones en cm y mm
    var anchoCm = parseFloat(opciones.ancho_cm) || dims.ancho_cm || dims.ancho;
    var altoCm = parseFloat(opciones.alto_cm) || dims.alto_cm || dims.alto;
    anchoCm = Math.round(anchoCm * 100) / 100;
    altoCm = Math.round(altoCm * 100) / 100;

    var anchoMm = Math.round(anchoCm * 10 * 100) / 100;
    var altoMm = Math.round(altoCm * 10 * 100) / 100;

    // Escalar el path numéricamente con proporción estricta N x N
    if (svgPath) {
      svgPath = this.escalarPathAMedida(svgPath, anchoMm, altoMm);
      // Recalcular dimensiones reales exactas del path escalado de forma uniforme (N x N)
      var bboxPost = this._calcularBBoxPath(svgPath);
      if (bboxPost && bboxPost.w > 0 && bboxPost.h > 0) {
        anchoMm = Math.round(bboxPost.w * 100) / 100;
        altoMm = Math.round(bboxPost.h * 100) / 100;
        anchoCm = Math.round((anchoMm / 10) * 100) / 100;
        altoCm = Math.round((altoMm / 10) * 100) / 100;
      }
    }

    // Generar ID del molde
    var moldeNombre = opciones.nombre || ('Molde ' + (producto.moldes.length + 1));
    var moldeId = productoId + '-' + this._generarId(moldeNombre);

    // Colores por defecto rotativos
    var coloresPaleta = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#e67e22', '#34495e'];
    var colorIndex = producto.moldes.length % coloresPaleta.length;

    var molde = {
      id: moldeId,
      nombre: moldeNombre,
      qty_per_unit: parseInt(opciones.qty_per_unit) || 1,
      fabric_id: 'principal',
      rotaciones_permitidas: opciones.rotaciones || [0, 180],
      permitir_espejo: opciones.permitir_espejo || false,
      color: opciones.color || coloresPaleta[colorIndex],
      svgPath: svgPath,
      ancho_original: anchoCm,
      alto_original: altoCm,
      ancho_cm: anchoCm,
      alto_cm: altoCm,
      ancho_mm: anchoMm,
      alto_mm: altoMm,
      unidad_original: 'cm',
      svgViewBox: '0 0 ' + anchoMm + ' ' + altoMm,
      // Guardar todos los paths si el SVG tiene múltiples elementos
      svgPathsExtra: dims.paths.length > 1 ? dims.paths.slice(1) : [],
      svgContenidoOriginal: svgString
    };

    producto.moldes.push(molde);
    NestingTextil.almacenamiento.guardarProductosUsuario(productos);

    return molde;
  },

  /**
   * Elimina un molde de un producto del usuario.
   * 
   * @param {string} productoId
   * @param {string} moldeId
   * @returns {boolean}
   */
  eliminarMolde: function(productoId, moldeId) {
    var productos = NestingTextil.almacenamiento.cargarProductosUsuario();
    var producto = productos[productoId];

    if (!producto) return false;

    var idx = -1;
    for (var i = 0; i < producto.moldes.length; i++) {
      if (producto.moldes[i].id === moldeId) {
        idx = i;
        break;
      }
    }

    if (idx === -1) return false;

    producto.moldes.splice(idx, 1);
    NestingTextil.almacenamiento.guardarProductosUsuario(productos);
    return true;
  },

  /**
   * Elimina un producto del usuario completo.
   * 
   * @param {string} productoId
   * @returns {boolean}
   */
  eliminarProducto: function(productoId) {
    var productos = NestingTextil.almacenamiento.cargarProductosUsuario();

    if (!productos[productoId]) return false;

    delete productos[productoId];
    NestingTextil.almacenamiento.guardarProductosUsuario(productos);
    return true;
  },

  // Delegación a almacenMoldesEditados.js
  get CLAVE_MOLDES_EDITADOS() {
    return (_almacenMoldesModule || NestingTextil.almacenMoldesEditados || {}).CLAVE_MOLDES_EDITADOS || 'nestingTextil_moldes_editados';
  },

  cargarMoldesEditados: function() {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    return mod ? mod.cargarMoldesEditados() : {};
  },

  guardarMoldeEditado: function(productoId, talla, moldeId, datosEditados) {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    if (mod) mod.guardarMoldeEditado(productoId, talla, moldeId, datosEditados);
  },

  obtenerTallasDeProducto: function(productoId) {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    return mod ? mod.obtenerTallasDeProducto(productoId) : ['Única'];
  },

  obtenerTallaActiva: function(productoId) {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    return mod ? mod.obtenerTallaActiva(productoId) : 'Única';
  },

  establecerTallaActiva: function(productoId, talla) {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    if (mod) mod.establecerTallaActiva(productoId, talla);
  },

  obtenerMoldesPorTalla: function(productoId, talla) {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    var self = this;
    if (mod) {
      return mod.obtenerMoldesPorTalla(productoId, talla, function() {
        return self.obtenerTodosLosProductos();
      });
    }
    return [];
  },

  /**
   * Actualiza las dimensiones (ancho, alto en cm) y propiedades de un molde.
   * Escala el svgPath con proporción isótropa y actualiza viewBox y milímetros.
   * 
   * @param {string} productoId
   * @param {string} talla
   * @param {string} moldeId
   * @param {number} nuevoAnchoCm
   * @param {number} nuevoAltoCm
   * @param {Object} opciones
   * @returns {Object} Molde actualizado
   */
  actualizarDimensionesMolde: function(productoId, talla, moldeId, nuevoAnchoCm, nuevoAltoCm, opciones) {
    opciones = opciones || {};
    nuevoAnchoCm = parseFloat(nuevoAnchoCm);
    nuevoAltoCm = parseFloat(nuevoAltoCm);

    if (isNaN(nuevoAnchoCm) || nuevoAnchoCm <= 0) {
      throw new Error('El ancho debe ser un número positivo mayor que cero.');
    }
    if (isNaN(nuevoAltoCm) || nuevoAltoCm <= 0) {
      throw new Error('El alto debe ser un número positivo mayor que cero.');
    }

    nuevoAnchoCm = Math.round(nuevoAnchoCm * 100) / 100;
    nuevoAltoCm = Math.round(nuevoAltoCm * 100) / 100;

    var nuevoAnchoMm = Math.round(nuevoAnchoCm * 10 * 100) / 100;
    var nuevoAltoMm = Math.round(nuevoAltoCm * 10 * 100) / 100;

    var moldes = this.obtenerMoldesPorTalla(productoId, talla);
    var moldeTarget = null;
    for (var i = 0; i < moldes.length; i++) {
      if (moldes[i].id === moldeId) {
        moldeTarget = moldes[i];
        break;
      }
    }

    if (!moldeTarget) {
      throw new Error('Molde "' + moldeId + '" no encontrado en producto ' + productoId + ' (talla ' + talla + ').');
    }

    // Escalar path numéricamente a las nuevas dimensiones en mm
    var pathEscalado = this.escalarPathAMedida(moldeTarget.svgPath, nuevoAnchoMm, nuevoAltoMm);
    var bbox = this._calcularBBoxPath(pathEscalado);

    var realAnchoMm = bbox ? Math.round(bbox.w * 100) / 100 : nuevoAnchoMm;
    var realAltoMm = bbox ? Math.round(bbox.h * 100) / 100 : nuevoAltoMm;
    var realAnchoCm = Math.round((realAnchoMm / 10) * 100) / 100;
    var realAltoCm = Math.round((realAltoMm / 10) * 100) / 100;

    var datosEditados = {
      ancho_cm: realAnchoCm,
      alto_cm: realAltoCm,
      ancho_mm: realAnchoMm,
      alto_mm: realAltoMm,
      svgPath: pathEscalado,
      svgViewBox: '0 0 ' + realAnchoMm + ' ' + realAltoMm
    };

    if (opciones.qty_per_unit !== undefined) {
      datosEditados.qty_per_unit = Math.max(1, parseInt(opciones.qty_per_unit) || 1);
    }
    if (opciones.rotaciones !== undefined && Array.isArray(opciones.rotaciones)) {
      datosEditados.rotaciones_permitidas = opciones.rotaciones;
    }
    if (opciones.color) {
      datosEditados.color = opciones.color;
    }
    if (opciones.fabric_id) {
      datosEditados.fabric_id = opciones.fabric_id;
    }

    // Persistir
    this.guardarMoldeEditado(productoId, talla, moldeId, datosEditados);

    // Si es producto del usuario, actualizar también en su objeto
    var prodsUsuario = NestingTextil.almacenamiento ? NestingTextil.almacenamiento.cargarProductosUsuario() : {};
    if (prodsUsuario && prodsUsuario[productoId]) {
      var pU = prodsUsuario[productoId];
      for (var j = 0; j < pU.moldes.length; j++) {
        if (pU.moldes[j].id === moldeId) {
          Object.assign(pU.moldes[j], datosEditados);
          break;
        }
      }
      NestingTextil.almacenamiento.guardarProductosUsuario(prodsUsuario);
    }

    // Combinar en el target y retornar
    Object.assign(moldeTarget, datosEditados);
    return moldeTarget;
  },

  /**
   * Retorna todos los productos: carpeta Moldes/ + semilla + usuario.
    * @returns {Object} Mapa {id: producto}
   */
  obtenerTodosLosProductos: function() {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    return mod ? mod.obtenerTodosLosProductos() : {};
  },

  /**
   * Genera la descripción visual de un producto para mostrar en el <select>.
   * @param {string} id
   * @param {Object} prod
   * @returns {string}
   */
  generarEtiquetaSelect: function(id, prod) {
    var mod = _almacenMoldesModule || NestingTextil.almacenMoldesEditados;
    return mod ? mod.generarEtiquetaSelect(id, prod) : prod.nombre;
  }
};

root.NestingTextil = NestingTextil;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = NestingTextil.gestorProductos;
}
