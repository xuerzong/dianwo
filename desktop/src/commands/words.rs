use serde_json::Value;
use tauri::State;

use crate::error::ApiError;
use crate::services::types::CreateWord;
use crate::services::words;
use crate::state::AppState;
use crate::storage::types::{Word, WordStats};

#[tauri::command]
pub fn list_words(
    state: State<'_, AppState>,
    query: Option<String>,
    collection_id: Option<i64>,
    kind: Option<String>,
) -> Result<Vec<Word>, ApiError> {
    words::list(&state, query, collection_id, kind)
}

#[tauri::command]
pub fn word_stats(state: State<'_, AppState>) -> Result<WordStats, ApiError> {
    words::stats(&state)
}

#[tauri::command]
pub fn word_review_queue(state: State<'_, AppState>, limit: i64) -> Result<Vec<Word>, ApiError> {
    words::review_queue(&state, limit)
}

#[tauri::command]
pub fn get_word(state: State<'_, AppState>, word_id: i64) -> Result<Word, ApiError> {
    words::get(&state, word_id)
}

#[tauri::command]
pub fn create_word(state: State<'_, AppState>, payload: CreateWord) -> Result<Word, ApiError> {
    words::create(&state, payload)
}

#[tauri::command]
pub fn update_word(
    state: State<'_, AppState>,
    word_id: i64,
    payload: Value,
) -> Result<Word, ApiError> {
    words::update(&state, word_id, payload)
}

#[tauri::command]
pub fn delete_word(state: State<'_, AppState>, word_id: i64) -> Result<(), ApiError> {
    words::delete(&state, word_id)
}

#[tauri::command]
pub fn add_word_card(state: State<'_, AppState>, word_id: i64) -> Result<Word, ApiError> {
    words::add_card(&state, word_id)
}

#[tauri::command]
pub fn remove_word_card(state: State<'_, AppState>, word_id: i64) -> Result<(), ApiError> {
    words::remove_card(&state, word_id)
}

#[tauri::command]
pub fn review_word(
    state: State<'_, AppState>,
    word_id: i64,
    rating: i64,
) -> Result<Word, ApiError> {
    words::review(&state, word_id, rating)
}
