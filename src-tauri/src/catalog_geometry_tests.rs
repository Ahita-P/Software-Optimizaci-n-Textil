use super::*;
async fn database()->SqlitePool {
    let db=sqlx::sqlite::SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await.unwrap();
    for migration in [include_str!("../migrations/01_clean_schema.sql"),include_str!("../migrations/02_cut_plans.sql"),
        include_str!("../migrations/03_execution_history.sql"),include_str!("../migrations/04_unified_storage.sql"),include_str!("../migrations/10_product_artwork.sql")] {
        sqlx::raw_sql(migration).execute(&db).await.unwrap();
    }
    sqlx::raw_sql("INSERT INTO Producto(nomProd) VALUES('Prenda'); INSERT INTO Talla(numTalla) VALUES('M');
        INSERT INTO ProductoTalla(idProducto,idTalla) VALUES(1,1);
        INSERT INTO Molde(idProductoTalla,Nom_Mol,Cantidad,Ancho,Alto,Rotaciones,svgPath) VALUES(1,'Panel',2,32.7,51.2,4,'M0 0H1Z');")
        .execute(&db).await.unwrap();db
}
fn repair()->Repair {Repair{id:1,expected_path:"M0 0H1Z".into(),path:"M0 0H20V30H0Z".into(),viewbox:"0 0 20 30".into(),svg:"<svg><path d=\"M0 0H20V30H0Z\"/></svg>".into()}}
#[test]
fn archives_once_and_preserves_user_measurements_and_cut_rules(){
    tauri::async_runtime::block_on(async{
        let db=database().await;assert_eq!(apply(&db,vec![repair()]).await.unwrap(),1);
        assert_eq!(apply(&db,vec![repair()]).await.unwrap(),0);
        let row=sqlx::query("SELECT * FROM Molde WHERE idMolde=1").fetch_one(&db).await.unwrap();
        assert_eq!(row.get::<f64,_>("Ancho"),32.7);assert_eq!(row.get::<f64,_>("Alto"),51.2);
        assert_eq!(row.get::<i64,_>("Cantidad"),2);assert_eq!(row.get::<i64,_>("Rotaciones"),4);
        let old:String=sqlx::query_scalar("SELECT anterior_json FROM MoldeGeometriaRevision").fetch_one(&db).await.unwrap();
        assert!(old.contains("M0 0H1Z"));assert_eq!(row.get::<String,_>("svgPath"),repair().path);
    });
}
#[test]
fn never_overwrites_a_concurrent_edit_and_rolls_back_a_failed_batch(){
    tauri::async_runtime::block_on(async{
        let db=database().await;let mut stale=repair();stale.expected_path="User edited".into();
        assert_eq!(apply(&db,vec![stale]).await.unwrap(),0);
        let mut invalid=repair();invalid.viewbox="0 0 NaN 20".into();
        assert!(apply(&db,vec![repair(),invalid]).await.is_err());
        assert_eq!(sqlx::query_scalar::<_,i64>("SELECT COUNT(*) FROM MoldeGeometriaRevision").fetch_one(&db).await.unwrap(),0);
        assert_eq!(sqlx::query_scalar::<_,String>("SELECT svgPath FROM Molde").fetch_one(&db).await.unwrap(),"M0 0H1Z");
    });
}
#[test]
fn empty_legacy_contour_can_be_recovered_without_inventing_missing_dimensions(){
    tauri::async_runtime::block_on(async{
        let db=database().await;
        sqlx::query("UPDATE Molde SET svgPath='',Ancho=NULL,Alto=NULL").execute(&db).await.unwrap();
        let mut r=repair();r.expected_path=String::new();assert_eq!(apply(&db,vec![r]).await.unwrap(),1);
        let row=sqlx::query("SELECT Ancho,Alto,svgPath FROM Molde").fetch_one(&db).await.unwrap();
        assert_eq!(row.get::<Option<f64>,_>("Ancho"),None);assert_eq!(row.get::<Option<f64>,_>("Alto"),None);
        assert!(!row.get::<String,_>("svgPath").is_empty());
    });
}
