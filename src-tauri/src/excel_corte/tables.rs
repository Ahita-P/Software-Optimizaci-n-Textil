use super::{
    package::{self, escape, parse, Book, NS, REL},
    sheet::HEADERS,
};

pub fn attach(book: &mut Book, sheet_path: &str, end: usize) -> Result<String, String> {
    let table_path = "xl/tables/doliop-corte.xml";
    let existing = book
        .parts
        .get(table_path)
        .map(|bytes| String::from_utf8(bytes.clone()).map_err(package::err))
        .transpose()?;
    let mut maximum = 0;
    let mut style = None;
    let mut names = vec![];
    for (name, bytes) in &book.parts {
        if name.starts_with("xl/tables/") && name.ends_with(".xml") && name != table_path {
            let xml = std::str::from_utf8(bytes).map_err(package::err)?;
            let doc = parse(xml)?;
            let table = doc.root_element();
            maximum = maximum.max(
                table
                    .attribute("id")
                    .and_then(|v| v.parse::<usize>().ok())
                    .unwrap_or(0),
            );
            if let Some(name) = table.attribute("displayName") {
                names.push(name.to_string());
            }
            if style.is_none() {
                style = doc
                    .descendants()
                    .find(|n| n.has_tag_name("tableStyleInfo"))
                    .and_then(|n| n.attribute("name"))
                    .map(str::to_string);
            }
        }
    }
    let (id, name) = if let Some(xml) = existing {
        let doc = parse(&xml)?;
        let t = doc.root_element();
        (
            t.attribute("id")
                .ok_or("La tabla Corte no tiene identificador.")?
                .parse::<usize>()
                .map_err(package::err)?,
            t.attribute("displayName")
                .ok_or("La tabla Corte no tiene nombre.")?
                .to_string(),
        )
    } else {
        let mut name = "Doliop_Corte".to_string();
        let mut n = 1;
        while names.iter().any(|s| s.eq_ignore_ascii_case(&name)) {
            n += 1;
            name = format!("Doliop_Corte_{n}");
        }
        (maximum + 1, name)
    };
    let columns = HEADERS
        .iter()
        .enumerate()
        .map(|(i, h)| format!("<tableColumn id=\"{}\" name=\"{}\"/>", i + 1, escape(h)))
        .collect::<String>();
    let last = package::letters(HEADERS.len());
    let table=format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?><table xmlns=\"{NS}\" id=\"{id}\" name=\"{name}\" displayName=\"{name}\" ref=\"A5:{last}{end}\" totalsRowShown=\"0\"><autoFilter ref=\"A5:{last}{end}\"/><tableColumns count=\"{}\">{columns}</tableColumns><tableStyleInfo name=\"{}\" showFirstColumn=\"0\" showLastColumn=\"0\" showRowStripes=\"1\" showColumnStripes=\"0\"/></table>",HEADERS.len(),escape(style.as_deref().unwrap_or("TableStyleMedium4")));
    book.parts.insert(table_path.into(), table.into_bytes());
    let ct = book.xml("[Content_Types].xml")?;
    if !parse(&ct)?
        .descendants()
        .any(|n| n.attribute("PartName") == Some("/xl/tables/doliop-corte.xml"))
    {
        let added="<Override PartName=\"/xl/tables/doliop-corte.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml\"/>";
        book.parts.insert(
            "[Content_Types].xml".into(),
            package::insert_children(&ct, "Types", added, 0)?.into_bytes(),
        );
    }
    let (folder, file) = sheet_path
        .rsplit_once('/')
        .ok_or("Ruta de Corte no válida.")?;
    let rel_path = format!("{folder}/_rels/{file}.rels");
    let rels=format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"doliopCorteTable\" Type=\"{REL}/table\" Target=\"/xl/tables/doliop-corte.xml\"/></Relationships>");
    book.parts.insert(rel_path, rels.into_bytes());
    Ok(format!("<tableParts count=\"1\"><tablePart xmlns:r=\"{REL}\" r:id=\"doliopCorteTable\"/></tableParts>"))
}
