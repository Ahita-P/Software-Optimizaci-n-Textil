/**
 * src/services/db.js
 * Servicio Centralizado de Base de Datos SQLite para DoliOp Studio.
 * 
 * Utiliza @tauri-apps/plugin-sql cuando corre en la aplicación Desktop (Tauri).
 * Incluye fallback seguro de memoria/localStorage si se ejecuta en un navegador web convencional.
 * Implementa trazabilidad completa mediante Eliminación y Edición Lógica (Soft Delete).
 */

let _dbInstance = null;
let _dbOpening = null;
const DB_PATH = 'sqlite:doliop.db';

// Detección segura del entorno de ejecución
function isTauri() {
  return typeof window !== 'undefined' && 
         (Boolean(window.__TAURI__) || Boolean(window.__TAURI_INTERNALS__));
}

export async function getDb() {
  if (_dbInstance) return _dbInstance;
  if (_dbOpening) return _dbOpening;

  if (isTauri()) {
    _dbOpening = (async () => { try {
      const Database = (await import('@tauri-apps/plugin-sql')).default;
      _dbInstance = await Database.load(DB_PATH);
      console.log('✅ SQLite conectado vía Tauri:', DB_PATH);
      return _dbInstance;
    } catch (err) {
      throw new Error('No se pudo conectar SQLite: ' + (err.message || err));
    } finally { _dbOpening = null; } })();
    return _dbOpening;
  }

  // Fallback transparente si se navega directamente vía HTTP en navegador
  _dbInstance = createBrowserFallback();
  return _dbInstance;
}

// ============================================================
// 1. SERVICIO DE MATERIALES (TELAS)
// ============================================================
export const MaterialService = {
  async getAll() {
    const db = await getDb();
    return await db.select('SELECT * FROM v_materiales_activos ORDER BY nombre ASC;');
  },

  async getById(id) {
    const db = await getDb();
    const rows = await db.select('SELECT * FROM v_materiales_activos WHERE idMaterial = $1;', [id]);
    return rows[0] || null;
  },

  async create({ nombre, tipo = 'Jersey', color = '#38bdf8', gramaje = 180, costo_m2 = 15.0 }) {
    const db = await getDb();
    const res = await db.execute(
      `INSERT INTO Material (nombre, tipo, color, gramaje, costo_m2, activo) 
       VALUES ($1, $2, $3, $4, $5, 1);`,
      [nombre.trim(), tipo, color, Number(gramaje), Number(costo_m2)]
    );
    return res.lastInsertId;
  },

  async update(id, { nombre, tipo, color, gramaje, costo_m2 }) {
    const db = await getDb();
    await db.execute(
      `UPDATE Material 
       SET nombre = $1, tipo = $2, color = $3, gramaje = $4, costo_m2 = $5 
       WHERE idMaterial = $6 AND activo = 1;`,
      [nombre.trim(), tipo, color, Number(gramaje), Number(costo_m2), id]
    );
    return true;
  },

  // Eliminación Lógica (Trazabilidad)
  async delete(id) {
    const db = await getDb();
    await db.execute(
      `UPDATE Material 
       SET activo = 0, eliminado_en = CURRENT_TIMESTAMP 
       WHERE idMaterial = $1;`,
      [id]
    );
    return true;
  }
};

// ============================================================
// 2. SERVICIO DE ROLLOS (INVENTARIO)
// ============================================================
export const RolloService = {
  async getAll() {
    const db = await getDb();
    return await db.select('SELECT * FROM v_rollos_activos ORDER BY idRollo DESC;');
  },

  async getById(id) {
    const db = await getDb();
    const rows = await db.select('SELECT * FROM v_rollos_activos WHERE idRollo = $1;', [id]);
    return rows[0] || null;
  },

  async create({ idMaterial, lote, longRollo, anchoRollo, costoTotal, estado = 'disponible' }) {
    const db = await getDb();
    const long = Number(longRollo);
    const res = await db.execute(
      `INSERT INTO Rollo (idMaterial, lote, longRollo, anchoRollo, restante, costoTotal, estado, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 1);`,
      [idMaterial, lote || null, long, Number(anchoRollo), long, Number(costoTotal || 0), estado]
    );
    return res.lastInsertId;
  },

  async update(id, { lote, longRollo, anchoRollo, restante, costoTotal, estado }) {
    const db = await getDb();
    await db.execute(
      `UPDATE Rollo 
       SET lote = $1, longRollo = $2, anchoRollo = $3, restante = $4, costoTotal = $5, estado = $6
       WHERE idRollo = $7 AND activo = 1;`,
      [lote || null, Number(longRollo), Number(anchoRollo), Number(restante), Number(costoTotal), estado, id]
    );
    return true;
  },

  // Descuenta metraje usado tras una tirada de corte
  async descontarMetraje(idRollo, metrosUsados) {
    const db = await getDb();
    const rows = await db.select('SELECT restante FROM Rollo WHERE idRollo = $1 AND activo = 1;', [idRollo]);
    if (!rows.length) return false;
    const nuevoRestante = Math.max(0, rows[0].restante - Number(metrosUsados));
    const nuevoEstado = nuevoRestante === 0 ? 'agotado' : 'en_uso';
    await db.execute(
      `UPDATE Rollo 
       SET restante = $1, estado = $2 
       WHERE idRollo = $3;`,
      [nuevoRestante, nuevoEstado, idRollo]
    );
    return nuevoRestante;
  },

  // Eliminación Lógica
  async delete(id) {
    const db = await getDb();
    await db.execute(
      `UPDATE Rollo 
       SET activo = 0, eliminado_en = CURRENT_TIMESTAMP 
       WHERE idRollo = $1;`,
      [id]
    );
    return true;
  }
};

