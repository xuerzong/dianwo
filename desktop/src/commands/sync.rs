use tauri::State;

use crate::error::ApiError;
use crate::state::AppState;
use crate::sync::{SyncReport, sync_with_cloud};

#[tauri::command]
pub async fn sync_now(
    state: State<'_, AppState>,
    base_url: String,
    token: String,
) -> Result<SyncReport, ApiError> {
    sync_with_cloud(&state, &base_url, &token).await
}
