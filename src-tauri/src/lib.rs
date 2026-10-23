use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;
mod cut_plans;
mod data_unification;
mod excel_corte;
mod execution_history;
mod nesting_jobs;
mod production_counts;
mod report_files;
mod roll_consumption;
mod storage_location;

#[derive(Serialize, Deserialize, Debug)]
pub struct MoldePiezaItem {
    pub nombre: String,
    pub filename: String,
    pub ruta_relativa: String,
    pub svg_content: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct MoldeTallaItem {
    pub talla: String,
    pub piezas: Vec<MoldePiezaItem>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct MoldeProductoItem {
    pub nombre: String,
    pub tallas: Vec<MoldeTallaItem>,
}

fn strip_unc(path: PathBuf) -> PathBuf {
    let s = path.to_string_lossy().to_string();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        PathBuf::from(stripped)
    } else {
        path
    }
}

fn resolve_moldes_base_dir() -> PathBuf {
    // 1. Verificar si CARGO_MANIFEST_DIR está presente (entorno cargo run / test)
    if let Ok(manifest) = std::env::var("CARGO_MANIFEST_DIR") {
        let candidate = PathBuf::from(manifest).join("..").join("Moldes");
        if candidate.is_dir() {
            if let Ok(abs) = candidate.canonicalize() {
                return strip_unc(abs);
            }
            return candidate;
        }
    }

    // 2. Buscar recursivamente hacia arriba desde la ubicación del ejecutable
    if let Ok(exe_path) = std::env::current_exe() {
        // Release bundles place files declared in `bundle.resources` beside
        // the executable. Paths declared from the parent directory can be
        // preserved by Tauri under `_up_`; cover both installer layouts.
        if let Some(exe_dir) = exe_path.parent() {
            let bundled_candidates = [
                exe_dir.join("resources").join("Moldes"),
                exe_dir.join("demo-resources").join("Moldes"),
                exe_dir.join("_up_").join("demo-resources").join("Moldes"),
                exe_dir
                    .join("resources")
                    .join("_up_")
                    .join("demo-resources")
                    .join("Moldes"),
            ];
            for bundled in bundled_candidates {
                if bundled.is_dir() {
                    if let Ok(abs) = bundled.canonicalize() {
                        return strip_unc(abs);
                    }
                    return bundled;
                }
            }
            let sibling = exe_dir.join("Moldes");
            if sibling.is_dir() {
                if let Ok(abs) = sibling.canonicalize() {
                    return strip_unc(abs);
                }
                return sibling;
            }
        }
        let mut curr = exe_path.parent();
        while let Some(dir) = curr {
            let candidate = dir.join("Moldes");
            if candidate.is_dir() {
                if let Ok(abs) = candidate.canonicalize() {
                    return strip_unc(abs);
                }
                return candidate;
            }
            curr = dir.parent();
        }
    }

    // 3. Buscar recursivamente hacia arriba desde el directorio de trabajo actual
    if let Ok(cwd) = std::env::current_dir() {
        let mut curr = Some(cwd.as_path());
        while let Some(dir) = curr {
            let candidate = dir.join("Moldes");
            if candidate.is_dir() {
                if let Ok(abs) = candidate.canonicalize() {
                    return strip_unc(abs);
                }
                return candidate;
            }
            curr = dir.parent();
        }
    }

    // 4. Fallback en Documentos del usuario
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let doc_moldes = PathBuf::from(profile)
            .join("Documents")
            .join("DoliOp Textil")
            .join("Moldes");
        let _ = fs::create_dir_all(&doc_moldes);
        return doc_moldes;
    }
    PathBuf::from("Moldes")
}

