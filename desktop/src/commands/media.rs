use tauri::State;
use tauri::ipc::{Channel, Response};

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

#[tauri::command]
pub async fn synthesize_stream(
    state: State<'_, AppState>,
    payload: SynthesizePayload,
    on_chunk: Channel<Response>,
) -> Result<(), ApiError> {
    let done_chunk = on_chunk.clone();
    nlp::synthesize_stream(
        &state,
        &payload.text,
        payload.voice.as_deref(),
        payload.speed,
        move |bytes| {
            on_chunk
                .send(Response::new(bytes))
                .map_err(|error| error.to_string())
        },
    )
    .await?;
    done_chunk
        .send(Response::new(Vec::new()))
        .map_err(|error| {
            ApiError::new(422, format!("发送音频流失败：{error}"), Some("tts_failed"))
        })?;
    Ok(())
}
