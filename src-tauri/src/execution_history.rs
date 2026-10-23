//! Immutable execution snapshots, independent of inventory allocation.
use serde_json::Value;
use sqlx::{Row, SqlitePool};
use tauri::Manager;

pub(crate) async fn pool(databases: &tauri_plugin_sql::DbInstances) -> Result<SqlitePool, String> {
    let dbs = databases.0.read().await;
    let tauri_plugin_sql::DbPool::Sqlite(pool) = dbs
        .get("sqlite:doliop.db")
        .ok_or("Primero conecta SQLite.")?;
    Ok(pool.clone())
}
fn err(e: impl std::fmt::Display) -> String {
    format!("No se pudo registrar la ejecución: {e}")
}

pub async fn persist(
    pool: &SqlitePool,
    data: &Value,
    status: &str,
    message: Option<&str>,
) -> Result<i64, String> {
    if !["EN_CURSO", "COMPLETADO", "ERROR", "CANCELADO"].contains(&status) {
        return Err("Estado no válido.".into());
    }
    let uid = data["uid"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .ok_or("Falta el identificador de ejecución.")?;
    let analysis = data["source"]["kind"] == "svg_importado" && data["source"]["analysis_only"] == true;
    let requested = data["requested"]
        .as_i64()
        .filter(|n| (*n > 0 || (analysis && *n == 0)) && *n <= 9_007_199_254_740_991)
        .ok_or("Cantidad solicitada no válida.")?;
    if status == "COMPLETADO" {
        let produced = data["produced"]
            .as_i64()
            .filter(|n| *n >= requested && *n <= 9_007_199_254_740_991)
            .ok_or("El resultado no completa el pedido.")?;
        if data["rounded"].as_bool() != Some(true) && produced != requested {
            return Err("Un pedido sin redondeo debe producir la cantidad exacta.".into());
        }
        let templates = data["templates"]
            .as_array()
            .filter(|a| !a.is_empty())
            .ok_or("Faltan los planos del resultado.")?;
        let mut counts = std::collections::HashMap::<&str, (i64, usize, bool, bool)>::new();
        for t in templates {
            let fabric = t["fabric"].as_str().ok_or("Falta la tela del plano.")?;
            let reps = t["repetitions"]
                .as_i64()
                .filter(|n| *n > 0)
                .ok_or("Cantidad de capas no válida.")?;
            let units = t["units"]
                .as_i64()
                .filter(|n| *n > 0 || (analysis && *n == 0))
                .ok_or("Capacidad no válida.")?;
            let residual = t["kind"] == "residual";
            if !residual && t["kind"] != "estandar" {
                return Err("Tipo de plantilla no válido.".into());
            }
            if residual && reps != 1 {
                return Err("El plano residual debe tener una sola capa.".into());
            }
            let c = counts.entry(fabric).or_default();
            if (residual && c.3) || (!residual && c.2) {
                return Err("Plantilla duplicada para una tela.".into());
            }
            c.0 =
                c.0.checked_add(units.checked_mul(reps).ok_or("Cantidad fuera de rango.")?)
                    .ok_or("Cantidad fuera de rango.")?;
            c.1 += 1;
            c.2 |= !residual;
            c.3 |= residual;
            let svg = t["svg"].as_str().ok_or("Falta el SVG del plano.")?;
            for key in [
                "width_mm",
                "height_mm",
                "cut_mm",
                "gross_width_cm",
                "gross_cut_cm",
            ] {
                if !t[key].as_f64().is_some_and(|n| n.is_finite() && n > 0.0) {
                    return Err(format!("Dimensión no válida: {key}"));
                }
            }
            if !svg.contains("<svg") || !svg.contains("mm\"") {
                return Err("El SVG debe conservar sus medidas en milímetros.".into());
            }
        }
        if counts.values().any(|c| c.0 != produced || c.1 > 2) {
            return Err("Las plantillas no concuerdan con la producción declarada.".into());
        }
        let requests = data["requests"]
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        let destinations = requests
            .iter()
            .filter(|r| r["priority"] == 2)
            .flat_map(|r| r["molds"].as_array().into_iter().flatten())
            .map(|m| {
                m["fabrics"]
                    .as_array()
                    .filter(|a| !a.is_empty())
                    .map(|a| a.iter().filter_map(Value::as_str).collect::<Vec<_>>())
                    .unwrap_or_else(|| m["fabric"].as_str().into_iter().collect())
            });
        crate::production_counts::validate_rescue_destinations(
            destinations,
            templates.iter().map(|t| {
                (
                    t["fabric"].as_str().unwrap_or(""),
                    t["rescue"].as_i64().unwrap_or(0),
                    t["repetitions"].as_i64().unwrap_or(0),
                )
            }),
            requests
                .iter()
                .find(|r| r["priority"] == 2 && r["quantity"].as_i64().is_some_and(|n| n > 0))
                .and_then(|r| r["quantity"].as_i64()),
            data["snapshot"]["rescueUnits"].as_i64(),
        )?;
    }
    let json = serde_json::to_string(data).map_err(err)?;
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await.map_err(err)?;
    let existing = sqlx::query(
        "SELECT idEjecucion,estado_registro,registro_json FROM Ejecucion WHERE plan_uid=?",
    )
    .bind(uid)
    .fetch_optional(&mut *tx)
    .await
    .map_err(err)?;
    let id = if let Some(row) = existing {
        let id: i64 = row.get("idEjecucion");
        let state: Option<String> = row.get("estado_registro");
        let previous: Option<String> = row.get("registro_json");
        if state.as_deref() == Some(status) && previous.as_deref() == Some(&json) {
            return Ok(id);
        }
        if state.as_deref() != Some("EN_CURSO") || status == "EN_CURSO" {
            return Err("Este registro ya está cerrado; no se puede sobrescribir.".into());
        }
        id
    } else {
        sqlx::query("INSERT INTO Ejecucion(plan_uid,fecha_hora,estado) VALUES(?,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'DETENIDO')")
            .bind(uid).execute(&mut *tx).await.map_err(err)?.last_insert_rowid()
    };
    sqlx::query("UPDATE Ejecucion SET registro_json=?,estado_registro=?,estado=?,error_mensaje=?,actualizado_en=strftime('%Y-%m-%dT%H:%M:%fZ','now'),motor=?,iteraciones=?,separacion_mm=?,modo_redondeo=?,r15_activo=?,tiempo_calculo_ms=? WHERE idEjecucion=?")
        .bind(json).bind(status).bind(if status=="EN_CURSO" {"DETENIDO"} else {status}).bind(message)
        .bind(data["engine"].as_str().unwrap_or(""))
        .bind(data["iterations"].as_i64()).bind(data["spacing_mm"].as_f64())
        .bind(data["rounded"].as_bool()).bind(data["r15"].as_bool()).bind(data["elapsed_ms"].as_i64()).bind(id)
        .execute(&mut *tx).await.map_err(err)?;
    tx.commit().await.map_err(err)?;
    Ok(id)
}

#[tauri::command]
pub async fn guardar_registro_ejecucion(
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    data: Value,
    status: String,
    message: Option<String>,
) -> Result<i64, String> {
    persist(&pool(&databases).await?, &data, &status, message.as_deref()).await
}

#[tauri::command]
pub async fn exportar_archivo_ejecucion(
    app: tauri::AppHandle,
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    id: i64,
    tipo: String,
    plantilla: Option<usize>,
    pdf: Option<Vec<u8>>,
) -> Result<String, String> {
    let pool = pool(&databases).await?;
    let row = sqlx::query(
        "SELECT registro_json,plan_json FROM Ejecucion WHERE idEjecucion=? AND activo=1",
    )
    .bind(id)
    .fetch_optional(&pool)
    .await
    .map_err(err)?
    .ok_or("La ejecución ya no está disponible.")?;
    let bytes = match tipo.as_str() {
        "pdf" => {
            let bytes = pdf.ok_or("Falta el PDF.")?;
            if !bytes.starts_with(b"%PDF-") || bytes.len() > 100_000_000 {
                return Err("Archivo PDF no válido.".into());
            }
            bytes
        }
        "svg" => {
            let index = plantilla.ok_or("Selecciona una plantilla.")?;
            let json: Option<String> = row
                .get::<Option<String>, _>("registro_json")
                .or(row.get("plan_json"));
            if let Some(json) = json {
                let data: Value = serde_json::from_str(&json).map_err(err)?;
                data["templates"][index]["svg"]
                    .as_str()
                    .ok_or("El plano no tiene SVG.")?
                    .as_bytes()
                    .to_vec()
            } else {
                sqlx::query_scalar::<_,String>("SELECT plano_svg_resultado FROM Lienzo WHERE idEjecucion=? AND activo=1 ORDER BY idLienzo LIMIT 1 OFFSET ?")
                    .bind(id).bind(index as i64).fetch_optional(&pool).await.map_err(err)?.ok_or("No se encontró el plano.")?.into_bytes()
            }
        }
        _ => return Err("Formato no permitido.".into()),
    };
    let root = app
        .path()
        .document_dir()
        .map_err(err)?
        .join("DoliOp Studio")
        .join("Reportes")
        .join(format!("Ejecucion-{id}"));
    std::fs::create_dir_all(&root).map_err(err)?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(err)?
        .as_nanos();
    let file = root.join(format!(
        "DoliOp-{id}-{}-{stamp}.{tipo}",
        plantilla
            .map(|n| format!("plano-{}", n + 1))
            .unwrap_or_else(|| "reporte".into())
    ));
    std::fs::write(&file, bytes).map_err(err)?;
    let path = file.to_string_lossy().to_string();
    if let Err(e) =
        sqlx::query("INSERT INTO ArchivoEjecucion(idEjecucion,tipo,plantilla,ruta) VALUES(?,?,?,?)")
            .bind(id)
            .bind(tipo)
            .bind(plantilla.map(|n| n as i64))
            .bind(&path)
            .execute(&pool)
            .await
    {
        let _ = std::fs::remove_file(&file);
        return Err(err(e));
    }
    Ok(path)
}

#[tauri::command]
pub async fn mostrar_archivo_ejecucion(
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    archivo: i64,
) -> Result<(), String> {
    let path: String = sqlx::query_scalar("SELECT ruta FROM ArchivoEjecucion WHERE idArchivo=?")
        .bind(archivo)
        .fetch_one(&pool(&databases).await?)
        .await
        .map_err(err)?;
    if !std::path::Path::new(&path).is_file() {
        return Err("El archivo fue movido o eliminado. Puedes volver a exportarlo.".into());
    }
    #[cfg(target_os = "windows")]
    std::process::Command::new("explorer.exe")
        .arg(format!("/select,{path}"))
        .spawn()
        .map_err(err)?;
    Ok(())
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
        for migration in [
            include_str!("../migrations/01_clean_schema.sql"),
            include_str!("../migrations/02_cut_plans.sql"),
            include_str!("../migrations/03_execution_history.sql"),
            include_str!("../migrations/04_unified_storage.sql"),
            include_str!("../migrations/05_legacy_history_identity.sql"),
            include_str!("../migrations/06_roll_consumption.sql"),
            include_str!("../migrations/07_excel_corte.sql"),
            include_str!("../migrations/08_textile_appearance.sql"),
            include_str!("../migrations/09_prearranged_svg.sql"),
        ] {
            sqlx::raw_sql(migration).execute(&db).await.unwrap();
        }
        db
    }
    fn data(uid: &str) -> Value {
        serde_json::json!({"uid":uid,"product":"Prenda con ñ","size":"T-M","requested":100,"engine":"svgnest","iterations":2,"spacing_mm":2,"rounded":false,"r15":false})
    }
    #[test]
    fn svg_analysis_preserves_unknown_garment_count_without_relaxing_production() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut d = data("svg-analysis");
            d["requested"] = serde_json::json!(0);
            assert!(persist(&db, &d, "EN_CURSO", None).await.is_err());
            d["source"] = serde_json::json!({"kind":"svg_importado","analysis_only":true});
            d["produced"] = serde_json::json!(0);
            d["templates"] = serde_json::json!([{"fabric":"principal","kind":"estandar","units":0,"repetitions":2,
                "width_mm":100,"height_mm":100,"cut_mm":100,"gross_width_cm":10,"gross_cut_cm":10,
                "svg":"<svg width=\"100mm\" height=\"100mm\"><path d=\"M0 0H10V10Z\"/></svg>"}]);
            persist(&db, &d, "EN_CURSO", None).await.unwrap();
            persist(&db, &d, "COMPLETADO", None).await.unwrap();
            assert_eq!(sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM MovimientoRollo").fetch_one(&db).await.unwrap(),0);
            d["uid"] = serde_json::json!("linked-zero");
            d["source"]["analysis_only"] = serde_json::json!(false);
            assert!(persist(&db, &d, "COMPLETADO", None).await.is_err());
        });
    }
    #[test]
    fn errors_and_cancellation_are_immutable_idempotent_records() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            for status in ["CANCELADO", "ERROR"] {
                let mut d = data(status);
                let id = persist(&db, &d, "EN_CURSO", None).await.unwrap();
                d["logs"] = serde_json::json!([{"ms":20,"message":"Error de geometría"}]);
                assert_eq!(
                    id,
                    persist(&db, &d, status, Some("Interrumpida"))
                        .await
                        .unwrap()
                );
                assert_eq!(
                    id,
                    persist(&db, &d, status, Some("Interrumpida"))
                        .await
                        .unwrap()
                );
                assert!(persist(&db, &d, "EN_CURSO", None).await.is_err());
                d["product"] = serde_json::json!("Sobrescrito");
                assert!(persist(&db, &d, status, None).await.is_err());
            }
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM v_reportes")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                2
            );
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM Rollo")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                0
            );
        });
    }
    #[test]
    fn refuses_incomplete_success_and_keeps_pending_input() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let d = data("incomplete");
            persist(&db, &d, "EN_CURSO", None).await.unwrap();
            assert!(persist(&db, &d, "COMPLETADO", None).await.is_err());
            assert_eq!(
                sqlx::query_scalar::<_, String>("SELECT estado FROM v_reportes")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                "EN_CURSO"
            );
        });
    }
    #[test]
    fn unrounded_history_rejects_extras_and_keeps_the_pending_record() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            let mut d = data("exact-counts");
            persist(&db, &d, "EN_CURSO", None).await.unwrap();
            d["produced"] = serde_json::json!(101);
            assert!(persist(&db, &d, "COMPLETADO", None)
                .await
                .unwrap_err()
                .contains("cantidad exacta"));
            assert_eq!(
                sqlx::query_scalar::<_, String>("SELECT estado_registro FROM Ejecucion")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                "EN_CURSO"
            );
        });
    }
    #[test]
    fn history_does_not_limit_records_to_fifty_and_preserves_legacy() {
        tauri::async_runtime::block_on(async {
            let db = database().await;
            sqlx::query("INSERT INTO Ejecucion(motor,estado) VALUES('svgnest','COMPLETADO')")
                .execute(&db)
                .await
                .unwrap();
            for i in 0..61 {
                persist(&db, &data(&format!("record-{i}")), "ERROR", Some("Prueba"))
                    .await
                    .unwrap();
            }
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM v_reportes")
                    .fetch_one(&db)
                    .await
                    .unwrap(),
                62
            );
            let ids = sqlx::query_scalar::<_, i64>(
                "SELECT id FROM v_reportes ORDER BY id LIMIT 15 OFFSET 60",
            )
            .fetch_all(&db)
            .await
            .unwrap();
            assert_eq!(ids.len(), 2);
        });
    }
}