fn sanitize_svg_lightweight(raw: &str) -> String {
    if !raw.contains("color-profile")
        && !raw.contains("<metadata")
        && !raw.contains("sodipodi:namedview")
        && !raw.contains("<!--")
    {
        return raw.to_string();
    }

    let mut out = String::with_capacity(raw.len().min(65536));
    let mut rest = raw;

    while !rest.is_empty() {
        let next_tag = match rest.find('<') {
            Some(idx) => idx,
            None => {
                out.push_str(rest);
                break;
            }
        };

        out.push_str(&rest[..next_tag]);
        rest = &rest[next_tag..];

        // 1. Comentario <!-- ... -->
        if rest.starts_with("<!--") {
            if let Some(end_idx) = rest.find("-->") {
                rest = &rest[end_idx + 3..];
                continue;
            }
        }

        // 2. <color-profile ... /> o <color-profile ...>...</color-profile>
        if rest.starts_with("<color-profile") {
            if let Some(close_tag) = rest.find('>') {
                let tag_slice = &rest[..close_tag + 1];
                if tag_slice.ends_with("/>") {
                    rest = &rest[close_tag + 1..];
                    continue;
                } else if let Some(end_profile) = rest.find("</color-profile>") {
                    rest = &rest[end_profile + 16..];
                    continue;
                } else {
                    rest = &rest[close_tag + 1..];
                    continue;
                }
            }
        }

        // 3. <metadata ...>...</metadata>
        if rest.starts_with("<metadata") {
            if let Some(end_meta) = rest.find("</metadata>") {
                rest = &rest[end_meta + 11..];
                continue;
            } else if let Some(close_tag) = rest.find('>') {
                if rest[..close_tag + 1].ends_with("/>") {
                    rest = &rest[close_tag + 1..];
                    continue;
                }
            }
        }

        // 4. <sodipodi:namedview ...>...</sodipodi:namedview>
        if rest.starts_with("<sodipodi:namedview") {
            if let Some(close_tag) = rest.find('>') {
                let tag_slice = &rest[..close_tag + 1];
                if tag_slice.ends_with("/>") {
                    rest = &rest[close_tag + 1..];
                    continue;
                } else if let Some(end_sodi) = rest.find("</sodipodi:namedview>") {
                    rest = &rest[end_sodi + 21..];
                    continue;
                }
            }
        }

        out.push('<');
        rest = &rest[1..];
    }

    out
}

fn collect_svgs_recursive(dir: &Path, rel_prefix: &str, piezas: &mut Vec<MoldePiezaItem>) {
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let sub_name = entry.file_name().to_string_lossy().to_string();
                let next_prefix = format!("{}/{}", rel_prefix, sub_name);
                collect_svgs_recursive(&path, &next_prefix, piezas);
            } else if path.is_file() {
                let fname = entry.file_name().to_string_lossy().to_string();
                if fname.to_lowercase().ends_with(".svg") {
                    if let Ok(content) = fs::read_to_string(&path) {
                        let clean_content = sanitize_svg_lightweight(&content);
                        let clean_title = fname.trim_end_matches(".svg").replace(['_', '-'], " ");
                        let rel = format!("{}/{}", rel_prefix, fname);
                        piezas.push(MoldePiezaItem {
                            nombre: clean_title,
                            filename: fname,
                            ruta_relativa: rel,
                            svg_content: clean_content,
                        });
                    }
                }
            }
        }
    }
}

