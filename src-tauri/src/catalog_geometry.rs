//! Compare-and-swap legacy geometry repairs; preserve every original row for traceability.
use serde::Deserialize;
use sqlx::{Row, SqlitePool};

#[derive(Deserialize)]
pub struct Repair {
    id: i64,
    expected_path: String,
    path: String,
    viewbox: String,
    svg: String,
}
pub async fn apply(pool: &SqlitePool, repairs: Vec<Repair>) -> Result<usize, String> {
    let mut tx=pool.begin().await.map_err(|e|e.to_string())?;
    let mut count=0;
    for repair in repairs {
        let bounds: Vec<f64>=repair.viewbox.split_whitespace().filter_map(|n|n.parse::<f64>().ok()).collect();
        if repair.path.is_empty() || repair.path.len()>2_000_000 || !repair.svg.starts_with("<svg")
            || bounds.len()!=4 || !bounds.iter().all(|n|n.is_finite()) || bounds[2]<=0.0 || bounds[3]<=0.0 {
            return Err("La geometría reparada no es válida.".into());
        }
        let row=sqlx::query("SELECT svgPath,svg_viewbox,svg_contenido,preview_invertido,Ancho,Alto FROM Molde WHERE idMolde=? AND activo=1 AND geometria_version=0")
            .bind(repair.id).fetch_optional(&mut *tx).await.map_err(|e|e.to_string())?;
        let Some(row)=row else {continue};
        let old: String=row.get::<Option<String>,_>("svgPath").unwrap_or_default();
        if old!=repair.expected_path {continue;}
        let before=serde_json::json!({"svgPath":old,"svg_viewbox":row.get::<Option<String>,_>("svg_viewbox"),
            "svg_contenido":row.get::<Option<String>,_>("svg_contenido"),"preview_invertido":row.get::<i64,_>("preview_invertido"),
            "Ancho":row.get::<Option<f64>,_>("Ancho"),"Alto":row.get::<Option<f64>,_>("Alto")});
        let after=serde_json::json!({"svgPath":repair.path,"svg_viewbox":repair.viewbox,"svg_contenido":repair.svg,"preview_invertido":false});
        sqlx::query("INSERT INTO MoldeGeometriaRevision(idMolde,version,anterior_json,nuevo_json) VALUES(?,1,?,?)")
            .bind(repair.id).bind(before.to_string()).bind(after.to_string()).execute(&mut *tx).await.map_err(|e|e.to_string())?;
        sqlx::query("UPDATE Molde SET svgPath=?,svg_viewbox=?,svg_contenido=?,preview_invertido=0,geometria_version=1 WHERE idMolde=?")
            .bind(&repair.path).bind(&repair.viewbox).bind(&repair.svg).bind(repair.id).execute(&mut *tx).await.map_err(|e|e.to_string())?;
        count+=1;
    }
    tx.commit().await.map_err(|e|e.to_string())?;
    Ok(count)
}

#[cfg(test)]
#[path="catalog_geometry_tests.rs"]
mod tests;
#[tauri::command]
pub async fn reparar_geometria_catalogo(app: tauri::AppHandle,repairs: Vec<Repair>) -> Result<usize,String> {
    use tauri::Manager;
    let pool=crate::execution_history::pool(&app.state::<tauri_plugin_sql::DbInstances>()).await?;
    apply(&pool,repairs).await
}
