//! Persist a proposed cut plan in one connection/transaction. Saving never consumes stock.
use serde::{Deserialize, Serialize};
use sqlx::{Row, Sqlite, SqlitePool, Transaction};
use std::collections::{HashMap, HashSet};
const MAX_SAFE_COUNT: i64 = 9_007_199_254_740_991;

#[derive(Debug, Deserialize, Serialize)]
pub struct Plan {
    pub uid: String,
    pub engine: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub engine_info: Option<serde_json::Value>,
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
#[derive(Debug, Deserialize, Serialize, PartialEq)]
pub struct Request {
    pub key: String,
    pub name: String,
    pub size: String,
    pub priority: i64,
    pub quantity: i64,
    pub molds: Vec<Mold>,
}
#[derive(Debug, Deserialize, Serialize, PartialEq)]
pub struct Mold {
    pub key: String,
    pub name: String,
    pub fabric: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub fabrics: Vec<String>,
    pub quantity: i64,
    pub width_cm: f64,
    pub height_cm: f64,
    pub path: String,
}
#[derive(Debug, Deserialize, Serialize, PartialEq)]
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub primary_area_m2: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rescue_area_m2: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub full_efficiency: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub principal_fixed: Option<bool>,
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
            self.requested > 0
                && self.produced >= self.requested
                && self.produced <= MAX_SAFE_COUNT,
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
            let mut total: i64 = 0;
            for t in templates {
                require(
                    (t.kind == "estandar" || t.kind == "residual") && kinds.insert(&t.kind),
                    "Tipos de plantilla duplicados o inválidos.",
                )?;
                require(
                    t.repetitions > 0
                        && t.repetitions <= MAX_SAFE_COUNT
                        && t.units > 0
                        && t.units <= MAX_SAFE_COUNT
                        && t.rescue >= 0
                        && t.rescue <= MAX_SAFE_COUNT,
                    "Las cantidades de la plantilla no son válidas.",
                )?;
                require(
                    t.kind != "residual" || t.repetitions == 1,
                    "El plano residual debe tener una sola capa.",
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
                total = total
                    .checked_add(
                        t.units
                            .checked_mul(t.repetitions)
                            .ok_or("Cantidad fuera de rango.")?,
                    )
                    .ok_or("Cantidad fuera de rango.")?;
            }
            require(
                total == self.produced,
                "Las capas no coinciden con la producción de cada tela.",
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
                if r.priority == 2 && !m.fabrics.is_empty() {
                    let materials: HashSet<_> = self
                        .bindings
                        .iter()
                        .filter(|b| m.fabrics.contains(&b.fabric))
                        .map(|b| (b.material.sql_id, b.material.key.as_str()))
                        .collect();
                    require(
                        materials.len() <= 1,
                        "El rescate no puede intercambiar materiales diferentes.",
                    )?;
                }
            }
        }
        let rescued = crate::production_counts::validate_rescue_destinations(
            self.requests
                .iter()
                .filter(|r| r.priority == 2)
                .flat_map(|r| {
                    r.molds.iter().map(|m| {
                        if m.fabrics.is_empty() {
                            vec![m.fabric.as_str()]
                        } else {
                            m.fabrics.iter().map(String::as_str).collect()
                        }
                    })
                }),
            self.templates
                .iter()
                .map(|t| (t.fabric.as_str(), t.rescue, t.repetitions)),
            self.requests
                .iter()
                .find(|r| r.priority == 2 && r.quantity > 0)
                .map(|r| r.quantity),
            self.snapshot["rescueUnits"].as_i64(),
        )?;
        for r in &self.requests {
            let units = if r.priority == 1 {
                self.produced
            } else {
                rescued
            };
            require(
                r.molds.iter().all(|m| {
                    units
                        .checked_mul(m.quantity)
                        .is_some_and(|n| n <= MAX_SAFE_COUNT)
                }),
                "La cantidad física de moldes excede el rango numérico seguro.",
            )?;
        }
        Ok(())
    }
}

