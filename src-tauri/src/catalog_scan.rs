use crate::{sanitize_svg_lightweight, MoldePiezaItem, MoldeProductoItem, MoldeTallaItem};
use std::{collections::BTreeMap, fs, path::Path};

fn size_from_folders(folders: &[String]) -> String {
    if let Some(name) = folders.iter().rev().find(|s| {
        s.len() > 2 && s.to_ascii_lowercase().starts_with("t-")
    }) {
        return format!("T-{}", &name[2..]);
    }
    folders.iter().find(|name| {
        let upper = name.to_uppercase();
        !upper.contains("SVG") && !upper.contains("MOLDE")
    }).map(|name| format!("T-{name}"))
      .unwrap_or_else(|| "T-Unica".into())
}

fn collect(
    directory: &Path,
    relative: &str,
    folders: &mut Vec<String>,
    sizes: &mut BTreeMap<String, Vec<MoldePiezaItem>>,
) -> Result<(), String> {
    let mut entries = fs::read_dir(directory)
        .map_err(|e| format!("No se pudo leer {relative}: {e}"))?
        .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let kind = entry.file_type().map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        let path = entry.path();
        let child = format!("{relative}/{name}");
        if kind.is_dir() {
            folders.push(name);
            collect(&path, &child, folders, sizes)?;
            folders.pop();
        } else if kind.is_file() && path.extension().is_some_and(|e| e.eq_ignore_ascii_case("svg")) {
            let source = fs::read_to_string(&path)
                .map_err(|e| format!("No se pudo leer {child}: {e}"))?;
            let title = path.file_stem().unwrap_or_default().to_string_lossy()
                .replace(['_', '-'], " ");
            sizes.entry(size_from_folders(folders)).or_default().push(MoldePiezaItem {
                nombre: title,
                filename: name,
                ruta_relativa: child,
                svg_content: sanitize_svg_lightweight(&source),
            });
        }
    }
    Ok(())
}

// Folder names describe products and sizes; intermediate export folders are not sizes.
pub fn scan(base: &Path) -> Result<Vec<MoldeProductoItem>, String> {
    let mut entries = fs::read_dir(base)
        .map_err(|e| format!("No se pudo leer la carpeta {}: {e}", base.display()))?
        .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    entries.sort_by_key(|e| e.file_name());
    let mut products = Vec::new();
    for entry in entries {
        if !entry.file_type().map_err(|e| e.to_string())?.is_dir() { continue; }
        let name = entry.file_name().to_string_lossy().into_owned();
        let mut sizes = BTreeMap::new();
        collect(&entry.path(), &format!("Moldes/{name}"), &mut Vec::new(), &mut sizes)?;
        if !sizes.is_empty() {
            products.push(MoldeProductoItem {
                nombre: name,
                tallas: sizes.into_iter().map(|(talla, piezas)| MoldeTallaItem { talla, piezas }).collect(),
            });
        }
    }
    Ok(products)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_nested_sizes_and_real_paths_without_changing_sources() {
        let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join(".codex-artifacts");
        fs::create_dir_all(&fixtures).unwrap();
        let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let base = fixtures.join(format!("nested-sizes-{stamp}"));
        let paths = ["PRENDA/Moldes SVG/T-4/sub/panel.svg", "PRENDA/Moldes SVG/T-6/panel.SVG", "PRENDA/suelto.svg", "OTRA/M/panel.svg"];
        let source = "<svg width=\"10mm\" height=\"20mm\"><metadata>CAD</metadata><path d=\"M0 0H10V20H0Z\"/></svg>";
        for file in paths {
            let path = base.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, source).unwrap();
        }
        fs::create_dir_all(base.join("VACIA/T-L")).unwrap();
        let products = scan(&base).unwrap();
        assert_eq!(products.len(), 2);
        let product = products.iter().find(|p| p.nombre == "PRENDA").unwrap();
        assert_eq!(product.tallas.iter().map(|t| t.talla.as_str()).collect::<Vec<_>>(), vec!["T-4", "T-6", "T-Unica"]);
        for size in &product.tallas {
            assert_eq!(size.piezas.len(), 1);
            let piece = &size.piezas[0];
            assert!(!piece.svg_content.contains("metadata"));
            let file = base.join(piece.ruta_relativa.strip_prefix("Moldes/").unwrap());
            assert_eq!(fs::read_to_string(file).unwrap(), source);
        }
        assert_eq!(products.iter().find(|p| p.nombre == "OTRA").unwrap().tallas[0].talla, "T-M");
        let resolved = base.canonicalize().unwrap();
        assert_eq!(resolved.parent(), Some(fixtures.canonicalize().unwrap().as_path()));
        fs::remove_dir_all(resolved).unwrap();
    }
}
