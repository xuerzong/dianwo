use std::sync::{Arc, RwLock};
use std::time::Duration;

use reqwest::{Client, Response, StatusCode};
use serde::Serialize;
use serde::{Deserialize, de::DeserializeOwned};

use crate::storage::types::{ChunkRequest, ChunkResponse};

#[derive(Debug)]
pub enum PythonError {
    Network(String),
    Status {
        status: u16,
        detail: String,
        code: Option<String>,
    },
    Parse(String),
}

impl std::fmt::Display for PythonError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Network(message) => write!(formatter, "{message}"),
            Self::Status { status, detail, .. } => write!(formatter, "HTTP {status}: {detail}"),
            Self::Parse(message) => write!(formatter, "{message}"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReloadModelsRequest {
    #[serde(default)]
    pub spacy_changed: bool,
    #[serde(default)]
    pub kokoro_changed: bool,
    #[serde(default)]
    pub kokoro_precision: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ErrorBody {
    detail: Option<String>,
    code: Option<String>,
}

#[derive(Clone)]
pub struct PythonClient {
    base_url: Arc<RwLock<String>>,
    client: Client,
}

impl PythonClient {
    pub fn new() -> Self {
        let client = Client::builder()
            .connect_timeout(Duration::from_secs(5))
            .build()
            .unwrap_or_else(|_| Client::new());
        Self {
            base_url: Arc::new(RwLock::new(String::new())),
            client,
        }
    }

    #[allow(dead_code)]
    pub fn set_base_url(&self, url: &str) {
        let mut guard = self
            .base_url
            .write()
            .unwrap_or_else(|error| error.into_inner());
        *guard = url.trim_end_matches('/').to_string();
    }

    pub fn shared_base_url(&self) -> Arc<RwLock<String>> {
        self.base_url.clone()
    }

    pub fn base_url(&self) -> String {
        self.base_url
            .read()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    async fn send_post(
        &self,
        path: &str,
        payload: &impl Serialize,
    ) -> Result<Response, PythonError> {
        let base = self.base_url();
        if base.is_empty() {
            return Err(PythonError::Network("Python 后端尚未启动。".to_string()));
        }
        self.client
            .post(format!("{base}{path}"))
            .json(payload)
            .send()
            .await
            .map_err(|error| PythonError::Network(error.to_string()))
    }

    async fn status_error(response: Response) -> PythonError {
        let status = response.status().as_u16();
        let body = response.text().await.unwrap_or_default();
        match serde_json::from_str::<ErrorBody>(&body) {
            Ok(parsed) => PythonError::Status {
                status,
                detail: parsed.detail.unwrap_or_else(|| format!("HTTP {}", status)),
                code: parsed.code,
            },
            Err(_) => PythonError::Status {
                status,
                detail: format!("HTTP {}", status),
                code: None,
            },
        }
    }

    async fn parse_json<T: DeserializeOwned>(response: Response) -> Result<T, PythonError> {
        if response.status().is_success() {
            response
                .json::<T>()
                .await
                .map_err(|error| PythonError::Parse(error.to_string()))
        } else {
            Err(Self::status_error(response).await)
        }
    }

    pub async fn chunk(&self, payload: &ChunkRequest) -> Result<ChunkResponse, PythonError> {
        let response = self.send_post("/chunk", payload).await?;
        Self::parse_json(response).await
    }

    pub async fn synthesize(
        &self,
        text: &str,
        voice: Option<&str>,
        speed: Option<f64>,
    ) -> Result<Vec<u8>, PythonError> {
        let payload = serde_json::json!({
            "text": text,
            "voice": voice,
            "speed": speed
        });
        let response = self.send_post("/tts", &payload).await?;
        if !response.status().is_success() {
            return Err(Self::status_error(response).await);
        }
        response
            .bytes()
            .await
            .map(|bytes| bytes.to_vec())
            .map_err(|error| PythonError::Parse(error.to_string()))
    }

    pub async fn reload_models(&self, payload: &ReloadModelsRequest) -> Result<(), PythonError> {
        let response = self.send_post("/internal/models/reload", payload).await?;
        if response.status().is_success() {
            Ok(())
        } else {
            Err(Self::status_error(response).await)
        }
    }

    #[allow(dead_code)]
    pub async fn get_json(&self, path: &str) -> Result<serde_json::Value, PythonError> {
        let base = self.base_url();
        if base.is_empty() {
            return Err(PythonError::Network("Python 后端尚未启动。".to_string()));
        }
        let response = self
            .client
            .get(format!("{base}{path}"))
            .send()
            .await
            .map_err(|error| PythonError::Network(error.to_string()))?;
        if response.status() == StatusCode::OK {
            Self::parse_json(response).await
        } else {
            Err(Self::status_error(response).await)
        }
    }
}
