use crate::error::ApiError;
use crate::state::AppState;
use crate::storage::types::{Chunk, ChunkRequest, ChunkResponse, Unit};

pub async fn preview_chunks(
    state: &AppState,
    payload: &ChunkRequest,
) -> Result<ChunkResponse, ApiError> {
    chunk_response(state, payload.text.clone(), payload.chunks.clone()).await
}

async fn chunk_response(
    state: &AppState,
    text: String,
    chunks: Option<Vec<String>>,
) -> Result<ChunkResponse, ApiError> {
    let service = state.chunker.clone();
    tokio::task::spawn_blocking(move || service.chunk_request(&text, chunks.as_deref()))
        .await
        .map_err(|error| ApiError::new(422, format!("分词失败：{error}"), Some("chunking_failed")))?
        .map_err(ApiError::from_chunker)
}

pub(crate) async fn request_chunks(
    state: &AppState,
    text: &str,
    chunks: Option<Vec<String>>,
) -> Result<(Vec<Chunk>, Vec<Unit>), ApiError> {
    let response = chunk_response(state, text.to_string(), chunks).await?;
    Ok((response.chunks, response.units))
}

pub async fn synthesize(
    state: &AppState,
    text: &str,
    voice: Option<&str>,
    speed: Option<f64>,
) -> Result<Vec<u8>, ApiError> {
    let service = state.tts.clone();
    let text = text.to_string();
    let voice = voice.map(str::to_string);
    tokio::task::spawn_blocking(move || service.synthesize(&text, voice.as_deref(), speed))
        .await
        .map_err(|error| ApiError::new(422, format!("语音合成失败：{error}"), Some("tts_failed")))?
        .map_err(|error| match error {
            crate::tts::TtsError::Unavailable(message) => {
                ApiError::new(503, message, Some("tts_unavailable"))
            }
            crate::tts::TtsError::Failed(message) => {
                ApiError::new(422, message, Some("tts_failed"))
            }
        })
}
