use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::extract::State;
use axum::http::StatusCode;
use axum::http::header::CONTENT_TYPE;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{Value, json};
use tempfile::TempDir;

use crate::config::AppConfig;
use crate::error::ApiError;
use crate::models::DownloadManager;
use crate::python::PythonClient;
use crate::state::AppState;
use crate::storage::Storage;

pub(super) struct MockPython {
    pub(super) reloads: Mutex<Vec<Value>>,
}

pub(super) struct TestContext {
    pub(super) _dir: TempDir,
    pub(super) state: AppState,
}

async fn mock_chunk(State(_state): State<Arc<MockPython>>, Json(payload): Json<Value>) -> Response {
    let text = payload
        .get("text")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    if text == "boom" {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"detail": "分词模型尚未下载完成，请稍后重试。", "code": "chunker_unavailable"})),
        )
            .into_response();
    }
    if text.is_empty() {
        return (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail": "text is required"})),
        )
            .into_response();
    }
    let chunks: Vec<Value> = match payload.get("chunks").and_then(Value::as_array) {
        Some(parts) => parts
            .iter()
            .enumerate()
            .map(|(index, part)| {
                json!({
                    "index": index,
                    "text": part.as_str().unwrap_or(""),
                    "translation": null,
                    "role": "main",
                    "role_label": "主干",
                    "start_char": null,
                    "end_char": null
                })
            })
            .collect(),
        None => vec![json!({
            "index": 0,
            "text": text,
            "translation": null,
            "role": "main",
            "role_label": "主干",
            "start_char": 0,
            "end_char": text.chars().count()
        })],
    };
    let units: Vec<Value> = chunks
        .iter()
        .enumerate()
        .map(|(index, chunk)| {
            json!({
                "index": index,
                "text": chunk["text"],
                "kind": "chunk",
                "sentence_index": 0,
                "chunk_indexes": [index]
            })
        })
        .collect();
    Json(json!({
        "text": text,
        "chunks": chunks,
        "units": units,
        "sentence_count": 1
    }))
    .into_response()
}

async fn mock_tts(Json(payload): Json<Value>) -> Response {
    let text = payload.get("text").and_then(Value::as_str).unwrap_or("");
    if text.is_empty() {
        return (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"detail": "empty text"})),
        )
            .into_response();
    }
    if text == "boom" {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"detail": "还没有下载 Kokoro 语音模型。", "code": "tts_unavailable"})),
        )
            .into_response();
    }
    Response::builder()
        .status(StatusCode::OK)
        .header(CONTENT_TYPE, "audio/wav")
        .body(Body::from("RIFF-mock-audio"))
        .unwrap()
}

async fn mock_reload(
    State(state): State<Arc<MockPython>>,
    Json(payload): Json<Value>,
) -> Json<Value> {
    state.reloads.lock().unwrap().push(payload);
    Json(json!({"ok": true}))
}

pub(super) async fn spawn_mock_python() -> (String, Arc<MockPython>) {
    let state = Arc::new(MockPython {
        reloads: Mutex::new(Vec::new()),
    });
    let router = Router::new()
        .route("/chunk", post(mock_chunk))
        .route("/tts", post(mock_tts))
        .route("/internal/models/reload", post(mock_reload))
        .route(
            "/health",
            get(|| async {
                Json(json!({
                    "status": "ok",
                    "version": "0.1.0",
                    "backend": "dianwo",
                    "spacy_available": true,
                    "spacy_loaded": true,
                    "tts_available": true,
                    "tts_loaded": true
                }))
            }),
        )
        .route(
            "/voices",
            get(|| async {
                Json(json!({
                    "voices": ["af_heart", "af_bella"],
                    "default_voice": "af_heart",
                    "default_speed": 1.0
                }))
            }),
        )
        .route(
            "/models/status",
            get(|| async {
                Json(json!({
                    "data_dir": "/tmp/mock-data",
                    "model_dir": "/tmp/mock-models",
                    "spacy": {"available": true, "loaded": true, "language": "en", "model_dir": "/tmp/mock-spacy"},
                    "kokoro": {"available": true, "loaded": true, "precision": "fp16"}
                }))
            }),
        )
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

fn build_state(config: Arc<AppConfig>, python_url: &str) -> AppState {
    let storage = Arc::new(Storage::new(config.database_path.clone()));
    storage.initialize().expect("initialise");
    let python = PythonClient::new();
    python.set_base_url(python_url);
    let downloads = DownloadManager::new(config.clone(), python.clone());
    AppState {
        config,
        storage,
        downloads,
        python,
    }
}

pub(super) async fn setup() -> TestContext {
    let (python_url, _mock) = spawn_mock_python().await;
    let dir = tempfile::tempdir().expect("temp dir");
    let config = Arc::new(AppConfig::for_test(
        dir.path().join("data"),
        dir.path().join("models"),
        String::new(),
    ));
    let state = build_state(config, &python_url);
    TestContext { _dir: dir, state }
}

pub(super) fn setup_without_python() -> (TempDir, AppState) {
    let dir = tempfile::tempdir().expect("temp dir");
    let config = Arc::new(AppConfig::for_test(
        dir.path().join("data"),
        dir.path().join("models"),
        String::new(),
    ));
    let state = build_state(config, "");
    (dir, state)
}

pub(super) fn expect_err<T>(result: Result<T, ApiError>) -> ApiError {
    match result {
        Ok(_) => panic!("expected an error"),
        Err(error) => error,
    }
}

pub(super) fn create_collection(state: &AppState, name: &str) -> i64 {
    crate::services::collections::create(
        state,
        crate::services::types::CollectionCreate {
            name: name.to_string(),
            color: None,
        },
    )
    .expect("collection")
    .id
}

pub(super) fn create_word(
    state: &AppState,
    word: &str,
    collection_id: Option<i64>,
) -> crate::storage::types::Word {
    crate::services::words::create(
        state,
        crate::services::types::CreateWord {
            word: word.to_string(),
            phonetic: None,
            meaning: None,
            inflections: None,
            collocations: None,
            examples: None,
            kind: None,
            collection_id,
        },
    )
    .expect("word")
}

pub(super) async fn create_sentence(
    state: &AppState,
    text: &str,
    collection_id: Option<i64>,
) -> crate::storage::types::Sentence {
    crate::services::sentences::create(
        state,
        crate::services::types::CreateSentence {
            text: text.to_string(),
            translation: None,
            voice: None,
            speed: None,
            collection_id,
            chunks: None,
            chunk_translations: None,
        },
    )
    .await
    .expect("sentence")
}
