use super::package::{parse, Book};
use roxmltree::Node;
use serde::Serialize;
use std::collections::HashMap;

#[derive(Clone, Default, Serialize)]
pub struct Style {
    pub background: Option<String>,
    pub color: Option<String>,
    pub bold: Option<bool>,
    pub italic: Option<bool>,
    pub underline: Option<bool>,
    pub font: Option<String>,
    pub size: Option<f64>,
    pub align: Option<String>,
    pub wrap: Option<bool>,
    pub format: Option<String>,
    pub border: Option<String>,
}
impl Style {
    pub fn overlay(&mut self, other: &Self) {
        macro_rules! apply {($($field:ident),*)=>{$(if other.$field.is_some(){self.$field=other.$field.clone();})*}}
        apply!(background, color, bold, italic, underline, font, size, align, wrap, format, border);
    }
}
pub struct Styles {
    pub cells: Vec<Style>,
    pub tables: HashMap<String, HashMap<String, Style>>,
}
fn theme(book: &Book) -> Vec<String> {
    let defaults = [
        "FFFFFF", "000000", "E7E6E6", "44546A", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5",
        "70AD47", "0563C1", "954F72",
    ];
    let mut result = defaults.map(str::to_string).to_vec();
    if let Ok(xml) = book.xml("xl/theme/theme1.xml") {
        if let Ok(doc) = parse(&xml) {
            let names = [
                "lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5",
                "accent6", "hlink", "folHlink",
            ];
            for (i, name) in names.iter().enumerate() {
                if let Some(v) = doc
                    .descendants()
                    .find(|n| n.has_tag_name(*name))
                    .and_then(|n| n.children().find(|c| c.is_element()))
                    .and_then(|n| n.attribute("val").or(n.attribute("lastClr")))
                {
                    result[i] = v.into();
                }
            }
        }
    }
    result
}
fn color(n: Node, palette: &[String]) -> Option<String> {
    let raw = if let Some(rgb) = n.attribute("rgb") {
        rgb.to_string()
    } else if let Some(i) = n.attribute("theme").and_then(|s| s.parse::<usize>().ok()) {
        palette.get(i)?.clone()
    } else {
        let indexed = [
            "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF",
            "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF",
            "800000", "008000", "000080", "808000", "800080", "008080", "C0C0C0", "808080",
            "9999FF", "993366", "FFFFCC", "CCFFFF", "660066", "FF8080", "0066CC", "CCCCFF",
            "000080", "FF00FF", "FFFF00", "00FFFF", "800080", "800000", "008080", "0000FF",
            "00CCFF", "CCFFFF", "CCFFCC", "FFFF99", "99CCFF", "FF99CC", "CC99FF", "FFCC99",
            "3366FF", "33CCCC", "99CC00", "FFCC00", "FF9900", "FF6600", "666699", "969696",
            "003366", "339966", "003300", "333300", "993300", "993366", "333399", "333333",
            "000000", "FFFFFF",
        ];
        indexed
            .get(n.attribute("indexed")?.parse::<usize>().ok()?)?
            .to_string()
    };
    let raw = raw
        .strip_prefix("FF")
        .filter(|_| raw.len() == 8)
        .unwrap_or(&raw);
    let raw = if raw.len() == 8 { &raw[2..] } else { raw };
    if raw.len() != 6 || !raw.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let tint = n
        .attribute("tint")
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(0.0)
        .clamp(-1.0, 1.0);
    let channels = (0..3)
        .map(|i| {
            let c = u8::from_str_radix(&raw[i * 2..i * 2 + 2], 16).ok()? as f64;
            Some(format!(
                "{:02X}",
                if tint < 0.0 {
                    c * (1.0 + tint)
                } else {
                    c + (255.0 - c) * tint
                }
                .round() as u8
            ))
        })
        .collect::<Option<Vec<_>>>()?;
    Some(format!("#{}", channels.join("")))
}
fn font(n: Node, p: &[String]) -> Style {
    let child = |name| n.children().find(|c| c.has_tag_name(name));
    let flag = |name| child(name).map(|c| c.attribute("val") != Some("0"));
    Style {
        color: child("color").and_then(|n| color(n, p)),
        font: child("name")
            .and_then(|n| n.attribute("val"))
            .map(str::to_string),
        size: child("sz")
            .and_then(|n| n.attribute("val"))
            .and_then(|v| v.parse().ok()),
        bold: flag("b"),
        italic: flag("i"),
        underline: flag("u"),
        ..Style::default()
    }
}
fn decoration(n: Node, p: &[String]) -> Style {
    let background = n
        .descendants()
        .find(|n| n.has_tag_name("patternFill") && n.attribute("patternType") == Some("solid"))
        .and_then(|n| n.children().find(|c| c.has_tag_name("fgColor")))
        .and_then(|n| color(n, p));
    let border = n
        .descendants()
        .find(|n| n.has_tag_name("bottom") && n.attribute("style").is_some())
        .and_then(|n| n.children().find(|c| c.has_tag_name("color")))
        .and_then(|n| color(n, p));
    Style {
        background,
        border,
        ..Style::default()
    }
}
pub fn read(book: &Book) -> Result<Styles, String> {
    if !book.parts.contains_key("xl/styles.xml") {
        return Ok(Styles {
            cells: vec![Style::default()],
            tables: HashMap::new(),
        });
    }
    let xml = book.xml("xl/styles.xml")?;
    let doc = parse(&xml)?;
    let palette = theme(book);
    let fonts = doc
        .descendants()
        .find(|n| n.has_tag_name("fonts"))
        .map(|n| {
            n.children()
                .filter(|c| c.is_element())
                .map(|n| font(n, &palette))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let fills = doc
        .descendants()
        .find(|n| n.has_tag_name("fills"))
        .map(|n| {
            n.children()
                .filter(|c| c.is_element())
                .map(|n| decoration(n, &palette))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let borders = doc
        .descendants()
        .find(|n| n.has_tag_name("borders"))
        .map(|n| {
            n.children()
                .filter(|c| c.is_element())
                .map(|n| decoration(n, &palette))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let formats = doc
        .descendants()
        .filter(|n| n.has_tag_name("numFmt"))
        .filter_map(|n| {
            Some((
                n.attribute("numFmtId")?.parse::<usize>().ok()?,
                n.attribute("formatCode")?.to_string(),
            ))
        })
        .collect::<HashMap<_, _>>();
    let mut cells = vec![];
    if let Some(xfs) = doc.descendants().find(|n| n.has_tag_name("cellXfs")) {
        for n in xfs.children().filter(|c| c.is_element()) {
            let index = |key| {
                n.attribute(key)
                    .and_then(|s| s.parse::<usize>().ok())
                    .unwrap_or(0)
            };
            let mut s = fonts.get(index("fontId")).cloned().unwrap_or_default();
            if let Some(fill) = fills.get(index("fillId")) {
                s.overlay(fill);
            }
            if let Some(border) = borders.get(index("borderId")) {
                s.overlay(border);
            }
            let id = index("numFmtId");
            s.format = formats.get(&id).cloned().or_else(|| match id {
                9 => Some("0%".into()),
                10 => Some("0.00%".into()),
                14..=17 => Some("dd/mm/yyyy".into()),
                18..=21 => Some("hh:mm:ss".into()),
                22 => Some("dd/mm/yyyy hh:mm".into()),
                1 => Some("0".into()),
                2 => Some("0.00".into()),
                3 => Some("#,##0".into()),
                4 => Some("#,##0.00".into()),
                _ => None,
            });
            if let Some(a) = n.children().find(|n| n.has_tag_name("alignment")) {
                s.align = a.attribute("horizontal").map(str::to_string);
                s.wrap = a.attribute("wrapText").map(|v| v == "1");
            }
            cells.push(s);
        }
    }
    let diffs = doc
        .descendants()
        .find(|n| n.has_tag_name("dxfs"))
        .map(|n| {
            n.children()
                .filter(|c| c.is_element())
                .map(|n| {
                    let mut s = decoration(n, &palette);
                    if let Some(f) = n.children().find(|c| c.has_tag_name("font")) {
                        s.overlay(&font(f, &palette));
                    }
                    s
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let mut tables = HashMap::new();
    for n in doc.descendants().filter(|n| n.has_tag_name("tableStyle")) {
        let mut rules = HashMap::new();
        for e in n.children().filter(|c| c.has_tag_name("tableStyleElement")) {
            if let (Some(kind), Some(s)) = (
                e.attribute("type"),
                e.attribute("dxfId")
                    .and_then(|s| s.parse::<usize>().ok())
                    .and_then(|i| diffs.get(i)),
            ) {
                rules.insert(kind.to_string(), s.clone());
            }
        }
        if let Some(name) = n.attribute("name") {
            tables.insert(name.into(), rules);
        }
    }
    Ok(Styles { cells, tables })
}
