use super::{
    files, package,
    viewer_data::{Page, Session, Sheet},
    Runtime,
};
use serde::Serialize;
use std::{path::PathBuf, sync::Arc};
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize)]
pub struct Opened {
    token: String,
    path: String,
    sheets: Vec<Sheet>,
    date1904: bool,
}
#[tauri::command]
pub async fn excel_abrir_visor(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    runtime: tauri::State<'_, Runtime>,
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    reuse: bool,
    source_token: Option<String>,
) -> Result<Option<Opened>, String> {
    let _busy = super::acquire(&runtime)?;
    let input = if let Some(token) = source_token {
        let source = runtime
            .source
            .lock()
            .map_err(|_| "No se puede leer el Excel seleccionado.")?
            .clone()
            .filter(|s| s.token == token)
            .ok_or("Selecciona otra vez el Excel para abrir su vista previa.")?;
        Some((source.path, Some(source.bytes)))
    } else {
        let path = if reuse {
            let pool = crate::execution_history::pool(&databases).await?;
            let p:Option<String>=sqlx::query_scalar("SELECT json_extract(valor_json,'$') FROM Configuracion WHERE clave='corte.ultimo_archivo'").fetch_optional(&pool).await.map_err(package::err)?;
            Some(PathBuf::from(
                p.ok_or("Selecciona un libro Excel para comenzar.")?,
            ))
        } else {
            tauri::async_runtime::spawn_blocking(move || {
                app.dialog()
                    .file()
                    .set_parent(&window)
                    .set_title("Visualizar libro Excel")
                    .add_filter("Libro de Excel", &["xlsx"])
                    .blocking_pick_file()
            })
            .await
            .map_err(package::err)?
            .map(|p| p.into_path().map_err(package::err))
            .transpose()?
        };
        path.map(|p| (p, None))
    };
    let Some((path, bytes)) = input else {
        return Ok(None);
    };
    let session = tauri::async_runtime::spawn_blocking(move || {
        let bytes = bytes.map(Ok).unwrap_or_else(|| files::read(&path))?;
        Session::new(&bytes, path.to_string_lossy().into_owned())
    })
    .await
    .map_err(package::err)??;
    let result = Opened {
        token: session.token.clone(),
        path: session.path.clone(),
        sheets: session.sheets.clone(),
        date1904: session.date1904,
    };
    *runtime
        .viewer
        .lock()
        .map_err(|_| "No se pudo abrir el visor.")? = Some(Arc::new(session));
    Ok(Some(result))
}
#[tauri::command]
pub async fn excel_hoja_visor(
    runtime: tauri::State<'_, Runtime>,
    token: String,
    index: usize,
    offset: usize,
    query: String,
) -> Result<Page, String> {
    if query.len() > 500 {
        return Err("La búsqueda admite hasta 500 caracteres.".into());
    }
    let session = runtime
        .viewer
        .lock()
        .map_err(|_| "No se puede leer el visor.")?
        .clone()
        .filter(|s| s.token == token)
        .ok_or("Vuelve a abrir el libro Excel.")?;
    tauri::async_runtime::spawn_blocking(move || session.page(index, offset, &query))
        .await
        .map_err(package::err)?
}
#[tauri::command]
pub fn excel_cerrar_visor(runtime: tauri::State<'_, Runtime>, token: String) -> Result<(), String> {
    let mut session = runtime
        .viewer
        .lock()
        .map_err(|_| "No se puede cerrar el visor.")?;
    if session.as_ref().is_some_and(|s| s.token == token) {
        *session = None;
    }
    Ok(())
}
