/* Shared catalog used by Productos and Inicio; keeps the existing storage schema. */
(function (root) {
  'use strict';
    const DoliOpDB = {
      STORAGE_KEY_PRODUCTS: 'doliop_products_catalog',
      STORAGE_KEY_MOLDES: 'nestingTextil_moldes_editados',

      // Base limpia sin datos demo (Zero-Data inicial para producto final)
      _initialSeed: [],

      _isDemoProduct: function(item) {
        if (!item) return false;
        var id = String(item.id || '').trim().toLowerCase();
        var sku = String(item.sku || '').trim().toLowerCase();
        var demoIds = [
          'ath-01', 'pol-02', 'sho-03', 'cas-04', 'ent-05', 'jam-06', 'nec-07', 'rba-08', 'tag-09',
          'prd-ath-01', 'prd-pol-02', 'prd-sho-03', 'prd-cas-04', 'prd-ent-05', 'prd-jam-06', 'prd-nec-07', 'prd-rba-08', 'prd-tag-09',
          'prd-athletic-pro', 'prd-polo-dry'
        ];
        if (demoIds.includes(id) || demoIds.includes(sku)) return true;

        var cleanName = String(item.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
        var exactDemoNames = [
          'athletic pro',
          'polo deportivo pique',
          'short basico running',
          'casaca cortaviento r15',
          'enterizo de competicion',
          'jammers pro speed',
          'neceser tecnico organizador',
          'ropa de bano aqua',
          'traje de agua neopreno'
        ];
        return exactDemoNames.includes(cleanName);
      },

      // Cargar productos de localStorage o inicializar limpio
      _loadFromStorage: function() {
        try {
          var raw = localStorage.getItem(this.STORAGE_KEY_PRODUCTS);
          if (raw !== null) {
            var parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              var self = this;
              var filtered = parsed.filter(function(p) { return !self._isDemoProduct(p); });
              if (filtered.length !== parsed.length) {
                if (filtered.length === 0) {
                  localStorage.removeItem(this.STORAGE_KEY_PRODUCTS);
                } else {
                  this._saveToStorage(filtered);
                }
              }
              return filtered;
            }
          }
        } catch (e) {
          console.warn('Error leyendo storage de productos:', e);
        }
        return [];
      },

      _saveToStorage: function(list) {
        try {
          localStorage.setItem(this.STORAGE_KEY_PRODUCTS, JSON.stringify(list));
        } catch (e) {
          console.warn('Error guardando storage de productos:', e);
        }
      },

      async saveAllProducts(list) {
        this._saveToStorage(list);
        return list;
      },

      /**
       * 1. OBTENER PRODUCTOS (READ)
       */
      async getProducts(filters = {}) {
        var list = this._loadFromStorage();
        if (filters.category && filters.category !== 'all') {
          list = list.filter(p => p.category === filters.category);
        }
        if (filters.search) {
          var s = filters.search.toLowerCase().trim();
          list = list.filter(p => 
            p.name.toLowerCase().includes(s) || 
            p.sku.toLowerCase().includes(s) || 
            p.category.toLowerCase().includes(s) ||
            p.sizes.some(t => t.toLowerCase().includes(s))
          );
        }
        return list;
      },

      /**
       * 2. OBTENER PRODUCTO POR ID (READ)
       */
      async getProductById(productId) {
        var list = this._loadFromStorage();
        return list.find(p => p.id === productId) || null;
      },

      /**
       * 3. CREAR PRODUCTO (CREATE)
       */
      async createProduct(data) {
        var list = this._loadFromStorage();
        var id = 'prd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
        var sku = 'SKU-' + data.name.substring(0, 3).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900);
        
        var sizesArr = (data.sizes || 'T-S, T-M, T-L')
          .split(',')
          .map(s => s.trim())
          .filter(s => s.length > 0);
        if (sizesArr.length === 0) sizesArr = ['T-M'];

        var newProd = {
          id: id,
          name: data.name.trim(),
          sku: sku,
          category: data.category || 'General',
          priority: parseInt(data.priority) || 1,
          fabric: data.fabric || 'Tela estándar 150 cm',
          description: data.description || '',
          folderRef: 'Moldes/' + data.name.trim().toUpperCase(),
          sizes: sizesArr,
          garmentSvg: `<svg viewBox="0 0 100 120" fill="none"><rect x="20" y="20" width="60" height="80" rx="10" stroke="var(--accent-cyan)" stroke-width="2.2" fill="rgba(56,189,248,0.08)"/><line x1="30" y1="40" x2="70" y2="40" stroke="var(--accent-cyan)" stroke-width="1.8"/></svg>`,
          moldesPorTalla: {}
        };

        // Crear contenedor vacío de moldes para cada talla
        sizesArr.forEach(t => {
          newProd.moldesPorTalla[t] = [];
        });

        list.unshift(newProd);
        this._saveToStorage(list);
        return newProd;
      },

      /**
       * 4. ACTUALIZAR PRODUCTO (UPDATE)
       */
      async updateProduct(productId, data) {
        var list = this._loadFromStorage();
        var idx = list.findIndex(p => p.id === productId);
        if (idx === -1) throw new Error('Producto no encontrado');

        var prod = list[idx];
        if (data.name) prod.name = data.name.trim();
        if (data.category) prod.category = data.category;
        if (data.priority !== undefined) prod.priority = parseInt(data.priority) || 1;
        if (data.fabric) prod.fabric = data.fabric;
        if (data.description !== undefined) prod.description = data.description;
        
        if (data.sizes) {
          var newSizes = data.sizes.split(',').map(s => s.trim()).filter(s => s.length > 0);
          if (newSizes.length > 0) {
            prod.sizes = newSizes;
            prod.moldesPorTalla = prod.moldesPorTalla || {};
            newSizes.forEach(t => {
              if (!prod.moldesPorTalla[t]) prod.moldesPorTalla[t] = [];
            });
          }
        }

        list[idx] = prod;
        this._saveToStorage(list);
        return prod;
      },

      /**
       * 5. ELIMINAR PRODUCTO (DELETE)
       */
      async deleteProduct(productId) {
        var list = this._loadFromStorage();
        var filtered = list.filter(p => p.id !== productId);
        this._saveToStorage(filtered);
        return true;
      },

      /**
       * 6. OBTENER MOLDES POR TALLA (READ MOLDES)
       */
      async getPatternsBySize(productId, sizeKey) {
        var prod = await this.getProductById(productId);
        if (!prod) return [];
        prod.moldesPorTalla = prod.moldesPorTalla || {};
        
        // A size only exposes its saved patterns. Synthetic copies could not be edited
        // or deleted because their IDs belonged to the base size instead.
        return prod.moldesPorTalla[sizeKey] || [];
      },

      /**
       * 7. AGREGAR MOLDE A TALLA (CREATE MOLDE)
       */
      async addPattern(productId, sizeKey, patternData) {
        var list = this._loadFromStorage();
        var prod = list.find(p => p.id === productId);
        if (!prod) throw new Error('Producto no encontrado');

        prod.moldesPorTalla = prod.moldesPorTalla || {};
        if (!prod.moldesPorTalla[sizeKey]) prod.moldesPorTalla[sizeKey] = [];

        var id = 'molde-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
        var w = parseFloat(patternData.width_cm) || 40.0;
        var h = parseFloat(patternData.height_cm) || 50.0;

        var svgPath = patternData.svgPath || '';
        var svgViewBox = patternData.svgViewBox || '';
        if (patternData.svgShape) {
          var matchD = patternData.svgShape.match(/\bd\s*=\s*["']([^"']+)["']/i);
          if (matchD && !svgPath) svgPath = matchD[1];
          var matchVb = patternData.svgShape.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
          if (matchVb && !svgViewBox) svgViewBox = matchVb[1];
        }
        var anchoMm = Math.round(w * 10 * 100) / 100;
        var altoMm = Math.round(h * 10 * 100) / 100;
        if (!svgViewBox && svgPath) {
          svgViewBox = '0 0 ' + anchoMm + ' ' + altoMm;
        }

        var fileRef = patternData.rutaSvg || patternData.file || (prod.name.replace(/\s+/g, '_') + '_' + sizeKey + '_' + (patternData.name || 'pieza') + '.svg');
        var newMolde = {
          id: id,
          name: patternData.name || ('Molde ' + (prod.moldesPorTalla[sizeKey].length + 1)),
          nombre: patternData.name || ('Molde ' + (prod.moldesPorTalla[sizeKey].length + 1)),
          file: fileRef,
          archivo_origen: fileRef,
          rutaSvg: fileRef,
          qty: parseInt(patternData.qty) || 1,
          qty_per_unit: parseInt(patternData.qty) || 1,
          width_cm: Math.round(w * 10) / 10,
          height_cm: Math.round(h * 10) / 10,
          ancho_cm: Math.round(w * 10) / 10,
          alto_cm: Math.round(h * 10) / 10,
          ancho_mm: anchoMm,
          alto_mm: altoMm,
          color: patternData.color || '#38bdf8',
          rotaciones: patternData.rotaciones || [0, 180],
          rotaciones_permitidas: patternData.rotaciones || [0, 180],
          permitir_espejo: false,
          fabric_id: patternData.fabric_id || 'principal',
          svgShape: patternData.svgShape || (svgPath ? ('<svg viewBox="' + svgViewBox + '" fill="none"><path d="' + svgPath + '" fill="rgba(56,189,248,0.12)" stroke="' + (patternData.color || '#38bdf8') + '" stroke-width="2.2"/></svg>') : ''),
          svgPath: svgPath,
          svgViewBox: svgViewBox
        };

        prod.moldesPorTalla[sizeKey].push(newMolde);
        this._saveToStorage(list);
        return newMolde;
      },

      /**
       * 8. ACTUALIZAR MOLDE (UPDATE MOLDE)
       */
      async updatePattern(productId, sizeKey, patternId, patternData) {
        var list = this._loadFromStorage();
        var prod = list.find(p => p.id === productId);
        if (!prod || !prod.moldesPorTalla || !prod.moldesPorTalla[sizeKey]) {
          throw new Error('Molde o talla no encontrada');
        }

        var moldes = prod.moldesPorTalla[sizeKey];
        var idx = moldes.findIndex(m => m.id === patternId);
        if (idx === -1) throw new Error('Molde no encontrado en la talla ' + sizeKey);

        var m = moldes[idx];
        if (patternData.name) { m.name = patternData.name; m.nombre = patternData.name; }
        if (patternData.qty) { m.qty = parseInt(patternData.qty) || 1; m.qty_per_unit = m.qty; }
        if (patternData.width_cm) {
          m.width_cm = parseFloat(patternData.width_cm);
          m.ancho_cm = m.width_cm;
          m.ancho_mm = Math.round(m.width_cm * 10 * 100) / 100;
        }
        if (patternData.height_cm) {
          m.height_cm = parseFloat(patternData.height_cm);
          m.alto_cm = m.height_cm;
          m.alto_mm = Math.round(m.height_cm * 10 * 100) / 100;
        }
        if (patternData.color) m.color = patternData.color;
        if (patternData.rotaciones) { m.rotaciones = patternData.rotaciones; m.rotaciones_permitidas = patternData.rotaciones; }
        if (patternData.fabric_id) m.fabric_id = patternData.fabric_id;
        if (patternData.file) m.file = patternData.file;
        if (patternData.rutaSvg) m.rutaSvg = patternData.rutaSvg;
        if (patternData.svgPath) m.svgPath = patternData.svgPath;
        if (patternData.svgViewBox) m.svgViewBox = patternData.svgViewBox;
        if (patternData.svgShape) {
          m.svgShape = patternData.svgShape;
          var matchD = patternData.svgShape.match(/\bd\s*=\s*["']([^"']+)["']/i);
          if (matchD && !m.svgPath) m.svgPath = matchD[1];
          var matchVb = patternData.svgShape.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
          if (matchVb && !m.svgViewBox) m.svgViewBox = matchVb[1];
        }

        moldes[idx] = m;
        this._saveToStorage(list);
        return m;
      },

      /**
       * 9. ELIMINAR MOLDE (DELETE MOLDE)
       */
      async deletePattern(productId, sizeKey, patternId) {
        var list = this._loadFromStorage();
        var prod = list.find(p => p.id === productId);
        if (!prod || !prod.moldesPorTalla || !prod.moldesPorTalla[sizeKey]) return false;

        prod.moldesPorTalla[sizeKey] = prod.moldesPorTalla[sizeKey].filter(m => m.id !== patternId);
        this._saveToStorage(list);
        return true;
      },
      getProductsSync: function(filters = {}) {
        var list = this._loadFromStorage();
        if (filters.category && filters.category !== 'all') {
          list = list.filter(p => p.category === filters.category);
        }
        if (filters.search) {
          var s = filters.search.toLowerCase().trim();
          list = list.filter(p => 
            p.name.toLowerCase().includes(s) || 
            p.sku.toLowerCase().includes(s)
          );
        }
        return list;
      }
    };
  root.DoliOpDB = DoliOpDB;

  // Purga inmediata y exhaustiva de semilla demo en localStorage
  try {
    var _rawProd = localStorage.getItem('doliop_products_catalog');
    if (_rawProd) {
      var _parsedProd = JSON.parse(_rawProd);
      if (Array.isArray(_parsedProd)) {
        var _cleanProd = _parsedProd.filter(function(p) { return !DoliOpDB._isDemoProduct(p); });
        if (_cleanProd.length !== _parsedProd.length) {
          if (_cleanProd.length === 0) {
            localStorage.removeItem('doliop_products_catalog');
          } else {
            localStorage.setItem('doliop_products_catalog', JSON.stringify(_cleanProd));
          }
        }
      }
    }
  } catch(e) {}
})(typeof window !== 'undefined' ? window : globalThis);