// ============================================================
// 3. SERVICIO DE PRODUCTOS Y MOLDES
// ============================================================
export const ProductoService = {
  async getAll() {
    const db = await getDb();
    const rows = await db.select(`
      SELECT p.idProducto, p.nomProd, p.sku, p.categoria, p.descripcion, p.prioridad_defecto,
             GROUP_CONCAT(DISTINCT t.numTalla) AS tallas_csv,
             COUNT(DISTINCT m.idMolde) AS total_moldes
      FROM Producto p
      LEFT JOIN ProductoTalla pt ON p.idProducto = pt.idProducto AND pt.activo = 1
      LEFT JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
      LEFT JOIN Molde m ON pt.idProdTalla = m.idProductoTalla AND m.activo = 1
      WHERE p.activo = 1
      GROUP BY p.idProducto
      ORDER BY p.idProducto DESC;
    `);

    const prods = [];
    for (const r of rows) {
      const moldes = await this.getMoldesPorProducto(r.idProducto);
      const sizes = r.tallas_csv ? r.tallas_csv.split(',') : ['T-M'];
      const moldesPorTalla = {};
      sizes.forEach(s => { moldesPorTalla[s] = []; });
      moldes.forEach(m => {
        const t = m.numTalla || 'T-M';
        if (!moldesPorTalla[t]) moldesPorTalla[t] = [];
        moldesPorTalla[t].push(m);
      });

      prods.push({
        id: String(r.idProducto),
        name: r.nomProd,
        sku: r.sku || `PRD-${r.idProducto}`,
        category: r.categoria || 'General',
        description: r.descripcion || '',
        priority: r.prioridad_defecto || 1,
        sizes: sizes,
        moldCount: r.total_moldes || moldes.length,
        moldesPorTalla: moldesPorTalla,
        folderRef: `Moldes/${r.nomProd.toUpperCase().replace(/\s+/g, '_')}`
      });
    }

    return prods;
  },

  async create({ nomProd, sku, categoria = 'General', descripcion = '', prioridad = 1, tallas = ['T-M'] }) {
    const db = await getDb();
    const res = await db.execute(
      `INSERT INTO Producto (nomProd, sku, categoria, descripcion, prioridad_defecto, activo)
       VALUES ($1, $2, $3, $4, $5, 1);`,
      [nomProd.trim(), sku || null, categoria, descripcion, Number(prioridad)]
    );
    const idProducto = res.lastInsertId;

    // Vincular tallas
    for (const tallaStr of tallas) {
      const tRows = await db.select('SELECT idTalla FROM Talla WHERE numTalla = $1;', [tallaStr.trim()]);
      let idTalla = tRows[0]?.idTalla;
      if (!idTalla) {
        const insT = await db.execute('INSERT INTO Talla (numTalla) VALUES ($1);', [tallaStr.trim()]);
        idTalla = insT.lastInsertId;
      }
      await db.execute(
        `INSERT INTO ProductoTalla (idProducto, idTalla, activo) VALUES ($1, $2, 1);`,
        [idProducto, idTalla]
      );
    }
    return idProducto;
  },

  async getMoldesPorProducto(idProducto, numTalla = null) {
    const db = await getDb();
    let query = `
      SELECT m.*, t.numTalla 
      FROM Molde m
      JOIN ProductoTalla pt ON m.idProductoTalla = pt.idProdTalla AND pt.activo = 1
      JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
      WHERE pt.idProducto = $1 AND m.activo = 1
    `;
    const params = [idProducto];
    if (numTalla) {
      query += ` AND t.numTalla = $2;`;
      params.push(numTalla);
    } else {
      query += ` ORDER BY m.idMolde ASC;`;
    }

    const rows = await db.select(query, params);
    return rows.map(m => {
      const rot = typeof m.Rotaciones === 'number'
        ? (m.Rotaciones === 4 ? [0, 90, 180, 270] : [0, 180])
        : [0, 180];
      const w = m.Ancho || 40.0;
      const h = m.Alto || 50.0;
      return {
        id: String(m.idMolde),
        idMolde: m.idMolde,
        name: m.Nom_Mol,
        nombre: m.Nom_Mol,
        numTalla: m.numTalla,
        qty: m.Cantidad || 1,
        qty_per_unit: m.Cantidad || 1,
        width_cm: w,
        height_cm: h,
        ancho_cm: w,
        alto_cm: h,
        ancho_mm: Math.round(w * 10 * 100) / 100,
        alto_mm: Math.round(h * 10 * 100) / 100,
        color: m.Color || '#38bdf8',
        rotaciones: rot,
        rotaciones_permitidas: rot,
        fabric_id: m.fabric_id || 'principal',
        file: m.rutaSvg || '',
        rutaSvg: m.rutaSvg || '',
        svgPath: m.svgPath || '',
        svgShape: `<svg viewBox="0 0 ${Math.round(w * 10)} ${Math.round(h * 10)}" fill="none"><path d="${m.svgPath}" fill="rgba(56,189,248,0.12)" stroke="${m.Color || '#38bdf8'}" stroke-width="2"/></svg>`
      };
    });
  },

  async addMolde(idProducto, numTalla, moldeData) {
    const db = await getDb();

    // 1. Obtener o crear Talla
    const tRows = await db.select('SELECT idTalla FROM Talla WHERE numTalla = $1;', [numTalla.trim()]);
    let idTalla = tRows[0]?.idTalla;
    if (!idTalla) {
      const insT = await db.execute('INSERT INTO Talla (numTalla) VALUES ($1);', [numTalla.trim()]);
      idTalla = insT.lastInsertId;
    }

    // 2. Obtener o crear ProductoTalla
    let ptRows = await db.select(
      'SELECT idProdTalla FROM ProductoTalla WHERE idProducto = $1 AND idTalla = $2 AND activo = 1;',
      [idProducto, idTalla]
    );
    let idProdTalla = ptRows[0]?.idProdTalla;
    if (!idProdTalla) {
      const insPt = await db.execute(
        'INSERT INTO ProductoTalla (idProducto, idTalla, activo) VALUES ($1, $2, 1);',
        [idProducto, idTalla]
      );
      idProdTalla = insPt.lastInsertId;
    }

    // 3. Insertar en Molde
    const rotCount = Array.isArray(moldeData.rotaciones) ? moldeData.rotaciones.length : (Number(moldeData.rotaciones) || 2);
    const res = await db.execute(
      `INSERT INTO Molde (idProductoTalla, Nom_Mol, Cantidad, Ancho, Alto, Rotaciones, Color, fabric_id, rutaSvg, svgPath, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1);`,
      [
        idProdTalla,
        moldeData.name || moldeData.nombre || 'Pieza',
        Number(moldeData.qty || moldeData.qty_per_unit || 1),
        Number(moldeData.width_cm || moldeData.ancho_cm || 40.0),
        Number(moldeData.height_cm || moldeData.alto_cm || 50.0),
        rotCount,
        moldeData.color || '#38bdf8',
        moldeData.fabric_id || 'principal',
        moldeData.rutaSvg || moldeData.file || '',
        moldeData.svgPath || ''
      ]
    );

    return res.lastInsertId;
  },

  async updateMolde(idMolde, moldeData) {
    const db = await getDb();
    const rotCount = Array.isArray(moldeData.rotaciones) ? moldeData.rotaciones.length : (Number(moldeData.rotaciones) || 2);

    await db.execute(
      `UPDATE Molde
       SET Nom_Mol = COALESCE($1, Nom_Mol),
           Cantidad = COALESCE($2, Cantidad),
           Ancho = COALESCE($3, Ancho),
           Alto = COALESCE($4, Alto),
           Rotaciones = COALESCE($5, Rotaciones),
           Color = COALESCE($6, Color),
           fabric_id = COALESCE($7, fabric_id),
           rutaSvg = COALESCE($8, rutaSvg),
           svgPath = COALESCE($9, svgPath)
       WHERE idMolde = $10 AND activo = 1;`,
      [
        moldeData.name || moldeData.nombre || null,
        moldeData.qty !== undefined ? Number(moldeData.qty) : null,
        moldeData.width_cm !== undefined ? Number(moldeData.width_cm) : null,
        moldeData.height_cm !== undefined ? Number(moldeData.height_cm) : null,
        rotCount,
        moldeData.color || null,
        moldeData.fabric_id || null,
        moldeData.rutaSvg || moldeData.file || null,
        moldeData.svgPath || null,
        idMolde
      ]
    );
    return true;
  },

  async deleteMolde(idMolde) {
    const db = await getDb();
    await db.execute(
      `UPDATE Molde 
       SET activo = 0, eliminado_en = CURRENT_TIMESTAMP 
       WHERE idMolde = $1;`,
      [idMolde]
    );
    return true;
  },

  async delete(id) {
    const db = await getDb();
    await db.execute(
      `UPDATE Producto 
       SET activo = 0, eliminado_en = CURRENT_TIMESTAMP 
       WHERE idProducto = $1;`,
      [id]
    );
    return true;
  }
};

