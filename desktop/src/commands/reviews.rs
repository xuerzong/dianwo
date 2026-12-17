use tauri::State;

use crate::error::ApiError;
use crate::services::reviews;
use crate::state::AppState;
use crate::storage::types::ReviewQueueItem;

#[tauri::command]
pub fn review_queue(
    state: State<'_, AppState>,
    collection_id: Option<i64>,
    limit: i64,
) -> Result<Vec<ReviewQueueItem>, ApiError> {
    reviews::review_queue(&state, collection_id, limit)
}
