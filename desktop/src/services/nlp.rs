use crate::error::ApiError;
use crate::state::AppState;
use crate::storage::types::{Chunk, ChunkRequest, ChunkResponse, Unit};

pub async fn preview_chunks(
    state: &AppState,
    payload: &ChunkRequest,
) -> Result<ChunkResponse, ApiError> {
    state
        .python
        .chunk(payload)
        .await
        .map_err(ApiError::from_chunk_python)
}

pub(crate) async fn request_chunks(
    state: &AppState,
    text: &str,
    chunks: Option<Vec<String>>,
) -> Result<(Vec<Chunk>, Vec<Unit>), ApiError> {
    let payload = ChunkRequest {
        text: text.to_string(),
        chunks,
    };
    let response = state
        .python
        .chunk(&payload)
        .await
        .map_err(ApiError::from_chunk_python)?;
    Ok((response.chunks, response.units))
}

pub async fn synthesize(
    state: &AppState,
    text: &str,
    voice: Option<&str>,
    speed: Option<f64>,
) -> Result<Vec<u8>, ApiError> {
    state
        .python
        .synthesize(text, voice, speed)
        .await
        .map_err(ApiError::from_tts_python)
}
