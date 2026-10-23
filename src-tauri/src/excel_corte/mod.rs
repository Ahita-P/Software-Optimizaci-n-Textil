//! Local Excel export; all execution facts and receipts belong to the central SQLite database.
mod catalog;
mod files;
#[cfg(test)]
mod identity_tests;
mod package;
mod registry;
mod sheet;
mod styles;
mod tables;
#[cfg(test)]
mod tests;
pub mod viewer;
mod viewer_data;
mod viewer_styles;
#[cfg(test)]
mod viewer_tests;

use catalog::Catalog;
use serde::Serialize;
use sqlx::SqlitePool;
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};
use tauri_plugin_dialog::DialogExt;

#[derive(Clone)]
struct Source {
    path: PathBuf,
    bytes: Vec<u8>,
    token: String,
    hash: String,
}
#[derive(Default)]
pub struct Runtime {
    source: Mutex<Option<Source>>,
    viewer: Mutex<Option<std::sync::Arc<viewer_data::Session>>>,
    busy: AtomicBool,
}
struct Busy<'a>(&'a AtomicBool);
impl Drop for Busy<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}
fn acquire(runtime: &Runtime) -> Result<Busy<'_>, String> {
    runtime
        .busy
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .map_err(|_| "Hay otra operación de Corte en curso. Espera a que termine.")?;
    Ok(Busy(&runtime.busy))
}
#[derive(Serialize)]
pub struct Preview {
    token: String,
    path: String,
    hash: String,
    catalogs: Vec<Catalog>,
    existing: Vec<sheet::Record>,
    suggestions: serde_json::Value,
    has_corte: bool,
}
#[derive(Serialize)]
pub struct Saved {
    pub path: String,
    pub rows: usize,
    pub confirmed: bool,
    pub backup: Option<String>,
}

