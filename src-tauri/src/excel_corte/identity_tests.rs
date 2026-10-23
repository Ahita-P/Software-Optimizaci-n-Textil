use super::{
    catalog::{self, Choice},
    package::{self, value, Book},
    sheet,
    tests::{record, sample},
};

fn partial_catalog() -> Book {
    let mut book = sample("");
    let xml = book.xml("xl/worksheets/sheet1.xml").unwrap()
        .replace("</row><row r=\"2\">", "<c r=\"I1\" t=\"inlineStr\"><is><t>Codigo Producto Completo</t></is></c><c r=\"J1\" t=\"inlineStr\"><is><t>Talla-Modelo</t></is></c></row><row r=\"2\">")
        .replace("<t>Marca de prueba</t>", "<t></t>")
        .replace("<t>4</t>", "<t></t>")
        .replace("</row></sheetData>", "<c r=\"I2\" t=\"inlineStr\"><is><t>REF-S</t></is></c><c r=\"J2\" t=\"inlineStr\"><is><t>S</t></is></c></row></sheetData>");
    let doc = package::parse(&xml).unwrap();
    let row = doc
        .descendants()
        .find(|n| n.has_tag_name("row") && n.attribute("r") == Some("2"))
        .unwrap();
    let copy = xml[row.range()]
        .replace("2\"", "3\"")
        .replace("REF-S", "REF-M");
    let xml = package::insert_children(&xml, "sheetData", &copy, 0).unwrap();
    book.parts
        .insert("xl/worksheets/sheet1.xml".into(), xml.into_bytes());
    book
}

#[test]
fn unique_references_allow_partial_variants_and_preserve_missing_attributes() {
    let mut book = partial_catalog();
    let cats = catalog::catalogs(&book).unwrap();
    assert_eq!(cats[0].reference_column, Some(9));
    let mut records = vec![];
    for variant in &cats[0].variants {
        assert!(!variant.complete);
        assert!(variant.selectable);
        assert_eq!(variant.matches, 1);
        assert!(variant.fields[2].is_empty());
        assert!(variant.fields[6].is_empty());
        let choice = Choice {
            sheet: cats[0].sheet.clone(),
            fields: variant.fields.clone(),
            reference: variant.reference.clone(),
        };
        assert_eq!(catalog::resolve(&cats, &choice).unwrap().1.row, variant.row);
        let mut r = record();
        r.uid = variant.reference.clone().unwrap();
        r.choice = choice;
        records.push(r);
    }
    let mut no_reference = records[0].choice.clone();
    no_reference.reference = None;
    assert!(catalog::resolve(&cats, &no_reference).is_err());
    let mut fabricated = records[0].choice.clone();
    fabricated.fields[2] = "Inventada".into();
    assert!(catalog::resolve(&cats, &fabricated).is_err());
    sheet::render(&mut book, &cats, &records, "LOTE-000060").unwrap();
    let rows = book.rows(book.corte_path().unwrap()).unwrap();
    assert_eq!(value(&rows, 6, 22), "REF-S");
    assert_eq!(value(&rows, 7, 22), "REF-M");
    assert_eq!(rows[&6][&20].number, Some(1.0));
    assert!(rows[&6][&20].formula.as_ref().unwrap().contains("$V6"));
    assert!(value(&rows, 6, 8).is_empty());
    assert_eq!(value(&rows, 6, 16), "Stock no registrado");
    let restored = sheet::read_records(&rows).unwrap();
    assert_eq!(restored[0].choice, records[0].choice);
    assert_eq!(sheet::upsert(restored, &records).unwrap().len(), 2);
    let before = book.parts["xl/styles.xml"].clone();
    sheet::render(&mut book, &cats, &records, "LOTE-000060").unwrap();
    assert_eq!(book.parts["xl/styles.xml"], before);
    assert_eq!(
        sheet::read_records(&book.rows(book.corte_path().unwrap()).unwrap())
            .unwrap()
            .len(),
        2
    );
}

#[test]
fn duplicate_references_are_rejected_even_if_attributes_differ() {
    let mut book = partial_catalog();
    let xml = book
        .xml("xl/worksheets/sheet1.xml")
        .unwrap()
        .replace("REF-M", "REF-S")
        .replace(
            "<c r=\"B3\" t=\"inlineStr\"><is><t>Producto de prueba</t>",
            "<c r=\"B3\" t=\"inlineStr\"><is><t>Otro nombre</t>",
        );
    book.parts
        .insert("xl/worksheets/sheet1.xml".into(), xml.into_bytes());
    let cats = catalog::catalogs(&book).unwrap();
    assert!(cats[0]
        .variants
        .iter()
        .all(|v| !v.selectable && v.matches == 2));
    let v = &cats[0].variants[0];
    assert!(catalog::resolve(
        &cats,
        &Choice {
            sheet: cats[0].sheet.clone(),
            fields: v.fields.clone(),
            reference: v.reference.clone()
        }
    )
    .is_err());
}

#[test]
fn legacy_corte_keeps_lot_date_notes_and_supports_new_reference_column() {
    let mut book = sample("");
    let cats = catalog::catalogs(&book).unwrap();
    let mut r = record();
    r.notes = "Conservar esta nota".into();
    sheet::render(&mut book, &cats, &[r.clone()], &r.lot).unwrap();
    let mut rows = book.rows(book.corte_path().unwrap()).unwrap();
    rows.get_mut(&1).unwrap().get_mut(&21).unwrap().text = "2".into();
    rows.get_mut(&5).unwrap().remove(&22);
    rows.get_mut(&6).unwrap().remove(&22);
    let previous = sheet::read_records(&rows).unwrap();
    let merged = sheet::upsert(previous, &[r.clone()]).unwrap();
    sheet::render(&mut book, &cats, &merged, &r.lot).unwrap();
    let restored = sheet::read_records(&book.rows(book.corte_path().unwrap()).unwrap()).unwrap();
    assert_eq!(restored[0].lot, r.lot);
    assert_eq!(restored[0].date, r.date);
    assert_eq!(restored[0].notes, r.notes);
    assert!(restored[0].choice.reference.is_none());
}

#[test]
fn a_row_without_reference_counts_also_matching_rows_that_have_one() {
    let mut book = partial_catalog();
    let xml = book
        .xml("xl/worksheets/sheet1.xml")
        .unwrap()
        .replace("<t></t>", "<t>Dato</t>")
        .replace("REF-M", "");
    book.parts
        .insert("xl/worksheets/sheet1.xml".into(), xml.into_bytes());
    let cats = catalog::catalogs(&book).unwrap();
    assert!(cats[0].variants[0].selectable);
    let no_reference = &cats[0].variants[1];
    assert!(no_reference.complete);
    assert_eq!(no_reference.matches, 2);
    assert!(!no_reference.selectable);
}
