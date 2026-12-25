use serde::Serialize;
use tauri::State;

use crate::error::ApiError;
use crate::state::AppState;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageAccountInfo {
    account_id: Option<String>,
    database_path: String,
}

#[tauri::command]
pub fn switch_storage_account(
    state: State<'_, AppState>,
    account_id: Option<String>,
) -> Result<StorageAccountInfo, ApiError> {
    let normalized = account_id
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let database_path = state
        .config
        .database_path_for_account(normalized.as_deref());
    state.storage.switch_database(database_path.clone())?;
    Ok(StorageAccountInfo {
        account_id: normalized,
        database_path: database_path.display().to_string(),
    })
}