// ============================================================
// 4. SERVICIO DE HISTORIAL Y RESULTADOS DE NESTING
// ============================================================
export const NestingResultService = {
  async getPlanesGuardados() {
    if (!isTauri()) throw new Error('Los planes de SQLite se consultan desde Tauri.');
    const db = await getDb();
    return db.select("SELECT e.idEjecucion, e.fecha_hora, json_extract(e.plan_json,'$.snapshot.product') AS producto, json_extract(e.plan_json,'$.produced') AS prendas FROM Ejecucion e WHERE e.activo=1 AND e.plan_json IS NOT NULL ORDER BY e.idEjecucion DESC LIMIT 50");
  },
  async getHistorial() {
    const db = await getDb();
    return await db.select('SELECT * FROM v_historial_ejecuciones ORDER BY idEjecucion DESC LIMIT 50;');
  },

  async getMejorAcomodo() {
    const db = await getDb();
    const rows = await db.select(`
      SELECT e.idEjecucion, e.fecha_hora, e.motor, l.plano_svg_resultado, l.ancho_cm, l.alto_cm,
             r.porcentaje_util, r.prendas_producidas, r.fabric_id
      FROM Ejecucion e
      JOIN Lienzo l ON e.idEjecucion = l.idEjecucion AND l.activo = 1
      JOIN Registro r ON l.idLienzo = r.idLienzo AND r.activo = 1
      WHERE e.activo = 1 AND l.plano_svg_resultado IS NOT NULL
      ORDER BY r.porcentaje_util DESC
      LIMIT 1;
    `);
    return rows[0] || null;
  },

  async getRollosParaPlan() {
    if (!isTauri()) throw new Error('SQLite está disponible en la aplicación de escritorio.');
    const db = await getDb();
    return db.select(
      "SELECT r.*, m.nombre AS material_nombre, m.clave_local AS material_local, m.gramaje, m.costo_m2 FROM Rollo r JOIN Material m ON r.idMaterial=m.idMaterial WHERE r.activo=1 AND m.activo=1 AND r.estado!='agotado' ORDER BY r.idRollo DESC"
    );
  },

  async guardarEjecucionCompleta(plan) {
    if (!isTauri()) throw new Error('Abre DoliOp en Tauri para guardar en SQLite.');
    await getDb();
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('guardar_plan_corte', { plan });
  },

  async getPlan(id) {
    const db = await getDb();
    const rows = await db.select('SELECT plan_json FROM Ejecucion WHERE idEjecucion=$1 AND activo=1', [id]);
    return rows[0]?.plan_json ? JSON.parse(rows[0].plan_json) : null;
  }

};

