use serde_json::Value;
use tauri::State;

use crate::error::ApiError;
use crate::services;
use crate::state::AppState;

#[tauri::command]
pub async fn health(state: State<'_, AppState>) -> Result<Value, ApiError> {
    services::meta::health(&state).await
}

#[tauri::command]
pub async fn voices(state: State<'_, AppState>) -> Result<Value, ApiError> {
    Ok(services::meta::voices(&state).await)
}

#[tauri::command]
pub async fn models_status(state: State<'_, AppState>) -> Result<Value, ApiError> {
    Ok(services::meta::models_status(&state).await)
}
