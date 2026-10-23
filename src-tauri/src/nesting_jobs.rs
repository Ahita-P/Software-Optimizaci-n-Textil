//! One engine webview owns the calculation independently of the visible module.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{Emitter, Manager};

const ENGINE: &str = "nesting-engine";
#[derive(Clone, Serialize)]
pub struct Job {
    uid: String,
    product: String,
    state: String,
    stage: String,
    started_ms: u64,
    finished_ms: Option<u64>,
    history_id: Option<i64>,
    error: Option<String>,
    seen: bool,
}
impl Job {
    fn active(&self) -> bool {
        matches!(self.state.as_str(), "running" | "saving")
    }
}
fn allow_next(job: Option<&Job>, uid: &str) -> Result<(), String> {
    if let Some(job) = job {
        if job.active() { return Err("Ya existe un cálculo activo. Puedes seguirlo desde la campana.".into()); }
        if job.state == "save_error" { return Err("Guarda primero el resultado pendiente desde la campana.".into()); }
        if job.uid == uid { return Err("Este pedido ya fue procesado. Inicia una nueva ejecución.".into()); }
    }
    Ok(())
}
#[derive(Default)]
struct Inner {
    job: Option<Job>,
    request: Option<Value>,
    logs: Vec<ProcessLog>,
}
#[derive(Clone, Deserialize, Serialize)]
pub struct ProcessLog {
    ms: u64,
    message: String,
}
#[derive(Clone, Serialize)]
pub struct LogBatch {
    uid: String,
    start: usize,
    entries: Vec<ProcessLog>,
}
pub struct Runtime(Mutex<Inner>, String);
impl Default for Runtime {
    fn default() -> Self {
        Self(Mutex::new(Inner::default()), format!("{}-{}", std::process::id(), now()))
    }
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
fn publish(app: &tauri::AppHandle, job: &Job) -> Result<(), String> {
    app.emit("doliop-job-state", job).map_err(|e| e.to_string())
}
fn owner(window: &tauri::Window) -> Result<(), String> {
    if window.label() == ENGINE {
        Ok(())
    } else {
        Err("El estado final lo publica únicamente el motor.".into())
    }
}
#[tauri::command]
pub fn nesting_session_id(runtime: tauri::State<Runtime>) -> String {
    runtime.1.clone()
}
#[tauri::command]
pub fn nesting_job_state(runtime: tauri::State<Runtime>) -> Result<Option<Job>, String> {
    Ok(runtime.0.lock().map_err(|e| e.to_string())?.job.clone())
}
#[tauri::command]
pub fn nesting_job_logs(runtime: tauri::State<Runtime>, uid: String) -> Result<Option<LogBatch>, String> {
    let inner = runtime.0.lock().map_err(|e| e.to_string())?;
    Ok(inner.job.as_ref().filter(|job| job.uid == uid).map(|_| LogBatch {
        uid, start: 0, entries: inner.logs.clone(),
    }))
}
#[tauri::command]
pub fn nesting_engine_log(
    app: tauri::AppHandle,
    window: tauri::Window,
    runtime: tauri::State<Runtime>,
    uid: String,
    entries: Vec<ProcessLog>,
) -> Result<(), String> {
    owner(&window)?;
    let mut inner = runtime.0.lock().map_err(|e| e.to_string())?;
    let job = inner.job.as_ref().filter(|job| job.uid == uid && job.active())
        .ok_or("El cálculo ya no está activo.")?;
    let batch = LogBatch { uid: job.uid.clone(), start: inner.logs.len(), entries };
    inner.logs.extend(batch.entries.iter().cloned());
    app.emit("doliop-job-log", batch).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn nesting_job_start(
    app: tauri::AppHandle,
    runtime: tauri::State<'_, Runtime>,
    request: Value,
) -> Result<Job, String> {
    let uid = request["record"]["uid"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 100)
        .ok_or("Falta el identificador del pedido.")?;
    let product = request["record"]["product"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or("Falta el producto del pedido.")?;
    if request["input"]["orden"]
        .as_array()
        .is_none_or(|a| a.is_empty())
    {
        return Err("No hay un pedido para calcular.".into());
    }
    let job = Job {
        uid: uid.into(),
        product: product.into(),
        state: "running".into(),
        stage: "Preparando moldes y telas".into(),
        started_ms: now(),
        finished_ms: None,
        history_id: None,
        error: None,
        seen: false,
    };
    {
        let mut inner = runtime.0.lock().map_err(|e| e.to_string())?;
        allow_next(inner.job.as_ref(), uid)?;
        inner.logs.clear();
        inner.job = Some(job.clone());
        inner.request = Some(request);
    }
    if app.get_webview_window(ENGINE).is_none() {
        let window = tauri::WebviewWindowBuilder::new(
            &app,
            ENGINE,
            tauri::WebviewUrl::App("doliop-nesting.html?engine-host=1".into()),
        )
        .title("DoliOp - Motor de cálculo")
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .decorations(false)
        .inner_size(1100.0, 720.0)
        .build();
        if let Err(error) = window {
            let mut inner = runtime.0.lock().map_err(|e| e.to_string())?;
            inner.request = None;
            if let Some(j) = inner.job.as_mut() {
                j.state = "error".into();
                j.error = Some(error.to_string());
                publish(&app, j)?;
            }
            return Err(format!(
                "No se pudo iniciar el motor independiente: {error}"
            ));
        }
    }
    publish(&app, &job)?;
    app.emit_to(ENGINE, "doliop-job-request", ())
        .map_err(|e| e.to_string())?;
    Ok(job)
}
#[tauri::command]
pub fn nesting_engine_request(
    window: tauri::Window,
    runtime: tauri::State<Runtime>,
) -> Result<Option<Value>, String> {
    owner(&window)?;
    Ok(runtime.0.lock().map_err(|e| e.to_string())?.request.clone())
}
#[tauri::command]
pub fn nesting_engine_update(
    app: tauri::AppHandle,
    window: tauri::Window,
    runtime: tauri::State<Runtime>,
    uid: String,
    state: String,
    stage: String,
    history_id: Option<i64>,
    error: Option<String>,
) -> Result<(), String> {
    owner(&window)?;
    if ![
        "running",
        "saving",
        "done",
        "cancelled",
        "error",
        "save_error",
    ]
    .contains(&state.as_str())
    {
        return Err("Estado de cálculo inválido.".into());
    }
    let mut inner = runtime.0.lock().map_err(|e| e.to_string())?;
    let job = inner
        .job
        .as_mut()
        .filter(|j| j.uid == uid)
        .ok_or("El cálculo ya no está activo.")?;
    if state == "running" && job.state != "running" {
        return Ok(());
    }
    if !job.active() {
        return Err("El cálculo ya tiene un cierre registrado.".into());
    }
    if state == "done" && history_id.is_none_or(|id| id < 1) {
        return Err("Falta el resultado guardado en SQLite.".into());
    }
    job.state = state;
    job.stage = stage;
    job.history_id = history_id;
    job.error = error;
    if !job.active() {
        job.finished_ms = Some(now());
        job.seen = false;
    }
    publish(&app, job)?;
    if !job.active() {
        inner.request = None;
    }
    Ok(())
}
#[tauri::command]
pub fn nesting_job_cancel(
    app: tauri::AppHandle,
    runtime: tauri::State<Runtime>,
) -> Result<(), String> {
    let inner = runtime.0.lock().map_err(|e| e.to_string())?;
    let job = inner
        .job
        .as_ref()
        .filter(|j| j.state == "running")
        .ok_or("No hay un cálculo que detener.")?;
    app.emit_to(ENGINE, "doliop-job-cancel", &job.uid)
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn nesting_job_seen(
    app: tauri::AppHandle,
    runtime: tauri::State<Runtime>,
) -> Result<(), String> {
    if let Some(job) = runtime.0.lock().map_err(|e| e.to_string())?.job.as_mut() {
        job.seen = true;
        publish(&app, job)?;
    }
    Ok(())
}
#[tauri::command]
pub fn nesting_job_retry(
    app: tauri::AppHandle,
    runtime: tauri::State<Runtime>,
) -> Result<(), String> {
    let mut inner = runtime.0.lock().map_err(|e| e.to_string())?;
    let job = inner
        .job
        .as_mut()
        .filter(|j| j.state == "save_error")
        .ok_or("No hay un resultado pendiente de guardar.")?;
    job.state = "saving".into();
    job.stage = "Guardando el resultado en SQLite".into();
    job.error = None;
    publish(&app, job)?;
    app.emit_to(ENGINE, "doliop-job-retry", &job.uid)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_computation_and_saving_hold_the_execution_lock() {
        let mut job = Job {
            uid: "id".into(),
            product: "Prenda".into(),
            state: "running".into(),
            stage: "".into(),
            started_ms: 0,
            finished_ms: None,
            history_id: None,
            error: None,
            seen: false,
        };
        assert!(job.active());
        job.state = "saving".into();
        assert!(job.active());
        for state in ["done", "cancelled", "error", "save_error"] {
            job.state = state.into();
            assert!(!job.active());
            assert!(allow_next(Some(&job), "id").is_err());
            assert_eq!(allow_next(Some(&job), "next").is_ok(), state != "save_error");
        }
        assert!(allow_next(None, "first").is_ok());
    }
}
