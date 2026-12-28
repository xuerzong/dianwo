use crate::config::model_filename;
use crate::error::ApiError;
use crate::models::DownloadStatus;
use crate::state::AppState;

pub fn start_download(
    state: &AppState,
    kind: Option<String>,
    precision: Option<String>,
) -> Result<DownloadStatus, ApiError> {
    let kind = kind.unwrap_or_else(|| "all".to_string());
    if !matches!(kind.as_str(), "all" | "kokoro" | "spacy") {
        return Err(ApiError::validation(
            "模型类型只能是 all、kokoro 或 spacy。",
        ));
    }
    if let Some(precision) = precision.as_deref() {
        if model_filename(precision).is_none() {
            return Err(ApiError::validation("精度只能是 int8、full 或 fp16。"));
        }
    }
    match state.downloads.start(&kind, precision) {
        Ok(status) => Ok(status),
        Err(_) => Err(ApiError::conflict("已经有一个下载任务在进行中。", None)),
    }
}

pub fn download_status(state: &AppState) -> DownloadStatus {
    state.downloads.snapshot()
}

pub fn cancel_download(state: &AppState) -> DownloadStatus {
    state.downloads.cancel()
}

#[cfg(test)]
mod tests {
    use crate::services::test_support::*;

    use crate::services::models;

    #[test]
    fn download_status_and_parameter_validation() {
        let (_dir, state) = setup_without_models();
        let status = models::download_status(&state);
        assert_eq!(status.status, "idle");
        assert_eq!(status.downloaded, 0);

        let bad_kind = expect_err(models::start_download(
            &state,
            Some("bogus".to_string()),
            None,
        ));
        assert_eq!(bad_kind.status, 422);
        assert!(bad_kind.detail.contains("模型类型"));

        let bad_precision = expect_err(models::start_download(
            &state,
            Some("kokoro".to_string()),
            Some("bogus".to_string()),
        ));
        assert_eq!(bad_precision.status, 422);
        assert!(bad_precision.detail.contains("精度"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn start_download_with_models_present_skips_network() {
        let (dir, state) = setup_without_models();
        let (model_path, voices_path) = state.config.kokoro_paths(None);
        std::fs::write(&model_path, b"model").unwrap();
        std::fs::write(&voices_path, b"voices").unwrap();
        std::fs::create_dir_all(state.config.spacy_dir.join("en_core_web_sm")).unwrap();
        std::fs::write(
            state.config.spacy_dir.join("en_core_web_sm/config.cfg"),
            b"x",
        )
        .unwrap();

        let started = models::start_download(&state, Some("all".to_string()), None).expect("start");
        assert_eq!(started.status, "running");
        let mut snapshot = models::download_status(&state);
        for _ in 0..100 {
            snapshot = models::download_status(&state);
            if snapshot.status != "running" {
                break;
            }
            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        }
        assert_eq!(snapshot.status, "done");
        assert_eq!(snapshot.stage, "模型已就绪");
        let _ = dir;
    }
}
