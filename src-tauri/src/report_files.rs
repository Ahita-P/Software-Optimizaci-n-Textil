//! Preview reads only registered PDFs. Saving requires a native destination chosen by the user.
use sqlx::{Row, SqlitePool};
use std::path::{Path, PathBuf};
use tauri_plugin_dialog::DialogExt;

const MAX_PDF_BYTES: usize = 100_000_000;

fn valid_pdf(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_PDF_BYTES || !bytes.starts_with(b"%PDF-") {
        return Err("El archivo no es un PDF válido o supera los 100 MB.".into());
    }
    Ok(())
}

fn pdf_path(mut path: PathBuf) -> Result<PathBuf, String> {
    match path.extension().and_then(|s| s.to_str()) {
        None => {
            path.set_extension("pdf");
        }
        Some(ext) if ext.eq_ignore_ascii_case("pdf") => {}
        _ => return Err("Selecciona un archivo con extensión .pdf.".into()),
    }
    Ok(path)
}

fn write_pdf(path: &Path, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let parent = path.parent().ok_or("Selecciona una carpeta de destino.")?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let temp = parent.join(format!(".doliop-{}-{stamp}.tmp", std::process::id()));
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(|e| format!("No se pudo crear el PDF: {e}"))?;
    let result = file.write_all(bytes).and_then(|_| file.sync_all());
    drop(file);
    let result = result.and_then(|_| std::fs::rename(&temp, path));
    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    result.map_err(|e| format!("No se pudo guardar el PDF; el archivo anterior se conserva: {e}"))
}

async fn register(pool: &SqlitePool, id: i64, path: &Path) -> Result<(), String> {
    sqlx::query("INSERT INTO ArchivoEjecucion(idEjecucion,tipo,ruta) SELECT ?,'pdf',? WHERE NOT EXISTS (SELECT 1 FROM ArchivoEjecucion WHERE idEjecucion=? AND tipo='pdf' AND ruta=?)")
        .bind(id).bind(path.to_string_lossy().as_ref()).bind(id).bind(path.to_string_lossy().as_ref())
        .execute(pool).await.map_err(|e| format!("El PDF se guardó, pero no se pudo vincular al historial: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn guardar_pdf_ejecucion(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    id: i64,
    pdf: Vec<u8>,
) -> Result<Option<String>, String> {
    valid_pdf(&pdf)?;
    let pool = crate::execution_history::pool(&databases).await?;
    let exists: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM Ejecucion WHERE idEjecucion=? AND activo=1")
            .bind(id)
            .fetch_one(&pool)
            .await
            .map_err(|e| e.to_string())?;
    if exists != 1 {
        return Err("La ejecución ya no está disponible.".into());
    }
    let chosen = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_parent(&window)
            .set_title("Guardar reporte PDF")
            .add_filter("Documento PDF", &["pdf"])
            .set_file_name(format!("DoliOp-reporte-{id}.pdf"))
            .blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let selected = chosen.into_path().map_err(|e| e.to_string())?;
    let path = pdf_path(selected.clone())?;
    if path != selected && path.exists() {
        return Err("Ese PDF ya existe. Selecciona su nombre completo para confirmar que deseas reemplazarlo.".into());
    }
    let dest = path.clone();
    tauri::async_runtime::spawn_blocking(move || write_pdf(&dest, &pdf))
        .await
        .map_err(|e| e.to_string())??;
    register(&pool, id, &path).await?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn leer_pdf_ejecucion(
    databases: tauri::State<'_, tauri_plugin_sql::DbInstances>,
    archivo: i64,
) -> Result<tauri::ipc::Response, String> {
    let pool = crate::execution_history::pool(&databases).await?;
    let row = sqlx::query("SELECT a.ruta FROM ArchivoEjecucion a JOIN Ejecucion e ON e.idEjecucion=a.idEjecucion WHERE a.idArchivo=? AND a.tipo='pdf' AND e.activo=1")
        .bind(archivo).fetch_optional(&pool).await.map_err(|e| e.to_string())?
        .ok_or("No se encontró este PDF en el historial.")?;
    let path: String = row.get("ruta");
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        use std::io::Read;
        let file = std::fs::File::open(path).map_err(|_| {
            "El PDF fue movido o eliminado. Puedes generar el reporte de nuevo.".to_string()
        })?;
        if file.metadata().map_err(|e| e.to_string())?.len() > MAX_PDF_BYTES as u64 {
            return Err("El PDF supera los 100 MB.".into());
        }
        let mut bytes = Vec::new();
        file.take(MAX_PDF_BYTES as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|e| e.to_string())?;
        valid_pdf(&bytes)?;
        Ok::<_, String>(bytes)
    })
    .await
    .map_err(|e| e.to_string())??;
    Ok(tauri::ipc::Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_pdf_files_are_accepted() {
        assert!(valid_pdf(b"%PDF-1.7\n").is_ok());
        assert!(valid_pdf(b"<svg/>").is_err());
        assert_eq!(
            pdf_path("reporte".into()).unwrap(),
            PathBuf::from("reporte.pdf")
        );
        assert_eq!(
            pdf_path("reporte.PDF".into()).unwrap(),
            PathBuf::from("reporte.PDF")
        );
        assert!(pdf_path("archivo.exe".into()).is_err());
    }
    #[test]
    fn writes_complete_files_and_removes_temporary_files_after_errors() {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root =
            std::env::temp_dir().join(format!("doliop-pdf-test-{}-{stamp}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let file = root.join("reporte.pdf");
        std::fs::write(&file, b"previous").unwrap();
        write_pdf(&file, b"%PDF-1.7\ncomplete").unwrap();
        assert_eq!(std::fs::read(&file).unwrap(), b"%PDF-1.7\ncomplete");
        let directory = root.join("locked.pdf");
        std::fs::create_dir(&directory).unwrap();
        assert!(write_pdf(&directory, b"%PDF-1.7").is_err());
        assert!(directory.is_dir());
        assert_eq!(std::fs::read_dir(&root).unwrap().count(), 2);
        std::fs::remove_file(file).unwrap();
        std::fs::remove_dir(directory).unwrap();
        std::fs::remove_dir(root).unwrap();
    }
    #[test]
    fn saving_again_to_the_same_path_keeps_one_history_attachment() {
        tauri::async_runtime::block_on(async {
            let pool = sqlx::sqlite::SqlitePoolOptions::new()
                .max_connections(1)
                .connect("sqlite::memory:")
                .await
                .unwrap();
            sqlx::raw_sql(
                "CREATE TABLE ArchivoEjecucion(idEjecucion INTEGER,tipo TEXT,ruta TEXT);",
            )
            .execute(&pool)
            .await
            .unwrap();
            register(&pool, 3, Path::new("reporte.pdf")).await.unwrap();
            register(&pool, 3, Path::new("reporte.pdf")).await.unwrap();
            register(&pool, 4, Path::new("otro.pdf")).await.unwrap();
            assert_eq!(
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM ArchivoEjecucion")
                    .fetch_one(&pool)
                    .await
                    .unwrap(),
                2
            );
        });
    }
}
