use std::path::Path;
use std::time::Duration;

use serde_json::{Value, json};

use crate::config::KOKORO_ALL_MODEL_FILES;
use crate::error::ApiError;
use crate::state::AppState;

pub async fn health(state: &AppState) -> Result<Value, ApiError> {
    let result =
        tokio::time::timeout(Duration::from_secs(2), state.python.get_json("/health")).await;
    match result {
        Ok(Ok(value)) => Ok(value),
        _ => Err(ApiError::new(
            503,
            "内部服务尚未就绪。",
            Some("backend_unavailable"),
        )),
    }
}

pub async fn voices(state: &AppState) -> Value {
    let result =
        tokio::time::timeout(Duration::from_secs(2), state.python.get_json("/voices")).await;
    if let Ok(Ok(value)) = result {
        return value;
    }
    json!({
        "voices": [],
        "default_voice": state.config.kokoro_default_voice,
        "default_speed": state.config.kokoro_default_speed
    })
}

fn precision_for_path(path: &Path) -> String {
    let name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default();
    for (precision, filename) in KOKORO_ALL_MODEL_FILES {
        if name == filename {
            return precision.to_string();
        }
    }
    "unknown".to_string()
}

pub async fn models_status(state: &AppState) -> Value {
    let result = tokio::time::timeout(
        Duration::from_secs(3),
        state.python.get_json("/models/status"),
    )
    .await;
    if let Ok(Ok(value)) = result {
        return value;
    }
    let config = &state.config;
    let (model_path, voices_path) = config.kokoro_paths(None);
    let model_size = model_path
        .metadata()
        .map(|metadata| metadata.len())
        .unwrap_or(0);
    let voices_size = voices_path
        .metadata()
        .map(|metadata| metadata.len())
        .unwrap_or(0);
    let spacy_model_dir = config
        .spacy_model_path()
        .unwrap_or_else(|| config.spacy_dir.clone());
    json!({
        "data_dir": config.data_dir.display().to_string(),
        "model_dir": config.model_dir.display().to_string(),
        "spacy": {
            "available": config.spacy_models_present(),
            "loaded": false,
            "language": "en",
            "model_dir": spacy_model_dir.display().to_string()
        },
        "kokoro": {
            "available": config.kokoro_available(),
            "loaded": false,
            "model_path": model_path.display().to_string(),
            "voices_path": voices_path.display().to_string(),
            "model_size": model_size,
            "voices_size": voices_size,
            "precision": precision_for_path(&model_path),
            "voices": [],
            "default_voice": config.kokoro_default_voice,
            "default_speed": config.kokoro_default_speed
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::test_support::*;

    use crate::python::{PythonClient, ReloadModelsRequest};
    use crate::services::nlp;
    use crate::storage::types::ChunkRequest;

    #[tokio::test(flavor = "multi_thread")]
    async fn meta_and_media_proxy_to_python() {
        let ctx = setup().await;
        let state = &ctx.state;

        let health = crate::services::meta::health(state).await.expect("health");
        assert_eq!(health["spacy_loaded"], true);
        assert_eq!(health["tts_loaded"], true);

        let voices = crate::services::meta::voices(state).await;
        assert_eq!(voices["voices"], json!(["af_heart", "af_bella"]));

        let status = crate::services::meta::models_status(state).await;
        assert_eq!(status["model_dir"], "/tmp/mock-models");

        let chunks = nlp::preview_chunks(
            state,
            &ChunkRequest {
                text: "I like apples.".to_string(),
                chunks: None,
            },
        )
        .await
        .expect("chunks");
        assert_eq!(chunks.chunks[0].text, "I like apples.");
        assert_eq!(chunks.sentence_count, 1);

        let audio = nlp::synthesize(state, "hello", Some("af_heart"), Some(1.0))
            .await
            .expect("audio");
        assert_eq!(audio, b"RIFF-mock-audio");

        let boom = nlp::preview_chunks(
            state,
            &ChunkRequest {
                text: "boom".to_string(),
                chunks: None,
            },
        )
        .await;
        let error = expect_err(boom);
        assert_eq!(error.status, 503);
        assert_eq!(error.detail, "分词模型尚未下载完成，请稍后重试。");
        assert_eq!(error.code.as_deref(), Some("chunker_unavailable"));

        let tts_error = expect_err(nlp::synthesize(state, "boom", None, None).await);
        assert_eq!(tts_error.status, 503);
        assert_eq!(tts_error.code.as_deref(), Some("tts_unavailable"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn meta_falls_back_when_python_is_unavailable() {
        let (dir, state) = setup_without_python();

        let health_error = expect_err(crate::services::meta::health(&state).await);
        assert_eq!(health_error.status, 503);
        assert_eq!(health_error.code.as_deref(), Some("backend_unavailable"));

        let voices = crate::services::meta::voices(&state).await;
        assert_eq!(voices["voices"], json!([]));
        assert_eq!(voices["default_voice"], "af_heart");

        let status = crate::services::meta::models_status(&state).await;
        assert_eq!(status["spacy"]["loaded"], false);
        assert_eq!(status["kokoro"]["loaded"], false);
        assert_eq!(
            status["data_dir"].as_str().unwrap(),
            dir.path().join("data").to_string_lossy()
        );

        let chunk_error = expect_err(
            nlp::preview_chunks(
                &state,
                &ChunkRequest {
                    text: "hello".to_string(),
                    chunks: None,
                },
            )
            .await,
        );
        assert_eq!(chunk_error.status, 503);
        assert_eq!(chunk_error.detail, "分词服务暂不可用。");
        assert_eq!(chunk_error.code.as_deref(), Some("chunker_unavailable"));

        let tts_error = expect_err(nlp::synthesize(&state, "hello", None, None).await);
        assert_eq!(tts_error.status, 503);
        assert_eq!(tts_error.code.as_deref(), Some("tts_unavailable"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn python_client_reload_models_notifies_sidecar() {
        let (url, mock) = spawn_mock_python().await;
        let client = PythonClient::new();
        client.set_base_url(&url);
        client
            .reload_models(&ReloadModelsRequest {
                spacy_changed: true,
                kokoro_changed: true,
                kokoro_precision: Some("int8".to_string()),
            })
            .await
            .expect("reload");
        let reloads = mock.reloads.lock().unwrap();
        assert_eq!(reloads.len(), 1);
        assert_eq!(reloads[0]["spacy_changed"], true);
        assert_eq!(reloads[0]["kokoro_changed"], true);
        assert_eq!(reloads[0]["kokoro_precision"], "int8");
    }
}
