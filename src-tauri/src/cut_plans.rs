//! Persist a proposed cut plan in one connection/transaction. Saving never consumes stock.
use serde::{Deserialize, Serialize};
use sqlx::{Row, Sqlite, SqlitePool, Transaction};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Deserialize, Serialize)]
pub struct Plan {
    pub uid: String,
    pub engine: String,
    pub iterations: i64,
    pub spacing_mm: f64,
    pub rounded: bool,
    pub r15: bool,
    pub elapsed_ms: i64,
    pub requested: i64,
    pub produced: i64,
    pub bindings: Vec<Binding>,
    pub requests: Vec<Request>,
    pub templates: Vec<Template>,
    pub snapshot: serde_json::Value,
}
#[derive(Debug, Deserialize, Serialize)]
pub struct Binding {
    pub fabric: String,
    pub material: Material,
    pub roll: Roll,
}
#[derive(Debug, Deserialize, Serialize)]
pub struct Material {
    pub sql_id: Option<i64>,
    pub key: String,
    pub name: String,
    pub kind: String,
    pub color: String,
    pub density: f64,
    pub cost: f64,
}
#[derive(Debug, Deserialize, Serialize)]
pub struct Roll {
    pub sql_id: Option<i64>,
    pub key: String,
    pub lot: String,
    pub width_cm: f64,
    pub total_m: f64,
    pub remaining_m: f64,
}
#[derive(Debug, Deserialize, Serialize)]
pub struct Request {
    pub key: String,
    pub name: String,
    pub size: String,
    pub priority: i64,
    pub quantity: i64,
    pub molds: Vec<Mold>,
}
#[derive(Debug, Deserialize, Serialize)]
pub struct Mold {
    pub key: String,
    pub name: String,
    pub fabric: String,
    pub quantity: i64,
    pub width_cm: f64,
    pub height_cm: f64,
    pub path: String,
}
#[derive(Debug, Deserialize, Serialize)]
pub struct Template {
    pub fabric: String,
    pub kind: String,
    pub width_mm: f64,
    pub height_mm: f64,
    pub gross_width_cm: f64,
    pub gross_cut_cm: f64,
    pub cut_mm: f64,
    pub repetitions: i64,
    pub units: i64,
    pub rescue: i64,
    pub area_m2: f64,
    pub efficiency: f64,
    pub svg: String,
}
#[derive(Debug, Serialize)]
pub struct SavedPlan {
    pub id: i64,
    pub templates: usize,
}
fn require(ok: bool, message: &str) -> Result<(), String> {
    if ok {
        Ok(())
    } else {
        Err(message.into())
    }
}
fn positive(n: f64) -> bool {
    n.is_finite() && n > 0.0
}
fn sql_error(e: sqlx::Error) -> String {
    format!("No se pudo guardar el plan en SQLite: {e}")
}

