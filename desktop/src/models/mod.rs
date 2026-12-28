use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::chunker::ChunkerService;
use crate::config::AppConfig;
use crate::tts::TtsService;
use crate::util::now_iso;

const USER_AGENT: &str = "dianwo-desktop/0.1";
pub(super) const DOWNLOAD_CANCELLED: &str = "__download_cancelled__";

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct DownloadStatus {
    pub status: String,
    pub kind: Option<String>,
    pub stage: String,
    pub downloaded: u64,
    pub total: Option<u64>,
    pub percent: Option<f64>,
    pub error: Option<String>,
    pub started_at: Option<String>,
    pub finished_at: Option<String>,
}

impl DownloadStatus {
    fn idle() -> Self {
        Self {
            status: "idle".to_string(),
            kind: None,
            stage: String::new(),
            downloaded: 0,
            total: None,
            percent: None,
            error: None,
            started_at: None,
            finished_at: None,
        }
    }
}

#[derive(Debug)]
pub struct DownloadBusy;

#[derive(Debug, Clone)]
struct Task {
    kind: String,
    stage: String,
    destination: PathBuf,
    sources: Vec<String>,
    extract: bool,
}

struct Inner {
    config: Arc<AppConfig>,
    chunker: ChunkerService,
    tts: TtsService,
    client: reqwest::Client,
    state: Mutex<DownloadStatus>,
    cancel_requested: AtomicBool,
}

#[derive(Clone)]
pub struct DownloadManager {
    inner: Arc<Inner>,
}

impl DownloadManager {
    pub fn new(config: Arc<AppConfig>, chunker: ChunkerService, tts: TtsService) -> Self {
        let client = crate::http::client_builder()
            .timeout(Duration::from_secs(60))
            .connect_timeout(Duration::from_secs(15))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self {
            inner: Arc::new(Inner {
                config,
                chunker,
                tts,
                client,
                state: Mutex::new(DownloadStatus::idle()),
                cancel_requested: AtomicBool::new(false),
            }),
        }
    }

    pub fn snapshot(&self) -> DownloadStatus {
        self.inner
            .state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    fn update(&self, mutate: impl FnOnce(&mut DownloadStatus)) {
        let mut guard = self
            .inner
            .state
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        mutate(&mut guard);
    }

    pub(super) fn is_cancel_requested(&self) -> bool {
        self.inner.cancel_requested.load(Ordering::SeqCst)
    }

    pub(super) async fn wait_cancelled(&self) {
        while !self.is_cancel_requested() {
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    }

    pub fn cancel(&self) -> DownloadStatus {
        if self.snapshot().status == "running" {
            self.inner.cancel_requested.store(true, Ordering::SeqCst);
        }
        self.snapshot()
    }

    pub(super) fn mark_cancelled(&self) {
        self.update(|state| {
            *state = DownloadStatus {
                status: "idle".to_string(),
                finished_at: Some(now_iso()),
                ..DownloadStatus::idle()
            };
        });
    }

    pub fn start(
        &self,
        kind: &str,
        precision: Option<String>,
    ) -> Result<DownloadStatus, DownloadBusy> {
        {
            let mut guard = self
                .inner
                .state
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            if guard.status == "running" {
                return Err(DownloadBusy);
            }
            self.inner.cancel_requested.store(false, Ordering::SeqCst);
            *guard = DownloadStatus {
                status: "running".to_string(),
                kind: if kind == "all" {
                    None
                } else {
                    Some(kind.to_string())
                },
                stage: "准备下载模型…".to_string(),
                started_at: Some(now_iso()),
                ..DownloadStatus::idle()
            };
        }
        let manager = self.clone();
        let owned_kind = kind.to_string();
        tokio::spawn(async move {
            manager.run(owned_kind, precision).await;
        });
        Ok(self.snapshot())
    }

    #[cfg(test)]
    pub fn ensure_models(&self, precision: Option<String>) {
        if self.snapshot().status == "running" {
            return;
        }
        let ready =
            self.inner.config.spacy_models_present() && self.inner.config.kokoro_available();
        if ready {
            return;
        }
        let _ = self.start("all", precision);
    }
}

mod download;
mod plan;
mod run;

#[cfg(test)]
mod test_support;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::all_model_filename;
    use crate::models::test_support::*;
    use std::fs;

    #[tokio::test(flavor = "multi_thread")]
    async fn ensure_models_downloads_extracts_and_finishes() {
        let wheel = spacy_wheel_bytes();
        let expected_total =
            wheel.len() as u64 + b"onnx-model-bytes".len() as u64 + b"voices-bytes".len() as u64;
        let (base, _state) = start_mock_server(wheel, 0).await;
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, &base);
        let manager = test_manager(config.clone());

        manager.ensure_models(None);
        let mut status = manager.snapshot();
        for _ in 0..200 {
            status = manager.snapshot();
            if status.status != "running" {
                break;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        assert_eq!(status.status, "done", "status: {status:?}");
        assert_eq!(status.percent, Some(100.0));
        assert_eq!(status.total, Some(expected_total));
        assert_eq!(status.downloaded, expected_total);
        assert_eq!(status.error, None);
        assert!(status.finished_at.is_some());
        assert!(config.spacy_models_present());
        let (model_path, voices_path) = config.kokoro_paths(None);
        assert!(model_path.is_file());
        assert!(voices_path.is_file());
        assert_eq!(fs::read(&model_path).unwrap(), b"onnx-model-bytes");
        assert_eq!(fs::read(&voices_path).unwrap(), b"voices-bytes");
        assert_eq!(
            all_model_filename(&config.kokoro_precision_override().unwrap()),
            Some("kokoro-v1.0.fp16.onnx")
        );
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn cancel_stops_running_download() {
        let (base, _state) = start_mock_server(spacy_wheel_bytes(), 200).await;
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, &base);
        let manager = test_manager(config.clone());

        let started = manager.start("spacy", None).expect("start");
        assert_eq!(started.status, "running");
        tokio::time::sleep(Duration::from_millis(20)).await;
        let _ = manager.cancel();

        let mut status = manager.snapshot();
        for _ in 0..100 {
            status = manager.snapshot();
            if status.status != "running" {
                break;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        assert_eq!(status.status, "idle");
        assert_eq!(status.error, None);
        assert!(!config.spacy_models_present());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn start_rejects_concurrent_downloads() {
        let (base, _state) = start_mock_server(spacy_wheel_bytes(), 80).await;
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, &base);
        let manager = test_manager(config);

        let first = manager.start("all", None).expect("start");
        assert_eq!(first.status, "running");
        assert!(matches!(manager.start("all", None), Err(DownloadBusy)));

        let mut status = manager.snapshot();
        for _ in 0..200 {
            status = manager.snapshot();
            if status.status != "running" {
                break;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        assert_eq!(status.status, "done", "status: {status:?}");
    }
}
