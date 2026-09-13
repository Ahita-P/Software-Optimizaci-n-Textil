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

NestingTextil.gestorProductos = {

  /**
   * Extrae las dimensiones originales de un string SVG.
   * Prioridad:
   *   1. viewBox="minX minY width height"
   *   2. width="X" height="Y" (con unidad mm/cm/px/in)
   *   3. Fallback: bounding box de paths/polygons/rects internos
   * 
   * @param {string} svgString - Contenido completo del archivo SVG
   * @returns {{ancho: number, alto: number, viewBox: string, paths: string[], unidad: string}}
   */
  /**
   * Extrae las dimensiones de un string SVG y las normaliza a centímetros (cm) y milímetros (mm).
   * Prioridad:
   *   1. width="X" height="Y" con unidad física (cm, mm, in, pt, px)
   *   2. viewBox="minX minY width height" (en CAD textil 1 unidad = 1 mm -> 0.1 cm)
   *   3. Bounding box vectorial exacto de los paths/polygons/rects internos
   * 
   * @param {string} svgString - Contenido completo del archivo SVG
   * @returns {{ancho: number, alto: number, ancho_cm: number, alto_cm: number, ancho_mm: number, alto_mm: number, viewBox: string, paths: string[], unidad: string, boundingBox: Object}}
   */
  extraerDimensionesSVG: function(svgString) {
    var svgEl = null;
    if (typeof DOMParser !== 'undefined') {
      var parser = new DOMParser();
      var doc = parser.parseFromString(svgString, 'image/svg+xml');
      svgEl = doc.querySelector('svg');
    } else {
      var matchW = svgString.match(/width=["']([^"']+)["']/i);
      var matchH = svgString.match(/height=["']([^"']+)["']/i);
      var matchVB = svgString.match(/viewBox=["']([^"']+)["']/i);
      var matchPaths = [];
      var rePath = /<path[^>]*d=["']([^"']+)["']/gi, pM;
      while ((pM = rePath.exec(svgString)) !== null) matchPaths.push(pM[1]);
      svgEl = {
        getAttribute: function(attr) {
          if (attr === 'width') return matchW ? matchW[1] : null;
          if (attr === 'height') return matchH ? matchH[1] : null;
          if (attr === 'viewBox') return matchVB ? matchVB[1] : null;
          return null;
        },
        querySelectorAll: function() {
          return matchPaths.map(function(d) {
            return {
              tagName: 'path',
              getAttribute: function(a) { return a === 'd' ? d : null; }
            };
          });
        }
      };
    }

    if (!svgEl) {
      throw new Error('El archivo no contiene un elemento <svg> válido.');
    }

    var resultado = {
      ancho: 0,
      alto: 0,
      ancho_cm: 0,
      alto_cm: 0,
      ancho_mm: 0,
      alto_mm: 0,
      viewBox: '',
      paths: [],
      unidad: 'cm',
      boundingBox: null
    };

    // 1. Extraer paths/polygons/rects internos y calcular bounding box geométrico real
    var elementos = svgEl.querySelectorAll('path, polygon, polyline, rect, circle, ellipse');
    var pathStrings = [];
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (var i = 0; i < elementos.length; i++) {
      var el = elementos[i];
      var tag = el.tagName.toLowerCase();

      if (tag === 'path') {
        var d = el.getAttribute('d');
        if (d) {
          pathStrings.push(d);
          var bbox = this._calcularBBoxPath(d);
          if (bbox) {
            minX = Math.min(minX, bbox.x);
            minY = Math.min(minY, bbox.y);
            maxX = Math.max(maxX, bbox.x + bbox.w);
            maxY = Math.max(maxY, bbox.y + bbox.h);
          }
        }
      } else if (tag === 'polygon' || tag === 'polyline') {
        var pts = el.getAttribute('points');
        if (pts) {
          pathStrings.push('POLYGON:' + pts);
          var bboxP = this._calcularBBoxPoints(pts);
          if (bboxP) {
            minX = Math.min(minX, bboxP.x);
            minY = Math.min(minY, bboxP.y);
            maxX = Math.max(maxX, bboxP.x + bboxP.w);
            maxY = Math.max(maxY, bboxP.y + bboxP.h);
          }
        }
      } else if (tag === 'rect') {
        var rx = parseFloat(el.getAttribute('x') || 0);
        var ry = parseFloat(el.getAttribute('y') || 0);
        var rw = parseFloat(el.getAttribute('width') || 0);
        var rh = parseFloat(el.getAttribute('height') || 0);
        if (rw > 0 && rh > 0 && el.getAttribute('id') !== 'bin') {
          minX = Math.min(minX, rx);
          minY = Math.min(minY, ry);
          maxX = Math.max(maxX, rx + rw);
          maxY = Math.max(maxY, ry + rh);
        }
      } else if (tag === 'circle') {
        var cx = parseFloat(el.getAttribute('cx') || 0);
        var cy = parseFloat(el.getAttribute('cy') || 0);
        var cr = parseFloat(el.getAttribute('r') || 0);
        minX = Math.min(minX, cx - cr);
        minY = Math.min(minY, cy - cr);
        maxX = Math.max(maxX, cx + cr);
        maxY = Math.max(maxY, cy + cr);
      } else if (tag === 'ellipse') {
        var ecx = parseFloat(el.getAttribute('cx') || 0);
        var ecy = parseFloat(el.getAttribute('cy') || 0);
        var erx = parseFloat(el.getAttribute('rx') || 0);
        var ery = parseFloat(el.getAttribute('ry') || 0);
        minX = Math.min(minX, ecx - erx);
        minY = Math.min(minY, ecy - ery);
        maxX = Math.max(maxX, ecx + erx);
        maxY = Math.max(maxY, ecy + ery);
      }
    }

    resultado.paths = pathStrings;

    var tieneBBox = (minX < Infinity && maxX > -Infinity && (maxX - minX) > 0);
    if (tieneBBox) {
      resultado.boundingBox = {
        x: Math.round(minX * 100) / 100,
        y: Math.round(minY * 100) / 100,
        w: Math.round((maxX - minX) * 100) / 100,
        h: Math.round((maxY - minY) * 100) / 100
      };
    }

    // 2. Extraer viewBox si existe
    var vb = svgEl.getAttribute('viewBox');
    var vbW = 0, vbH = 0;
    if (vb) {
      var partes = vb.trim().split(/[\s,]+/);
      if (partes.length === 4) {
        resultado.viewBox = vb;
        vbW = parseFloat(partes[2]) || 0;
        vbH = parseFloat(partes[3]) || 0;
      }
    }

    // 3. Extraer width y height del elemento <svg>
    var rawW = svgEl.getAttribute('width') || '';
    var rawH = svgEl.getAttribute('height') || '';

    var parseDim = function(raw) {
      if (!raw) return null;
      var match = String(raw).trim().match(/^([\d.]+)\s*(mm|cm|in|px|pt)?$/i);
      if (!match) return null;
      var val = parseFloat(match[1]);
      if (isNaN(val) || val <= 0) return null;
      return { valor: val, unidad: (match[2] || '').toLowerCase() };
    };

    var dimW = parseDim(rawW);
    var dimH = parseDim(rawH);

    var anchoCm = 0;
    var altoCm = 0;

    if (dimW && dimH) {
      // Prioridad 1: atributos explícitos width y height
      var u = dimW.unidad || dimH.unidad || '';
      if (u === 'cm') {
        anchoCm = dimW.valor;
        altoCm = dimH.valor;
      } else if (u === 'mm') {
        anchoCm = dimW.valor / 10;
        altoCm = dimH.valor / 10;
      } else if (u === 'in') {
        anchoCm = dimW.valor * 2.54;
        altoCm = dimH.valor * 2.54;
      } else if (u === 'pt') {
        anchoCm = (dimW.valor * 2.54) / 72;
        altoCm = (dimH.valor * 2.54) / 72;
      } else if (u === 'px' || dimW.valor > 400 || dimH.valor > 400) {
        // Estándar W3C/SVG a 96 DPI (1 px = 2.54 / 96 cm = 0.0264583 cm)
        anchoCm = (dimW.valor / 96) * 2.54;
        altoCm = (dimH.valor / 96) * 2.54;
      } else {
        // Escala milimétrica estándar CAD textil (1 unidad = 1 mm = 0.1 cm)
        anchoCm = dimW.valor / 10;
        altoCm = dimH.valor / 10;
      }
    } else if (vbW > 0 && vbH > 0) {
      // Prioridad 2: viewBox
      if (tieneBBox && resultado.boundingBox.w > 0) {
        if (resultado.boundingBox.w > 400 || resultado.boundingBox.h > 400) {
          anchoCm = (resultado.boundingBox.w / 96) * 2.54;
          altoCm = (resultado.boundingBox.h / 96) * 2.54;
        } else {
          anchoCm = resultado.boundingBox.w / 10;
          altoCm = resultado.boundingBox.h / 10;
        }
      } else if (vbW > 400 || vbH > 400) {
        anchoCm = (vbW / 96) * 2.54;
        altoCm = (vbH / 96) * 2.54;
      } else {
        anchoCm = vbW / 10;
        altoCm = vbH / 10;
      }
    } else if (tieneBBox) {
      // Prioridad 3: Bounding box calculado
      if (resultado.boundingBox.w > 400 || resultado.boundingBox.h > 400) {
        anchoCm = (resultado.boundingBox.w / 96) * 2.54;
        altoCm = (resultado.boundingBox.h / 96) * 2.54;
      } else {
        anchoCm = resultado.boundingBox.w / 10;
        altoCm = resultado.boundingBox.h / 10;
      }
    }

    // Redondear a 2 decimales en cm
    anchoCm = Math.round(anchoCm * 100) / 100;
    altoCm = Math.round(altoCm * 100) / 100;

    resultado.ancho_cm = anchoCm;
    resultado.alto_cm = altoCm;
    resultado.ancho_mm = Math.round(anchoCm * 10 * 100) / 100;
    resultado.alto_mm = Math.round(altoCm * 10 * 100) / 100;

    // Dimensiones primarias del resultado en cm
    resultado.ancho = anchoCm;
    resultado.alto = altoCm;
    resultado.unidad = 'cm';

    if (!resultado.viewBox && resultado.ancho_mm && resultado.alto_mm) {
      resultado.viewBox = '0 0 ' + resultado.ancho_mm + ' ' + resultado.alto_mm;
    }

    return resultado;
  },

  /**
   * Calcula el bounding box real exacto de un path SVG interpretando comandos y coordenadas.
   * @private
   */
  _calcularBBoxPath: function(d) {
    if (!d) return null;
    var tokens = d.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?/g);
    if (!tokens || tokens.length === 0) return null;

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    var curX = 0, curY = 0;
    var i = 0;
    var cmd = '';

    while (i < tokens.length) {
      var t = tokens[i];
      if (/[a-zA-Z]/.test(t)) {
        cmd = t;
        i++;
        continue;
      }
      var isRelative = (cmd === cmd.toLowerCase());
      var upper = cmd.toUpperCase();

      if (upper === 'H') {
        var xVal = parseFloat(t);
        curX = isRelative ? (curX + xVal) : xVal;
        minX = Math.min(minX, curX);
        maxX = Math.max(maxX, curX);
        i++;
      } else if (upper === 'V') {
        var yVal = parseFloat(t);
        curY = isRelative ? (curY + yVal) : yVal;
        minY = Math.min(minY, curY);
        maxY = Math.max(maxY, curY);
        i++;
      } else if (upper === 'A') {
        i += 5;
        if (i < tokens.length) {
          var ax = parseFloat(tokens[i++]);
          var ay = parseFloat(tokens[i++]);
          curX = isRelative ? (curX + ax) : ax;
          curY = isRelative ? (curY + ay) : ay;
          minX = Math.min(minX, curX);
          maxX = Math.max(maxX, curX);
          minY = Math.min(minY, curY);
          maxY = Math.max(maxY, curY);
        }
      } else {
        var px = parseFloat(t); i++;
        var py = (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) ? parseFloat(tokens[i++]) : curY;
        curX = isRelative ? (curX + px) : px;
        curY = isRelative ? (curY + py) : py;
        minX = Math.min(minX, curX);
        maxX = Math.max(maxX, curX);
        minY = Math.min(minY, curY);
        maxY = Math.max(maxY, curY);
      }
    }

    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  },

  /**
   * Calcula bounding box de un string de points (polygon/polyline).
   * @private
   */
  _calcularBBoxPoints: function(pts) {
    var coords = pts.trim().split(/[\s,]+/);
    if (coords.length < 4) return null;

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < coords.length - 1; i += 2) {
      var x = parseFloat(coords[i]);
      var y = parseFloat(coords[i + 1]);
      if (isNaN(x) || isNaN(y)) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }

    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  },

  /**
   * Escala un path SVG con proporción ESTRICTAMENTE UNIFORME (N x N)
   * para que sus dimensiones se ajusten a la escala milimétrica textil real
   * preservando el 100% de la curvatura, ángulos y silueta original.
   * 
   * @param {string} svgPath - String de comando 'd' del SVG
   * @param {number} anchoDeseadoMm - Ancho deseado en milímetros
   * @param {number} altoDeseadoMm - Alto deseado en milímetros
   * @returns {string} svgPath escalado numéricamente con proporción N x N
   */
  escalarPathAMedida: function(svgPath, anchoDeseadoMm, altoDeseadoMm) {
    if (!svgPath) return svgPath;
    var bbox = this._calcularBBoxPath(svgPath);
    if (!bbox || bbox.w <= 0 || bbox.h <= 0) return svgPath;

    // Escala UNIFORME isótropa (N x N)
    // Se determina un único factor 'escala' uniforme para ambos ejes (X e Y)
    // para preservar de forma estricta la silueta, ángulos y curvaturas originales.
    var escala = 1;
    if (anchoDeseadoMm && bbox.w > 0) {
      escala = anchoDeseadoMm / bbox.w;
    } else if (altoDeseadoMm && bbox.h > 0) {
      escala = altoDeseadoMm / bbox.h;
    }

    // Si la diferencia es menor a 0.1%, no requiere transformación
    if (Math.abs(escala - 1) < 0.001) {
      return svgPath;
    }

    // Aplicar rigurosamente el mismo factor a X e Y: N x N
    return this._aplicarEscalaPath(svgPath, escala, escala);
  },

  /**
   * Aplica factores de escala independientes en X e Y a las coordenadas de un svgPath.
   * Soporta comandos M, m, L, l, H, h, V, v, C, c, S, s, Q, q, T, t, A, a, Z, z.
   * @private
   */
  _aplicarEscalaPath: function(svgPath, escalaX, escalaY) {
    var tokens = svgPath.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?/g);
    if (!tokens) return svgPath;

    var resultado = [];
    var i = 0;
    var cmd = '';

    while (i < tokens.length) {
      var t = tokens[i];
      if (/[a-zA-Z]/.test(t)) {
        cmd = t;
        resultado.push(cmd);
        i++;
        continue;
      }

      var upper = cmd.toUpperCase();
      if (upper === 'H') {
        var val = parseFloat(t) * escalaX;
        resultado.push(Math.round(val * 100) / 100);
        i++;
      } else if (upper === 'V') {
        var val = parseFloat(t) * escalaY;
        resultado.push(Math.round(val * 100) / 100);
        i++;
      } else if (upper === 'A') {
        var rx = parseFloat(tokens[i]) * escalaX; i++;
        var ry = parseFloat(tokens[i]) * escalaY; i++;
        var rot = tokens[i]; i++;
        var large = tokens[i]; i++;
        var sweep = tokens[i]; i++;
        var x = parseFloat(tokens[i]) * escalaX; i++;
        var y = parseFloat(tokens[i]) * escalaY; i++;
        resultado.push(
          Math.round(rx * 100) / 100,
          Math.round(ry * 100) / 100,
          rot, large, sweep,
          Math.round(x * 100) / 100,
          Math.round(y * 100) / 100
        );
      } else {
        // M, L, C, Q, S, T y sus variantes relativas
        var x = parseFloat(tokens[i]) * escalaX; i++;
        var y = (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) ? (parseFloat(tokens[i]) * escalaY) : 0;
        if (i <= tokens.length && !/[a-zA-Z]/.test(tokens[i - 1])) {
          resultado.push(Math.round(x * 100) / 100);
          resultado.push(Math.round(y * 100) / 100);
          i++;
        } else {
          resultado.push(Math.round(x * 100) / 100);
        }
      }
    }

    return resultado.join(' ');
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

  /**
   * Retorna todos los productos: semilla + usuario.
   * Los productos del usuario tienen prioridad si hay colisión de claves.
   * 
   * @returns {Object} Mapa {id: producto}
   */
  obtenerTodosLosProductos: function() {
    var semilla = NestingTextil.datosSemilla.definicionesProductos;
    var usuario = NestingTextil.almacenamiento.cargarProductosUsuario();

    var todos = {};

    // Primero los de semilla
    for (var key in semilla) {
      if (semilla.hasOwnProperty(key)) {
        todos[key] = semilla[key];
        todos[key]._esSemilla = true;
      }
    }

    // Luego los del usuario (sobrescriben si coinciden)
    for (var key2 in usuario) {
      if (usuario.hasOwnProperty(key2)) {
        todos[key2] = usuario[key2];
        todos[key2]._esSemilla = false;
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
    var tag = prod._esSemilla === false ? ' [Usuario]' : '';
    return prod.nombre + ' (' + moldesDesc.join(' + ') + ')' + tag;
  }
};

root.NestingTextil = NestingTextil;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = NestingTextil.gestorProductos;
}