#[tauri::command]
fn app_minimize(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn app_toggle_maximize(window: tauri::Window) {
    if let Ok(is_max) = window.is_maximized() {
        if is_max {
            let _ = window.unmaximize();
        } else {
            let _ = window.maximize();
        }
    }
}

#[tauri::command]
fn app_close(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn cmd_get_moldes_base_dir() -> Result<String, String> {
    let path = resolve_moldes_base_dir();
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn cmd_leer_molde_svg(ruta: String) -> Result<String, String> {
    let base = resolve_moldes_base_dir()
        .canonicalize()
        .map_err(|e| e.to_string())?;
    let normalized = ruta.replace('\\', "/");
    let relative = normalized
        .strip_prefix("Moldes/")
        .ok_or("La ruta debe pertenecer a Moldes/.")?;
    let path = base
        .join(relative)
        .canonicalize()
        .map_err(|e| e.to_string())?;
    if !path.starts_with(&base)
        || path
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.eq_ignore_ascii_case("svg"))
            != Some(true)
    {
        return Err("Solo se pueden leer SVG dentro de Moldes/.".into());
    }
    fs::read_to_string(path)
        .map(|s| sanitize_svg_lightweight(&s))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cmd_guardar_molde_svg(
    prenda: String,
    talla: String,
    filename: String,
    svg_content: String,
) -> Result<String, String> {
    let base = resolve_moldes_base_dir();
    let clean_prenda = prenda
        .trim()
        .replace(|c: char| !c.is_alphanumeric() && c != '_' && c != '-', "_");
    let clean_talla = talla
        .trim()
        .replace(|c: char| !c.is_alphanumeric() && c != '_' && c != '-', "_");
    let mut clean_file = filename.trim().to_string();
    if !clean_file.to_lowercase().ends_with(".svg") {
        clean_file.push_str(".svg");
    }

    let target_dir = base.join(&clean_prenda).join(&clean_talla);
    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Error creando directorio {:?}: {}", target_dir, e))?;

    let file_path = target_dir.join(&clean_file);
    fs::write(&file_path, svg_content.as_bytes())
        .map_err(|e| format!("Error guardando archivo {:?}: {}", file_path, e))?;

    let rel_path = format!("Moldes/{}/{}/{}", clean_prenda, clean_talla, clean_file);
    Ok(rel_path)
}

#[tauri::command]
fn cmd_escanear_carpeta_moldes(
    ruta_origen: Option<String>,
) -> Result<Vec<MoldeProductoItem>, String> {
    let base = match ruta_origen {
        Some(r) if !r.trim().is_empty() => PathBuf::from(r),
        _ => resolve_moldes_base_dir(),
    };

    if !base.exists() {
        return Err(format!("La carpeta base {:?} no existe.", base));
    }

    let mut productos = Vec::new();
    let entries = fs::read_dir(&base).map_err(|e| format!("Error leyendo {:?}: {}", base, e))?;

    for entry in entries.flatten() {
        let p_path = entry.path();
        if p_path.is_dir() {
            let prod_name = entry.file_name().to_string_lossy().to_string();
            let mut tallas = Vec::new();

            if let Ok(talla_entries) = fs::read_dir(&p_path) {
                for t_entry in talla_entries.flatten() {
                    let t_path = t_entry.path();
                    if t_path.is_dir() {
                        let raw_talla = t_entry.file_name().to_string_lossy().to_string();
                        let mut piezas = Vec::new();
                        let rel_prefix = format!("Moldes/{}/{}", prod_name, raw_talla);
                        collect_svgs_recursive(&t_path, &rel_prefix, &mut piezas);

                        if !piezas.is_empty() {
                            let talla_display =
                                if raw_talla.starts_with("T-") || raw_talla.starts_with("t-") {
                                    raw_talla
                                } else if raw_talla.to_uppercase().contains("SVG")
                                    || raw_talla.to_uppercase().contains("MOLDE")
                                {
                                    "T-Unica".to_string()
                                } else {
                                    format!("T-{}", raw_talla)
                                };

                            tallas.push(MoldeTallaItem {
                                talla: talla_display,
                                piezas,
                            });
                        }
                    } else if t_path.is_file() {
                        let fname = t_entry.file_name().to_string_lossy().to_string();
                        if fname.to_lowercase().ends_with(".svg") {
                            if let Ok(content) = fs::read_to_string(&t_path) {
                                let clean_content = sanitize_svg_lightweight(&content);
                                let clean_title =
                                    fname.trim_end_matches(".svg").replace(['_', '-'], " ");
                                let rel = format!("Moldes/{}/T-Unica/{}", prod_name, fname);
                                let item = MoldePiezaItem {
                                    nombre: clean_title,
                                    filename: fname,
                                    ruta_relativa: rel,
                                    svg_content: clean_content,
                                };
                                if let Some(t_unica) =
                                    tallas.iter_mut().find(|t| t.talla == "T-Unica")
                                {
                                    t_unica.piezas.push(item);
                                } else {
                                    tallas.push(MoldeTallaItem {
                                        talla: "T-Unica".to_string(),
                                        piezas: vec![item],
                                    });
                                }
                            }
                        }
                    }
                }
            }

            if !tallas.is_empty() {
                productos.push(MoldeProductoItem {
                    nombre: prod_name,
                    tallas,
                });
            }
        }
    }

    Ok(productos)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        tauri_plugin_sql::Migration {
            version: 1,
            description: "create_clean_schema_v2",
            sql: include_str!("../migrations/01_clean_schema.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 2,
            description: "cut_plans_and_catalog_links",
            sql: include_str!("../migrations/02_cut_plans.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 3,
            description: "execution_history_and_exports",
            sql: include_str!("../migrations/03_execution_history.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 4,
            description: "unified_sqlite_storage",
            sql: include_str!("../migrations/04_unified_storage.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 5,
            description: "legacy_history_identity",
            sql: include_str!("../migrations/05_legacy_history_identity.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 6,
            description: "confirmed_roll_consumption",
            sql: include_str!("../migrations/06_roll_consumption.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 7,
            description: "excel_corte_and_export_receipts",
            sql: include_str!("../migrations/07_excel_corte.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 8,
            description: "textile_color_and_print",
            sql: include_str!("../migrations/08_textile_appearance.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 9,
            description: "prearranged_svg_layouts",
            sql: include_str!("../migrations/09_prearranged_svg.sql"),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .manage(nesting_jobs::Runtime::default())
        .manage(excel_corte::Runtime::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:doliop.db", migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            app_minimize,
            app_toggle_maximize,
            app_close,
            storage_location::verificar_almacenamiento_central,
            nesting_jobs::nesting_job_start,
            nesting_jobs::nesting_job_state,
            nesting_jobs::nesting_session_id,
            nesting_jobs::nesting_job_logs,
            nesting_jobs::nesting_job_cancel,
            nesting_jobs::nesting_job_seen,
            nesting_jobs::nesting_job_retry,
            nesting_jobs::nesting_engine_request,
            nesting_jobs::nesting_engine_update,
            nesting_jobs::nesting_engine_log,
            cmd_get_moldes_base_dir,
            cmd_guardar_molde_svg,
            data_unification::unificar_almacenamiento_local,
            cut_plans::guardar_plan_corte,
            roll_consumption::consultar_consumo_corte,
            roll_consumption::confirmar_corte,
            execution_history::guardar_registro_ejecucion,
            execution_history::exportar_archivo_ejecucion,
            execution_history::mostrar_archivo_ejecucion,
            report_files::guardar_pdf_ejecucion,
            report_files::leer_pdf_ejecucion,
            excel_corte::corte_contexto,
            excel_corte::corte_abrir_excel,
            excel_corte::corte_guardar_excel,
            excel_corte::viewer::excel_abrir_visor,
            excel_corte::viewer::excel_hoja_visor,
            excel_corte::viewer::excel_cerrar_visor,
            cmd_escanear_carpeta_moldes,
            cmd_leer_molde_svg
        ])
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .setup(|app| {
            if cfg!(debug_assertions) {
                let _ = app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                );
            }

            // Asegurar que la ventana principal sin marco sea visible y enfocada al iniciar
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.show();
                let _ = main_win.set_focus();
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizer_preserves_nested_transforms() {
        let source = "<svg width=\"10mm\" viewBox=\"0 0 10 20\"><metadata>Eliminar</metadata><color-profile href=\"data:application/vnd.iccprofile,profile\"/><g transform=\"matrix(0.26458333 0 0 0.26458333 0 0)\"><g transform=\"matrix(1.3333333 0 0 -1 0 20)\"><path d=\"M0 0H10V20H0Z\"/></g></g></svg>";
        let svg = sanitize_svg_lightweight(source);
        assert!(svg.contains("10mm"));
        assert!(svg.contains("matrix(0.26458333"));
        assert!(svg.contains("matrix(1.3333333"));
        assert!(!svg.contains("data:application/vnd.iccprofile"));
    }

    #[test]
    fn read_original_svg_rejects_paths_outside_moldes() {
        assert!(cmd_leer_molde_svg("Moldes/../index.html".into()).is_err());
        assert!(cmd_leer_molde_svg("../index.html".into()).is_err());
    }

    #[test]
    fn test_resolve_moldes_base_dir() {
        let dir = resolve_moldes_base_dir();
        assert!(dir.exists(), "La carpeta resuelta {:?} debe existir", dir);
        assert!(
            dir.is_absolute(),
            "La carpeta debe tener una ruta absoluta: {:?}",
            dir
        );
    }

    #[test]
    fn test_cmd_escanear_carpeta_moldes() {
        // Use an isolated folder: the user's catalog can grow or be empty.
        let fixtures = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .join(".codex-artifacts");
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let base = fixtures.join(format!("scan-fixture-{stamp}"));
        fs::create_dir_all(base.join("PRENDA/T-M/subcarpeta")).unwrap();
        fs::create_dir_all(base.join("SIN_MOLDES/T-S")).unwrap();
        let svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10mm\" height=\"20mm\" viewBox=\"0 0 10 20\"><metadata>Descartar</metadata><path d=\"M0 0H10V20H0Z\"/></svg>";
        fs::write(base.join("PRENDA/T-M/panel.svg"), svg).unwrap();
        fs::write(base.join("PRENDA/T-M/subcarpeta/segundo.svg"), svg).unwrap();
        fs::write(base.join("SIN_MOLDES/T-S/README.md"), "Sin SVG").unwrap();
        let prods = cmd_escanear_carpeta_moldes(Some(base.to_string_lossy().into_owned()))
            .expect("Debe escanear con éxito");
        assert_eq!(prods.len(), 1, "Las carpetas sin SVG no son productos");
        assert_eq!(prods[0].nombre, "PRENDA");
        assert_eq!(prods[0].tallas.len(), 1);
        assert_eq!(prods[0].tallas[0].talla, "T-M");
        let piezas = &prods[0].tallas[0].piezas;
        assert_eq!(piezas.len(), 2, "Incluye los SVG de subcarpetas");
        assert!(piezas
            .iter()
            .any(|p| p.ruta_relativa == "Moldes/PRENDA/T-M/panel.svg"));
        assert!(piezas
            .iter()
            .any(|p| p.ruta_relativa == "Moldes/PRENDA/T-M/subcarpeta/segundo.svg"));
        assert!(piezas
            .iter()
            .all(|p| p.svg_content.contains("viewBox=\"0 0 10 20\"")
                && !p.svg_content.contains("<metadata>")));
        let resolved = fs::canonicalize(&base).unwrap();
        assert_eq!(
            resolved.parent(),
            Some(fs::canonicalize(&fixtures).unwrap().as_path())
        );
        fs::remove_dir_all(resolved).unwrap();
    }
}
