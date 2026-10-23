//! OOXML parts are copied without reserializing the customer's worksheets or formulas.
use roxmltree::{Document, Node};
use std::collections::{BTreeMap, HashMap};
use std::io::{Cursor, Read, Write};
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

pub const NS: &str = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
pub const REL: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
pub type Rows = BTreeMap<u32, BTreeMap<usize, Cell>>;
#[derive(Clone, Default)]
pub struct Cell {
    pub text: String,
    pub number: Option<f64>,
    pub formula: Option<String>,
    pub style: usize,
}
pub struct Book {
    pub parts: BTreeMap<String, Vec<u8>>,
    pub sheets: Vec<(String, String)>,
    pub(super) strings: Vec<String>,
}
pub fn err(e: impl std::fmt::Display) -> String {
    format!("Excel: {e}")
}
pub fn escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}
pub fn parse(xml: &str) -> Result<Document<'_>, String> {
    Document::parse(xml).map_err(err)
}
pub fn tag<'a>(doc: &'a Document<'a>, name: &str) -> Result<Node<'a, 'a>, String> {
    doc.descendants()
        .find(|n| n.has_tag_name(name))
        .ok_or_else(|| format!("Excel: falta el elemento {name}."))
}
pub fn col(reference: &str) -> usize {
    reference
        .bytes()
        .take_while(u8::is_ascii_alphabetic)
        .fold(0, |n, c| {
            n * 26 + (c.to_ascii_uppercase() - b'A' + 1) as usize
        })
}
pub fn letters(mut n: usize) -> String {
    let mut s = String::new();
    while n > 0 {
        n -= 1;
        s.insert(0, (b'A' + (n % 26) as u8) as char);
        n /= 26;
    }
    s
}
pub fn value(rows: &Rows, row: u32, column: usize) -> String {
    rows.get(&row)
        .and_then(|r| r.get(&column))
        .map(|c| c.text.clone())
        .unwrap_or_default()
}
pub fn insert_children(
    xml: &str,
    name: &str,
    content: &str,
    extra: usize,
) -> Result<String, String> {
    let doc = parse(xml)?;
    let n = tag(&doc, name)?;
    let original = &xml[n.range()];
    let at = original.find('>').ok_or("Elemento XML incompleto.")?;
    let qualified = original[1..]
        .split(|c: char| c.is_whitespace() || c == '>' || c == '/')
        .next()
        .ok_or("Etiqueta vacía.")?;
    let mut start = original[..at].trim_end_matches('/').to_string();
    if let Some(count) = n.attribute("count") {
        let next = count.parse::<usize>().map_err(err)? + extra;
        start = start.replace(&format!("count=\"{count}\""), &format!("count=\"{next}\""));
    }
    let inside = if original[..=at].ends_with("/>") {
        String::new()
    } else {
        original[at + 1..original.rfind("</").ok_or("XML sin cierre.")?].to_string()
    };
    let replacement = format!("{start}>{inside}{content}</{qualified}>");
    Ok(format!(
        "{}{}{}",
        &xml[..n.range().start],
        replacement,
        &xml[n.range().end..]
    ))
}
fn sheet_path(target: &str) -> Result<String, String> {
    let joined = if target.starts_with('/') {
        target.trim_start_matches('/').to_string()
    } else {
        format!("xl/{target}")
    };
    let mut pieces = vec![];
    for p in joined.split('/') {
        match p {
            "" | "." => {}
            ".." => {
                pieces.pop().ok_or("Ruta de hoja fuera del libro.")?;
            }
            _ => pieces.push(p),
        }
    }
    let path = pieces.join("/");
    if !path.starts_with("xl/") {
        return Err("Ruta de hoja no válida.".into());
    }
    Ok(path)
}
impl Book {
    pub fn read(bytes: &[u8]) -> Result<Self, String> {
        let mut archive = ZipArchive::new(Cursor::new(bytes))
            .map_err(|_| "Selecciona un libro .xlsx válido y sin contraseña.")?;
        let mut parts = BTreeMap::new();
        let mut size = 0u64;
        for i in 0..archive.len() {
            let mut f = archive.by_index(i).map_err(err)?;
            size = size
                .checked_add(f.size())
                .ok_or("Libro demasiado grande.")?;
            if size > 150_000_000 {
                return Err(
                    "El contenido del libro supera 150 MB. Selecciona un catálogo más pequeño."
                        .into(),
                );
            }
            let name = f.name().to_string();
            let mut data = vec![];
            f.read_to_end(&mut data).map_err(err)?;
            if parts.insert(name, data).is_some() {
                return Err("El libro contiene partes ZIP repetidas.".into());
            }
        }
        let mut book = Self {
            parts,
            sheets: vec![],
            strings: vec![],
        };
        let rels = book.xml("xl/_rels/workbook.xml.rels")?;
        let rel_doc = parse(&rels)?;
        let relations: HashMap<_, _> = rel_doc
            .descendants()
            .filter(|n| {
                n.has_tag_name("Relationship") && n.attribute("TargetMode") != Some("External")
            })
            .filter_map(|n| Some((n.attribute("Id")?, n.attribute("Target")?)))
            .collect();
        let wb = book.xml("xl/workbook.xml")?;
        let doc = parse(&wb)?;
        for node in doc.descendants().filter(|n| n.has_tag_name("sheet")) {
            let name = node.attribute("name").ok_or("Hoja sin nombre.")?;
            let id = node.attribute((REL, "id")).ok_or("Hoja sin relación.")?;
            book.sheets.push((
                name.to_string(),
                sheet_path(
                    relations
                        .get(id)
                        .ok_or("No se encuentra la hoja del catálogo.")?,
                )?,
            ));
        }
        if let Some(raw) = book.parts.get("xl/sharedStrings.xml") {
            let doc = parse(std::str::from_utf8(raw).map_err(err)?)?;
            book.strings = doc
                .descendants()
                .filter(|n| n.has_tag_name("si"))
                .map(|n| {
                    n.descendants()
                        .filter(|n| n.has_tag_name("t"))
                        .filter_map(|n| n.text())
                        .collect::<String>()
                })
                .collect();
        }
        Ok(book)
    }
    pub fn xml(&self, path: &str) -> Result<String, String> {
        String::from_utf8(
            self.parts
                .get(path)
                .ok_or_else(|| format!("Falta {path} en el libro."))?
                .clone(),
        )
        .map_err(err)
    }
    pub fn rows(&self, path: &str) -> Result<Rows, String> {
        let xml = self.xml(path)?;
        let doc = parse(&xml)?;
        let mut rows = Rows::new();
        for r in doc.descendants().filter(|n| n.has_tag_name("row")) {
            let index = r
                .attribute("r")
                .ok_or("Fila sin referencia.")?
                .parse::<u32>()
                .map_err(err)?;
            let mut cells = BTreeMap::new();
            for c in r.children().filter(|n| n.has_tag_name("c")) {
                let column = col(c.attribute("r").ok_or("Celda sin referencia.")?);
                let raw = c
                    .children()
                    .find(|n| n.has_tag_name("v"))
                    .and_then(|n| n.text())
                    .unwrap_or("");
                let mut text = match c.attribute("t") {
                    Some("s") => self
                        .strings
                        .get(raw.parse::<usize>().map_err(err)?)
                        .ok_or("Texto compartido inexistente.")?
                        .clone(),
                    Some("inlineStr") => c
                        .descendants()
                        .filter(|n| n.has_tag_name("t"))
                        .filter_map(|n| n.text())
                        .collect(),
                    _ => raw.to_string(),
                };
                let number = if c.attribute("t").is_none() || c.attribute("t") == Some("n") {
                    raw.parse::<f64>().ok().filter(|n| n.is_finite())
                } else {
                    None
                };
                if let Some(number) = number {
                    text = number.to_string();
                }
                cells.insert(
                    column,
                    Cell {
                        text,
                        number,
                        formula: c
                            .children()
                            .find(|n| n.has_tag_name("f"))
                            .and_then(|n| n.text())
                            .map(str::to_string),
                        style: c.attribute("s").unwrap_or("0").parse().map_err(err)?,
                    },
                );
            }
            rows.insert(index, cells);
        }
        Ok(rows)
    }
    pub fn corte_path(&self) -> Option<&str> {
        self.sheets
            .iter()
            .find(|(name, _)| name.eq_ignore_ascii_case("Corte"))
            .map(|(_, p)| p.as_str())
    }
    pub fn write(&self) -> Result<Vec<u8>, String> {
        let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, bytes) in &self.parts {
            writer
                .start_file(
                    name,
                    SimpleFileOptions::default()
                        .compression_method(zip::CompressionMethod::Deflated),
                )
                .map_err(err)?;
            writer.write_all(bytes).map_err(err)?;
        }
        Ok(writer.finish().map_err(err)?.into_inner())
    }
    pub fn add_corte(&mut self) -> Result<String, String> {
        if let Some(path) = self.corte_path() {
            return Ok(path.to_string());
        }
        let mut index = 1;
        while self
            .parts
            .contains_key(&format!("xl/worksheets/doliop-corte-{index}.xml"))
        {
            index += 1;
        }
        let path = format!("xl/worksheets/doliop-corte-{index}.xml");
        let wb = self.xml("xl/workbook.xml")?;
        let doc = parse(&wb)?;
        if doc.descendants().any(|n| {
            n.has_tag_name("workbookProtection") && n.attribute("lockStructure") == Some("1")
        }) {
            return Err(
                "La estructura del libro está protegida. Desprotégela antes de añadir Corte."
                    .into(),
            );
        }
        let id = doc
            .descendants()
            .filter(|n| n.has_tag_name("sheet"))
            .filter_map(|n| n.attribute("sheetId")?.parse::<usize>().ok())
            .max()
            .unwrap_or(0)
            + 1;
        let rels = self.xml("xl/_rels/workbook.xml.rels")?;
        let mut relation = format!("doliopCorte{index}");
        while rels.contains(&format!("Id=\"{relation}\"")) {
            relation.push('x');
        }
        let sheet = format!(
            "<sheet xmlns:r=\"{REL}\" name=\"Corte\" sheetId=\"{id}\" r:id=\"{relation}\"/>"
        );
        self.parts.insert(
            "xl/workbook.xml".into(),
            insert_children(&wb, "sheets", &sheet, 0)?.into_bytes(),
        );
        self.parts.insert("xl/_rels/workbook.xml.rels".into(),insert_children(&rels,"Relationships",&format!("<Relationship Id=\"{relation}\" Type=\"{REL}/worksheet\" Target=\"worksheets/doliop-corte-{index}.xml\"/>"),0)?.into_bytes());
        let ct = self.xml("[Content_Types].xml")?;
        self.parts.insert("[Content_Types].xml".into(),insert_children(&ct,"Types",&format!("<Override PartName=\"/{path}\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"),0)?.into_bytes());
        self.sheets.push(("Corte".into(), path.clone()));
        Ok(path)
    }
}