impl Plan {
    fn validate(&self) -> Result<(), String> {
        require(
            !self.uid.trim().is_empty() && self.uid.len() <= 100,
            "El plan no tiene identificador.",
        )?;
        require(
            self.requested > 0 && self.produced >= self.requested && self.produced <= 1_000_000,
            "La producción no completa el pedido.",
        )?;
        require(
            self.rounded || self.produced == self.requested,
            "Un pedido sin redondeo debe producir la cantidad exacta.",
        )?;
        require(
            self.iterations > 0
                && self.iterations <= 100
                && self.spacing_mm.is_finite()
                && self.spacing_mm >= 0.0,
            "Las reglas del plan no son válidas.",
        )?;
        require(
            !self.templates.is_empty() && self.bindings.len() <= 2,
            "Faltan plantillas o telas del plan.",
        )?;
        require(
            self.requests.iter().filter(|r| r.priority == 1).count() == 1
                && self.requests.len() <= 2,
            "El plan necesita una prenda principal y, opcionalmente, una de rescate.",
        )?;
        let mut seen = HashSet::new();
        let mut local_rolls = HashMap::new();
        for b in &self.bindings {
            if b.roll.sql_id.is_none() {
                let serialized = serde_json::to_string(&b.roll).map_err(|e| e.to_string())?;
                if let Some(previous) = local_rolls.insert(&b.roll.key, serialized.clone()) {
                    require(
                        previous == serialized,
                        "El mismo rollo tiene datos distintos en las dos telas.",
                    )?;
                }
            }
            require(
                seen.insert(&b.fabric),
                "La misma tela está vinculada dos veces.",
            )?;
            let templates: Vec<_> = self
                .templates
                .iter()
                .filter(|t| t.fabric == b.fabric)
                .collect();
            require(
                !templates.is_empty() && templates.len() <= 2,
                "Solo se guardan una plantilla estándar y una residual por tela.",
            )?;
            let mut kinds = HashSet::new();
            let mut total = 0;
            for t in templates {
                require(
                    (t.kind == "estandar" || t.kind == "residual") && kinds.insert(&t.kind),
                    "Tipos de plantilla duplicados o inválidos.",
                )?;
                require(
                    t.repetitions > 0
                        && t.repetitions <= 1_000_000
                        && t.units > 0
                        && t.units <= 1_000_000
                        && t.rescue >= 0
                        && t.rescue <= 1_000_000,
                    "Las cantidades de la plantilla no son válidas.",
                )?;
                require(
                    t.kind != "residual" || t.repetitions == 1,
                    "El corte residual solo se repite una vez.",
                )?;
                require(
                    [
                        t.width_mm,
                        t.height_mm,
                        t.gross_width_cm,
                        t.gross_cut_cm,
                        t.cut_mm,
                    ]
                    .iter()
                    .all(|v| positive(*v))
                        && t.cut_mm <= t.height_mm + 0.001
                        && t.width_mm <= t.gross_width_cm * 10.0 + 0.001
                        && t.cut_mm <= t.gross_cut_cm * 10.0 + 0.001,
                    "Las medidas físicas de la plantilla no son válidas.",
                )?;
                require(
                    t.area_m2.is_finite()
                        && t.area_m2 >= 0.0
                        && t.area_m2 <= t.width_mm * t.cut_mm / 1e6 + 0.000001
                        && t.efficiency.is_finite()
                        && (0.0..=100.0).contains(&t.efficiency),
                    "El balance geométrico no es válido.",
                )?;
                require(
                    t.svg.contains("<svg") && t.svg.contains("viewBox=") && t.svg.contains("mm\""),
                    "Falta el SVG con sus medidas en milímetros.",
                )?;
                total += t.units * t.repetitions;
            }
            require(
                total == self.produced,
                "Las repeticiones no coinciden con la producción de cada tela.",
            )?;
        }
        require(
            self.templates.iter().all(|t| seen.contains(&t.fabric)),
            "Hay plantillas sin rollo asignado.",
        )?;
        for r in &self.requests {
            require(
                !r.key.is_empty()
                    && !r.name.trim().is_empty()
                    && !r.size.is_empty()
                    && !r.molds.is_empty()
                    && (r.priority == 1 || r.priority == 2)
                    && r.quantity >= 0,
                "Faltan datos de la prenda o de sus moldes.",
            )?;
            require(
                r.priority != 1 || r.quantity == self.requested,
                "La solicitud principal no coincide con el pedido.",
            )?;
            for m in &r.molds {
                require(
                    !m.key.is_empty()
                        && !m.path.is_empty()
                        && m.quantity > 0
                        && positive(m.width_cm)
                        && positive(m.height_cm),
                    "Hay moldes sin geometría o cantidades válidas.",
                )?;
            }
        }
        Ok(())
    }
}

