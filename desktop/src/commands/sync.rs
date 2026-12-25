use tauri::{AppHandle, Emitter, State};

use crate::error::ApiError;
use crate::state::AppState;
use crate::sync::{SyncReport, sync_with_cloud_with_progress};

#[tauri::command]
pub async fn sync_now(
    app: AppHandle,
    state: State<'_, AppState>,
    base_url: String,
    token: String,
) -> Result<SyncReport, ApiError> {
    sync_with_cloud_with_progress(&state, &base_url, &token, |progress| {
        let _ = app.emit("sync-progress", progress);
    })
    .await
}