async fn material_id(tx: &mut Transaction<'_, Sqlite>, m: &Material) -> Result<i64, String> {
    let row: Option<i64> = if let Some(id) = m.sql_id {
        sqlx::query_scalar("SELECT idMaterial FROM Material WHERE idMaterial=? AND activo=1")
            .bind(id)
            .fetch_optional(&mut **tx)
            .await
            .map_err(sql_error)?
    } else {
        sqlx::query_scalar("SELECT idMaterial FROM Material WHERE clave_local=? AND activo=1")
            .bind(&m.key)
            .fetch_optional(&mut **tx)
            .await
            .map_err(sql_error)?
    };
    row.ok_or("Registra la tela en SQLite antes de vincular el plan.".into())
}
async fn roll_id(
    tx: &mut Transaction<'_, Sqlite>,
    b: &Binding,
    material: i64,
) -> Result<i64, String> {
    let row: Option<i64> = if let Some(id) = b.roll.sql_id {
        sqlx::query_scalar(
            "SELECT idRollo FROM Rollo WHERE idRollo=? AND idMaterial=? AND activo=1",
        )
        .bind(id)
        .bind(material)
        .fetch_optional(&mut **tx)
        .await
        .map_err(sql_error)?
    } else {
        sqlx::query_scalar(
            "SELECT idRollo FROM Rollo WHERE clave_local=? AND idMaterial=? AND activo=1",
        )
        .bind(&b.roll.key)
        .bind(material)
        .fetch_optional(&mut **tx)
        .await
        .map_err(sql_error)?
    };
    row.ok_or("Registra el rollo en SQLite antes de vincular el plan.".into())
}

