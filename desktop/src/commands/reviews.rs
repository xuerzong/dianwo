use tauri::State;

use crate::error::ApiError;
use crate::services::reviews;
use crate::state::AppState;
use crate::storage::types::Content;

#[tauri::command]
pub fn review_queue(
    state: State<'_, AppState>,
    collection_id: Option<i64>,
    limit: i64,
) -> Result<Vec<Content>, ApiError> {
    reviews::review_queue(&state, collection_id, limit)
}

#[tauri::command]
pub fn review_queue_count(
    state: State<'_, AppState>,
    collection_id: Option<i64>,
) -> Result<i64, ApiError> {
    reviews::review_queue_count(&state, collection_id)
}
