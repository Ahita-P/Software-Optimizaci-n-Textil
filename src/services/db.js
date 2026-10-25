/**
 * src/services/db.js
 * Servicio Centralizado de Base de Datos SQLite para DoliOp Studio.
 * 
 * Utiliza @tauri-apps/plugin-sql cuando corre en la aplicación Desktop (Tauri).
 * SQLite es la única fuente de datos persistentes.
 * Implementa trazabilidad completa mediante Eliminación y Edición Lógica (Soft Delete).
 */

import {appearance} from './textile-appearance.mjs';
let _dbInstance = null;
let _dbOpening = null;
const DB_PATH = 'sqlite:doliop.db';
const positive = (v,label) => { if(v == null || v === '' || !Number.isFinite(Number(v)) || Number(v)<=0) throw new Error(label+' debe ser mayor que cero.'); return Number(v); };
const nonnegative = (v,label) => { if(v == null || v === '' || !Number.isFinite(Number(v)) || Number(v)<0) throw new Error(label+' debe ser igual o mayor que cero.'); return Number(v); };
const rotationsOf = value => {
  if(!Array.isArray(value) || !value.length || value.some(n=>!Number.isFinite(n))) throw new Error('Define los giros permitidos del molde.');
  return [...new Set(value.map(n=>((n%360)+360)%360))];
};
const moldFromRow = m => {
  const rot=m.rotaciones_json ? JSON.parse(m.rotaciones_json) : Array.from({length:Math.max(1,Number(m.Rotaciones)||1)},(_,i)=>i*360/Math.max(1,Number(m.Rotaciones)||1));
  const w=m.Ancho,h=m.Alto,viewBox=m.svg_viewbox||'0 0 '+(w*10)+' '+(h*10);
  return {id:String(m.idMolde),idMolde:m.idMolde,name:m.Nom_Mol,nombre:m.Nom_Mol,numTalla:m.numTalla,
    qty:m.Cantidad,qty_per_unit:m.Cantidad,width_cm:w,height_cm:h,ancho_cm:w,alto_cm:h,ancho_mm:w*10,alto_mm:h*10,
    color:m.Color,rotaciones:rot,rotaciones_permitidas:rot,fabric_id:m.fabric_id,
    permitir_espejo:Boolean(m.permitir_espejo),previewFlipY:Boolean(m.preview_invertido),geometryVersion:m.geometria_version||0,file:m.rutaSvg||'',rutaSvg:m.rutaSvg||'',
    svgPath:m.svgPath||'',svgViewBox:viewBox,svgContenidoOriginal:m.svg_contenido,
    svgShape:m.svg_contenido||'<svg viewBox="'+viewBox+'"><path d="'+(m.svgPath||'')+'"/></svg>'};
};
export const SettingsService = {
  async get(key) { const db=await getDb(); const rows=await db.select('SELECT valor_json FROM Configuracion WHERE clave=$1',[key]); return rows.length ? JSON.parse(rows[0].valor_json) : null; },
  async set(key,value) { const db=await getDb(); await db.execute('INSERT INTO Configuracion(clave,valor_json) VALUES($1,$2) ON CONFLICT(clave) DO UPDATE SET valor_json=excluded.valor_json,actualizado_en=CURRENT_TIMESTAMP',[key,JSON.stringify(value)]); }
};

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
      const invoke = window.__TAURI__?.core?.invoke || window.__TAURI_INTERNALS__?.invoke;
      const centralPath = await invoke('verificar_almacenamiento_central');
      const Database = (await import('@tauri-apps/plugin-sql')).default;
      const connection = await Database.load(DB_PATH);
      try {
        const physicalPath = (await connection.select('PRAGMA database_list')).find(row => row.name === 'main')?.file;
        const normalize = value => String(value || '').replace(/^\\\\\?\\/, '').replaceAll('\\', '/').replace(/\/+$/, '');
        const windowsPath = /^[a-z]:\//i.test(normalize(centralPath));
        const expected = windowsPath ? normalize(centralPath).toLowerCase() : normalize(centralPath);
        const actual = windowsPath ? normalize(physicalPath).toLowerCase() : normalize(physicalPath);
        if (!physicalPath || expected !== actual) throw new Error('SQLite abrió una ubicación diferente de la base central. Abre DoliOp desde su acceso directo.');
        _dbInstance = connection;
        console.log('SQLite central conectado:', physicalPath);
      } catch (error) { await connection.close().catch(() => {}); throw error; }
      return _dbInstance;
    } catch (err) {
      throw new Error('No se pudo conectar SQLite: ' + (err.message || err));
    } finally { _dbOpening = null; } })();
    return _dbOpening;
  }

  throw new Error('Abre DoliOp Studio en Tauri para acceder a SQLite. El navegador no almacena datos del programa.');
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

  async create({ nombre, tipo = '', color, gramaje, costo_m2, ...extra }) {
    const look=appearance(extra);
    const db = await getDb();
    const res = await db.execute(
      `INSERT INTO Material (nombre,tipo,color,gramaje,costo_m2,color_textil,acabado,estampado,activo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1);`,
      [nombre.trim(),tipo,color,positive(gramaje,'El gramaje'),nonnegative(costo_m2,'El costo'),look.color_textil,look.acabado,look.estampado]
    );
    return res.lastInsertId;
  },

  async update(id, { nombre, tipo, color, gramaje, costo_m2, ...extra }) {
    const look=appearance({...await this.getById(id),...extra});
    const db = await getDb();
    await db.execute(
      `UPDATE Material 
       SET nombre=$1,tipo=$2,color=$3,gramaje=$4,costo_m2=$5,color_textil=$6,acabado=$7,estampado=$8
       WHERE idMaterial=$9 AND activo=1;`,
      [nombre.trim(),tipo,color,positive(gramaje,'El gramaje'),nonnegative(costo_m2,'El costo'),look.color_textil,look.acabado,look.estampado,id]
    );
    return true;
  },

  // Eliminación Lógica (Trazabilidad)
  async delete(id) {
    const db = await getDb();
    const linked = await db.select('SELECT idRollo FROM Rollo WHERE idMaterial=$1 AND activo=1 LIMIT 1', [id]);
    if (linked.length) throw new Error('Este material tiene rollos vinculados. Reasigna o elimina esos rollos primero.');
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

  async create({ idMaterial, lote, longRollo, anchoRollo, restante=longRollo, costoTotal, estado='disponible', ubicacion='', ...extra }) {
    const look=appearance(extra,true);
    const db=await getDb(); const total=positive(longRollo,'La longitud'), width=positive(anchoRollo,'El ancho'), left=nonnegative(restante,'El metraje disponible');
    if(left>total) throw new Error('El metraje disponible supera la longitud total.');
    if(!(await MaterialService.getById(idMaterial))) throw new Error('El material no está registrado.');
    const res=await db.execute('INSERT INTO Rollo(idMaterial,lote,longRollo,anchoRollo,restante,costoTotal,estado,ubicacion,color_textil,acabado,estampado) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[Number(idMaterial),lote||null,total,width,left,nonnegative(costoTotal,'El costo'),left===0?'agotado':estado,ubicacion,look.color_textil,look.acabado,look.estampado]);
    return res.lastInsertId;
  },
  async update(id, data) {
    const current=await this.getById(id); if(!current) throw new Error('Rollo no encontrado.');
    const v={...current,...data}, total=positive(v.longRollo,'La longitud'), left=nonnegative(v.restante,'El metraje disponible'),look=appearance(v,true);
    if(left>total) throw new Error('El metraje disponible supera la longitud total.');
    if(!(await MaterialService.getById(v.idMaterial))) throw new Error('El material no está registrado.');
    const db=await getDb();
    await db.execute('UPDATE Rollo SET idMaterial=$1,lote=$2,longRollo=$3,anchoRollo=$4,restante=$5,costoTotal=$6,estado=$7,ubicacion=$8,color_textil=$9,acabado=$10,estampado=$11 WHERE idRollo=$12 AND activo=1',[Number(v.idMaterial),v.lote||null,total,positive(v.anchoRollo,'El ancho'),left,nonnegative(v.costoTotal,'El costo'),left===0?'agotado':v.estado,v.ubicacion||'',look.color_textil,look.acabado,look.estampado,id]);
    return true;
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
    const [rows, allMolds] = await Promise.all([db.select(`
      SELECT p.idProducto, p.nomProd, p.sku, p.categoria, p.descripcion, p.tela_descripcion, p.prioridad_defecto,
             a.modo AS imagen_modo,a.idMolde AS imagen_molde,a.imagen_data,
             GROUP_CONCAT(DISTINCT t.numTalla) AS tallas_csv,
             COUNT(DISTINCT m.idMolde) AS total_moldes
      FROM Producto p
      LEFT JOIN ProductoImagen a ON a.idProducto=p.idProducto
      LEFT JOIN ProductoTalla pt ON p.idProducto = pt.idProducto AND pt.activo = 1
      LEFT JOIN Talla t ON pt.idTalla = t.idTalla AND t.activo = 1
      LEFT JOIN Molde m ON pt.idProdTalla = m.idProductoTalla AND m.activo = 1
      WHERE p.activo = 1
      GROUP BY p.idProducto
      ORDER BY p.idProducto DESC;
    `), db.select(`SELECT m.*, pt.idProducto, t.numTalla FROM Molde m
      JOIN ProductoTalla pt ON m.idProductoTalla=pt.idProdTalla AND pt.activo=1
      JOIN Talla t ON pt.idTalla=t.idTalla AND t.activo=1
      JOIN Producto p ON pt.idProducto=p.idProducto AND p.activo=1
      WHERE m.activo=1 ORDER BY m.idMolde ASC`)]);
    const byProduct=new Map();
    for(const row of allMolds){
      if(!byProduct.has(row.idProducto))byProduct.set(row.idProducto,[]);
      byProduct.get(row.idProducto).push(moldFromRow(row));
    }
    const prods = [];
    for (const r of rows) {
      const moldes = byProduct.get(r.idProducto)||[];
      const sizes = r.tallas_csv ? r.tallas_csv.split(',') : [];
      const moldesPorTalla = {};
      sizes.forEach(s => { moldesPorTalla[s] = []; });
      moldes.forEach(m => {
        const t = m.numTalla;
        if (!moldesPorTalla[t]) moldesPorTalla[t] = [];
        moldesPorTalla[t].push(m);
      });

      prods.push({
        id: String(r.idProducto),
        name: r.nomProd,
        sku: r.sku || `PRD-${r.idProducto}`,
        category: r.categoria || 'General',
        description: r.descripcion || '',
        fabric:r.tela_descripcion || '',
        priority: r.prioridad_defecto || 1,
        artwork:{mode:r.imagen_modo||'auto',moldId:r.imagen_molde==null?null:String(r.imagen_molde),data:r.imagen_data||null},
        sizes: sizes,
        moldCount: r.total_moldes || moldes.length,
        moldesPorTalla: moldesPorTalla
      });
    }

    return prods;
  },
  async setArtwork(id,{mode='auto',moldId=null,data=null}){
    if(!['auto','molde','imagen'].includes(mode))throw Error('Elige una representación válida.');
    if(mode==='imagen'&&(!/^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(data||'')||data.length>2_000_000))throw Error('La imagen del producto no es válida.');
    const db=await getDb();
    if(mode==='molde'){
      const match=await db.select('SELECT m.idMolde FROM Molde m JOIN ProductoTalla pt ON pt.idProdTalla=m.idProductoTalla WHERE m.idMolde=$1 AND pt.idProducto=$2 AND m.activo=1 AND pt.activo=1',[Number(moldId),Number(id)]);
      if(!match.length)throw Error('El molde debe pertenecer a este producto.');
    }
    await db.execute('INSERT INTO ProductoImagen(idProducto,modo,idMolde,imagen_data) VALUES($1,$2,$3,$4) ON CONFLICT(idProducto) DO UPDATE SET modo=excluded.modo,idMolde=excluded.idMolde,imagen_data=excluded.imagen_data,actualizado_en=CURRENT_TIMESTAMP',
      [Number(id),mode,mode==='molde'?Number(moldId):null,mode==='imagen'?data:null]);
  },

  async create({ nomProd, sku, categoria = 'General', descripcion = '', prioridad = 1, tallas = [], fabric = '' }) {
    if(!String(nomProd||'').trim())throw new Error('Escribe el nombre de la prenda.');
    tallas=[...new Set(tallas.map(t=>String(t).trim()).filter(Boolean))];
    const db = await getDb();
    const res = await db.execute(
      `INSERT INTO Producto (nomProd, sku, categoria, descripcion, prioridad_defecto, tela_descripcion, activo)
       VALUES ($1, $2, $3, $4, $5, $6, 1);`,
      [nomProd.trim(), sku || null, categoria, descripcion, Number(prioridad), fabric]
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

  async update(id, { nomProd, sku, categoria, descripcion, prioridad, tallas, fabric } = {}) {
    const db = await getDb();
    await db.execute(
      `UPDATE Producto SET
         nomProd = COALESCE($1, nomProd), sku = COALESCE($2, sku),
         categoria = COALESCE($3, categoria), descripcion = COALESCE($4, descripcion),
         prioridad_defecto = COALESCE($5, prioridad_defecto), tela_descripcion = COALESCE($6,tela_descripcion)
       WHERE idProducto = $7 AND activo = 1;`,
      [nomProd?.trim() || null, sku || null, categoria || null, descripcion ?? null, prioridad == null ? null : Number(prioridad), fabric ?? null, Number(id)]
    );
    if (Array.isArray(tallas)) {
      for (const raw of tallas) {
        const talla = String(raw || '').trim();
        if (!talla) continue;
        let rows = await db.select('SELECT idTalla FROM Talla WHERE numTalla = $1 AND activo = 1;', [talla]);
        let idTalla = rows[0]?.idTalla;
        if (!idTalla) idTalla = (await db.execute('INSERT INTO Talla (numTalla, activo) VALUES ($1, 1);', [talla])).lastInsertId;
        rows = await db.select('SELECT idProdTalla FROM ProductoTalla WHERE idProducto = $1 AND idTalla = $2 AND activo = 1;', [Number(id), idTalla]);
        if (!rows.length) await db.execute('INSERT INTO ProductoTalla (idProducto, idTalla, activo) VALUES ($1, $2, 1);', [Number(id), idTalla]);
      }
    }
    return true;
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
    return rows.map(moldFromRow);
  },

  async addMolde(idProducto, numTalla, moldeData) {
    const w=positive(moldeData.width_cm ?? moldeData.ancho_cm,'El ancho'), h=positive(moldeData.height_cm ?? moldeData.alto_cm,'El alto');
    const qty=positive(moldeData.qty ?? moldeData.qty_per_unit ?? 1,'Las piezas por prenda');
    if(!Number.isInteger(qty)) throw new Error('Las piezas por prenda deben ser enteras.');
    const rot=rotationsOf(moldeData.rotaciones ?? moldeData.rotaciones_permitidas ?? [0,180]);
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

    const res=await db.execute(
      'INSERT INTO Molde(idProductoTalla,Nom_Mol,Cantidad,Ancho,Alto,Rotaciones,Color,fabric_id,rutaSvg,svgPath,svg_viewbox,svg_contenido,rotaciones_json,permitir_espejo,preview_invertido,geometria_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)',
      [idProdTalla,moldeData.name||moldeData.nombre||'Pieza',qty,w,h,rot.length,moldeData.color||'#808080',moldeData.fabric_id||'principal',moldeData.rutaSvg||moldeData.file||'',moldeData.svgPath||'',moldeData.svgViewBox||null,moldeData.svgContenidoOriginal||moldeData.svgShape||null,JSON.stringify(rot),moldeData.permitir_espejo?1:0,moldeData.previewFlipY===true?1:0,moldeData.geometryVersion||0]);
    return res.lastInsertId;
  },
  async updateMolde(idMolde, data) {
    const db=await getDb(); const rows=await db.select('SELECT * FROM Molde WHERE idMolde=$1 AND activo=1',[idMolde]);
    if(!rows.length) throw new Error('Molde no encontrado.');
    const old=rows[0]; const rv=data.rotaciones ?? data.rotaciones_permitidas;
    const rot=rv===undefined ? null : rotationsOf(rv);
    const w=positive(data.width_cm ?? data.ancho_cm ?? old.Ancho,'El ancho'),h=positive(data.height_cm ?? data.alto_cm ?? old.Alto),qty=positive(data.qty ?? data.qty_per_unit ?? old.Cantidad,'Las piezas por prenda');
    if(!Number.isInteger(qty)) throw new Error('Las piezas por prenda deben ser enteras.');
    await db.execute('UPDATE Molde SET Nom_Mol=$1,Cantidad=$2,Ancho=$3,Alto=$4,Rotaciones=COALESCE($5,Rotaciones),Color=$6,fabric_id=$7,rutaSvg=$8,svgPath=$9,svg_viewbox=$10,svg_contenido=$11,rotaciones_json=COALESCE($12,rotaciones_json),permitir_espejo=$13,preview_invertido=$14,geometria_version=$15 WHERE idMolde=$16 AND activo=1',
      [data.name??data.nombre??old.Nom_Mol,qty,w,h,rot?.length??null,data.color??old.Color,data.fabric_id??old.fabric_id,data.rutaSvg??data.file??old.rutaSvg,data.svgPath??old.svgPath,data.svgViewBox??old.svg_viewbox,data.svgContenidoOriginal??data.svgShape??old.svg_contenido,rot?JSON.stringify(rot):null,data.permitir_espejo===undefined?old.permitir_espejo:Number(Boolean(data.permitir_espejo)),data.previewFlipY===undefined?old.preview_invertido:Number(Boolean(data.previewFlipY)),data.geometryVersion??old.geometria_version,idMolde]);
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
      "SELECT r.*, m.nombre AS material_nombre, m.clave_local AS material_local, m.gramaje, m.costo_m2 FROM Rollo r JOIN Material m ON r.idMaterial=m.idMaterial WHERE r.activo=1 AND m.activo=1 AND r.estado!='agotado' AND r.restante>0 ORDER BY r.idRollo DESC"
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
    const rows = await db.select('SELECT plan_json,registro_json FROM Ejecucion WHERE idEjecucion=$1 AND activo=1', [id]);
    return rows[0]?.plan_json ? {...JSON.parse(rows[0].registro_json||'{}'),...JSON.parse(rows[0].plan_json)} : null;
  }

};

// ============================================================
// EXPOSICIÓN GLOBAL
// ============================================================
if (typeof window !== 'undefined') {
  window.DoliOpDBService = {
    SettingsService,
    MaterialService,
    RolloService,
    ProductoService,
    NestingResultService,
    getDb
  };
}
