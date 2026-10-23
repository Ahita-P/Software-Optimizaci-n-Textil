use super::package::{insert_children, parse, tag, Book, NS};
use std::collections::HashMap;

pub struct Styles {
    pub title: usize,
    pub note: usize,
    pub header: usize,
    pub date: usize,
    pub text: usize,
    pub integer: usize,
}
pub fn prepare(book: &mut Book) -> Result<Styles, String> {
    if let Some(path) = book.corte_path().filter(|path| {
        book.rows(path)
            .is_ok_and(|r| matches!(super::package::value(&r, 1, 21).as_str(), "2" | "3"))
    }) {
        let rows = book.rows(path)?;
        let style = |row, col| {
            rows.get(&row)
                .and_then(|r| r.get(&col))
                .map(|c| c.style)
                .ok_or("Falta el formato de Corte. No se modificó el archivo.")
        };
        return Ok(Styles {
            title: style(1, 1)?,
            note: style(2, 1)?,
            header: style(5, 1)?,
            date: style(6, 1)?,
            text: style(6, 2)?,
            integer: style(6, 13)?,
        });
    }
    let seed = Book::read(include_bytes!("../../assets/corte-template.xlsx"))?;
    let seed_style = seed
        .xml("xl/styles.xml")?
        .replace("<x:", "<")
        .replace("</x:", "</")
        .replace("xmlns:x=", "xmlns=");
    let mut target = book.xml("xl/styles.xml")?;
    let seed_doc = parse(&seed_style)?;
    let mut offsets = HashMap::new();
    let mut num_formats = HashMap::new();
    for name in [
        "numFmts",
        "fonts",
        "fills",
        "borders",
        "cellStyleXfs",
        "cellXfs",
    ] {
        let doc = parse(&target)?;
        let existing = doc.descendants().find(|n| n.has_tag_name(name));
        let offset = existing
            .map(|n| n.children().filter(|c| c.is_element()).count())
            .unwrap_or(0);
        offsets.insert(name, offset);
        let Some(collection) = seed_doc.descendants().find(|n| n.has_tag_name(name)) else {
            continue;
        };
        let mut content = String::new();
        let mut added = 0;
        let max_fmt = doc
            .descendants()
            .filter(|n| n.has_tag_name("numFmt"))
            .filter_map(|n| n.attribute("numFmtId")?.parse::<usize>().ok())
            .max()
            .unwrap_or(163)
            .max(163);
        for child in collection.children().filter(|n| n.is_element()) {
            let mut raw = seed_style[child.range()].to_string();
            let pos = raw
                .find(|c: char| c.is_whitespace() || c == '>' || c == '/')
                .ok_or("Formato XML incompleto.")?;
            raw.insert_str(pos, &format!(" xmlns=\"{NS}\""));
            if name == "numFmts" {
                let old = child
                    .attribute("numFmtId")
                    .ok_or("Formato numérico sin id.")?
                    .parse::<usize>()
                    .map_err(super::package::err)?;
                let next = max_fmt + added + 1;
                num_formats.insert(old, next);
                raw = raw.replace(
                    &format!("numFmtId=\"{old}\""),
                    &format!("numFmtId=\"{next}\""),
                );
            } else if name == "cellXfs" || name == "cellStyleXfs" {
                for (attribute, kind) in [
                    ("fontId", "fonts"),
                    ("fillId", "fills"),
                    ("borderId", "borders"),
                    ("xfId", "cellStyleXfs"),
                ] {
                    if let Some(old) = child.attribute(attribute) {
                        let number = old.parse::<usize>().map_err(super::package::err)?;
                        raw = raw.replace(
                            &format!("{attribute}=\"{old}\""),
                            &format!(
                                "{attribute}=\"{}\"",
                                number + offsets.get(kind).copied().unwrap_or(0)
                            ),
                        );
                    }
                }
                if let Some(old) = child
                    .attribute("numFmtId")
                    .and_then(|n| n.parse::<usize>().ok())
                {
                    if let Some(next) = num_formats.get(&old) {
                        raw = raw.replace(
                            &format!("numFmtId=\"{old}\""),
                            &format!("numFmtId=\"{next}\""),
                        );
                    }
                }
            }
            content.push_str(&raw);
            added += 1;
        }
        target = if existing.is_some() {
            insert_children(&target, name, &content, added)?
        } else {
            let at = tag(&doc, "fonts")?.range().start;
            format!(
                "{}<{name} xmlns=\"{NS}\" count=\"{added}\">{content}</{name}>{}",
                &target[..at],
                &target[at..]
            )
        };
    }
    let rows = seed.rows(&seed.sheets[0].1)?;
    let base = offsets["cellXfs"];
    let style = |r, c| {
        rows.get(&r)
            .and_then(|row| row.get(&c))
            .map(|c| base + c.style)
            .ok_or("Plantilla de Corte incompleta.")
    };
    let result = Styles {
        title: style(1, 1)?,
        note: style(2, 1)?,
        header: style(5, 1)?,
        date: style(6, 1)?,
        text: style(6, 2)?,
        integer: style(6, 13)?,
    };
    book.parts
        .insert("xl/styles.xml".into(), target.into_bytes());
    Ok(result)
}
