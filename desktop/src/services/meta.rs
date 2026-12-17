use serde_json::{Value, json};

use crate::error::ApiError;
use crate::state::AppState;

pub async fn health(state: &AppState) -> Result<Value, ApiError> {
    Ok(json!({
        "status": "ok",
        "version": env!("CARGO_PKG_VERSION"),
        "backend": "dianwo",
        "spacy_available": state.chunker.available(),
        "spacy_loaded": state.chunker.loaded(),
        "tts_available": state.tts.available(),
        "tts_loaded": state.tts.loaded()
    }))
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
    let spacy_model_dir = config
        .spacy_model_path()
        .unwrap_or_else(|| config.spacy_dir.clone());
    json!({
        "data_dir": config.data_dir.display().to_string(),
        "model_dir": config.model_dir.display().to_string(),
        "spacy": {
            "available": state.chunker.available(),
            "loaded": state.chunker.loaded(),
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

    use crate::services::nlp;
    use crate::storage::types::ChunkRequest;

    #[tokio::test(flavor = "multi_thread")]
    async fn meta_and_media_use_local_services() {
        let ctx = setup().await;
        let state = &ctx.state;

        let health = crate::services::meta::health(state).await.expect("health");
        assert_eq!(health["status"], "ok");
        assert_eq!(health["spacy_available"], true);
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
    async fn meta_reports_missing_models() {
        let (dir, state) = setup_without_models();

        let health = crate::services::meta::health(&state).await.expect("health");
        assert_eq!(health["status"], "ok");
        assert_eq!(health["spacy_available"], false);
        assert_eq!(health["spacy_loaded"], false);
        assert_eq!(health["tts_available"], false);
        assert_eq!(health["tts_loaded"], false);

        let voices = crate::services::meta::voices(&state).await;
        assert_eq!(voices["voices"], json!([]));
        assert_eq!(voices["default_voice"], "af_heart");

        let status = crate::services::meta::models_status(&state).await;
        assert_eq!(status["spacy"]["available"], false);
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
        assert_eq!(chunk_error.detail, "分词模型尚未下载完成，请稍后重试。");
        assert_eq!(chunk_error.code.as_deref(), Some("chunker_unavailable"));

        let tts_error = expect_err(nlp::synthesize(&state, "hello", None, None).await);
        assert_eq!(tts_error.status, 503);
        assert_eq!(tts_error.code.as_deref(), Some("tts_unavailable"));
        assert!(tts_error.detail.contains("还没有下载 Kokoro 语音模型"));
    }
}