async fn save_inner(tx: &mut Transaction<'_, Sqlite>, p: &Plan) -> Result<SavedPlan, String> {
    let json = serde_json::to_string(p).map_err(|e| e.to_string())?;
    let mut recorded_id = None;
    if let Some(row) = sqlx::query("SELECT idEjecucion,plan_json,registro_json,estado_registro FROM Ejecucion WHERE plan_uid=?")
        .bind(&p.uid)
        .fetch_optional(&mut **tx)
        .await
        .map_err(sql_error)?
    {
        if let Some(saved) = row.get::<Option<String>, _>("plan_json") {
        require(
            saved == json,
            "Este plan ya fue guardado con otra vinculación. Genera un nuevo plan para cambiarla.",
        )?;
        return Ok(SavedPlan {
            id: row.get("idEjecucion"),
            templates: p.templates.len(),
        });
        }
        require(row.get::<Option<String>, _>("estado_registro").as_deref() == Some("COMPLETADO"), "La ejecución todavía no tiene un resultado guardado.")?;
        let source: serde_json::Value = serde_json::from_str(&row.get::<String, _>("registro_json")).map_err(|e|e.to_string())?;
        let templates: Vec<Template> = serde_json::from_value(source["templates"].clone()).map_err(|e|e.to_string())?;
        let requests: Vec<Request> = serde_json::from_value(source["requests"].clone()).map_err(|e|e.to_string())?;
        require(templates == p.templates && requests == p.requests && source["requested"].as_i64()==Some(p.requested) && source["produced"].as_i64()==Some(p.produced), "El plan no coincide con el resultado registrado.")?;
        recorded_id = Some(row.get::<i64, _>("idEjecucion"));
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
    let id = if let Some(id) = recorded_id {
        sqlx::query(
            "UPDATE Ejecucion SET plan_json=?,mcm_activo=?,demasia_unidades=? WHERE idEjecucion=?",
        )
        .bind(&json)
        .bind(p.rounded && p.bindings.len() > 1)
        .bind(p.produced - p.requested)
        .bind(id)
        .execute(&mut **tx)
        .await
        .map_err(sql_error)?;
        id
    } else {
        sqlx::query("INSERT INTO Ejecucion(motor,iteraciones,separacion_mm,modo_redondeo,mcm_activo,demasia_unidades,r15_activo,tiempo_calculo_ms,plan_uid,plan_json) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .bind(&p.engine).bind(p.iterations).bind(p.spacing_mm).bind(p.rounded).bind(p.rounded && p.bindings.len()>1)
        .bind(p.produced-p.requested).bind(p.r15).bind(p.elapsed_ms).bind(&p.uid).bind(&json)
        .execute(&mut **tx).await.map_err(sql_error)?.last_insert_rowid()
    };
    let mut molds = Vec::new();
    for r in &p.requests {
        let product: Option<i64> = if let Ok(key) = r.key.parse::<i64>() {
            sqlx::query_scalar("SELECT idProducto FROM Producto WHERE idProducto=? AND activo=1")
                .bind(key)
                .fetch_optional(&mut **tx)
                .await
                .map_err(sql_error)?
        } else {
            sqlx::query_scalar("SELECT idProducto FROM Producto WHERE clave_local=? AND activo=1")
                .bind(&r.key)
                .fetch_optional(&mut **tx)
                .await
                .map_err(sql_error)?
        };
        let product = product.ok_or("La prenda ya no está registrada en SQLite.")?;
        let ps:i64=sqlx::query_scalar("SELECT pt.idProdTalla FROM ProductoTalla pt JOIN Talla t ON t.idTalla=pt.idTalla WHERE pt.idProducto=? AND t.numTalla=? AND pt.activo=1 AND t.activo=1")
          .bind(product).bind(&r.size).fetch_optional(&mut **tx).await.map_err(sql_error)?.ok_or("La talla ya no está registrada en la prenda.")?;
        sqlx::query("INSERT INTO SolEjec(idProductoTalla,idEjecucion,prioridad,cantidadSol) VALUES(?,?,?,?)")
            .bind(ps).bind(id).bind(r.priority).bind(r.quantity).execute(&mut **tx).await.map_err(sql_error)?;
        for m in &r.molds {
            // The immutable run geometry is in plan_json; saving a run never adds catalog molds.
            let mid: Option<i64> = if let Ok(key) = m.key.parse::<i64>() {
                sqlx::query_scalar(
                    "SELECT idMolde FROM Molde WHERE idMolde=? AND idProductoTalla=? AND activo=1",
                )
                .bind(key)
                .bind(ps)
                .fetch_optional(&mut **tx)
                .await
                .map_err(sql_error)?
            } else {
                sqlx::query_scalar("SELECT idMolde FROM Molde WHERE clave_local=? AND idProductoTalla=? AND activo=1").bind(&m.key).bind(ps).fetch_optional(&mut **tx).await.map_err(sql_error)?
            };
            let mid = mid.ok_or("Un molde ya no está registrado en esta prenda y talla.")?;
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
            if (m.fabric == t.fabric || (*priority == 2 && m.fabrics.contains(&t.fabric)))
                && units > 0
            {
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
        sqlx::raw_sql(include_str!("../migrations/03_execution_history.sql"))
            .execute(&pool)
            .await
            .unwrap();
        sqlx::raw_sql(include_str!("../migrations/04_unified_storage.sql"))
            .execute(&pool)
            .await
            .unwrap();
        sqlx::raw_sql("INSERT INTO Material(nombre,gramaje,costo_m2) VALUES('Lycra',180,3);
          INSERT INTO Rollo(idMaterial,lote,anchoRollo,longRollo,restante) VALUES(1,'TEST-01',160,20,10);
          INSERT INTO Producto(nomProd) VALUES('Prenda');
          INSERT INTO ProductoTalla(idProducto,idTalla) SELECT 1,idTalla FROM Talla WHERE numTalla='T-M';
          INSERT INTO Molde(idProductoTalla,Nom_Mol,Cantidad,Ancho,Alto,svgPath) SELECT idProdTalla,'Delantero',2,10,20,'M0 0H100V200H0Z' FROM ProductoTalla;").execute(&pool).await.unwrap();
        pool
    }
    fn plan() -> Plan {
        serde_json::from_value(serde_json::json!({
            "uid":"test-100", "engine":"svgnest", "iterations":3,"spacing_mm":2,"rounded":false,"r15":false,"elapsed_ms":3000,"requested":100,"produced":100,
            "bindings":[{"fabric":"principal","material":{"sql_id":1,"key":"1","name":"Lycra","kind":"Lycra","color":"#abcdef","density":0.18,"cost":3},
                "roll":{"sql_id":1,"key":"1","lot":"TEST-01","width_cm":160,"total_m":20,"remaining_m":10}}],
            "requests":[{"key":"1","name":"Prenda","size":"T-M","priority":1,"quantity":100,
                "molds":[{"key":"1","name":"Delantero","fabric":"principal","quantity":2,"width_cm":10,"height_cm":20,"path":"M0 0H100V200H0Z"}]}],
            "templates":[{"fabric":"principal","kind":"estandar","width_mm":1540,"height_mm":2440,"gross_width_cm":160,"gross_cut_cm":250,"cut_mm":2440,"repetitions":3,"units":33,"rescue":0,"area_m2":2,"efficiency":53.225782,
                "svg":"<svg width=\"1540mm\" height=\"2440mm\" viewBox=\"0 0 1540 2440\"><path d=\"M0 0H100V200H0Z\"/></svg>"},
                {"fabric":"principal","kind":"residual","width_mm":1540,"height_mm":2440,"gross_width_cm":160,"gross_cut_cm":106,"cut_mm":1000,"repetitions":1,"units":1,"rescue":0,"area_m2":0.04,"efficiency":2.5974,
                "svg":"<svg width=\"1540mm\" height=\"2440mm\" viewBox=\"0 0 1540 2440\"><path d=\"M0 0H100V200H0Z\"/></svg>"}],"snapshot":{"version":1}
        })).unwrap()
    }
    #[test]
    fn preserves_backend_metadata_in_sqlite_and_keeps_legacy_plans_compatible() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            assert!(p.engine_info.is_none());
            assert!(serde_json::to_value(&p)
                .unwrap()
                .get("engine_info")
                .is_none());
            p.engine = "deepnest".into();
            p.engine_info = Some(
                serde_json::json!({"adapter":"deepnest","backend":"svgnest-js","native":false,"use_holes":true,"display_name":"SVGnest · con huecos"}),
            );
            let saved = persist(&db, &p).await.unwrap();
            let json: String =
                sqlx::query_scalar("SELECT plan_json FROM Ejecucion WHERE idEjecucion=?")
                    .bind(saved.id)
                    .fetch_one(&db)
                    .await
                    .unwrap();
            let restored: Plan = serde_json::from_str(&json).unwrap();
            assert_eq!(restored.engine_info, p.engine_info);
            assert_eq!(restored.engine, "deepnest");
            assert_eq!(persist(&db, &restored).await.unwrap().id, saved.id);
        });
    }
    #[test]
    fn saves_two_templates_with_repetitions_and_preserves_stock() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let p = plan();
            let first = persist(&db, &p).await.unwrap();
            let again = persist(&db, &p).await.unwrap();
            assert_eq!(first.id, again.id);
            for table in ["Producto", "Molde", "Material", "Rollo"] {
                assert_eq!(
                    sqlx::query_scalar::<_, i64>(&format!("SELECT COUNT(*) FROM {table}"))
                        .fetch_one(&db)
                        .await
                        .unwrap(),
                    1
                );
            }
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
    fn automatic_history_links_inventory_without_duplicating_execution() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let p = plan();
            let data = serde_json::to_value(&p).unwrap();
            let id = crate::execution_history::persist(&db, &data, "COMPLETADO", None)
                .await
                .unwrap();
            let saved = persist(&db, &p).await.unwrap();
            assert_eq!(id, saved.id);
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Ejecucion")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                1
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Lienzo")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                2
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT producidas FROM v_reportes")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                100
            );
            let mut changed = plan();
            changed.templates[0].svg.push(' ');
            assert!(persist(&db, &changed).await.is_err());
        });
    }
    #[test]
    fn linking_preserves_priority_areas_and_optimized_primary_metadata() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            p.templates[0].primary_area_m2 = Some(1.25);
            p.templates[0].rescue_area_m2 = Some(0.75);
            p.templates[0].full_efficiency = Some(51.987654321);
            p.templates[0].principal_fixed = Some(true);
            let data = serde_json::to_value(&p).unwrap();
            let id = crate::execution_history::persist(&db, &data, "COMPLETADO", None)
                .await
                .unwrap();
            assert_eq!(persist(&db, &p).await.unwrap().id, id);
            let saved: String =
                sqlx::query_scalar("SELECT plan_json FROM Ejecucion WHERE idEjecucion=?")
                    .bind(id)
                    .fetch_one(&db)
                    .await
                    .unwrap();
            let saved: serde_json::Value = serde_json::from_str(&saved).unwrap();
            assert_eq!(saved["templates"], data["templates"]);
        });
    }
    #[test]
    fn insufficient_roll_preserves_catalog_and_leaves_no_partial_history() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let p = plan();
            sqlx::query("UPDATE Rollo SET restante=8.55")
                .execute(&db)
                .await
                .unwrap();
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
                    if ["Material", "Rollo", "Producto"].contains(&table) {
                        1
                    } else {
                        0
                    }
                );
            }
        });
    }
    #[test]
    fn rejects_narrow_roll_without_leaving_partial_data() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let p = plan();
            sqlx::query("UPDATE Rollo SET anchoRollo=155")
                .execute(&db)
                .await
                .unwrap();
            assert!(persist(&db, &p).await.unwrap_err().contains("angosto"));
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Material")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                1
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
    fn accepts_large_exact_counts_and_rejects_arithmetic_overflow() {
        let mut p = plan();
        p.requested = 1_000_001;
        p.produced = p.requested;
        p.requests[0].quantity = p.requested;
        p.templates.truncate(1);
        p.templates[0].units = 1;
        p.templates[0].repetitions = p.requested;
        assert!(p.validate().is_ok());
        p.templates[0].units = MAX_SAFE_COUNT;
        p.templates[0].repetitions = MAX_SAFE_COUNT;
        assert!(p.validate().unwrap_err().contains("fuera de rango"));
    }
    #[test]
    fn two_fabrics_count_complete_garments_once_and_sum_shared_roll_consumption() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut p = plan();
            let mut b: Binding =
                serde_json::from_value(serde_json::to_value(&p.bindings[0]).unwrap()).unwrap();
            b.fabric = "secundaria".into();
            sqlx::query("UPDATE Rollo SET restante=20")
                .execute(&db)
                .await
                .unwrap();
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
                1
            );
        });
    }
}
