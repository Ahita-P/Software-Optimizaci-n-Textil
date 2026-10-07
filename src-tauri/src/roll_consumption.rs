//! Confirm physical cuts atomically. Layout calculation and saving never consume stock.
use serde::Serialize;
use sqlx::{Row, Sqlite, SqlitePool, Transaction};
use tauri::Emitter;

#[derive(Debug, Serialize)]
pub struct RollCut {
    pub roll_id: i64,
    pub material: String,
    pub lot: String,
    pub meters: f64,
    pub before: f64,
    pub after: f64,
}
#[derive(Debug, Serialize)]
pub struct CutStatus {
    pub id: i64,
    pub confirmed: bool,
    pub confirmed_at: Option<String>,
    pub can_confirm: bool,
    pub reason: Option<String>,
    pub rolls: Vec<RollCut>,
}
fn sql_error(error: sqlx::Error) -> String { format!("Inventario SQLite: {error}") }

async fn status(tx: &mut Transaction<'_, Sqlite>, id: i64) -> Result<CutStatus, String> {
    let execution = sqlx::query("SELECT plan_json,COALESCE(estado_registro,estado) AS status FROM Ejecucion WHERE idEjecucion=? AND activo=1")
        .bind(id).fetch_optional(&mut **tx).await.map_err(sql_error)?
        .ok_or("La ejecución ya no está disponible.")?;
    let receipt = sqlx::query("SELECT * FROM MovimientoRollo WHERE idEjecucion=? ORDER BY idRollo")
        .bind(id).fetch_all(&mut **tx).await.map_err(sql_error)?;
    if !receipt.is_empty() {
        return Ok(CutStatus { id, confirmed: true, can_confirm: false, reason: None,
            confirmed_at: Some(receipt[0].get("confirmado_en")),
            rolls: receipt.iter().map(|r| RollCut { roll_id:r.get("idRollo"), material:r.get("material_nombre"),
                lot:r.get("lote"), meters:r.get("metros"), before:r.get("restante_antes"), after:r.get("restante_despues") }).collect() });
    }
    let mut result = CutStatus { id, confirmed:false, confirmed_at:None, can_confirm:false, reason:None, rolls:vec![] };
    if execution.get::<String,_>("status") != "COMPLETADO" {
        result.reason=Some("El cálculo debe terminar y guardarse antes de confirmar el corte.".into());
        return Ok(result);
    }
    if execution.get::<Option<String>,_>("plan_json").is_none() {
        result.reason=Some("Primero guarda el plan y selecciona el rollo de cada tela.".into());
        return Ok(result);
    }
    let bindings:serde_json::Value=serde_json::from_str(&execution.get::<String,_>("plan_json")).map_err(|_|"La vinculación del plan no se puede leer.")?;
    let links=bindings["bindings"].as_array().ok_or("El plan no conserva la vinculación de sus telas.")?;
    let rows = sqlx::query("SELECT l.idRollo,MAX(l.ancho_bruto_cm) AS width,GROUP_CONCAT(DISTINCT l.fabric_id) AS fabrics,
        SUM(l.largo_bruto_corte_cm*l.repeticiones_capas/100.0) AS meters,
        MIN(CASE WHEN l.ancho_bruto_cm>0 AND l.largo_bruto_corte_cm>0 AND l.repeticiones_capas>0
            AND l.repeticiones_capas=CAST(l.repeticiones_capas AS INTEGER) THEN 1 ELSE 0 END) AS valid,
        r.restante,r.anchoRollo,r.activo,r.estado,r.idMaterial,r.clave_local AS roll_key,COALESCE(r.lote,'') AS lote,m.nombre,m.clave_local AS material_key,m.activo AS material_active
        FROM Lienzo l JOIN Rollo r ON r.idRollo=l.idRollo JOIN Material m ON m.idMaterial=r.idMaterial
        WHERE l.idEjecucion=? AND l.activo=1 GROUP BY l.idRollo ORDER BY l.idRollo")
        .bind(id).fetch_all(&mut **tx).await.map_err(sql_error)?;
    if rows.is_empty() { result.reason=Some("Este registro no contiene lienzos vinculados a rollos.".into()); return Ok(result); }
    for row in rows {
        let meters=row.get::<Option<f64>,_>("meters").unwrap_or(f64::NAN);
        let width=row.get::<Option<f64>,_>("width").unwrap_or(f64::NAN);
        let before:f64=row.get("restante");
        let roll_id:i64=row.get("idRollo");
        let lot:String=row.get("lote");
        let label=if lot.is_empty(){format!("Rollo #{roll_id}")}else{lot.clone()};
        let matching=row.get::<String,_>("fabrics").split(',').all(|fabric|links.iter().any(|link|{
            let material=&link["material"];
            let roll=&link["roll"];
            link["fabric"].as_str()==Some(fabric)
                && (roll["sql_id"].as_i64()==Some(roll_id) || (roll["sql_id"].is_null()&&roll["key"].as_str().is_some_and(|key|Some(key)==row.get::<Option<String>,_>("roll_key").as_deref())))
                && (material["sql_id"].as_i64()==Some(row.get("idMaterial")) || (material["sql_id"].is_null()&&material["key"].as_str().is_some_and(|key|Some(key)==row.get::<Option<String>,_>("material_key").as_deref())))
        }));
        let reason=if !matching{
            Some(format!("{label} cambió de material o vinculación desde que se guardó el plan. No se descontó tela."))
        }else if row.get::<i64,_>("valid")!=1 || !meters.is_finite() || !width.is_finite() || meters<=0.0 {
            Some("Las medidas de este plan no permiten calcular un consumo real. Genera un nuevo plan.".into())
        } else if row.get::<i64,_>("activo")!=1 || row.get::<i64,_>("material_active")!=1 || row.get::<String,_>("estado")=="agotado" {
            Some(format!("{label} ya no está disponible para cortar."))
        } else if row.get::<f64,_>("anchoRollo")+0.000001<width {
            Some(format!("{label} no cubre el ancho útil más los márgenes ({width:.2} cm)."))
        } else if !before.is_finite() || before+0.000001<meters {
            Some(format!("{label}: se necesitan {meters:.3} m y quedan {before:.3} m. No se descontó tela."))
        } else {None};
        if result.reason.is_none(){result.reason=reason;}
        result.rolls.push(RollCut {roll_id,material:row.get("nombre"),lot,meters,before,after:(before-meters).max(0.0)});
    }
    result.can_confirm=result.reason.is_none();
    Ok(result)
}

pub async fn preview(pool:&SqlitePool,id:i64)->Result<CutStatus,String>{
    let mut tx=pool.begin().await.map_err(sql_error)?;
    let result=status(&mut tx,id).await;
    tx.rollback().await.map_err(sql_error)?;
    result
}
pub async fn confirm(pool:&SqlitePool,id:i64)->Result<CutStatus,String>{
    let mut tx=pool.begin_with("BEGIN IMMEDIATE").await.map_err(sql_error)?;
    let operation=async {
        let result=status(&mut tx,id).await?;
        if result.confirmed{return Ok(result);}
        if !result.can_confirm{return Err(result.reason.unwrap_or("Este corte no está listo.".into()));}
        for roll in &result.rolls {
            sqlx::query("UPDATE Rollo SET restante=?,estado=? WHERE idRollo=?")
                .bind(roll.after).bind(if roll.after==0.0 {"agotado"}else{"en_uso"}).bind(roll.roll_id)
                .execute(&mut *tx).await.map_err(sql_error)?;
            sqlx::query("INSERT INTO MovimientoRollo(idEjecucion,idRollo,material_nombre,lote,metros,restante_antes,restante_despues) VALUES(?,?,?,?,?,?,?)")
                .bind(id).bind(roll.roll_id).bind(&roll.material).bind(&roll.lot).bind(roll.meters).bind(roll.before).bind(roll.after)
                .execute(&mut *tx).await.map_err(sql_error)?;
        }
        status(&mut tx,id).await
    }.await;
    match operation {Ok(result)=>{tx.commit().await.map_err(sql_error)?;Ok(result)},Err(error)=>{tx.rollback().await.map_err(sql_error)?;Err(error)}}
}
async fn pool(databases:&tauri_plugin_sql::DbInstances)->Result<SqlitePool,String>{
    let dbs=databases.0.read().await;
    let tauri_plugin_sql::DbPool::Sqlite(pool)=dbs.get("sqlite:doliop.db").ok_or("Primero conecta SQLite.")?;
    Ok(pool.clone())
}
#[tauri::command]
pub async fn consultar_consumo_corte(databases:tauri::State<'_,tauri_plugin_sql::DbInstances>,id:i64)->Result<CutStatus,String>{
    preview(&pool(&databases).await?,id).await
}
#[tauri::command]
pub async fn confirmar_corte(app:tauri::AppHandle,databases:tauri::State<'_,tauri_plugin_sql::DbInstances>,id:i64)->Result<CutStatus,String>{
    let receipt=confirm(&pool(&databases).await?,id).await?;
    let _=app.emit("doliop-inventory-changed",id);
    Ok(receipt)
}
#[cfg(test)]
#[path="roll_consumption_tests.rs"]
mod tests;
