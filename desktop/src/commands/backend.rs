use serde::Serialize;
use tauri::State;

use crate::state::AppState;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackendInfo {
    data_dir: String,
    model_dir: String,
    log_path: String,
    mode: String,
    error: Option<String>,
}

fn info(state: &AppState) -> BackendInfo {
    let config = &state.config;
    BackendInfo {
        data_dir: config.data_dir.display().to_string(),
        model_dir: config.model_dir.display().to_string(),
        log_path: config.data_dir.join("backend.log").display().to_string(),
        mode: "embedded".to_string(),
        error: None,
    }
}

#[tauri::command]
pub fn backend_info(state: State<'_, AppState>) -> BackendInfo {
    info(&state)
}

#[tauri::command]
pub fn restart_backend(state: State<'_, AppState>) -> BackendInfo {
    // The runtime is embedded in this process; reset lazily loaded services
    // so the next request reloads models from disk.
    state.chunker.reset();
    state.tts.reset();
    info(&state)
}
