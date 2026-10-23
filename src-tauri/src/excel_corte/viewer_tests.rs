use super::{package::Book, tests::sample, viewer_data::Session};
#[test]
fn catalog_exposes_the_legacy_reference_without_replacing_commercial_attributes() {
    let mut book = sample("");
    let xml=book.xml("xl/worksheets/sheet1.xml").unwrap()
      .replace("</row><row r=\"2\">","<c r=\"I1\" t=\"inlineStr\"><is><t>Codigo Producto Completo</t></is></c></row><row r=\"2\">")
      .replace("</row></sheetData>","<c r=\"I2\" t=\"inlineStr\"><is><t>REF-04</t></is></c></row></sheetData>");
    book.parts
        .insert("xl/worksheets/sheet1.xml".into(), xml.into_bytes());
    let cats = super::catalog::catalogs(&book).unwrap();
    assert_eq!(cats[0].variants[0].reference.as_deref(), Some("REF-04"));
    assert_eq!(cats[0].variants[0].fields[6], "4");
}
#[test]
fn reader_searches_the_entire_sheet_preserves_formulas_and_does_not_mutate_the_file() {
    let mut book = sample("<c r=\"H2\"><v>7</v></c>");
    let xml = book.xml("xl/worksheets/sheet1.xml").unwrap().replace(
        "</sheetData>",
        "<row r=\"130\"><c r=\"A130\" t=\"str\"><f>1+2</f><v>needle</v></c></row></sheetData>",
    );
    book.parts
        .insert("xl/worksheets/sheet1.xml".into(), xml.into_bytes());
    let bytes = book.write().unwrap();
    let session = Session::new(&bytes, "read-only.xlsx".into()).unwrap();
    let first = session.page(0, 0, "").unwrap();
    assert_eq!(first.matches, 130);
    assert_eq!(first.rows.len(), 100);
    let found = session.page(0, 0, "needle").unwrap();
    assert_eq!(found.matches, 1);
    assert_eq!(found.rows[0].index, 130);
    assert_eq!(found.rows[0].cells[0].formula.as_deref(), Some("1+2"));
    assert_eq!(Book::read(&bytes).unwrap().parts, session.book.parts);
    assert_ne!(
        Session::new(&bytes, "again.xlsx".into()).unwrap().token,
        session.token
    );
}
#[test]
fn appearance_migration_preserves_stock_and_resolves_per_roll_overrides() {
    tauri::async_runtime::block_on(async {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        for sql in [
            include_str!("../../migrations/01_clean_schema.sql"),
            include_str!("../../migrations/02_cut_plans.sql"),
            include_str!("../../migrations/03_execution_history.sql"),
            include_str!("../../migrations/04_unified_storage.sql"),
            include_str!("../../migrations/05_legacy_history_identity.sql"),
            include_str!("../../migrations/06_roll_consumption.sql"),
            include_str!("../../migrations/07_excel_corte.sql"),
        ] {
            sqlx::raw_sql(sql).execute(&pool).await.unwrap();
        }
        sqlx::raw_sql("INSERT INTO Material(nombre) VALUES('Material previo');INSERT INTO Rollo(idMaterial,longRollo,anchoRollo,restante) VALUES(1,80,150,65);").execute(&pool).await.unwrap();
        sqlx::raw_sql(include_str!("../../migrations/08_textile_appearance.sql"))
            .execute(&pool)
            .await
            .unwrap();
        assert_eq!(
            sqlx::query_scalar::<_, String>("SELECT acabado_efectivo FROM v_rollos_activos")
                .fetch_one(&pool)
                .await
                .unwrap(),
            "sin_definir"
        );
        sqlx::raw_sql(
            "UPDATE Material SET color_textil='Azul',acabado='estampado',estampado='Flores';",
        )
        .execute(&pool)
        .await
        .unwrap();
        assert_eq!(
            sqlx::query_scalar::<_, String>("SELECT estampado_efectivo FROM v_rollos_activos")
                .fetch_one(&pool)
                .await
                .unwrap(),
            "Flores"
        );
        sqlx::raw_sql("UPDATE Rollo SET color_textil='Rojo',acabado='liso',estampado='';")
            .execute(&pool)
            .await
            .unwrap();
        assert_eq!(
            sqlx::query_scalar::<_, String>(
                "SELECT color_textil_efectivo||'/'||estampado_efectivo FROM v_rollos_activos"
            )
            .fetch_one(&pool)
            .await
            .unwrap(),
            "Rojo/"
        );
        assert_eq!(
            sqlx::query_scalar::<_, f64>("SELECT restante FROM Rollo")
                .fetch_one(&pool)
                .await
                .unwrap(),
            65.0
        );
    });
}
