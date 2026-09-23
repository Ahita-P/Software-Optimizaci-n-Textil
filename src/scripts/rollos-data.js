(function(root) {
  'use strict';
  const DoliOpRollosDB = {
      STORAGE_KEY_MATERIALS: 'doliop_materials_catalog',
      STORAGE_KEY_ROLLS: 'doliop_rolls_inventory',

      // ─── SEMILLA DE MATERIALES (Limpia para distribución final) ───
      _materialSeed: [],

      // ─── SEMILLA DE ROLLOS (Limpia para distribución final) ───
      _rollSeed: [],

      _isDemoItem: function(item) {
        if (!item) return false;
        var id = String(item.id || '').trim().toLowerCase();
        var lote = String(item.lote || '').trim().toLowerCase();
        var demoRollIds = ['roll-001', 'roll-002', 'roll-003', 'roll-004', 'roll-005', 'roll-006', 'roll-007', 'roll-008'];
        var demoLotes = ['lot-2026-001', 'lot-2026-002', 'lot-2026-003', 'lot-2026-004', 'lot-2026-005', 'lot-2026-006', 'lot-2026-007', 'lot-2026-008'];
        var demoMatIds = ['mat-algodon-24', 'mat-jersey-24', 'mat-pique-micro', 'mat-rib-1x1', 'mat-polar-inv', 'mat-nylon-rip', 'mat-lycra-comp'];
        if (demoRollIds.includes(id) || demoLotes.includes(lote) || demoMatIds.includes(id)) return true;

        var cleanName = String(item.nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
        var demoMatNames = [
          'algodon 24/1 jersey',
          'poliester pique microfibra',
          'rib 1x1 complemento',
          'tela polar termica',
          'nylon ripstop impermeable',
          'lycra compresiva sublimada'
        ];
        return demoMatNames.includes(cleanName);
      },

      // ─── MATERIALES: STORAGE ───
      _read: function(key, seed) {
        let raw = null;
        try {
          raw = localStorage.getItem(key);
          if (raw !== null) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const self = this;
              const filtered = parsed.filter(function(item) { return !self._isDemoItem(item); });
              if (filtered.length !== parsed.length) {
                if (filtered.length === 0) {
                  localStorage.removeItem(key);
                } else {
                  localStorage.setItem(key, JSON.stringify(filtered));
                }
              }
              return filtered;
            }
            throw new Error('Los datos guardados de ' + key + ' no tienen formato válido de lista.');
          }
        } catch (e) {
          if (raw !== null) throw e;
          console.warn('Error leyendo inventario guardado:', e);
        }
        return [];
      },
      _loadMaterials: function() { return this._read(this.STORAGE_KEY_MATERIALS, this._materialSeed); },
      _saveMaterials: function(list) { localStorage.setItem(this.STORAGE_KEY_MATERIALS, JSON.stringify(list)); },
      _loadRolls: function() { return this._read(this.STORAGE_KEY_ROLLS, this._rollSeed); },
      _saveRolls: function(list) { localStorage.setItem(this.STORAGE_KEY_ROLLS, JSON.stringify(list)); },

      validateRoll: function(data) {
        if (!this._loadMaterials().some(m => m.id === data.material_id)) throw new Error('Selecciona un material registrado.');
        const values = [data.anchoRollo, data.longRollo, data.longDisponible, data.costoTotal];
        if (values.some(v => v === '' || v == null || !Number.isFinite(Number(v)))) throw new Error('Completa las medidas, el metraje disponible y el costo con números válidos.');
        const [width, total, available, cost] = values.map(Number);
        if (width <= 0 || total <= 0) throw new Error('El ancho y la longitud total deben ser mayores que cero.');
        if (available < 0 || available > total) throw new Error('El metraje disponible debe estar entre cero y la longitud total.');
        if (cost < 0) throw new Error('El costo no puede ser negativo.');
        if (!['disponible', 'en_uso', 'agotado'].includes(data.estado)) throw new Error('Selecciona un estado válido.');
        if (data.estado === 'agotado' && available > 0) throw new Error('Un rollo agotado debe tener cero metros disponibles. Revisa el metraje o el estado.');
        return Object.assign({}, data, { anchoRollo: width, longRollo: total, longDisponible: available, costoTotal: cost, estado: available === 0 ? 'agotado' : data.estado });
      },
      validateMaterial: function(data) {
        if (!String(data.nombre || '').trim()) throw new Error('Escribe el nombre del material.');
        if (data.densidad_kg_m2 === '' || !Number.isFinite(Number(data.densidad_kg_m2)) || Number(data.densidad_kg_m2) <= 0) throw new Error('La densidad debe ser mayor que cero.');
        if (data.precio_por_m2 === '' || data.precio_por_m2 == null || !Number.isFinite(Number(data.precio_por_m2)) || Number(data.precio_por_m2) < 0) throw new Error('El precio debe ser un número igual o mayor que cero.');
        if (!/^#[0-9a-f]{6}$/i.test(data.color)) throw new Error('Elige un color de identificación válido.');
      },

      // ═══ CRUD MATERIALES ═══
      async getMaterials(filters) {
        filters = filters || {};
        var list = this._loadMaterials();
        if (filters.search) {
          var s = filters.search.toLowerCase().trim();
          list = list.filter(function(m) { return m.nombre.toLowerCase().includes(s) || m.tipo.toLowerCase().includes(s); });
        }
        return list;
      },
      async getMaterialById(id) {
        return this._loadMaterials().find(function(m) { return m.id === id; }) || null;
      },
      async createMaterial(data) {
        this.validateMaterial(data);
        var list = this._loadMaterials();
        var item = {
          id: 'mat-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
          nombre: (data.nombre || '').trim(),
          densidad_kg_m2: parseFloat(data.densidad_kg_m2) || 0.18,
          precio_por_m2: Number(data.precio_por_m2),
          tipo: data.tipo || 'Jersey',
          color: data.color || '#38bdf8'
        };
        list.unshift(item);
        this._saveMaterials(list);
        return item;
      },
      async updateMaterial(id, data) {
        var list = this._loadMaterials();
        var idx = list.findIndex(function(m) { return m.id === id; });
        if (idx === -1) throw new Error('Material no encontrado');
        this.validateMaterial(Object.assign({}, list[idx], data));
        if (data.nombre) list[idx].nombre = data.nombre.trim();
        if (data.densidad_kg_m2 !== undefined) list[idx].densidad_kg_m2 = parseFloat(data.densidad_kg_m2);
        if (data.precio_por_m2 !== undefined) list[idx].precio_por_m2 = parseFloat(data.precio_por_m2);
        if (data.tipo) list[idx].tipo = data.tipo;
        if (data.color) list[idx].color = data.color;
        this._saveMaterials(list);
        return list[idx];
      },
      async deleteMaterial(id) {
        if (this._loadRolls().some(r => r.material_id === id)) throw new Error('Este material está vinculado a rollos. Cambia su material antes de eliminarlo.');
        var list = this._loadMaterials().filter(function(m) { return m.id !== id; });
        this._saveMaterials(list);
        return true;
      },

      // ═══ CRUD ROLLOS ═══
      async getRolls(filters) {
        filters = filters || {};
        var list = this._loadRolls();
        if (filters.status && filters.status !== 'all') {
          list = list.filter(function(r) { return r.estado === filters.status; });
        }
        if (filters.search) {
          var s = filters.search.toLowerCase().trim();
          var materials = this._loadMaterials();
          list = list.filter(function(r) {
            var mat = materials.find(function(m) { return m.id === r.material_id; });
            var matName = mat ? mat.nombre.toLowerCase() : '';
            return r.lote.toLowerCase().includes(s) || matName.includes(s) || (r.ubicacion || '').toLowerCase().includes(s);
          });
        }
        return list;
      },
      async getRollById(id) {
        return this._loadRolls().find(function(r) { return r.id === id; }) || null;
      },
      async createRoll(data) {
        data = this.validateRoll(data);
        var list = this._loadRolls();
        var longTotal = parseFloat(data.longRollo) || 80;
        var longDisp = parseFloat(data.longDisponible);
        if (isNaN(longDisp)) longDisp = longTotal;
        var item = {
          id: 'roll-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
          material_id: data.material_id || '',
          lote: data.lote || ('LOT-' + new Date().getFullYear() + '-' + String(Math.floor(100 + Math.random() * 900))),
          anchoRollo: parseFloat(data.anchoRollo) || 150,
          longRollo: longTotal,
          longDisponible: longDisp,
          costoTotal: parseFloat(data.costoTotal) || 0,
          estado: data.estado || 'disponible',
          fechaIngreso: new Date().toISOString(),
          ubicacion: data.ubicacion || ''
        };
        list.unshift(item);
        this._saveRolls(list);
        return item;
      },
      async updateRoll(id, data) {
        var list = this._loadRolls();
        var idx = list.findIndex(function(r) { return r.id === id; });
        if (idx === -1) throw new Error('Rollo no encontrado');
        var r = list[idx];
        data = this.validateRoll(Object.assign({}, r, data));
        if (data.material_id) r.material_id = data.material_id;
        if (data.lote) r.lote = data.lote;
        if (data.anchoRollo !== undefined) r.anchoRollo = parseFloat(data.anchoRollo);
        if (data.longRollo !== undefined) r.longRollo = parseFloat(data.longRollo);
        if (data.longDisponible !== undefined) r.longDisponible = parseFloat(data.longDisponible);
        if (data.costoTotal !== undefined) r.costoTotal = parseFloat(data.costoTotal);
        if (data.estado) r.estado = data.estado;
        if (data.ubicacion !== undefined) r.ubicacion = data.ubicacion;
        list[idx] = r;
        this._saveRolls(list);
        return r;
      },
      async deleteRoll(id) {
        var list = this._loadRolls().filter(function(r) { return r.id !== id; });
        this._saveRolls(list);
        return true;
      }
    };
  root.DoliOpRollosDB = DoliOpRollosDB;

  // Purga inmediata y exhaustiva de rollos y materiales demo en localStorage para distribución limpia
  try {
    var _rawRoll = localStorage.getItem('doliop_rolls_inventory');
    if (_rawRoll) {
      var _parsedRoll = JSON.parse(_rawRoll);
      if (Array.isArray(_parsedRoll)) {
        var _cleanRoll = _parsedRoll.filter(function(r) { return !DoliOpRollosDB._isDemoItem(r); });
        if (_cleanRoll.length !== _parsedRoll.length) {
          if (_cleanRoll.length === 0) localStorage.removeItem('doliop_rolls_inventory');
          else localStorage.setItem('doliop_rolls_inventory', JSON.stringify(_cleanRoll));
        }
      }
    }
    var _rawMat = localStorage.getItem('doliop_materials_catalog');
    if (_rawMat) {
      var _parsedMat = JSON.parse(_rawMat);
      if (Array.isArray(_parsedMat)) {
        var _cleanMat = _parsedMat.filter(function(m) { return !DoliOpRollosDB._isDemoItem(m); });
        if (_cleanMat.length !== _parsedMat.length) {
          if (_cleanMat.length === 0) localStorage.removeItem('doliop_materials_catalog');
          else localStorage.setItem('doliop_materials_catalog', JSON.stringify(_cleanMat));
        }
      }
    }
  } catch(e) {}
})(typeof window !== 'undefined' ? window : globalThis);
