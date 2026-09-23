/**
 * src/services/db.js
 * Servicio Centralizado de Base de Datos SQLite para DoliOp Studio.
 * 
 * Utiliza @tauri-apps/plugin-sql cuando corre en la aplicación Desktop (Tauri).
 * Incluye fallback seguro de memoria/localStorage si se ejecuta en un navegador web convencional.
 * Implementa trazabilidad completa mediante Eliminación y Edición Lógica (Soft Delete).
 */

let _dbInstance = null;
const DB_PATH = 'sqlite:doliop.db';

// Detección segura del entorno de ejecución
function isTauri() {
  return typeof window !== 'undefined' && 
         (Boolean(window.__TAURI__) || Boolean(window.__TAURI_INTERNALS__));
}

export async function getDb() {
  if (_dbInstance) return _dbInstance;

  if (isTauri()) {
    try {
      const Database = (await import('@tauri-apps/plugin-sql')).default;
      _dbInstance = await Database.load(DB_PATH);
      console.log('✅ SQLite conectado vía Tauri:', DB_PATH);
      return _dbInstance;
    } catch (err) {
      console.warn('⚠️ No se pudo cargar el plugin nativo de SQLite, usando modo adaptado:', err);
    }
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

    return rows.map(r => ({
      id: String(r.idProducto),
      name: r.nomProd,
      sku: r.sku || `PRD-${r.idProducto}`,
      category: r.categoria || 'General',
      description: r.descripcion || '',
      priority: r.prioridad_defecto || 1,
      sizes: r.tallas_csv ? r.tallas_csv.split(',') : ['T-M'],
      moldCount: r.total_moldes || 0
    }));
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

  async getMoldesPorProducto(idProducto, numTalla = 'T-M') {
    const db = await getDb();
    return await db.select(
      `SELECT m.*, t.numTalla 
       FROM Molde m
       JOIN ProductoTalla pt ON m.idProductoTalla = pt.idProdTalla AND pt.activo = 1
       JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
       WHERE pt.idProducto = $1 AND t.numTalla = $2 AND m.activo = 1;`,
      [idProducto, numTalla]
    );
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
      JOIN Registro r ON e.idEjecucion = r.idEjecucion AND r.activo = 1
      WHERE e.activo = 1 AND l.plano_svg_resultado IS NOT NULL
      ORDER BY r.porcentaje_util DESC
      LIMIT 1;
    `);
    return rows[0] || null;
  },

  async guardarEjecucionCompleta({
    motor = 'deepnest',
    iteraciones = 3,
    separacion_mm = 2.0,
    r15_activo = 1,
    tiempo_calculo_ms = 0,
    lienzos = [],
    solicitudes = [],
    registros = []
  }) {
    const db = await getDb();
    
    // 1. Cabecera Ejecucion
    const insE = await db.execute(
      `INSERT INTO Ejecucion (motor, iteraciones, separacion_mm, r15_activo, tiempo_calculo_ms, estado, activo)
       VALUES ($1, $2, $3, $4, $5, 'COMPLETADO', 1);`,
      [motor, Number(iteraciones), Number(separacion_mm), Number(r15_activo ? 1 : 0), Number(tiempo_calculo_ms)]
    );
    const idEjecucion = insE.lastInsertId;

    // 2. Guardar Lienzos y descontar rollos si aplica
    for (const l of lienzos) {
      const insL = await db.execute(
        `INSERT INTO Lienzo (idEjecucion, idRollo, fabric_id, ancho_cm, alto_cm, unidades_por_lienzo, desperdicio_pct, plano_svg_resultado, activo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 1);`,
        [
          idEjecucion,
          l.idRollo || 1,
          l.fabric_id || 'principal',
          Number(l.ancho_cm || 150),
          Number(l.alto_cm || 250),
          Number(l.unidades || 1),
          Number(l.desperdicio_pct || 15),
          l.plano_svg_resultado || null
        ]
      );
      const idLienzo = insL.lastInsertId;

      if (l.idRollo && l.largo_usado_m) {
        await RolloService.descontarMetraje(l.idRollo, l.largo_usado_m);
      }

      // 3. Registro de balance
      for (const reg of registros) {
        await db.execute(
          `INSERT INTO Registro (idEjecucion, idLienzo, fabric_id, prendas_producidas, area_util_m2, porcentaje_util, porcentaje_merma, activo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 1);`,
          [
            idEjecucion,
            idLienzo,
            reg.fabric_id || 'principal',
            Number(reg.prendas_producidas || 1),
            Number(reg.area_util_m2 || 0),
            Number(reg.porcentaje_util || 0),
            Number(reg.porcentaje_merma || 0)
          ]
        );
      }
    }

    return idEjecucion;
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
