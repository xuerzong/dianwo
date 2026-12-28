use tauri::State;

use crate::error::ApiError;
use crate::models::DownloadStatus;
use crate::services::models;
use crate::state::AppState;

#[tauri::command]
pub async fn start_download(
    state: State<'_, AppState>,
    kind: Option<String>,
    precision: Option<String>,
) -> Result<DownloadStatus, ApiError> {
    models::start_download(&state, kind, precision)
}

#[tauri::command]
pub fn download_status(state: State<'_, AppState>) -> DownloadStatus {
    models::download_status(&state)
}

#[tauri::command]
pub fn cancel_download(state: State<'_, AppState>) -> DownloadStatus {
    models::cancel_download(&state)
}
