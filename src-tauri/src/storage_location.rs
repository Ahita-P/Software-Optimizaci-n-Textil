use std::path::{Path, PathBuf};
use tauri::Manager;

fn inside_package(executable: &Path, package: &Path) -> bool {
    let normalize = |path: &Path| path.to_string_lossy().replace('\\', "/").to_lowercase();
    let root = normalize(package);
    normalize(executable).starts_with(&(root.trim_end_matches('/').to_owned() + "/"))
}

#[cfg(windows)]
fn current_package_path() -> Result<Option<PathBuf>, String> {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentPackagePath(length: *mut u32, path: *mut u16) -> i32;
    }
    const NO_PACKAGE: i32 = 15700;
    const INSUFFICIENT_BUFFER: i32 = 122;
    let mut length = 0;
    // The Windows API reports the required UTF-16 buffer length, including its terminator.
    let result = unsafe { GetCurrentPackagePath(&mut length, std::ptr::null_mut()) };
    if result == NO_PACKAGE { return Ok(None); }
    if result != INSUFFICIENT_BUFFER || length == 0 {
        return Err(format!("No se pudo comprobar el perfil de almacenamiento de Windows ({result})."));
    }
    let mut buffer = vec![0u16; length as usize];
    let result = unsafe { GetCurrentPackagePath(&mut length, buffer.as_mut_ptr()) };
    if result != 0 { return Err(format!("No se pudo comprobar el perfil de Windows ({result}).")); }
    let end = buffer.iter().position(|v| *v == 0).unwrap_or(buffer.len());
    let path = String::from_utf16(&buffer[..end]).map_err(|_| "La ruta del perfil de Windows no se puede leer.")?;
    Ok(Some(PathBuf::from(path)))
}

#[cfg(not(windows))]
fn current_package_path() -> Result<Option<PathBuf>, String> { Ok(None) }

#[tauri::command]
pub fn verificar_almacenamiento_central(app: tauri::AppHandle) -> Result<String, String> {
    if let Some(package) = current_package_path()? {
        let executable = std::env::current_exe().map_err(|e| e.to_string())?;
        if !inside_package(&executable, &package) {
            return Err("Windows está aislando los datos de esta apertura. Abre DoliOp desde el Explorador o su acceso directo para usar tu base central. No se abrió otra base de datos.".into());
        }
    }
    let directory = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(directory.join("doliop.db").to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_an_executable_inside_its_own_package() {
        assert!(inside_package(Path::new(r"C:\Apps\Textile\bin\app.exe"), Path::new(r"C:\Apps\Textile")));
        assert!(inside_package(Path::new(r"c:\APPS\textile\app.exe"), Path::new(r"C:\Apps\Textile\")));
    }

    #[test]
    fn rejects_an_inherited_unrelated_package() {
        assert!(!inside_package(Path::new(r"D:\Projects\Textile\app.exe"), Path::new(r"C:\Apps\Editor")));
        assert!(!inside_package(Path::new(r"C:\Apps\Textile2\app.exe"), Path::new(r"C:\Apps\Textile")));
    }
}
