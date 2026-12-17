use std::time::Duration;

use serde_json::{Map, Value, json};

use crate::error::ApiError;
use crate::state::AppState;

async fn python_health(state: &AppState) -> Option<Value> {
    let result =
        tokio::time::timeout(Duration::from_secs(2), state.python.get_json("/health")).await;
    match result {
        Ok(Ok(value)) => Some(value),
        _ => None,
    }
}

pub async fn health(state: &AppState) -> Result<Value, ApiError> {
    let mut value = python_health(state)
        .await
        .ok_or_else(|| ApiError::new(503, "内部服务尚未就绪。", Some("backend_unavailable")))?;
    if let Some(object) = value.as_object_mut() {
        object.insert("tts_available".to_string(), json!(state.tts.available()));
        object.insert("tts_loaded".to_string(), json!(state.tts.loaded()));
    } else {
        let mut object = Map::new();
        object.insert("tts_available".to_string(), json!(state.tts.available()));
        object.insert("tts_loaded".to_string(), json!(state.tts.loaded()));
        value = Value::Object(object);
    }
    Ok(value)
}

pub async fn voices(state: &AppState) -> Value {
    json!({
        "voices": state.tts.list_voices(),
        "default_voice": state.tts.default_voice(),
        "default_speed": state.config.kokoro_default_speed
    })
}

pub async fn models_status(state: &AppState) -> Value {
    let config = &state.config;
    let spacy_health = python_health(state).await;
    let spacy_available = spacy_health
        .as_ref()
        .and_then(|value| value.get("spacy_available"))
        .and_then(Value::as_bool)
        .unwrap_or_else(|| config.spacy_models_present());
    let spacy_loaded = spacy_health
        .as_ref()
        .and_then(|value| value.get("spacy_loaded"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let spacy_model_dir = config
        .spacy_model_path()
        .unwrap_or_else(|| config.spacy_dir.clone());
    json!({
        "data_dir": config.data_dir.display().to_string(),
        "model_dir": config.model_dir.display().to_string(),
        "spacy": {
            "available": spacy_available,
            "loaded": spacy_loaded,
            "language": "en",
            "model_dir": spacy_model_dir.display().to_string()
        },
        "kokoro": state.tts.status()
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
        assert_eq!(health["tts_loaded"], false);
        assert_eq!(health["tts_available"], false);

        let voices = crate::services::meta::voices(state).await;
        assert_eq!(voices["voices"], json!([]));
        assert_eq!(voices["default_voice"], "af_heart");

        let status = crate::services::meta::models_status(state).await;
        assert_eq!(status["spacy"]["available"], true);
        assert_eq!(status["spacy"]["loaded"], true);
        assert_eq!(status["kokoro"]["available"], false);
        assert_eq!(status["kokoro"]["loaded"], false);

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

        let tts_error = expect_err(nlp::synthesize(state, "hello", None, None).await);
        assert_eq!(tts_error.status, 503);
        assert_eq!(tts_error.code.as_deref(), Some("tts_unavailable"));
        assert!(tts_error.detail.contains("还没有下载 Kokoro 语音模型"));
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
        assert!(tts_error.detail.contains("还没有下载 Kokoro 语音模型"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn python_client_reload_models_notifies_sidecar() {
        let (url, mock) = spawn_mock_python().await;
        let client = PythonClient::new();
        client.set_base_url(&url);
        client
            .reload_models(&ReloadModelsRequest {
                spacy_changed: true,
            })
            .await
            .expect("reload");
        let reloads = mock.reloads.lock().unwrap();
        assert_eq!(reloads.len(), 1);
        assert_eq!(reloads[0]["spacy_changed"], true);
    }
}
