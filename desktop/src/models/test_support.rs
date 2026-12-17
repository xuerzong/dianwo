use std::io::Write;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::header::{CONTENT_LENGTH, RANGE};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use tempfile::TempDir;

use super::DownloadManager;
use crate::config::{
    AppConfig, KOKORO_VOICES_FILE, SPACY_MODEL_NAME, SPACY_WHEEL_FILE, model_filename,
};
use crate::tts::TtsService;

pub(super) fn test_config(dir: &TempDir, mirror_url: &str) -> Arc<AppConfig> {
    Arc::new(AppConfig::for_test(
        dir.path().join("data"),
        dir.path().join("models"),
        mirror_url.to_string(),
    ))
}

pub(super) fn test_manager(config: Arc<AppConfig>) -> DownloadManager {
    let chunker = crate::chunker::ChunkerService::for_tests(config.clone());
    let tts = TtsService::new(config.clone());
    DownloadManager::new(config, chunker, tts)
}

pub(super) fn spacy_wheel_bytes() -> Vec<u8> {
    let mut cursor = std::io::Cursor::new(Vec::new());
    {
        let mut writer = zip::ZipWriter::new(&mut cursor);
        let options = zip::write::SimpleFileOptions::default();
        writer
            .start_file(format!("{SPACY_MODEL_NAME}-3.8.0/config.cfg"), options)
            .expect("start file");
        writer.write_all(b"[nlp]\nlang = \"en\"\n").expect("write");
        writer.finish().expect("finish");
    }
    cursor.into_inner()
}

pub(super) fn wheel_without_config() -> Vec<u8> {
    let mut cursor = std::io::Cursor::new(Vec::new());
    {
        let mut writer = zip::ZipWriter::new(&mut cursor);
        let options = zip::write::SimpleFileOptions::default();
        writer
            .start_file("en_core_web_sm-3.8.0/README.txt", options)
            .expect("start file");
        writer.write_all(b"no config").expect("write");
        writer.finish().expect("finish");
    }
    cursor.into_inner()
}

pub(super) struct MockState {
    wheel: Vec<u8>,
    delay_ms: u64,
    pub(super) requests: Mutex<Vec<String>>,
}

pub(super) async fn mock_handler(
    State(state): State<Arc<MockState>>,
    Path(path): Path<String>,
    headers: HeaderMap,
) -> Response {
    if state.delay_ms > 0 {
        tokio::time::sleep(Duration::from_millis(state.delay_ms)).await;
    }
    state.requests.lock().unwrap().push(path.clone());
    if path == "404" {
        return (StatusCode::NOT_FOUND, "not found").into_response();
    }
    let body: Vec<u8> = if path == SPACY_WHEEL_FILE {
        state.wheel.clone()
    } else if matching_kokoro(&path) {
        b"onnx-model-bytes".to_vec()
    } else if path == KOKORO_VOICES_FILE {
        b"voices-bytes".to_vec()
    } else if path == "file.bin" {
        b"hello world from mock server".to_vec()
    } else {
        return (StatusCode::NOT_FOUND, "missing").into_response();
    };

    let range_start = headers
        .get(RANGE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("bytes="))
        .and_then(|value| value.trim_end_matches('-').parse::<usize>().ok());
    if let Some(start) = range_start {
        if start >= body.len() {
            return (StatusCode::RANGE_NOT_SATISFIABLE, "").into_response();
        }
        let slice = body[start..].to_vec();
        let remaining = slice.len();
        return Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(CONTENT_LENGTH, remaining.to_string())
            .body(Body::from(slice))
            .unwrap();
    }
    Response::builder()
        .status(StatusCode::OK)
        .header(CONTENT_LENGTH, body.len().to_string())
        .body(Body::from(body))
        .unwrap()
}

pub(super) fn matching_kokoro(path: &str) -> bool {
    ["int8", "full", "fp16"]
        .iter()
        .any(|precision| model_filename(precision) == Some(path))
}

pub(super) async fn start_mock_server(wheel: Vec<u8>, delay_ms: u64) -> (String, Arc<MockState>) {
    let state = Arc::new(MockState {
        wheel,
        delay_ms,
        requests: Mutex::new(Vec::new()),
    });
    let router = Router::new()
        .route("/{*path}", get(mock_handler))
        .with_state(state.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind");
    let address = listener.local_addr().expect("addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, router).await;
    });
    (format!("http://{address}"), state)
}
