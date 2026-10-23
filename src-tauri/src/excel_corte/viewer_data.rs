use super::{
    package::{self, Book, Rows, REL},
    viewer_styles::{self, Style, Styles},
};
use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct Sheet {
    pub name: String,
    pub rows: u32,
    pub columns: usize,
    pub hidden: bool,
}
#[derive(Serialize)]
pub struct Column {
    pub index: usize,
    pub width: f64,
    pub hidden: bool,
}
#[derive(Serialize)]
pub struct Cell {
    pub column: usize,
    pub text: String,
    pub number: Option<f64>,
    pub formula: Option<String>,
    pub style: Style,
}
#[derive(Serialize)]
pub struct Row {
    pub index: u32,
    pub height: f64,
    pub hidden: bool,
    pub cells: Vec<Cell>,
}
#[derive(Serialize)]
pub struct Page {
    pub rows: Vec<Row>,
    pub columns: Vec<Column>,
    pub matches: usize,
    pub offset: usize,
    pub merges: Vec<[u32; 4]>,
    pub compatibility: bool,
}
pub struct Session {
    pub token: String,
    pub path: String,
    pub book: Book,
    pub sheets: Vec<Sheet>,
    pub styles: Styles,
    pub date1904: bool,
}
pub fn coordinate(s: &str) -> (u32, usize) {
    let row = s
        .trim_start_matches(|c: char| c.is_ascii_alphabetic() || c == '$')
        .replace('$', "")
        .parse()
        .unwrap_or(0);
    (row, package::col(s.trim_start_matches('$')))
}
pub fn range(s: &str) -> [u32; 4] {
    let mut parts = s.split(':');
    let a = coordinate(parts.next().unwrap_or(""));
    let b = coordinate(parts.next().unwrap_or(s));
    [a.0, a.1 as u32, b.0, b.1 as u32]
}
fn dimensions(rows: &Rows) -> (u32, usize) {
    let mut count = (0, 0);
    for (r, cells) in rows {
        for (c, v) in cells {
            if !v.text.is_empty() || v.formula.is_some() {
                count.0 = count.0.max(*r);
                count.1 = count.1.max(*c);
            }
        }
    }
    count
}
impl Session {
    pub fn new(bytes: &[u8], path: String) -> Result<Self, String> {
        let book = Book::read(bytes)?;
        let styles = viewer_styles::read(&book)?;
        let wb = book.xml("xl/workbook.xml")?;
        let doc = package::parse(&wb)?;
        let names = doc
            .descendants()
            .filter(|n| n.has_tag_name("sheet"))
            .map(|n| n.attribute("state").is_some_and(|s| s != "visible"))
            .collect::<Vec<_>>();
        let mut sheets = vec![];
        for (i, (name, path)) in book.sheets.iter().enumerate() {
            let (rows, columns) = dimensions(&book.rows(path)?);
            sheets.push(Sheet {
                name: name.clone(),
                rows,
                columns,
                hidden: names.get(i).copied().unwrap_or(false),
            });
        }
        let date1904 = doc.descendants().any(|n| {
            n.has_tag_name("workbookPr") && matches!(n.attribute("date1904"), Some("1" | "true"))
        });
        let token = format!(
            "viewer-{}-{:?}",
            &super::registry::hash(bytes)[..16],
            std::time::SystemTime::now()
        );
        Ok(Self {
            token,
            path,
            book,
            sheets,
            styles,
            date1904,
        })
    }
    pub fn page(&self, index: usize, offset: usize, query: &str) -> Result<Page, String> {
        let sheet = self
            .sheets
            .get(index)
            .ok_or("La hoja no existe en este libro.")?;
        if sheet.columns > 256 {
            return Err(
                "Esta hoja supera las 256 columnas del visor. Puedes consultarla en Excel.".into(),
            );
        }
        let path = &self.book.sheets[index].1;
        let all = self.book.rows(path)?;
        let xml = self.book.xml(path)?;
        let doc = package::parse(&xml)?;
        let columns = (1..=sheet.columns)
            .map(|index| {
                let n = doc.descendants().find(|n| {
                    n.has_tag_name("col")
                        && n.attribute("min")
                            .and_then(|s| s.parse::<usize>().ok())
                            .is_some_and(|v| v <= index)
                        && n.attribute("max")
                            .and_then(|s| s.parse::<usize>().ok())
                            .is_some_and(|v| v >= index)
                });
                Column {
                    index,
                    width: n
                        .and_then(|n| n.attribute("width"))
                        .and_then(|s| s.parse::<f64>().ok())
                        .unwrap_or(16.0)
                        .clamp(5.0, 90.0)
                        * 7.0,
                    hidden: n.is_some_and(|n| n.attribute("hidden") == Some("1")),
                }
            })
            .collect();
        let query = query.trim().to_lowercase();
        let selected = (1..=sheet.rows)
            .filter(|r| {
                query.is_empty()
                    || all.get(r).is_some_and(|cs| {
                        cs.values().any(|c| c.text.to_lowercase().contains(&query))
                    })
            })
            .collect::<Vec<_>>();
        let offset = offset.min(selected.len().saturating_sub(1)) / 100 * 100;
        let table_rules = self.table_rules(path, &doc)?;
        let mut rows = vec![];
        let mut compatibility = false;
        for r in selected.iter().skip(offset).take(100) {
            let info = doc.descendants().find(|n| {
                n.has_tag_name("row")
                    && n.attribute("r").and_then(|s| s.parse::<u32>().ok()) == Some(*r)
            });
            let mut cells = vec![];
            for c in 1..=sheet.columns {
                let value = all.get(r).and_then(|row| row.get(&c));
                let direct_style = value
                    .and_then(|v| self.styles.cells.get(v.style))
                    .cloned()
                    .unwrap_or_default();
                let mut style = Style::default();
                for (rect, name, stripes) in &table_rules {
                    if *r >= rect[0]
                        && *r <= rect[2]
                        && c >= rect[1] as usize
                        && c <= rect[3] as usize
                    {
                        if let Some(rules) = self.styles.tables.get(name) {
                            for key in [
                                "wholeTable",
                                if *r == rect[0] {
                                    "headerRow"
                                } else if *stripes && (*r - rect[0]) % 2 == 0 {
                                    "secondRowStripe"
                                } else {
                                    "firstRowStripe"
                                },
                            ] {
                                if let Some(s) = rules.get(key) {
                                    style.overlay(s);
                                }
                            }
                        }
                    }
                }
                style.overlay(&direct_style);
                if let Some(value) = value {
                    compatibility |= value
                        .formula
                        .as_ref()
                        .is_some_and(|f| f.contains("DUMMYFUNCTION"));
                    cells.push(Cell {
                        column: c,
                        text: value.text.clone(),
                        number: value.number,
                        formula: value.formula.clone(),
                        style,
                    });
                } else {
                    cells.push(Cell {
                        column: c,
                        text: String::new(),
                        number: None,
                        formula: None,
                        style,
                    });
                }
            }
            rows.push(Row {
                index: *r,
                height: info
                    .and_then(|n| n.attribute("ht"))
                    .and_then(|s| s.parse::<f64>().ok())
                    .unwrap_or(21.0)
                    .clamp(15.0, 180.0)
                    * 4.0
                    / 3.0,
                hidden: info.is_some_and(|n| n.attribute("hidden") == Some("1")),
                cells,
            });
        }
        let merges = doc
            .descendants()
            .filter(|n| n.has_tag_name("mergeCell"))
            .filter_map(|n| n.attribute("ref"))
            .map(range)
            .collect();
        Ok(Page {
            rows,
            columns,
            matches: selected.len(),
            offset,
            merges,
            compatibility,
        })
    }
    fn table_rules(
        &self,
        path: &str,
        doc: &roxmltree::Document,
    ) -> Result<Vec<([u32; 4], String, bool)>, String> {
        let (folder, file) = path.rsplit_once('/').ok_or("Ruta de hoja no válida.")?;
        let rel_path = format!("{folder}/_rels/{file}.rels");
        let mut result = vec![];
        if let Ok(rels) = self.book.xml(&rel_path) {
            let rels = package::parse(&rels)?;
            for n in doc.descendants().filter(|n| n.has_tag_name("tablePart")) {
                let id = n.attribute((REL, "id")).unwrap_or("");
                if let Some(target) = rels
                    .descendants()
                    .find(|n| n.has_tag_name("Relationship") && n.attribute("Id") == Some(id))
                    .and_then(|n| n.attribute("Target"))
                {
                    let resolved = if target.starts_with('/') {
                        target.trim_start_matches('/').to_string()
                    } else {
                        let mut bits = folder.split('/').collect::<Vec<_>>();
                        for p in target.split('/') {
                            if p == ".." {
                                bits.pop();
                            } else if p != "." {
                                bits.push(p);
                            }
                        }
                        bits.join("/")
                    };
                    let xml = self.book.xml(&resolved)?;
                    let td = package::parse(&xml)?;
                    let table = td.root_element();
                    if let Some(style) = table.children().find(|n| n.has_tag_name("tableStyleInfo"))
                    {
                        result.push((
                            range(table.attribute("ref").unwrap_or("")),
                            style.attribute("name").unwrap_or("").into(),
                            style.attribute("showRowStripes") != Some("0"),
                        ));
                    }
                }
            }
        }
        Ok(result)
    }
}
