use tauri::State;

use crate::error::ApiError;
use crate::services::stats;
use crate::state::AppState;
use crate::storage::types::{ActivityDay, DashboardStats};

#[tauri::command]
pub fn activity_for_year(
    state: State<'_, AppState>,
    year: Option<i32>,
) -> Result<Vec<ActivityDay>, ApiError> {
    stats::activity_for_year(&state, year)
}

#[tauri::command]
pub fn dashboard_stats(state: State<'_, AppState>) -> Result<DashboardStats, ApiError> {
    stats::dashboard_stats(&state)
}
