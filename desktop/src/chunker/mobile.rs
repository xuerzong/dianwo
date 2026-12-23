use std::fmt;
use std::sync::Arc;

use crate::config::AppConfig;
use crate::storage::types::{Chunk, ChunkResponse, Unit};

const MOBILE_CHUNKER_UNAVAILABLE: &str = "移动端使用在线分词服务。";

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ChunkerError {
    Unavailable(String),
    Failed(String),
}

impl fmt::Display for ChunkerError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unavailable(message) | Self::Failed(message) => formatter.write_str(message),
        }
    }
}

impl std::error::Error for ChunkerError {}

#[derive(Clone)]
pub struct ChunkerService;

#[allow(dead_code)]
impl ChunkerService {
    pub fn new(_config: Arc<AppConfig>) -> Self {
        Self
    }

    pub fn loaded(&self) -> bool {
        false
    }

    pub fn available(&self) -> bool {
        false
    }

    pub fn warm_up(&self) -> Result<(), ChunkerError> {
        Err(ChunkerError::Unavailable(
            MOBILE_CHUNKER_UNAVAILABLE.to_string(),
        ))
    }

    pub fn warm_up_in_background(&self) {}

    pub fn reset(&self) {}

    pub fn chunk(&self, _text: &str) -> Result<(Vec<Chunk>, Vec<Unit>), ChunkerError> {
        Err(ChunkerError::Unavailable(
            MOBILE_CHUNKER_UNAVAILABLE.to_string(),
        ))
    }

    pub fn chunk_request(
        &self,
        _text: &str,
        _chunks: Option<&[String]>,
    ) -> Result<ChunkResponse, ChunkerError> {
        Err(ChunkerError::Unavailable(
            MOBILE_CHUNKER_UNAVAILABLE.to_string(),
        ))
    }
}