async fn material_id(tx: &mut Transaction<'_, Sqlite>, m: &Material) -> Result<i64, String> {
    if let Some(id) = m.sql_id {
        let found: Option<i64> =
            sqlx::query_scalar("SELECT idMaterial FROM Material WHERE idMaterial=? AND activo=1")
                .bind(id)
                .fetch_optional(&mut **tx)
                .await
                .map_err(sql_error)?;
        return found.ok_or("La tela ya no está activa en SQLite.".into());
    }
    require(
        !m.key.is_empty()
            && !m.name.trim().is_empty()
            && positive(m.density)
            && m.cost.is_finite()
            && m.cost >= 0.0,
        "La tela local tiene datos incompletos.",
    )?;
    let existing: Option<i64> =
        sqlx::query_scalar("SELECT idMaterial FROM Material WHERE clave_local=? AND activo=1")
            .bind(&m.key)
            .fetch_optional(&mut **tx)
            .await
            .map_err(sql_error)?;
    if let Some(id) = existing {
        sqlx::query(
            "UPDATE Material SET nombre=?,tipo=?,color=?,gramaje=?,costo_m2=? WHERE idMaterial=?",
        )
        .bind(&m.name)
        .bind(&m.kind)
        .bind(&m.color)
        .bind(m.density * 1000.0)
        .bind(m.cost)
        .bind(id)
        .execute(&mut **tx)
        .await
        .map_err(sql_error)?;
        return Ok(id);
    }
    // Match an already registered material only if its physical/cost properties agree.
    let same: Option<i64> = sqlx::query_scalar("SELECT idMaterial FROM Material WHERE nombre=? AND activo=1 AND ABS(COALESCE(gramaje,0)-?)<0.001 AND ABS(COALESCE(costo_m2,0)-?)<0.001")
        .bind(&m.name).bind(m.density*1000.0).bind(m.cost).fetch_optional(&mut **tx).await.map_err(sql_error)?;
    if let Some(id) = same {
        return Ok(id);
    }
    Ok(sqlx::query(
        "INSERT INTO Material(nombre,tipo,color,gramaje,costo_m2,clave_local) VALUES(?,?,?,?,?,?)",
    )
    .bind(&m.name)
    .bind(&m.kind)
    .bind(&m.color)
    .bind(m.density * 1000.0)
    .bind(m.cost)
    .bind(&m.key)
    .execute(&mut **tx)
    .await
    .map_err(sql_error)?
    .last_insert_rowid())
}

async fn roll_id(
    tx: &mut Transaction<'_, Sqlite>,
    b: &Binding,
    material: i64,
) -> Result<i64, String> {
    if let Some(id) = b.roll.sql_id {
        return Ok(id);
    }
    let r = &b.roll;
    require(
        !r.key.is_empty()
            && positive(r.width_cm)
            && positive(r.total_m)
            && positive(r.remaining_m)
            && r.remaining_m <= r.total_m,
        "El rollo local tiene medidas o metraje inválidos.",
    )?;
    let existing: Option<i64> =
        sqlx::query_scalar("SELECT idRollo FROM Rollo WHERE clave_local=? AND activo=1")
            .bind(&r.key)
            .fetch_optional(&mut **tx)
            .await
            .map_err(sql_error)?;
    let lot = if r.lot.trim().is_empty() {
        None
    } else {
        Some(r.lot.as_str())
    };
    if let Some(id) = existing {
        // The local inventory remains the source for imported rolls. Mirror an explicit
        // inventory edit when linking a NEW plan; never subtract the planned consumption.
        sqlx::query("UPDATE Rollo SET idMaterial=?,lote=?,longRollo=?,anchoRollo=?,restante=? WHERE idRollo=?")
            .bind(material).bind(lot).bind(r.total_m).bind(r.width_cm).bind(r.remaining_m).bind(id)
            .execute(&mut **tx).await.map_err(sql_error)?;
        return Ok(id);
    }
    // Never guess an existing roll by its numeric position or replace its stock.
    Ok(sqlx::query("INSERT INTO Rollo(idMaterial,lote,longRollo,anchoRollo,restante,clave_local) VALUES(?,?,?,?,?,?)")
        .bind(material).bind(lot).bind(r.total_m).bind(r.width_cm).bind(r.remaining_m).bind(&r.key)
        .execute(&mut **tx).await.map_err(sql_error)?.last_insert_rowid())
}

