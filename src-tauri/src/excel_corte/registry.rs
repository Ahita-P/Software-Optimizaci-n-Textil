use super::{catalog::Choice, sheet::Record};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{Row, SqlitePool};

pub fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
#[derive(Clone, Serialize)]
pub struct Request {
    pub key: String,
    pub product: String,
    pub size: String,
    pub priority: i64,
    pub planned: i64,
    pub uid: String,
}
#[derive(Serialize)]
pub struct Context {
    pub execution: i64,
    pub lot: String,
    pub confirmed: bool,
    pub confirmed_at: Option<String>,
    pub requests: Vec<Request>,
    pub last_path: Option<String>,
    pub date: f64,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Selection {
    pub key: String,
    pub choice: Choice,
}
fn quantity(value: &Value) -> Result<i64, String> {
    value.as_i64().filter(|n|*n>=0&&*n<=9_007_199_254_740_991).ok_or_else(||"Este registro no conserva la cantidad de prendas completas. Revisa el resultado antes de exportarlo.".into())
}
pub async fn context(pool: &SqlitePool, id: i64) -> Result<Context, String> {
    let row=sqlx::query("SELECT registro_json,plan_json,COALESCE(estado_registro,estado) AS estado FROM Ejecucion WHERE idEjecucion=? AND activo=1")
        .bind(id).fetch_optional(pool).await.map_err(super::package::err)?.ok_or("La ejecución ya no está disponible.")?;
    if row.get::<String, _>("estado") != "COMPLETADO" {
        return Err("Solo se pueden registrar resultados completos en Corte.".into());
    }
    let raw = row
        .get::<Option<String>, _>("registro_json")
        .or_else(|| row.get("plan_json"))
        .ok_or(
            "Este registro anterior no conserva el detalle necesario para exportarlo a Corte.",
        )?;
    let data: Value = serde_json::from_str(&raw).map_err(super::package::err)?;
    let requests = data["requests"]
        .as_array()
        .ok_or("No se conserva el pedido de esta ejecución.")?;
    for priority in [1, 2] {
        if requests
            .iter()
            .filter(|q| q["priority"] == priority)
            .count()
            > 1
        {
            return Err("Este registro no desglosa la producción entre todos sus productos. No se repartirán cantidades por aproximación.".into());
        }
    }
    sqlx::query("INSERT INTO Configuracion(clave,valor_json) VALUES('corte.instancia',json_quote(lower(hex(randomblob(16))))) ON CONFLICT(clave) DO NOTHING").execute(pool).await.map_err(super::package::err)?;
    let instance: String = sqlx::query_scalar(
        "SELECT json_extract(valor_json,'$') FROM Configuracion WHERE clave='corte.instancia'",
    )
    .fetch_one(pool)
    .await
    .map_err(super::package::err)?;
    let mut details = vec![];
    for (index, q) in requests.iter().enumerate() {
        let priority = q["priority"]
            .as_i64()
            .filter(|n| [1, 2].contains(n))
            .ok_or("Prioridad no válida en el pedido.")?;
        let planned = if priority == 1 {
            quantity(&data["produced"])?
        } else {
            quantity(&data["snapshot"]["rescueUnits"])?
        };
        if planned == 0 {
            continue;
        }
        let raw_key = q["key"]
            .as_str()
            .map(str::to_string)
            .unwrap_or_else(|| index.to_string());
        let key = format!("{priority}:{raw_key}:{}", q["size"].as_str().unwrap_or(""));
        details.push(Request {
            uid: hash(format!("{instance}/{id}/{key}/{priority}").as_bytes()),
            key,
            priority,
            planned,
            product: q["name"]
                .as_str()
                .ok_or("Falta el producto del pedido.")?
                .into(),
            size: q["size"]
                .as_str()
                .ok_or("Falta la talla del pedido.")?
                .into(),
        });
    }
    if details.is_empty() {
        return Err("El resultado no contiene prendas completas para registrar.".into());
    }
    let confirmed_at: Option<String> =
        sqlx::query_scalar("SELECT MIN(confirmado_en) FROM MovimientoRollo WHERE idEjecucion=?")
            .bind(id)
            .fetch_one(pool)
            .await
            .map_err(super::package::err)?;
    let last_path: Option<String> = sqlx::query_scalar(
        "SELECT json_extract(valor_json,'$') FROM Configuracion WHERE clave='corte.ultimo_archivo'",
    )
    .fetch_optional(pool)
    .await
    .map_err(super::package::err)?;
    let date: f64 = sqlx::query_scalar("SELECT julianday(datetime('now','localtime'))-2415018.5")
        .fetch_one(pool)
        .await
        .map_err(super::package::err)?;
    let previous_lot: Option<String> = sqlx::query_scalar(
        "SELECT lote FROM CorteExportacion WHERE idEjecucion=? ORDER BY idExportacion LIMIT 1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
    .map_err(super::package::err)?;
    Ok(Context {
        execution: id,
        lot: previous_lot.unwrap_or_else(|| format!("LOTE-{id:06}")),
        confirmed: confirmed_at.is_some(),
        confirmed_at,
        requests: details,
        last_path,
        date,
    })
}
pub fn records(
    context: &Context,
    selections: &[Selection],
    date1904: bool,
) -> Result<Vec<Record>, String> {
    let lot = &context.lot;
    if lot.trim().is_empty() || lot.trim().len() > 160 || lot.chars().any(|c| c.is_control()) {
        return Err("Indica un lote de producción de hasta 160 caracteres, sin saltos de línea ni caracteres de control.".into());
    }
    if selections.len() != context.requests.len() {
        return Err("Vincula todas las prendas del pedido, incluido el rescate.".into());
    }
    let mut records = vec![];
    for q in &context.requests {
        let choices: Vec<_> = selections.iter().filter(|s| s.key == q.key).collect();
        if choices.len() != 1 {
            return Err("Cada detalle del pedido debe tener una única variante.".into());
        }
        records.push(Record {
            uid: q.uid.clone(),
            lot: lot.trim().into(),
            execution: context.execution,
            priority: q.priority,
            choice: choices[0].choice.clone(),
            planned: q.planned,
            cut: context.confirmed.then_some(q.planned),
            date: context.date - if date1904 { 1462.0 } else { 0.0 },
            notes: String::new(),
        });
    }
    Ok(records)
}
pub async fn suggestions(pool: &SqlitePool, path: &str) -> Result<Value, String> {
    let rows=sqlx::query("SELECT v.clave_solicitud,v.variante_json FROM CorteVinculo v JOIN CorteArchivo a ON a.idExcel=v.idExcel WHERE a.ruta=?").bind(path).fetch_all(pool).await.map_err(super::package::err)?;
    let mut result = serde_json::Map::new();
    for row in rows {
        let raw: String = row.get("variante_json");
        result.insert(
            row.get("clave_solicitud"),
            serde_json::from_str(&raw).map_err(super::package::err)?,
        );
    }
    Ok(Value::Object(result))
}
pub async fn prepare(
    pool: &SqlitePool,
    path: &str,
    id: i64,
    lot: &str,
    records: &[Record],
    before: &str,
) -> Result<i64, String> {
    let mut tx = pool.begin().await.map_err(super::package::err)?;
    sqlx::query("INSERT INTO CorteArchivo(ruta) VALUES(?) ON CONFLICT(ruta) DO NOTHING")
        .bind(path)
        .execute(&mut *tx)
        .await
        .map_err(super::package::err)?;
    let file: i64 = sqlx::query_scalar("SELECT idExcel FROM CorteArchivo WHERE ruta=?")
        .bind(path)
        .fetch_one(&mut *tx)
        .await
        .map_err(super::package::err)?;
    let payload = serde_json::to_string(records).map_err(super::package::err)?;
    sqlx::query("INSERT INTO CorteExportacion(idExcel,idEjecucion,lote,payload_json,estado,huella_antes) VALUES(?,?,?,?,'PENDIENTE',?) ON CONFLICT(idExcel,idEjecucion) DO UPDATE SET lote=excluded.lote,payload_json=excluded.payload_json,estado='PENDIENTE',huella_antes=excluded.huella_antes")
        .bind(file).bind(id).bind(lot).bind(payload).bind(before).execute(&mut *tx).await.map_err(super::package::err)?;
    tx.commit().await.map_err(super::package::err)?;
    Ok(file)
}
pub async fn finish(
    pool: &SqlitePool,
    file: i64,
    id: i64,
    path: &str,
    after: &str,
    selections: &[Selection],
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(super::package::err)?;
    sqlx::query("UPDATE CorteExportacion SET estado='COMPLETADO',huella_despues=?,confirmado_en=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE idExcel=? AND idEjecucion=?")
        .bind(after).bind(file).bind(id).execute(&mut *tx).await.map_err(super::package::err)?;
    for s in selections {
        sqlx::query("INSERT INTO CorteVinculo(idExcel,clave_solicitud,variante_json) VALUES(?,?,?) ON CONFLICT(idExcel,clave_solicitud) DO UPDATE SET variante_json=excluded.variante_json,actualizado_en=strftime('%Y-%m-%dT%H:%M:%fZ','now')")
        .bind(file).bind(&s.key).bind(serde_json::to_string(&s.choice).map_err(super::package::err)?).execute(&mut *tx).await.map_err(super::package::err)?;
    }
    sqlx::query("INSERT INTO Configuracion(clave,valor_json) VALUES('corte.ultimo_archivo',?) ON CONFLICT(clave) DO UPDATE SET valor_json=excluded.valor_json")
        .bind(json!(path).to_string()).execute(&mut *tx).await.map_err(super::package::err)?;
    tx.commit().await.map_err(super::package::err)?;
    Ok(())
}