// ============================================================
// FALLBACK EN MEMORIA / LOCALSTORAGE (PARA PRUEBAS EN NAVEGADOR)
// ============================================================
function createBrowserFallback() {
  console.info('ℹ️ Modo Navegador Web: utilizando almacenamiento local emulado.');
  return {
    async select(query, params = []) {
      const q = query.toLowerCase();
      if (q.includes('v_materiales_activos')) {
        return JSON.parse(localStorage.getItem('doliop_materials_catalog') || '[]');
      }
      if (q.includes('v_rollos_activos')) {
        return JSON.parse(localStorage.getItem('doliop_rolls_inventory') || '[]');
      }
      if (q.includes('v_productos_activos') || q.includes('from producto')) {
        return JSON.parse(localStorage.getItem('doliop_products_catalog') || '[]');
      }
      if (q.includes('v_historial_ejecuciones')) {
        return JSON.parse(localStorage.getItem('doliop_nesting_runs') || '[]');
      }
      return [];
    },
    async execute(query, params = []) {
      return { lastInsertId: Date.now(), rowsAffected: 1 };
    }
  };
}

// ============================================================
// EXPOSICIÓN GLOBAL
// ============================================================
if (typeof window !== 'undefined') {
  window.DoliOpDBService = {
    MaterialService,
    RolloService,
    ProductoService,
    NestingResultService,
    getDb
  };
}
