use super::package::{value, Book, Cell, Rows};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Choice {
    pub sheet: String,
    pub fields: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
}
#[derive(Clone, Serialize)]
pub struct Variant {
    pub row: u32,
    pub fields: Vec<String>,
    pub stock: Option<f64>,
    pub matches: usize,
    pub complete: bool,
    pub selectable: bool,
    pub source_variant: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reference: Option<String>,
}
#[derive(Clone, Serialize)]
pub struct Catalog {
    pub sheet: String,
    pub columns: Vec<usize>,
    pub reference_column: Option<usize>,
    pub first_row: u32,
    pub last_row: u32,
    pub variants: Vec<Variant>,
    pub warning: Option<String>,
}

pub fn normalize(s: &str) -> String {
    // Match Excel literal equality; do not silently alter commercial attributes.
    s.to_lowercase()
}
fn header(s: &str) -> String {
    normalize(s)
        .chars()
        .map(|c| match c {
            'á' => 'a',
            'é' => 'e',
            'í' => 'i',
            'ó' => 'o',
            'ú' | 'ü' => 'u',
            _ => c,
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
pub fn complete(fields: &[String]) -> bool {
    fields.len() == 7
        && fields
            .iter()
            .all(|s| !s.trim().is_empty() && !s.trim().chars().all(|c| c == '-' || c == '—'))
}
pub fn same(a: &[String], b: &[String]) -> bool {
    a.len() == b.len() && a.iter().zip(b).all(|(a, b)| normalize(a) == normalize(b))
}
pub fn key(fields: &[String]) -> String {
    serde_json::to_string(&fields.iter().map(|s| normalize(s)).collect::<Vec<_>>())
        .unwrap_or_default()
}
pub fn matches_choice(variant: &Variant, choice: &Choice) -> bool {
    match &choice.reference {
        Some(reference) => variant
            .reference
            .as_ref()
            .is_some_and(|r| normalize(r) == normalize(reference)),
        None => same(&variant.fields, &choice.fields),
    }
}
fn find_columns(row: &std::collections::BTreeMap<usize, Cell>) -> Option<Vec<usize>> {
    let aliases: &[&[&str]] = &[
        &["codigo", "codigo producto", "codigo del producto"],
        &["nombre del producto", "nombre producto"],
        &["marca"],
        &["modelo"],
        &["estampado"],
        &["color"],
        &["talla"],
        &["stock"],
    ];
    let headers: HashMap<String, usize> = row.iter().map(|(i, c)| (header(&c.text), *i)).collect();
    let mut columns = vec![];
    for (i, options) in aliases.iter().enumerate() {
        let col = options.iter().find_map(|k| headers.get(*k).copied());
        if i < 7 && col.is_none() {
            return None;
        }
        columns.push(col.unwrap_or(0));
    }
    Some(columns)
}
pub fn catalogs(book: &Book) -> Result<Vec<Catalog>, String> {
    let mut catalogs = vec![];
    for (name, path) in &book.sheets {
        if name.eq_ignore_ascii_case("Corte") {
            continue;
        }
        let rows = book.rows(path)?;
        let Some((first, columns)) = rows
            .iter()
            .take(15)
            .find_map(|(i, row)| find_columns(row).map(|c| (*i, c)))
        else {
            continue;
        };
        let reference_column = rows.get(&first).and_then(|row| {
            row.iter()
                .find(|(_, cell)| {
                    matches!(
                        header(&cell.text).as_str(),
                        "codigo producto completo"
                            | "codigo completo"
                            | "codigo completo (ref.)"
                            | "codigo sku"
                    )
                })
                .map(|(column, _)| *column)
        });
        let mut counts = HashMap::new();
        let source_variant_column = rows.get(&first).and_then(|row| {
            row.iter()
                .find(|(_, c)| {
                    matches!(header(&c.text).as_str(), "talla-modelo" | "talla / modelo")
                })
                .map(|(column, _)| *column)
        });
        let mut variants = vec![];
        let mut compat = false;
        for (r, cells) in rows.range(first + 1..) {
            let fields: Vec<String> = columns[..7]
                .iter()
                .map(|c| cells.get(c).map(|v| v.text.clone()).unwrap_or_default())
                .collect();
            if fields[0].is_empty() {
                continue;
            }
            if columns[..7].iter().any(|c| {
                cells
                    .get(c)
                    .and_then(|c| c.formula.as_ref())
                    .is_some_and(|f| f.contains("DUMMYFUNCTION"))
            }) {
                compat = true;
            }
            let reference = reference_column
                .and_then(|c| cells.get(&c))
                .map(|c| c.text.clone())
                .filter(|s| !s.trim().is_empty());
            *counts
                .entry(format!("fields:{}", key(&fields)))
                .or_insert(0usize) += 1;
            if let Some(reference) = &reference {
                *counts
                    .entry(format!("ref:{}", normalize(reference)))
                    .or_insert(0usize) += 1;
            }
            let stock = cells
                .get(&columns[7])
                .and_then(|c| c.number)
                .filter(|n| *n >= 0.0 && n.fract() == 0.0);
            variants.push(Variant {
                row: *r,
                complete: complete(&fields),
                fields,
                stock,
                matches: 0,
                selectable: false,
                source_variant: source_variant_column
                    .and_then(|c| cells.get(&c))
                    .map(|c| c.text.clone())
                    .filter(|s| !s.trim().is_empty()),
                reference,
            });
        }
        for v in &mut variants {
            let k = v
                .reference
                .as_ref()
                .map(|s| format!("ref:{}", normalize(s)))
                .unwrap_or_else(|| format!("fields:{}", key(&v.fields)));
            v.matches = counts[&k];
            v.selectable = v.matches == 1 && (v.complete || v.reference.is_some());
        }
        catalogs.push(Catalog{sheet:name.clone(),columns,reference_column,first_row:first+1,last_row:*rows.keys().last().unwrap_or(&first),variants,
            warning:compat.then(||"Esta vista contiene fórmulas de compatibilidad. Selecciona una hoja de datos de catálogo para registrar el corte.".into())});
    }
    if catalogs.is_empty() {
        return Err("No se encontró un catálogo con Código, Nombre del Producto, Marca, Modelo, Estampado, Color y Talla.".into());
    }
    Ok(catalogs)
}
pub fn resolve<'a>(
    catalogs: &'a [Catalog],
    choice: &Choice,
) -> Result<(&'a Catalog, &'a Variant), String> {
    if choice.fields.len() != 7 || (!complete(&choice.fields) && choice.reference.is_none()) {
        return Err(
            "La variante necesita una referencia única del catálogo o sus siete atributos completos.".into(),
        );
    }
    let cat = catalogs
        .iter()
        .find(|c| c.sheet == choice.sheet)
        .ok_or("El catálogo seleccionado ya no existe.")?;
    if cat.warning.is_some() {
        return Err("Selecciona una hoja de datos sin fórmulas de compatibilidad.".into());
    }
    let matching: Vec<_> = cat
        .variants
        .iter()
        .filter(|v| matches_choice(v, choice))
        .collect();
    if matching.len() != 1 {
        return Err(format!(
            "La variante {} tiene {} coincidencias en {}. Revisa el catálogo.",
            choice.fields[0],
            matching.len(),
            cat.sheet
        ));
    }
    if !same(&matching[0].fields, &choice.fields) || !matching[0].selectable {
        return Err("Los datos de la variante cambiaron o su referencia está duplicada. Selecciona de nuevo el catálogo.".into());
    }
    Ok((cat, matching[0]))
}
pub fn managed_rows(book: &Book) -> Result<Option<Rows>, String> {
    let Some(path) = book.corte_path() else {
        return Ok(None);
    };
    let rows = book.rows(path)?;
    if value(&rows, 1, 20) != "DOLIOP_CORTE_V1" {
        return Err("Ya existe una hoja Corte con otra estructura. Se conserva: selecciona una copia del catálogo sin esa hoja.".into());
    }
    Ok(Some(rows))
}
