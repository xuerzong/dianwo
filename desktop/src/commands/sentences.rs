use serde_json::Value;
use tauri::State;

use crate::error::ApiError;
use crate::services::sentences;
use crate::services::types::{CreateSentence, PracticeRequest};
use crate::state::AppState;
use crate::storage::types::Sentence;

#[tauri::command]
pub fn list_sentences(state: State<'_, AppState>) -> Result<Vec<Sentence>, ApiError> {
    sentences::list(&state)
}

#[tauri::command]
pub fn get_sentence(state: State<'_, AppState>, sentence_id: i64) -> Result<Sentence, ApiError> {
    sentences::get(&state, sentence_id)
}

#[tauri::command]
pub async fn create_sentence(
    state: State<'_, AppState>,
    payload: CreateSentence,
) -> Result<Sentence, ApiError> {
    sentences::create(&state, payload).await
}

#[tauri::command]
pub async fn update_sentence(
    state: State<'_, AppState>,
    sentence_id: i64,
    payload: Value,
) -> Result<Sentence, ApiError> {
    sentences::update(&state, sentence_id, payload).await
}

#[tauri::command]
pub fn delete_sentence(state: State<'_, AppState>, sentence_id: i64) -> Result<(), ApiError> {
    sentences::delete(&state, sentence_id)
}

#[tauri::command]
pub fn add_sentence_card(
    state: State<'_, AppState>,
    sentence_id: i64,
) -> Result<Sentence, ApiError> {
    sentences::add_card(&state, sentence_id)
}

#[tauri::command]
pub fn remove_sentence_card(state: State<'_, AppState>, sentence_id: i64) -> Result<(), ApiError> {
    sentences::remove_card(&state, sentence_id)
}

#[tauri::command]
pub fn review_sentence(
    state: State<'_, AppState>,
    sentence_id: i64,
    rating: i64,
) -> Result<Sentence, ApiError> {
    sentences::review(&state, sentence_id, rating)
}

#[tauri::command]
pub fn record_practice(
    state: State<'_, AppState>,
    sentence_id: i64,
    payload: PracticeRequest,
) -> Result<Sentence, ApiError> {
    sentences::record_practice(&state, sentence_id, payload)
}