async fn save_inner(tx: &mut Transaction<'_, Sqlite>, p: &Plan) -> Result<SavedPlan, String> {
    let json = serde_json::to_string(p).map_err(|e| e.to_string())?;
    if let Some(row) = sqlx::query("SELECT idEjecucion,plan_json FROM Ejecucion WHERE plan_uid=?")
        .bind(&p.uid)
        .fetch_optional(&mut **tx)
        .await
        .map_err(sql_error)?
    {
        require(
            row.get::<String, _>("plan_json") == json,
            "Este plan ya fue guardado con otra vinculación. Genera un nuevo plan para cambiarla.",
        )?;
        return Ok(SavedPlan {
            id: row.get("idEjecucion"),
            templates: p.templates.len(),
        });
    }
    let mut bindings = HashMap::new();
    let mut consumption: HashMap<i64, f64> = HashMap::new();
    for b in &p.bindings {
        let material = material_id(tx, &b.material).await?;
        let roll = roll_id(tx, b, material).await?;
        let row = sqlx::query("SELECT anchoRollo,restante FROM Rollo WHERE idRollo=? AND idMaterial=? AND activo=1 AND estado!='agotado'")
            .bind(roll).bind(material).fetch_optional(&mut **tx).await.map_err(sql_error)?
            .ok_or("El rollo no está disponible o pertenece a otra tela.")?;
        let width: f64 = row.get("anchoRollo");
        let remaining: f64 = row.get("restante");
        for t in p.templates.iter().filter(|t| t.fabric == b.fabric) {
            require(
                t.gross_width_cm <= width + 0.001,
                "El rollo es más angosto que el lienzo, incluidos sus márgenes.",
            )?;
            *consumption.entry(roll).or_default() += t.gross_cut_cm / 100.0 * t.repetitions as f64;
        }
        require(
            consumption[&roll] <= remaining + 0.000001,
            "El rollo no tiene metraje suficiente para todas las capas y márgenes.",
        )?;
        bindings.insert(&b.fabric, roll);
    }
    let id = sqlx::query("INSERT INTO Ejecucion(motor,iteraciones,separacion_mm,modo_redondeo,mcm_activo,demasia_unidades,r15_activo,tiempo_calculo_ms,plan_uid,plan_json) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .bind(&p.engine).bind(p.iterations).bind(p.spacing_mm).bind(p.rounded).bind(p.rounded && p.bindings.len()>1)
        .bind(p.produced-p.requested).bind(p.r15).bind(p.elapsed_ms).bind(&p.uid).bind(&json)
        .execute(&mut **tx).await.map_err(sql_error)?.last_insert_rowid();
    let mut molds = Vec::new();
    for r in &p.requests {
        sqlx::query("INSERT INTO Producto(nomProd,clave_local) VALUES(?,?) ON CONFLICT(clave_local) WHERE clave_local IS NOT NULL DO NOTHING")
            .bind(&r.name).bind(&r.key).execute(&mut **tx).await.map_err(sql_error)?;
        let product: i64 =
            sqlx::query_scalar("SELECT idProducto FROM Producto WHERE clave_local=? AND activo=1")
                .bind(&r.key)
                .fetch_optional(&mut **tx)
                .await
                .map_err(sql_error)?
                .ok_or("La prenda está desactivada en SQLite.")?;
        sqlx::query(
            "INSERT INTO Talla(numTalla) VALUES(?) ON CONFLICT(numTalla) WHERE activo=1 DO NOTHING",
        )
        .bind(&r.size)
        .execute(&mut **tx)
        .await
        .map_err(sql_error)?;
        let size: i64 =
            sqlx::query_scalar("SELECT idTalla FROM Talla WHERE numTalla=? AND activo=1")
                .bind(&r.size)
                .fetch_one(&mut **tx)
                .await
                .map_err(sql_error)?;
        sqlx::query("INSERT INTO ProductoTalla(idProducto,idTalla) VALUES(?,?) ON CONFLICT(idProducto,idTalla) WHERE activo=1 DO NOTHING")
            .bind(product).bind(size).execute(&mut **tx).await.map_err(sql_error)?;
        let ps: i64 = sqlx::query_scalar(
            "SELECT idProdTalla FROM ProductoTalla WHERE idProducto=? AND idTalla=? AND activo=1",
        )
        .bind(product)
        .bind(size)
        .fetch_one(&mut **tx)
        .await
        .map_err(sql_error)?;
        sqlx::query("INSERT INTO SolEjec(idProductoTalla,idEjecucion,prioridad,cantidadSol) VALUES(?,?,?,?)")
            .bind(ps).bind(id).bind(r.priority).bind(r.quantity).execute(&mut **tx).await.map_err(sql_error)?;
        for m in &r.molds {
            // Each geometric revision gets its own record; older cuts keep their mold reference.
            let old: Option<i64> = sqlx::query_scalar("SELECT idMolde FROM Molde WHERE idProductoTalla=? AND clave_local=? AND svgPath=? AND Cantidad=? AND Ancho=? AND Alto=? AND fabric_id=? AND activo=1")
                .bind(ps).bind(&m.key).bind(&m.path).bind(m.quantity).bind(m.width_cm).bind(m.height_cm).bind(&m.fabric)
                .fetch_optional(&mut **tx).await.map_err(sql_error)?;
            let mid = if let Some(mid) = old {
                mid
            } else {
                sqlx::query("INSERT INTO Molde(idProductoTalla,Nom_Mol,Cantidad,Ancho,Alto,fabric_id,svgPath,clave_local) VALUES(?,?,?,?,?,?,?,?)")
                    .bind(ps).bind(&m.name).bind(m.quantity).bind(m.width_cm).bind(m.height_cm).bind(&m.fabric).bind(&m.path).bind(&m.key)
                    .execute(&mut **tx).await.map_err(sql_error)?.last_insert_rowid()
            };
            molds.push((mid, r.priority, m));
        }
    }
    for t in &p.templates {
        let lid = sqlx::query("INSERT INTO Lienzo(idEjecucion,idRollo,fabric_id,ancho_cm,alto_cm,repeticiones_capas,unidades_por_lienzo,desperdicio_pct,corte_30_aplicado,largo_usado_cm,plano_svg_resultado,tipo_plantilla,ancho_bruto_cm,largo_bruto_corte_cm) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
            .bind(id).bind(bindings[&t.fabric]).bind(&t.fabric).bind(t.width_mm/10.0).bind(t.height_mm/10.0)
            .bind(t.repetitions).bind(t.units).bind(100.0-t.efficiency).bind(t.cut_mm<t.height_mm).bind(t.cut_mm/10.0)
            .bind(&t.svg).bind(&t.kind).bind(t.gross_width_cm).bind(t.gross_cut_cm)
            .execute(&mut **tx).await.map_err(sql_error)?.last_insert_rowid();
        sqlx::query("INSERT INTO Registro(idEjecucion,idLienzo,fabric_id,prendas_producidas,area_util_m2,porcentaje_util,unidades_relleno,porcentaje_merma,reporte_completo_json) VALUES(?,?,?,?,?,?,?,?,?)")
            .bind(id).bind(lid).bind(&t.fabric).bind(t.units*t.repetitions).bind(t.area_m2*t.repetitions as f64)
            .bind(t.efficiency).bind(t.rescue*t.repetitions).bind(100.0-t.efficiency).bind(&json)
            .execute(&mut **tx).await.map_err(sql_error)?;
        for (mid, priority, m) in &molds {
            let units = if *priority == 1 { t.units } else { t.rescue };
            if m.fabric == t.fabric && units > 0 {
                sqlx::query(
                    "INSERT INTO DetalleCorte(idLienzo,idMolde,etapa,cantidad) VALUES(?,?,?,?)",
                )
                .bind(lid)
                .bind(mid)
                .bind(priority)
                .bind(units * m.quantity * t.repetitions)
                .execute(&mut **tx)
                .await
                .map_err(sql_error)?;
            }
        }
    }
    Ok(SavedPlan {
        id,
        templates: p.templates.len(),
    })
}

pub async fn persist(pool: &SqlitePool, plan: &Plan) -> Result<SavedPlan, String> {
    plan.validate()?;
    let mut tx = pool
        .begin_with("BEGIN IMMEDIATE")
        .await
        .map_err(sql_error)?;
    match save_inner(&mut tx, plan).await {
        Ok(saved) => {
            tx.commit().await.map_err(sql_error)?;
            Ok(saved)
        }
        Err(error) => {
            tx.rollback().await.map_err(sql_error)?;
            Err(error)
        }
    }
}

#[tauri::command]
pub async fn guardar_plan_corte(
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    plan: Plan,
) -> Result<SavedPlan, String> {
    let pool = {
        let dbs = databases.0.read().await;
        let tauri_plugin_sql::DbPool::Sqlite(pool) = dbs
            .get("sqlite:doliop.db")
            .ok_or("Primero conecta SQLite.")?;
        pool.clone()
    };
    persist(&pool, &plan).await
}

#[cfg(test)]
mod tests {
    use super::*;
    async fn database() -> SqlitePool {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::raw_sql(include_str!("../migrations/01_clean_schema.sql"))
            .execute(&pool)
            .await
            .unwrap();
        sqlx::raw_sql(include_str!("../migrations/02_cut_plans.sql"))
            .execute(&pool)
            .await
            .unwrap();
        pool
    }
    fn plan() -> Plan {
        serde_json::from_value(serde_json::json!({
            "uid":"test-100", "engine":"svgnest", "iterations":3,"spacing_mm":2,"rounded":false,"r15":false,"elapsed_ms":3000,"requested":100,"produced":100,
            "bindings":[{"fabric":"principal","material":{"sql_id":null,"key":"local-m","name":"Lycra","kind":"Lycra","color":"#abcdef","density":0.18,"cost":3},
                "roll":{"sql_id":null,"key":"local-r","lot":"TEST-01","width_cm":160,"total_m":20,"remaining_m":10}}],
            "requests":[{"key":"product-1","name":"Prenda","size":"T-M","priority":1,"quantity":100,
                "molds":[{"key":"mold-1","name":"Delantero","fabric":"principal","quantity":2,"width_cm":10,"height_cm":20,"path":"M0 0H100V200H0Z"}]}],
            "templates":[{"fabric":"principal","kind":"estandar","width_mm":1540,"height_mm":2440,"gross_width_cm":160,"gross_cut_cm":250,"cut_mm":2440,"repetitions":3,"units":33,"rescue":0,"area_m2":2,"efficiency":53.225782,
                "svg":"<svg width=\"1540mm\" height=\"2440mm\" viewBox=\"0 0 1540 2440\"><path d=\"M0 0H100V200H0Z\"/></svg>"},
                {"fabric":"principal","kind":"residual","width_mm":1540,"height_mm":2440,"gross_width_cm":160,"gross_cut_cm":106,"cut_mm":1000,"repetitions":1,"units":1,"rescue":0,"area_m2":0.04,"efficiency":2.5974,
                "svg":"<svg width=\"1540mm\" height=\"2440mm\" viewBox=\"0 0 1540 2440\"><path d=\"M0 0H100V200H0Z\"/></svg>"}],"snapshot":{"version":1}
        })).unwrap()
    }
    #[test]
    fn saves_two_templates_with_repetitions_and_preserves_stock() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let p = plan();
            let first = persist(&db, &p).await.unwrap();
            let again = persist(&db, &p).await.unwrap();
            assert_eq!(first.id, again.id);
            let rows=sqlx::query("SELECT ancho_cm,repeticiones_capas,unidades_por_lienzo,largo_bruto_corte_cm FROM Lienzo ORDER BY idLienzo").fetch_all(&db).await.unwrap();
            assert_eq!(rows.len(), 2);
            assert_eq!(rows[0].get::<i64, _>("repeticiones_capas"), 3);
            assert_eq!(rows[0].get::<f64, _>("ancho_cm"), 154.0);
            assert_eq!(rows[1].get::<f64, _>("largo_bruto_corte_cm"), 106.0);
            assert_eq!(
                sqlx::query_scalar::<_, f64>("SELECT restante FROM Rollo")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                10.0
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Ejecucion")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                1
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT SUM(cantidad) FROM DetalleCorte")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                200
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT cantidadSol FROM SolEjec")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                100
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT total_prendas FROM v_historial_ejecuciones")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                100
            );
            assert!(sqlx::query("PRAGMA foreign_key_check")
                .fetch_all(&db)
                .await
                .unwrap()
                .is_empty());
        });
    }
    #[test]
    fn insufficient_roll_rolls_back_even_new_catalog_records() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            p.bindings[0].roll.remaining_m = 8.55;
            assert!(persist(&db, &p).await.unwrap_err().contains("metraje"));
            for table in [
                "Material",
                "Rollo",
                "Ejecucion",
                "Lienzo",
                "Registro",
                "SolEjec",
                "Producto",
            ] {
                assert_eq!(
                    sqlx::query_scalar::<_, i64>(&format!("SELECT COUNT(*) FROM {table}"))
                        .fetch_one(&db)
                        .await
                        .unwrap(),
                    0
                );
            }
        });
    }
    #[test]
    fn rejects_narrow_roll_without_leaving_partial_data() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            p.bindings[0].roll.width_cm = 155.0;
            assert!(persist(&db, &p).await.unwrap_err().contains("angosto"));
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Material")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                0
            );
        });
    }
    #[test]
    fn detects_incompatible_native_roll_and_does_not_guess_id_one() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            p.bindings[0].roll.sql_id = Some(999);
            assert!(persist(&db, &p).await.is_err());
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Ejecucion")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                0
            );
        });
    }
    #[test]
    fn retry_cannot_change_an_already_saved_plan() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            persist(&db, &p).await.unwrap();
            p.spacing_mm = 3.0;
            assert!(persist(&db, &p)
                .await
                .unwrap_err()
                .contains("ya fue guardado"));
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Lienzo")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                2
            );
        });
    }
    #[test]
    fn validates_exact_quantities_and_residual_repetitions() {
        let mut p = plan();
        p.templates[1].repetitions = 2;
        assert!(p.validate().is_err());
        let mut p = plan();
        p.produced = 101;
        assert!(p.validate().is_err());
        let mut p = plan();
        p.templates[0].units = 32;
        assert!(p.validate().is_err());
    }
    #[test]
    fn two_fabrics_count_complete_garments_once_and_sum_shared_roll_consumption() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            let mut b: Binding =
                serde_json::from_value(serde_json::to_value(&p.bindings[0]).unwrap()).unwrap();
            b.fabric = "secundaria".into();
            p.bindings[0].roll.remaining_m = 20.0;
            b.roll.remaining_m = 20.0;
            p.bindings.push(b);
            let mut second: Vec<Template> =
                serde_json::from_value(serde_json::to_value(&p.templates).unwrap()).unwrap();
            for t in &mut second {
                t.fabric = "secundaria".into();
            }
            p.templates.extend(second);
            persist(&db, &p).await.unwrap();
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT total_prendas FROM v_historial_ejecuciones")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                100
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Lienzo")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                4
            );
            let db2 = database().await;
            p.bindings[0].roll.remaining_m = 10.0;
            p.bindings[1].roll.remaining_m = 10.0;
            assert!(persist(&db2, &p).await.unwrap_err().contains("metraje"));
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Rollo")
                    .fetch_one(&db2)
                    .await
                    .unwrap(),
                0
            );
        });
    }
}
