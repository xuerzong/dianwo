use std::fs;

use crate::config::{
    AppConfig, KOKORO_DEFAULT_PRECISION, KOKORO_RELEASE_URL, KOKORO_VOICES_FILE, SPACY_MODEL_NAME,
    SPACY_RELEASE_URL, SPACY_WHEEL_FILE, model_filename,
};
use crate::python::ReloadModelsRequest;

use super::{DownloadManager, Task};

pub(super) fn resolve_kokoro_precision(config: &AppConfig, precision: Option<&str>) -> String {
    let candidate = precision
        .filter(|value| model_filename(value).is_some())
        .map(str::to_string)
        .unwrap_or_else(|| config.kokoro_default_precision.clone());
    if model_filename(&candidate).is_some() {
        candidate
    } else {
        KOKORO_DEFAULT_PRECISION.to_string()
    }
}

impl DownloadManager {
    pub(super) fn plan(&self, kind: &str, precision: Option<&str>) -> Vec<Task> {
        let config = &self.inner.config;
        let mut tasks = Vec::new();
        if matches!(kind, "all" | "spacy") && !config.spacy_models_present() {
            let destination = config.spacy_dir.join(SPACY_WHEEL_FILE);
            tasks.push(Task {
                kind: "spacy".to_string(),
                stage: format!("下载分词模型 {SPACY_MODEL_NAME}"),
                destination,
                sources: config.model_sources(
                    SPACY_WHEEL_FILE,
                    &format!("{SPACY_RELEASE_URL}/{SPACY_WHEEL_FILE}"),
                ),
                extract: true,
            });
        }
        if matches!(kind, "all" | "kokoro") {
            let resolved = resolve_kokoro_precision(config, precision);
            let model_name = model_filename(&resolved).unwrap_or("kokoro-v1.0.fp16.onnx");
            let model_path = config.kokoro_dir.join(model_name);
            let voices_path = config.kokoro_dir.join(KOKORO_VOICES_FILE);
            if !model_path.is_file() {
                tasks.push(Task {
                    kind: "kokoro".to_string(),
                    stage: format!("下载语音模型 {model_name}"),
                    destination: model_path,
                    sources: config
                        .model_sources(model_name, &format!("{KOKORO_RELEASE_URL}/{model_name}")),
                    extract: false,
                });
            }
            if !voices_path.is_file() {
                tasks.push(Task {
                    kind: "kokoro".to_string(),
                    stage: format!("下载音色文件 {KOKORO_VOICES_FILE}"),
                    destination: voices_path,
                    sources: config.model_sources(
                        KOKORO_VOICES_FILE,
                        &format!("{KOKORO_RELEASE_URL}/{KOKORO_VOICES_FILE}"),
                    ),
                    extract: false,
                });
            }
        }
        tasks
    }

    #[allow(dead_code)]
    pub async fn delete_model(&self, kind: &str) -> Result<(), String> {
        let config = self.inner.config.clone();
        match kind {
            "kokoro" => {
                let _ = fs::remove_dir_all(&config.kokoro_dir);
                let _ = fs::create_dir_all(&config.kokoro_dir);
                let _ = self
                    .inner
                    .python
                    .reload_models(&ReloadModelsRequest {
                        kokoro_changed: true,
                        ..Default::default()
                    })
                    .await;
                Ok(())
            }
            "spacy" => {
                let _ = fs::remove_dir_all(&config.spacy_dir);
                let _ = fs::create_dir_all(&config.spacy_dir);
                let _ = self
                    .inner
                    .python
                    .reload_models(&ReloadModelsRequest {
                        spacy_changed: true,
                        ..Default::default()
                    })
                    .await;
                Ok(())
            }
            other => Err(format!("未知模型类型：{other}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::test_support::*;

    #[test]
    fn model_sources_prefers_mirror_and_skips_empty_mirror() {
        let dir = tempfile::tempdir().unwrap();
        let config = AppConfig::for_test(
            dir.path().join("data"),
            dir.path().join("models"),
            "https://cdn.example.com/models".to_string(),
        );
        assert_eq!(
            config.model_sources("file.bin", "https://github.com/file.bin"),
            vec![
                "https://cdn.example.com/models/file.bin".to_string(),
                "https://github.com/file.bin".to_string(),
            ]
        );

        let empty = AppConfig::for_test(
            dir.path().join("data"),
            dir.path().join("models"),
            String::new(),
        );
        assert_eq!(
            empty.model_sources("file.bin", "https://github.com/file.bin"),
            vec!["https://github.com/file.bin".to_string()]
        );
    }

    #[test]
    fn plan_creates_tasks_for_missing_models() {
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "https://mirror.example.com");
        let manager = test_manager(config.clone());
        let tasks = manager.plan("all", None);
        assert_eq!(tasks.len(), 3);
        assert_eq!(tasks[0].kind, "spacy");
        assert!(tasks[0].extract);
        assert_eq!(
            tasks[0].destination,
            config.spacy_dir.join(SPACY_WHEEL_FILE)
        );
        assert_eq!(tasks[0].sources.len(), 2);
        assert_eq!(
            tasks[1].destination,
            config.kokoro_dir.join("kokoro-v1.0.fp16.onnx")
        );
        assert_eq!(
            tasks[2].destination,
            config.kokoro_dir.join(KOKORO_VOICES_FILE)
        );

        // Explicit precision selects the matching model file.
        let int8_tasks = manager.plan("kokoro", Some("int8"));
        assert_eq!(int8_tasks.len(), 2);
        assert_eq!(
            int8_tasks[0].destination,
            config.kokoro_dir.join("kokoro-v1.0.int8.onnx")
        );

        // Unknown precision falls back to the default.
        let fallback_tasks = manager.plan("kokoro", Some("bogus"));
        assert_eq!(
            fallback_tasks[0].destination,
            config.kokoro_dir.join("kokoro-v1.0.fp16.onnx")
        );
    }

    #[test]
    fn plan_skips_existing_models() {
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "");
        let (model_path, voices_path) = config.kokoro_paths(None);
        fs::write(&model_path, b"model").unwrap();
        fs::write(&voices_path, b"voices").unwrap();
        fs::create_dir_all(config.spacy_dir.join("en_core_web_sm")).unwrap();
        fs::write(config.spacy_dir.join("en_core_web_sm/config.cfg"), b"x").unwrap();

        let manager = test_manager(config.clone());
        assert!(manager.plan("all", None).is_empty());
        assert!(config.spacy_models_present());
        assert!(config.kokoro_available());
    }
}
