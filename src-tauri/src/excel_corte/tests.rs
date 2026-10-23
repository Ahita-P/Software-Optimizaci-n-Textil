use super::catalog::Choice;
use super::package::{escape, Book, NS, REL};
use super::*;
use serde_json::json;
use std::collections::BTreeMap;

pub(super) fn sample(stock: &str) -> Book {
    let seed = Book::read(include_bytes!("../../assets/corte-template.xlsx")).unwrap();
    let mut parts = BTreeMap::new();
    parts.insert("xl/styles.xml".into(), seed.parts["xl/styles.xml"].clone());
    parts.insert("xl/workbook.xml".into(),format!("<workbook xmlns=\"{NS}\" xmlns:r=\"{REL}\"><sheets><sheet name=\"Tienda &amp; catálogo\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>").into_bytes());
    parts.insert("xl/_rels/workbook.xml.rels".into(),format!("<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"{REL}/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>").into_bytes());
    parts.insert(
        "[Content_Types].xml".into(),
        b"<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"/>".to_vec(),
    );
    let mut cells = String::new();
    for (i, t) in [
        "Código",
        "Nombre del Producto",
        "Marca",
        "Modelo",
        "Estampado",
        "Color",
        "Talla",
        "Stock",
    ]
    .iter()
    .enumerate()
    {
        cells.push_str(&format!(
            "<c r=\"{}1\" t=\"inlineStr\"><is><t>{}</t></is></c>",
            package::letters(i + 1),
            escape(t)
        ));
    }
    let mut body = String::new();
    for (i, t) in [
        "X001",
        "Producto de prueba",
        "Marca de prueba",
        "Modelo A",
        "Puntos * y ?",
        "Azul",
        "4",
    ]
    .iter()
    .enumerate()
    {
        body.push_str(&format!(
            "<c r=\"{}2\" t=\"inlineStr\"><is><t>{}</t></is></c>",
            package::letters(i + 1),
            escape(t)
        ));
    }
    body.push_str(stock);
    parts.insert("xl/worksheets/sheet1.xml".into(),format!("<worksheet xmlns=\"{NS}\"><sheetData><row r=\"1\">{cells}</row><row r=\"2\">{body}</row></sheetData></worksheet>").into_bytes());
    let source = Book {
        parts,
        sheets: vec![],
        strings: vec![],
    };
    Book::read(&source.write().unwrap()).unwrap()
}
pub(super) fn record() -> sheet::Record {
    sheet::Record {
        uid: "test-instance/execution/product".into(),
        lot: "Lote de prueba".into(),
        execution: 1,
        priority: 1,
        choice: Choice {
            sheet: "Tienda & catálogo".into(),
            reference: None,
            fields: [
                "X001",
                "Producto de prueba",
                "Marca de prueba",
                "Modelo A",
                "Puntos * y ?",
                "Azul",
                "4",
            ]
            .map(str::to_string)
            .to_vec(),
        },
        planned: 100,
        cut: None,
        date: 46300.5,
        notes: String::new(),
    }
}
#[test]
fn adds_only_corte_preserving_original_worksheet_and_uses_exact_variant_formulas() {
    let mut book = sample("<c r=\"H2\"><v>7</v></c>");
    let original = book.parts["xl/worksheets/sheet1.xml"].clone();
    let cats = catalog::catalogs(&book).unwrap();
    assert_eq!(cats.len(), 1);
    let r = record();
    assert_eq!(
        catalog::resolve(&cats, &r.choice).unwrap().1.stock,
        Some(7.0)
    );
    sheet::render(&mut book, &cats, &[r], "Lote de prueba").unwrap();
    assert_eq!(book.parts["xl/worksheets/sheet1.xml"], original);
    let result = Book::read(&book.write().unwrap()).unwrap();
    assert_eq!(result.sheets.len(), 2);
    let rows = result.rows(result.corte_path().unwrap()).unwrap();
    assert_eq!(package::value(&rows, 6, 16), "7");
    assert_eq!(package::value(&rows, 6, 14), "");
    assert_eq!(package::value(&rows, 6, 15), "Pendiente");
    let formula = rows[&6][&20].formula.as_ref().unwrap();
    assert!(formula.contains("SUMPRODUCT"));
    assert!(!formula.contains("COUNTIFS"));
    assert!(rows[&3][&6].formula.as_ref().unwrap().contains("SUMIFS"));
    assert!(rows[&6][&16].formula.as_ref().unwrap().contains("ISNUMBER"));
    assert_eq!(sheet::read_records(&rows).unwrap()[0].planned, 100);
}
#[test]
fn blank_text_negative_and_fractional_stock_stay_unknown_and_real_zero_remains_zero() {
    for (cell, expected) in [
        ("", None),
        ("<c r=\"H2\" t=\"inlineStr\"><is><t>---</t></is></c>", None),
        ("<c r=\"H2\"><v>-1</v></c>", None),
        ("<c r=\"H2\"><v>1.5</v></c>", None),
        ("<c r=\"H2\"><v>0</v></c>", Some(0.0)),
    ] {
        let mut book = sample(cell);
        let cats = catalog::catalogs(&book).unwrap();
        assert_eq!(cats[0].variants[0].stock, expected);
        sheet::render(&mut book, &cats, &[record()], "Lote").unwrap();
        let rows = book.rows(book.corte_path().unwrap()).unwrap();
        assert_eq!(rows[&6][&16].number, expected);
        if expected.is_none() {
            assert_eq!(package::value(&rows, 6, 16), "Stock no registrado");
        }
    }
}
#[test]
fn duplicate_and_incomplete_variants_cannot_be_selected() {
    let mut book = sample("");
    let xml = book.xml("xl/worksheets/sheet1.xml").unwrap();
    let doc = package::parse(&xml).unwrap();
    let row = doc
        .descendants()
        .find(|n| n.has_tag_name("row") && n.attribute("r") == Some("2"))
        .unwrap();
    let copy = xml[row.range()].replace("2\"", "3\"");
    book.parts.insert(
        "xl/worksheets/sheet1.xml".into(),
        package::insert_children(&xml, "sheetData", &copy, 0)
            .unwrap()
            .into_bytes(),
    );
    let cats = catalog::catalogs(&book).unwrap();
    assert_eq!(cats[0].variants[0].matches, 2);
    assert!(catalog::resolve(&cats, &record().choice).is_err());
    let mut incomplete = record().choice;
    incomplete.fields[4] = "---".into();
    assert!(catalog::resolve(&cats, &incomplete).is_err());
}

#[test]
fn variant_matching_preserves_literal_attributes_like_excel_formulas() {
    let mut book = sample("<c r=\"H2\"><v>7</v></c>");
    let xml = book
        .xml("xl/worksheets/sheet1.xml")
        .unwrap()
        .replace("Producto de prueba", " Producto  de prueba ");
    book.parts
        .insert("xl/worksheets/sheet1.xml".into(), xml.into_bytes());
    let cats = catalog::catalogs(&book).unwrap();
    assert!(catalog::resolve(&cats, &record().choice).is_err());
    let mut chosen = record();
    chosen.choice.fields = cats[0].variants[0].fields.clone();
    assert_eq!(
        catalog::resolve(&cats, &chosen.choice).unwrap().1.stock,
        Some(7.0)
    );
    sheet::render(&mut book, &cats, &[chosen], "Lote").unwrap();
    let rows = book.rows(book.corte_path().unwrap()).unwrap();
    assert_eq!(rows[&6][&16].number, Some(7.0));
    assert!(!rows[&6][&20].formula.as_ref().unwrap().contains("TRIM("));
    assert!(!catalog::same(&["A\tB".into()], &["A B".into()]));
}
#[test]
fn repeat_exports_update_confirmation_once_preserve_notes_and_reject_changed_identity() {
    let mut r = record();
    r.notes = "Nota del usuario".into();
    let existing = vec![r.clone()];
    let same = sheet::upsert(existing.clone(), &[r.clone()]).unwrap();
    assert_eq!(same.len(), 1);
    r.cut = Some(100);
    let confirmed = sheet::upsert(same, &[r.clone()]).unwrap();
    assert_eq!(confirmed[0].notes, "Nota del usuario");
    assert_eq!(confirmed[0].cut, Some(100));
    let mut altered = r.clone();
    altered.lot = "Otro lote".into();
    assert!(sheet::upsert(confirmed.clone(), &[altered]).is_err());
    r.cut = None;
    assert!(sheet::upsert(confirmed, &[r]).is_err());
}
#[test]
fn repeated_updates_do_not_accumulate_styles_and_keep_excel_dates_typed() {
    let mut book = sample("");
    let cats = catalog::catalogs(&book).unwrap();
    sheet::render(&mut book, &cats, &[record()], "Lote").unwrap();
    let styles = book.parts["xl/styles.xml"].clone();
    let rows = book.rows(book.corte_path().unwrap()).unwrap();
    let records = sheet::read_records(&rows).unwrap();
    sheet::render(&mut book, &cats, &records, "Lote").unwrap();
    assert_eq!(book.parts["xl/styles.xml"], styles);
    let rows = book.rows(book.corte_path().unwrap()).unwrap();
    assert_eq!(rows[&6][&1].number, Some(46300.5));
    let xml = book.xml("xl/styles.xml").unwrap();
    package::parse(&xml).unwrap();
}
#[test]
fn empty_template_can_be_reopened_and_filled_without_fabricated_records() {
    let mut book = sample("");
    let cats = catalog::catalogs(&book).unwrap();
    sheet::render(&mut book, &cats, &[], "").unwrap();
    let rows = book.rows(book.corte_path().unwrap()).unwrap();
    assert!(sheet::read_records(&rows).unwrap().is_empty());
    sheet::render(&mut book, &cats, &[record()], "Lote").unwrap();
    assert_eq!(
        sheet::read_records(&book.rows(book.corte_path().unwrap()).unwrap())
            .unwrap()
            .len(),
        1
    );
}
#[test]
fn file_conflicts_keep_the_previous_workbook_and_do_not_leave_temporary_files() {
    let root = std::env::temp_dir().join(
        format!(
            "corte-test-{}-{:?}",
            std::process::id(),
            std::time::SystemTime::now()
        )
        .replace(':', "-"),
    );
    std::fs::create_dir_all(&root).unwrap();
    let path = root.join("libro.xlsx");
    std::fs::write(&path, b"PKprevious").unwrap();
    let before = registry::hash(b"PKprevious");
    std::fs::write(&path, b"PKexternal-edit").unwrap();
    assert!(files::write(&path, b"PKnext", Some(&before)).is_err());
    assert_eq!(std::fs::read(&path).unwrap(), b"PKexternal-edit");
    assert_eq!(std::fs::read_dir(&root).unwrap().count(), 1);
    assert!(files::write(&path, b"PKnext", None).is_err());
    std::fs::remove_file(&path).unwrap();
    std::fs::remove_dir(root).unwrap();
}
pub(super) async fn database() -> SqlitePool {
    let pool = sqlx::sqlite::SqlitePoolOptions::new()
        .max_connections(1)
        .connect("sqlite::memory:")
        .await
        .unwrap();
    sqlx::raw_sql("CREATE TABLE Configuracion(clave TEXT PRIMARY KEY,valor_json TEXT);CREATE TABLE Ejecucion(idEjecucion INTEGER PRIMARY KEY,activo INTEGER,estado TEXT,estado_registro TEXT,registro_json TEXT,plan_json TEXT);CREATE TABLE MovimientoRollo(idEjecucion INTEGER,confirmado_en TEXT);")
        .execute(&pool).await.unwrap();
    sqlx::raw_sql(include_str!("../../migrations/07_excel_corte.sql"))
        .execute(&pool)
        .await
        .unwrap();
    let data = json!({"produced":100,"requests":[{"key":"main","name":"Principal","size":"T-4","priority":1},{"key":"rescue","name":"Rescate","size":"T-M","priority":2}],"snapshot":{"rescueUnits":32},"templates":[{"fabric":"principal","units":100},{"fabric":"secundaria","units":100}]});
    sqlx::query("INSERT INTO Ejecucion VALUES(1,1,'COMPLETADO','COMPLETADO',?,NULL)")
        .bind(data.to_string())
        .execute(&pool)
        .await
        .unwrap();
    pool
}
#[test]
fn sqlite_counts_complete_garments_once_and_receipts_are_idempotent_without_consuming_rolls() {
    tauri::async_runtime::block_on(async {
        let pool = database().await;
        let c = registry::context(&pool, 1).await.unwrap();
        assert!(!c.confirmed);
        assert_eq!(
            c.requests.iter().map(|q| q.planned).collect::<Vec<_>>(),
            vec![100, 32]
        );
        let selections: Vec<_> = c
            .requests
            .iter()
            .map(|q| registry::Selection {
                key: q.key.clone(),
                choice: record().choice,
            })
            .collect();
        assert_eq!(c.lot, "LOTE-000001");
        let rows = registry::records(&c, &selections, false).unwrap();
        assert!(rows.iter().all(|r| r.lot == c.lot));
        assert!(rows.iter().all(|r| r.cut.is_none()));
        let date1904 = registry::records(&c, &selections, true).unwrap();
        assert_eq!(rows[0].date - date1904[0].date, 1462.0);
        for _ in 0..2 {
            let file = registry::prepare(&pool, "prueba.xlsx", 1, "Lote", &rows, "before")
                .await
                .unwrap();
            registry::finish(&pool, file, 1, "prueba.xlsx", "after", &selections)
                .await
                .unwrap();
        }
        assert_eq!(
            sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM CorteExportacion")
                .fetch_one(&pool)
                .await
                .unwrap(),
            1
        );
        assert_eq!(
            sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM MovimientoRollo")
                .fetch_one(&pool)
                .await
                .unwrap(),
            0
        );
        sqlx::query("INSERT INTO MovimientoRollo VALUES(1,'2026-01-01')")
            .execute(&pool)
            .await
            .unwrap();
        let confirmed = registry::context(&pool, 1).await.unwrap();
        assert_eq!(confirmed.lot, "Lote");
        let confirmed_rows = registry::records(&confirmed, &selections, false).unwrap();
        assert_eq!(confirmed_rows[0].cut, Some(100));
        assert_eq!(confirmed_rows[1].cut, Some(32));
        assert_eq!(c.requests[0].uid, confirmed.requests[0].uid);
        assert!(registry::records(&confirmed, &selections[..1], false).is_err());
    });
}
#[test]
#[ignore = "Requires an explicitly selected workbook; writes only verification copies in the workspace"]
fn real_workbook_preservation() {
    let source = std::env::var("DOLIOP_CORTE_SOURCE").expect("Define DOLIOP_CORTE_SOURCE");
    let bytes = files::read(std::path::Path::new(&source)).unwrap();
    let mut book = Book::read(&bytes).unwrap();
    let original = book.parts.clone();
    let catalogs = catalog::catalogs(&book).unwrap();
    sheet::render(&mut book, &catalogs, &[], "").unwrap();
    let out = book.write().unwrap();
    let root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .join("output/spreadsheets");
    std::fs::create_dir_all(&root).unwrap();
    std::fs::write(root.join("Catalogo-Berendson-con-Corte.xlsx"), &out).unwrap();
    let check = Book::read(&out).unwrap();
    assert_eq!(check.sheets.len(), 10);
    let view = super::viewer_data::Session::new(&out, "verification.xlsx".into()).unwrap();
    assert_eq!(view.sheets.len(), 10);
    let general = view.page(0, 0, "").unwrap();
    assert_eq!(
        general.rows[0].cells[0].style.background.as_deref(),
        Some("#356854")
    );
    let corte = view.page(9, 0, "").unwrap();
    assert_eq!(corte.columns.iter().filter(|c| c.hidden).count(), 3);
    for (name, data) in &original {
        if ![
            "xl/styles.xml",
            "xl/workbook.xml",
            "xl/_rels/workbook.xml.rels",
            "[Content_Types].xml",
        ]
        .contains(&name.as_str())
        {
            assert_eq!(check.parts.get(name), Some(data), "Se alteró {name}");
        }
    }
    assert_eq!(
        registry::hash(&files::read(std::path::Path::new(&source)).unwrap()),
        registry::hash(&bytes)
    );
    let mut filled = Book::read(&out).unwrap();
    let cat = catalogs
        .iter()
        .find(|c| {
            c.warning.is_none()
                && c.columns[7] > 0
                && c.variants
                    .iter()
                    .any(|v| v.complete && v.matches == 1 && v.stock.is_some())
        })
        .unwrap();
    let variant = cat
        .variants
        .iter()
        .find(|v| v.complete && v.matches == 1 && v.stock.is_some())
        .unwrap();
    let mut r = record();
    r.choice = Choice {
        sheet: cat.sheet.clone(),
        fields: variant.fields.clone(),
        reference: variant.reference.clone(),
    };
    r.cut = Some(100);
    sheet::render(&mut filled, &catalogs, &[r], "Lote de prueba").unwrap();
    let proof = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .join("output/verification/corte/first-export.xlsx");
    std::fs::write(proof, filled.write().unwrap()).unwrap();
}
