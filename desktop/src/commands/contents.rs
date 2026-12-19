use serde_json::Value;
use tauri::State;

use crate::error::ApiError;
use crate::services::contents;
use crate::services::types::{CreateContent, PracticeRequest};
use crate::state::AppState;
use crate::storage::types::{Content, ContentStats};

#[tauri::command]
pub fn list_contents(
    state: State<'_, AppState>,
    query: Option<String>,
    collection_id: Option<i64>,
    kind: Option<String>,
) -> Result<Vec<Content>, ApiError> {
    contents::list(&state, query, collection_id, kind)
}

#[tauri::command]
pub fn content_stats(
    state: State<'_, AppState>,
    kind: Option<String>,
) -> Result<ContentStats, ApiError> {
    contents::stats(&state, kind)
}

#[tauri::command]
pub fn get_content(state: State<'_, AppState>, content_id: i64) -> Result<Content, ApiError> {
    contents::get(&state, content_id)
}

#[tauri::command]
pub async fn create_content(
    state: State<'_, AppState>,
    payload: CreateContent,
) -> Result<Content, ApiError> {
    contents::create(&state, payload).await
}

#[tauri::command]
pub async fn update_content(
    state: State<'_, AppState>,
    content_id: i64,
    payload: Value,
) -> Result<Content, ApiError> {
    contents::update(&state, content_id, payload).await
}

#[tauri::command]
pub fn delete_content(state: State<'_, AppState>, content_id: i64) -> Result<(), ApiError> {
    contents::delete(&state, content_id)
}

#[tauri::command]
pub fn put_content_card(state: State<'_, AppState>, content_id: i64) -> Result<Content, ApiError> {
    contents::put_card(&state, content_id)
}

#[tauri::command]
pub fn delete_content_card(state: State<'_, AppState>, content_id: i64) -> Result<(), ApiError> {
    contents::delete_card(&state, content_id)
}

#[tauri::command]
pub fn create_content_review(
    state: State<'_, AppState>,
    content_id: i64,
    rating: i64,
) -> Result<Content, ApiError> {
    contents::create_review(&state, content_id, rating)
}

#[tauri::command]
pub fn record_content_practice(
    state: State<'_, AppState>,
    content_id: i64,
    payload: PracticeRequest,
) -> Result<Content, ApiError> {
    contents::record_practice(&state, content_id, payload)
}
