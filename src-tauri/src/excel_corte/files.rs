use super::registry::hash;
use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
};

pub fn read(path: &Path) -> Result<Vec<u8>, String> {
    if !path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("xlsx"))
    {
        return Err("Selecciona un archivo .xlsx. No se modifican libros con macros.".into());
    }
    let file=fs::File::open(path).map_err(|e|format!("No se puede abrir el Excel. Comprueba su ubicación y cierra el archivo si está bloqueado: {e}"))?;
    if file.metadata().map_err(super::package::err)?.len() > 100_000_000 {
        return Err("El Excel supera 100 MB.".into());
    }
    let mut bytes = vec![];
    file.take(100_000_001)
        .read_to_end(&mut bytes)
        .map_err(super::package::err)?;
    if !bytes.starts_with(b"PK") {
        return Err("El archivo no es un Excel .xlsx válido o está cifrado.".into());
    }
    Ok(bytes)
}
pub fn unchanged(path: &Path, expected: &str) -> Result<(), String> {
    if hash(&read(path)?) != expected {
        return Err("El Excel cambió desde que se abrió la vista previa. Vuelve a seleccionarlo para conservar los cambios recientes.".into());
    }
    Ok(())
}
pub fn write(path: &Path, bytes: &[u8], expected: Option<&str>) -> Result<Option<PathBuf>, String> {
    let root = path.parent().ok_or("Selecciona una carpeta de destino.")?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(super::package::err)?
        .as_nanos();
    let temp = root.join(format!(".doliop-corte-{}-{stamp}.tmp", std::process::id()));
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(|e| format!("No se pudo crear el Excel: {e}"))?;
    let result = file.write_all(bytes).and_then(|_| file.sync_all());
    drop(file);
    if let Err(e) = result {
        let _ = fs::remove_file(&temp);
        return Err(super::package::err(e));
    }
    let backup = if let Some(expected) = expected {
        if let Err(e) = unchanged(path, expected) {
            let _ = fs::remove_file(&temp);
            return Err(e);
        }
        let backup = root.join(format!(
            "{}.doliop-{stamp}.bak",
            path.file_name()
                .ok_or("Falta el nombre del Excel.")?
                .to_string_lossy()
        ));
        if let Err(e) = fs::copy(path, &backup) {
            let _ = fs::remove_file(&temp);
            return Err(format!("No se pudo crear una copia de recuperación: {e}"));
        }
        Some(backup)
    } else {
        if path.exists() {
            let _ = fs::remove_file(&temp);
            return Err("Ese Excel ya existe. Ábrelo como destino o elige un nombre nuevo para conservarlo.".into());
        }
        None
    };
    // A replacement never removes the old destination before the completed temporary file exists.
    if let Err(e) = fs::rename(&temp, path) {
        let _ = fs::remove_file(&temp);
        return Err(format!("No se pudo actualizar el Excel. Cierra el libro y reintenta; se conserva la versión anterior: {e}"));
    }
    Ok(backup)
}
