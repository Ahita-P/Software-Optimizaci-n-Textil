use super::*;
async fn database()->SqlitePool{
    let db=sqlx::sqlite::SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await.unwrap();
    for migration in [include_str!("../migrations/01_clean_schema.sql"),include_str!("../migrations/02_cut_plans.sql"),
        include_str!("../migrations/03_execution_history.sql"),include_str!("../migrations/04_unified_storage.sql"),
        include_str!("../migrations/05_legacy_history_identity.sql"),include_str!("../migrations/06_roll_consumption.sql")]{
        sqlx::raw_sql(migration).execute(&db).await.unwrap();
    }
    sqlx::raw_sql(r#"INSERT INTO Material(nombre) VALUES('Tela de prueba');
        INSERT INTO Rollo(idMaterial,lote,anchoRollo,longRollo,restante) VALUES(1,'A',152,80,80),(1,'B',152,80,80);
        INSERT INTO Ejecucion(plan_json,estado_registro) VALUES('{"bindings":[{"fabric":"principal","material":{"sql_id":1},"roll":{"sql_id":1}},{"fabric":"secundaria","material":{"sql_id":1},"roll":{"sql_id":1}}]}','COMPLETADO'),('{}','COMPLETADO');
        INSERT INTO Lienzo(idEjecucion,idRollo,fabric_id,ancho_cm,alto_cm,ancho_bruto_cm,largo_bruto_corte_cm,repeticiones_capas)
            VALUES(1,1,'principal',150,250,152,252,14),(1,1,'principal',150,250,152,102,1);"#)
        .execute(&db).await.unwrap();db
}
async fn remaining(db:&SqlitePool,id:i64)->f64{
    sqlx::query_scalar("SELECT restante FROM Rollo WHERE idRollo=?").bind(id).fetch_one(db).await.unwrap()
}
#[test]
fn preview_preserves_stock_and_confirmation_includes_extra_margins_and_repetitions_once(){
    tauri::async_runtime::block_on(async{
        let db=database().await;
        let proposed=preview(&db,1).await.unwrap();
        assert!(proposed.can_confirm);assert!(!proposed.confirmed);
        assert!((proposed.rolls[0].meters-36.3).abs()<1e-9);
        assert_eq!(remaining(&db,1).await,80.0);
        let first=confirm(&db,1).await.unwrap();assert!(first.confirmed);
        assert!((remaining(&db,1).await-43.7).abs()<1e-9);
        let again=confirm(&db,1).await.unwrap();assert_eq!(again.confirmed_at,first.confirmed_at);
        assert!((remaining(&db,1).await-43.7).abs()<1e-9);
        assert_eq!(sqlx::query_scalar::<_,i64>("SELECT COUNT(*) FROM MovimientoRollo").fetch_one(&db).await.unwrap(),1);
    });
}
#[test]
fn two_fabrics_using_one_roll_are_aggregated_before_discount(){
    tauri::async_runtime::block_on(async{
        let db=database().await;
        sqlx::query("INSERT INTO Lienzo(idEjecucion,idRollo,fabric_id,ancho_cm,alto_cm,ancho_bruto_cm,largo_bruto_corte_cm,repeticiones_capas) VALUES(1,1,'secundaria',150,250,152,202,3)").execute(&db).await.unwrap();
        let receipt=confirm(&db,1).await.unwrap();assert_eq!(receipt.rolls.len(),1);
        assert!((receipt.rolls[0].meters-42.36).abs()<1e-9);
        assert!((remaining(&db,1).await-37.64).abs()<1e-9);
    });
}
#[test]
fn insufficient_second_roll_rolls_back_all_stock_and_receipts(){
    tauri::async_runtime::block_on(async{
        let db=database().await;
        sqlx::raw_sql("UPDATE Rollo SET restante=1 WHERE idRollo=2;
          INSERT INTO Lienzo(idEjecucion,idRollo,fabric_id,ancho_cm,alto_cm,ancho_bruto_cm,largo_bruto_corte_cm,repeticiones_capas) VALUES(1,2,'secundaria',150,250,152,252,2);").execute(&db).await.unwrap();
        sqlx::query("UPDATE Ejecucion SET plan_json=json_set(plan_json,'$.bindings[1].roll.sql_id',2) WHERE idEjecucion=1").execute(&db).await.unwrap();
        assert!(confirm(&db,1).await.unwrap_err().contains("No se descontó"));
        assert_eq!(remaining(&db,1).await,80.0);assert_eq!(remaining(&db,2).await,1.0);
        assert_eq!(sqlx::query_scalar::<_,i64>("SELECT COUNT(*) FROM MovimientoRollo").fetch_one(&db).await.unwrap(),0);
    });
}
#[test]
fn confirmation_rechecks_live_stock_and_exact_exhaustion_marks_roll_empty(){
    tauri::async_runtime::block_on(async{
        let db=database().await;assert!(preview(&db,1).await.unwrap().can_confirm);
        sqlx::query("UPDATE Rollo SET restante=30 WHERE idRollo=1").execute(&db).await.unwrap();
        assert!(confirm(&db,1).await.is_err());assert_eq!(remaining(&db,1).await,30.0);
        sqlx::query("UPDATE Rollo SET restante=36.3 WHERE idRollo=1").execute(&db).await.unwrap();
        confirm(&db,1).await.unwrap();assert_eq!(remaining(&db,1).await,0.0);
        assert_eq!(sqlx::query_scalar::<_,String>("SELECT estado FROM Rollo WHERE idRollo=1").fetch_one(&db).await.unwrap(),"agotado");
    });
}
#[test]
fn rejects_unlinked_incomplete_inactive_narrow_and_invalid_plans(){
    tauri::async_runtime::block_on(async{
        for change in ["UPDATE Ejecucion SET plan_json=NULL", "UPDATE Ejecucion SET estado_registro='ERROR'",
            "UPDATE Rollo SET activo=0", "UPDATE Rollo SET anchoRollo=151", "UPDATE Material SET activo=0",
            "UPDATE Lienzo SET repeticiones_capas=0", "UPDATE Lienzo SET largo_bruto_corte_cm=NULL"]{
            let db=database().await;sqlx::query(change).execute(&db).await.unwrap();
            assert!(confirm(&db,1).await.is_err(),"{change}");assert_eq!(remaining(&db,1).await,80.0);
        }
    });
}
#[test]
fn concurrent_confirmations_cannot_double_consume_or_oversell(){
    tauri::async_runtime::block_on(async{
        let db=database().await;
        sqlx::raw_sql("UPDATE Rollo SET restante=60 WHERE idRollo=1;
          UPDATE Ejecucion SET plan_json=(SELECT plan_json FROM Ejecucion WHERE idEjecucion=1) WHERE idEjecucion=2;
          INSERT INTO Lienzo(idEjecucion,idRollo,fabric_id,ancho_cm,alto_cm,ancho_bruto_cm,largo_bruto_corte_cm,repeticiones_capas)
          SELECT 2,idRollo,fabric_id,ancho_cm,alto_cm,ancho_bruto_cm,largo_bruto_corte_cm,repeticiones_capas FROM Lienzo WHERE idEjecucion=1;").execute(&db).await.unwrap();
        let a=db.clone();let b=db.clone();
        let first=tauri::async_runtime::spawn(async move {confirm(&a,1).await});
        let second=tauri::async_runtime::spawn(async move {confirm(&b,2).await});
        assert_ne!(first.await.unwrap().is_ok(),second.await.unwrap().is_ok());
        assert!((remaining(&db,1).await-23.7).abs()<1e-9);
        let id=sqlx::query_scalar::<_,i64>("SELECT idEjecucion FROM MovimientoRollo LIMIT 1").fetch_one(&db).await.unwrap();
        let a=db.clone();let b=db.clone();
        let first=tauri::async_runtime::spawn(async move{confirm(&a,id).await});let second=tauri::async_runtime::spawn(async move{confirm(&b,id).await});
        assert!(first.await.unwrap().is_ok());assert!(second.await.unwrap().is_ok());assert!((remaining(&db,1).await-23.7).abs()<1e-9);
    });
}
#[test]
fn reassigning_roll_material_after_planning_requires_a_new_valid_link(){
    tauri::async_runtime::block_on(async{
        let db=database().await;sqlx::raw_sql("INSERT INTO Material(nombre) VALUES('Otra tela');UPDATE Rollo SET idMaterial=2 WHERE idRollo=1;").execute(&db).await.unwrap();
        assert!(confirm(&db,1).await.unwrap_err().contains("cambió de material"));assert_eq!(remaining(&db,1).await,80.0);
    });
}