async fn inspect(runtime: &Runtime, pool: &SqlitePool, path: PathBuf) -> Result<Preview, String> {
    let source_path = path.clone();
    let (bytes, catalogs, existing, has_corte) = tauri::async_runtime::spawn_blocking(move || {
        let bytes = files::read(&source_path)?;
        let book = package::Book::read(&bytes)?;
        let catalogs = catalog::catalogs(&book)?;
        let managed = catalog::managed_rows(&book)?;
        let existing = managed
            .as_ref()
            .map(sheet::read_records)
            .transpose()?
            .unwrap_or_default();
        Ok::<_, String>((bytes, catalogs, existing, managed.is_some()))
    })
    .await
    .map_err(package::err)??;
    let hash = registry::hash(&bytes);
    let token = format!("{}-{:?}", &hash[..16], std::time::SystemTime::now());
    let path_string = path.to_string_lossy().into_owned();
    let suggestions = registry::suggestions(pool, &path_string).await?;
    *runtime
        .source
        .lock()
        .map_err(|_| "No se puede abrir la sesión de Corte.")? = Some(Source {
        path,
        bytes,
        token: token.clone(),
        hash: hash.clone(),
    });
    Ok(Preview {
        token,
        path: path_string,
        hash,
        catalogs,
        existing,
        suggestions,
        has_corte,
    })
}
#[tauri::command]
pub async fn corte_contexto(
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    id: i64,
) -> Result<registry::Context, String> {
    registry::context(&crate::execution_history::pool(&databases).await?, id).await
}
#[tauri::command]
pub async fn corte_abrir_excel(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    runtime: tauri::State<'_, Runtime>,
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    reuse: bool,
) -> Result<Option<Preview>, String> {
    let _busy = acquire(&runtime)?;
    let pool = crate::execution_history::pool(&databases).await?;
    let path = if reuse {
        let path:Option<String>=sqlx::query_scalar("SELECT json_extract(valor_json,'$') FROM Configuracion WHERE clave='corte.ultimo_archivo'").fetch_optional(&pool).await.map_err(package::err)?;
        Some(PathBuf::from(path.ok_or(
            "Todavía no hay un Excel registrado. Selecciona el catálogo.",
        )?))
    } else {
        tauri::async_runtime::spawn_blocking(move || {
            app.dialog()
                .file()
                .set_parent(&window)
                .set_title("Seleccionar catálogo Excel para Corte")
                .add_filter("Libro de Excel", &["xlsx"])
                .blocking_pick_file()
        })
        .await
        .map_err(package::err)?
        .map(|p| p.into_path().map_err(package::err))
        .transpose()?
    };
    let Some(path) = path else {
        return Ok(None);
    };
    inspect(&runtime, &pool, path).await.map(Some)
}
fn compose(
    source: &Source,
    context: &registry::Context,
    selections: &[registry::Selection],
) -> Result<(Vec<u8>, Vec<sheet::Record>), String> {
    let mut book = package::Book::read(&source.bytes)?;
    let catalogs = catalog::catalogs(&book)?;
    for s in selections {
        catalog::resolve(&catalogs, &s.choice)?;
    }
    let wb = book.xml("xl/workbook.xml")?;
    let doc = package::parse(&wb)?;
    let date1904 = doc.descendants().any(|n| {
        n.has_tag_name("workbookPr") && matches!(n.attribute("date1904"), Some("1" | "true"))
    });
    let previous = catalog::managed_rows(&book)?
        .as_ref()
        .map(sheet::read_records)
        .transpose()?
        .unwrap_or_default();
    let mut incoming = registry::records(context, selections, date1904)?;
    let previous_lots: std::collections::HashSet<_> = previous
        .iter()
        .filter(|r| r.execution == context.execution)
        .map(|r| r.lot.clone())
        .collect();
    if previous_lots.len() > 1 {
        return Err("La ejecución tiene lotes contradictorios en Corte. Se conserva el archivo; revisa sus registros.".into());
    }
    if let Some(lot) = previous_lots.into_iter().next() {
        for record in &mut incoming {
            record.lot = lot.clone();
        }
    }
    let lot = incoming
        .first()
        .ok_or("No hay prendas completas para registrar.")?
        .lot
        .clone();
    let records = sheet::upsert(previous, &incoming)?;
    sheet::render(&mut book, &catalogs, &records, &lot)?;
    let bytes = book.write()?;
    let check = package::Book::read(&bytes)?;
    let checked =
        sheet::read_records(&catalog::managed_rows(&check)?.ok_or("No se pudo comprobar Corte.")?)?;
    if checked.len() != records.len() {
        return Err("La verificación del libro no coincide. Se conserva el Excel anterior.".into());
    }
    Ok((bytes, incoming))
}
#[tauri::command]
pub async fn corte_guardar_excel(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    runtime: tauri::State<'_, Runtime>,
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    id: i64,
    token: String,
    selections: Vec<registry::Selection>,
    confirmed: bool,
) -> Result<Option<Saved>, String> {
    let _busy = acquire(&runtime)?;
    let source = runtime
        .source
        .lock()
        .map_err(|_| "No se puede leer la sesión de Corte.")?
        .clone()
        .filter(|s| s.token == token)
        .ok_or("La vista previa ya no está vigente. Selecciona otra vez el Excel.")?;
    let pool = crate::execution_history::pool(&databases).await?;
    let context = registry::context(&pool, id).await?;
    if context.confirmed != confirmed {
        return Err("La confirmación de este corte cambió. Vuelve a abrir Registrar en Corte para revisar las cantidades.".into());
    }
    let input = source.clone();
    let context_id = context.execution;
    let chosen = selections.clone();
    let (bytes, records) = tauri::async_runtime::spawn_blocking(move || {
        files::unchanged(&input.path, &input.hash)?;
        compose(&input, &context, &chosen)
    })
    .await
    .map_err(package::err)??;
    let has_corte = package::Book::read(&source.bytes)?.corte_path().is_some();
    let target = if has_corte {
        source.path.clone()
    } else {
        let name = format!(
            "{}-Corte.xlsx",
            source
                .path
                .file_stem()
                .unwrap_or_default()
                .to_string_lossy()
        );
        let selected = tauri::async_runtime::spawn_blocking(move || {
            app.dialog()
                .file()
                .set_parent(&window)
                .set_title("Guardar copia del catálogo con Corte")
                .add_filter("Libro de Excel", &["xlsx"])
                .set_file_name(name)
                .blocking_save_file()
        })
        .await
        .map_err(package::err)?;
        let Some(selected) = selected else {
            return Ok(None);
        };
        let mut path = selected.into_path().map_err(package::err)?;
        if path.extension().is_none() {
            path.set_extension("xlsx");
        }
        if !path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("xlsx"))
        {
            return Err("Guarda el libro con extensión .xlsx.".into());
        }
        if path == source.path || path.exists() {
            return Err("Elige un nombre nuevo para conservar el catálogo original. Para actualizar un libro existente, selecciónalo primero como destino.".into());
        }
        path
    };
    let path = target.to_string_lossy().into_owned();
    let lot = &records
        .first()
        .ok_or("No hay detalles para registrar.")?
        .lot;
    let file = registry::prepare(&pool, &path, id, &lot, &records, &source.hash).await?;
    let output_hash = registry::hash(&bytes);
    let expected = if has_corte {
        Some(source.hash.clone())
    } else {
        None
    };
    let target_copy = target.clone();
    let backup = tauri::async_runtime::spawn_blocking(move || {
        files::unchanged(&source.path, &source.hash)?;
        files::write(&target_copy, &bytes, expected.as_deref())
    })
    .await
    .map_err(package::err)??;
    registry::finish(&pool,file,context_id,&path,&output_hash,&selections).await.map_err(|e|format!("El Excel se guardó. No se pudo cerrar su recibo en SQLite; vuelve a seleccionarlo y reintenta para reconciliarlo sin duplicar cantidades. {e}"))?;
    *runtime
        .source
        .lock()
        .map_err(|_| "El Excel está guardado; vuelve a seleccionarlo para continuar.")? = None;
    Ok(Some(Saved {
        path,
        rows: records.len(),
        confirmed,
        backup: backup.map(|p| p.to_string_lossy().into_owned()),
    }))
}
