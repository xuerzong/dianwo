use tauri::State;
use tauri::ipc::Response;

use crate::error::ApiError;
use crate::services::nlp;
use crate::state::AppState;
use crate::storage::types::{ChunkRequest, ChunkResponse};

#[derive(Debug, serde::Deserialize)]
pub struct SynthesizePayload {
    pub text: String,
    #[serde(default)]
    pub voice: Option<String>,
    #[serde(default)]
    pub speed: Option<f64>,
}

#[tauri::command]
pub async fn preview_chunks(
    state: State<'_, AppState>,
    text: String,
    chunks: Option<Vec<String>>,
) -> Result<ChunkResponse, ApiError> {
    let payload = ChunkRequest { text, chunks };
    nlp::preview_chunks(&state, &payload).await
}

#[tauri::command]
pub async fn synthesize(
    state: State<'_, AppState>,
    payload: SynthesizePayload,
) -> Result<Response, ApiError> {
    let bytes = nlp::synthesize(
        &state,
        &payload.text,
        payload.voice.as_deref(),
        payload.speed,
    )
    .await?;
    Ok(Response::new(bytes))
}
