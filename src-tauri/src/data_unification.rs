//! Import legacy browser data once, atomically, without replacing SQLite records.
use serde_json::{json, Value};
use sqlx::{Row, SqlitePool};
use std::collections::HashMap;

fn err(e: impl std::fmt::Display) -> String {
    format!("No se pudo unificar los datos: {e}")
}
fn text(v: &Value, key: &str) -> String {
    v[key].as_str().unwrap_or("").to_owned()
}
fn number(v: &Value, key: &str) -> Result<f64, String> {
    v[key]
        .as_f64()
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("Dato antiguo no válido: {key}. Se conserva el respaldo."))
}
async fn import_products(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    legacy: &Value,
) -> Result<i64, String> {
    let mut count = 0;
    for p in legacy["doliop_products_catalog"]
        .as_array()
        .into_iter()
        .flatten()
    {
        let name = text(p, "name");
        let key = text(p, "id");
        if name.trim().is_empty() {
            return Err("Prenda anterior sin nombre. Se conserva el respaldo.".into());
        }
        let existing=sqlx::query("SELECT idProducto FROM Producto WHERE idProducto=? OR clave_local=? OR lower(trim(nomProd))=lower(trim(?)) LIMIT 1")
          .bind(key.parse::<i64>().ok()).bind(&key).bind(&name).fetch_optional(&mut **tx).await.map_err(err)?;
        if existing.is_some() {
            continue;
        }
        let product=sqlx::query("INSERT INTO Producto(nomProd,sku,categoria,descripcion,prioridad_defecto,tela_descripcion,clave_local) VALUES(?,?,?,?,?,?,?)")
          .bind(&name).bind(text(p,"sku")).bind(text(p,"category")).bind(text(p,"description")).bind(p["priority"].as_i64().unwrap_or(1)).bind(text(p,"fabric")).bind(if key.is_empty(){None}else{Some(&key)})
          .execute(&mut **tx).await.map_err(err)?.last_insert_rowid();
        count += 1;
        for raw in p["sizes"].as_array().into_iter().flatten() {
            let size = raw
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .ok_or("Talla anterior no válida.")?;
            sqlx::query("INSERT INTO Talla(numTalla) VALUES(?) ON CONFLICT(numTalla) WHERE activo=1 DO NOTHING").bind(size).execute(&mut **tx).await.map_err(err)?;
            let size_id: i64 =
                sqlx::query_scalar("SELECT idTalla FROM Talla WHERE numTalla=? AND activo=1")
                    .bind(size)
                    .fetch_one(&mut **tx)
                    .await
                    .map_err(err)?;
            let ps = sqlx::query("INSERT INTO ProductoTalla(idProducto,idTalla) VALUES(?,?)")
                .bind(product)
                .bind(size_id)
                .execute(&mut **tx)
                .await
                .map_err(err)?
                .last_insert_rowid();
            for m in p["moldesPorTalla"][size].as_array().into_iter().flatten() {
                let w = m["width_cm"]
                    .as_f64()
                    .or_else(|| m["ancho_cm"].as_f64())
                    .ok_or("Molde anterior sin ancho.")?;
                let h = m["height_cm"]
                    .as_f64()
                    .or_else(|| m["alto_cm"].as_f64())
                    .ok_or("Molde anterior sin alto.")?;
                let quantity = m["qty"]
                    .as_i64()
                    .or_else(|| m["qty_per_unit"].as_i64())
                    .ok_or("Molde anterior sin cantidad.")?;
                if w <= 0.0 || h <= 0.0 || quantity <= 0 {
                    return Err("Medidas del molde anterior no válidas.".into());
                }
                let rotations = m["rotaciones"]
                    .as_array()
                    .or_else(|| m["rotaciones_permitidas"].as_array());
                sqlx::query("INSERT INTO Molde(idProductoTalla,Nom_Mol,Cantidad,Ancho,Alto,Rotaciones,Color,fabric_id,rutaSvg,svgPath,svg_viewbox,svg_contenido,rotaciones_json,clave_local) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
              .bind(ps).bind(text(m,"name")).bind(quantity).bind(w).bind(h).bind(rotations.map_or(2,|r|r.len() as i64)).bind(text(m,"color")).bind(m["fabric_id"].as_str().unwrap_or("principal"))
              .bind(m["rutaSvg"].as_str().or_else(||m["file"].as_str()).unwrap_or("")).bind(text(m,"svgPath")).bind(text(m,"svgViewBox")).bind(m["svgContenidoOriginal"].as_str().or_else(||m["svgShape"].as_str()))
              .bind(rotations.map(|r|serde_json::to_string(r)).transpose().map_err(err)?).bind(text(m,"id")).execute(&mut **tx).await.map_err(err)?;
            }
        }
    }
    Ok(count)
}
pub async fn migrate(pool: &SqlitePool, legacy: &Value, runs: &[Value]) -> Result<Value, String> {
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await.map_err(err)?;
    if let Some(row) =
        sqlx::query("SELECT resumen_json FROM MigracionDatos WHERE clave='unified-storage-v1'")
            .fetch_optional(&mut *tx)
            .await
            .map_err(err)?
    {
        return serde_json::from_str(row.get::<&str, _>("resumen_json")).map_err(err);
    }
    let products = import_products(&mut tx, legacy).await?;
    let mut ids = HashMap::new();
    let (mut materials, mut rolls, mut executions) = (0, 0, 0);
    for material in legacy["doliop_materials_catalog"]
        .as_array()
        .into_iter()
        .flatten()
    {
        let key = text(material, "id");
        let name = text(material, "nombre");
        let density = number(material, "densidad_kg_m2")? * 1000.0;
        let cost = number(material, "precio_por_m2")?;
        if key.is_empty() || name.trim().is_empty() || density <= 0.0 || cost < 0.0 {
            return Err("Material antiguo incompleto. Se conserva el respaldo.".into());
        }
        let existing = sqlx::query("SELECT idMaterial,activo FROM Material WHERE clave_local=? OR lower(nombre)=lower(?) ORDER BY clave_local IS NOT NULL DESC LIMIT 1")
            .bind(&key).bind(&name).fetch_optional(&mut *tx).await.map_err(err)?;
        let id = if let Some(row) = existing {
            if row.get::<i64, _>("activo") == 0 {
                continue;
            }
            row.get::<i64, _>("idMaterial")
        } else {
            materials += 1;
            sqlx::query("INSERT INTO Material(nombre,tipo,color,gramaje,costo_m2,clave_local) VALUES(?,?,?,?,?,?)")
                .bind(&name).bind(text(material,"tipo")).bind(text(material,"color")).bind(density).bind(cost).bind(&key)
                .execute(&mut *tx).await.map_err(err)?.last_insert_rowid()
        };
        ids.insert(key, id);
    }
    for roll in legacy["doliop_rolls_inventory"]
        .as_array()
        .into_iter()
        .flatten()
    {
        let key = text(roll, "id");
        if sqlx::query("SELECT idRollo FROM Rollo WHERE clave_local=?")
            .bind(&key)
            .fetch_optional(&mut *tx)
            .await
            .map_err(err)?
            .is_some()
        {
            continue;
        }
        let material = ids
            .get(&text(roll, "material_id"))
            .ok_or("Un rollo antiguo no tiene material identificable. Se conserva el respaldo.")?;
        let width = number(roll, "anchoRollo")?;
        let total = number(roll, "longRollo")?;
        let remaining = number(roll, "longDisponible")?;
        let cost = number(roll, "costoTotal")?;
        let state = text(roll, "estado");
        if key.is_empty()
            || width <= 0.0
            || total <= 0.0
            || remaining < 0.0
            || remaining > total
            || cost < 0.0
            || !["disponible", "en_uso", "agotado"].contains(&state.as_str())
            || (state == "agotado" && remaining > 0.0)
        {
            return Err(
                "Metraje o estado del rollo antiguo no válido. Se conserva el respaldo.".into(),
            );
        }
        let lot = text(roll, "lote");
        if sqlx::query("SELECT idRollo FROM Rollo WHERE idMaterial=? AND lote=? AND anchoRollo=? AND longRollo=?")
            .bind(material).bind(&lot).bind(width).bind(total).fetch_optional(&mut *tx).await.map_err(err)?.is_some() { continue; }
        sqlx::query("INSERT INTO Rollo(idMaterial,lote,anchoRollo,longRollo,restante,costoTotal,estado,fecha_ingreso,ubicacion,clave_local) VALUES(?,?,?,?,?,?,?,?,?,?)")
            .bind(material).bind(lot).bind(width).bind(total).bind(remaining).bind(cost).bind(if remaining==0.0 {"agotado"} else {&state})
            .bind(text(roll,"fechaIngreso")).bind(text(roll,"ubicacion")).bind(key).execute(&mut *tx).await.map_err(err)?;
        rolls += 1;
    }
    for run in runs {
        let uid = text(run, "uid");
        let date = text(run, "createdAt");
        let product = text(run, "product");
        let size = text(run, "size");
        if !uid.starts_with("legacy-") || date.is_empty() || product.is_empty() {
            return Err("Registro antiguo incompleto.".into());
        }
        let partial = run["requested"].is_null() && run["produced"].is_null()
            && run["templates"].as_array().is_some_and(|t| t.is_empty());
        if sqlx::query("SELECT idEjecucion FROM Ejecucion WHERE plan_uid=? OR (activo=1 AND ? AND plan_uid NOT LIKE 'legacy-%' AND estado_registro='COMPLETADO' AND json_array_length(registro_json,'$.templates')>0 AND lower(json_extract(registro_json,'$.product'))=lower(?) AND json_extract(registro_json,'$.size')=? AND motor=? AND abs(json_extract(registro_json,'$.efficiency')-?)<0.0000000001 AND abs(julianday(json_extract(registro_json,'$.snapshot.createdAt'))-julianday(?))<0.1/86400.0)")
            .bind(&uid).bind(partial).bind(&product).bind(&size).bind(text(run,"engine")).bind(run["efficiency"].as_f64()).bind(&date).fetch_optional(&mut *tx).await.map_err(err)?.is_some() { continue; }
        sqlx::query("INSERT INTO Ejecucion(plan_uid,fecha_hora,motor,estado,estado_registro,registro_json) VALUES(?,?,?,'COMPLETADO','COMPLETADO',?)")
            .bind(uid).bind(date).bind(text(run,"engine")).bind(serde_json::to_string(run).map_err(err)?).execute(&mut *tx).await.map_err(err)?;
        executions += 1;
    }
    let theme = legacy["doliop-bento-theme"]
        .as_str()
        .or_else(|| legacy["doliop_theme"].as_str());
    if let Some(theme) = theme.filter(|t| ["light", "dark", "warm", "cold"].contains(t)) {
        sqlx::query(
            "INSERT OR IGNORE INTO Configuracion(clave,valor_json) VALUES('appearance.theme',?)",
        )
        .bind(serde_json::to_string(theme).map_err(err)?)
        .execute(&mut *tx)
        .await
        .map_err(err)?;
    }
    let summary = json!({"products":products,"materials":materials,"rolls":rolls,"executions":executions,"archivedKeys":legacy.as_object().map_or(0,|v|v.len()),"legacyEditsArchived":legacy["nestingTextil_moldes_editados"].as_object().map_or(0,|v|v.len())});
    sqlx::query("INSERT INTO MigracionDatos(clave,origen_json,resumen_json) VALUES('unified-storage-v1',?,?)")
        .bind(serde_json::to_string(legacy).map_err(err)?).bind(serde_json::to_string(&summary).map_err(err)?).execute(&mut *tx).await.map_err(err)?;
    tx.commit().await.map_err(err)?;
    Ok(summary)
}
#[tauri::command]
pub async fn unificar_almacenamiento_local(
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    legacy: Value,
    runs: Vec<Value>,
) -> Result<Value, String> {
    let databases = databases.0.read().await;
    let tauri_plugin_sql::DbPool::Sqlite(pool) = databases
        .get("sqlite:doliop.db")
        .ok_or("Primero conecta SQLite.")?;
    migrate(pool, &legacy, &runs).await
}
#[cfg(test)]
mod tests {
    use super::*;
    async fn database() -> SqlitePool {
        let db = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        for m in [
            include_str!("../migrations/01_clean_schema.sql"),
            include_str!("../migrations/02_cut_plans.sql"),
            include_str!("../migrations/03_execution_history.sql"),
            include_str!("../migrations/04_unified_storage.sql"),
            include_str!("../migrations/05_legacy_history_identity.sql"),
        ] {
            sqlx::raw_sql(m).execute(&db).await.unwrap();
        }
        db
    }
    fn legacy() -> Value {
        json!({"doliop_materials_catalog":[{"id":"old-material","nombre":"Lino real","tipo":"Lino","color":"#808080","densidad_kg_m2":0.22,"precio_por_m2":0}],"doliop_rolls_inventory":[{"id":"old-roll","material_id":"old-material","lote":"L-1","anchoRollo":150,"longRollo":80,"longDisponible":0,"costoTotal":0,"estado":"agotado","ubicacion":"A1","fechaIngreso":"2026-01-01T00:00:00Z"}],"doliop-bento-theme":"dark","nestingTextil_moldes_editados":{"old-mold":{"ancho_cm":20}}})
    }
    #[test]
    fn migration_is_atomic_idempotent_and_retains_zero_stock_and_source_archive() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let source = legacy();
            let summary = migrate(&db, &source, &[]).await.unwrap();
            assert_eq!(summary["materials"], 1);
            assert_eq!(summary["rolls"], 1);
            assert_eq!(summary, migrate(&db, &source, &[]).await.unwrap());
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Material")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                1
            );
            assert_eq!(
                sqlx::query_scalar::<_, f64>("SELECT restante FROM Rollo")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                0.0
            );
            let saved: String = sqlx::query_scalar("SELECT origen_json FROM MigracionDatos")
                .fetch_one(&db)
                .await
                .unwrap();
            assert_eq!(serde_json::from_str::<Value>(&saved).unwrap(), source);
            assert_eq!(
                sqlx::query_scalar::<_, String>("SELECT valor_json FROM Configuracion")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                "\"dark\""
            );
            assert!(sqlx::query("PRAGMA foreign_key_check")
                .fetch_all(&db)
                .await
                .unwrap()
                .is_empty());
        });
    }
    #[test]
    fn invalid_roll_rolls_back_every_import_and_does_not_set_migration_marker() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut source = legacy();
            source["doliop_rolls_inventory"][0]["longDisponible"] = json!(81);
            assert!(migrate(&db, &source, &[]).await.is_err());
            for table in ["Material", "Rollo", "MigracionDatos"] {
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
    fn empty_database_is_not_seeded_and_partial_history_does_not_invent_order_totals() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let run = json!({"uid":"legacy-run-1","createdAt":"2026-01-01T00:00:00Z","product":"Prenda","size":"M","requested":null,"produced":null,"efficiency":70,"templates":[]});
            migrate(&db, &json!({}), &[run]).await.unwrap();
            for table in ["Producto", "Molde", "Material", "Rollo"] {
                assert_eq!(
                    sqlx::query_scalar::<_, i64>(&format!("SELECT COUNT(*) FROM {table}"))
                        .fetch_one(&db)
                        .await
                        .unwrap(),
                    0
                );
            }
            assert_eq!(
                sqlx::query_scalar::<_, Option<i64>>("SELECT producidas FROM v_reportes")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                None
            );
            assert_eq!(
                sqlx::query_scalar::<_, Option<i64>>("SELECT solicitadas FROM v_reportes")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                None
            );
        });
    }
    #[test]
    fn existing_sql_records_and_runs_are_not_overwritten_or_duplicated() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            sqlx::query("INSERT INTO Material(nombre,gramaje,costo_m2,clave_local,color) VALUES('Lino real',220,0,'old-material','#abcdef')").execute(&db).await.unwrap();
            let run = json!({"uid":"legacy-one","createdAt":"2026-01-01T00:00:00Z","product":"Prenda","size":"M","requested":100,"produced":100,"templates":[]});
            sqlx::query("INSERT INTO Ejecucion(plan_uid,fecha_hora,motor,estado,registro_json) VALUES('legacy-one','2026-01-01T00:00:00Z','svgnest','COMPLETADO',?)").bind(run.to_string()).execute(&db).await.unwrap();
            let summary = migrate(&db, &legacy(), &[run]).await.unwrap();
            assert_eq!(summary["materials"], 0);
            assert_eq!(summary["executions"], 0);
            assert_eq!(
                sqlx::query_scalar::<_, String>("SELECT color FROM Material")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                "#abcdef"
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Ejecucion")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                1
            );
        });
    }
}
