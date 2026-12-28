use crate::util::now_iso;

use super::plan::resolve_kokoro_precision;
use super::{DOWNLOAD_CANCELLED, DownloadManager};

impl DownloadManager {
    pub(super) async fn run(&self, kind: String, precision: Option<String>) {
        let result = self.run_inner(&kind, precision.as_deref()).await;
        if let Err(error) = result {
            if error == DOWNLOAD_CANCELLED {
                self.mark_cancelled();
                return;
            }
            eprintln!("[models] Model download failed: {error}");
            self.update(|state| {
                state.status = "error".to_string();
                state.stage = "下载失败".to_string();
                state.error = Some(format!("模型下载失败：{error}"));
                state.finished_at = Some(now_iso());
            });
        }
    }

    pub(super) async fn run_inner(
        &self,
        kind: &str,
        precision: Option<&str>,
    ) -> Result<(), String> {
        let tasks = self.plan(kind, precision);
        if tasks.is_empty() {
            self.update(|state| {
                state.status = "done".to_string();
                state.kind = None;
                state.stage = "模型已就绪".to_string();
                state.downloaded = 0;
                state.total = Some(0);
                state.percent = Some(100.0);
                state.error = None;
                state.finished_at = Some(now_iso());
            });
            return Ok(());
        }

        self.update(|state| {
            state.stage = "准备下载模型…".to_string();
            state.downloaded = 0;
            state.total = None;
            state.percent = None;
        });

        let mut completed_total: u64 = 0;
        for task in &tasks {
            if self.is_cancel_requested() {
                return Err(DOWNLOAD_CANCELLED.to_string());
            }
            self.update(|state| {
                state.kind = Some(task.kind.clone());
                state.stage = task.stage.clone();
                state.downloaded = 0;
                state.total = None;
                state.percent = None;
            });
            let mut progress = |downloaded: u64, total: Option<u64>| {
                let percent = total.map(|total| {
                    if total == 0 {
                        0.0
                    } else {
                        (downloaded as f64 / total as f64 * 100.0).min(99.0)
                    }
                });
                self.update(|state| {
                    state.downloaded = downloaded;
                    state.total = total;
                    state.percent = percent;
                });
            };
            self.download_with_sources(&task.sources, &task.destination, &mut progress)
                .await?;
            if self.is_cancel_requested() {
                return Err(DOWNLOAD_CANCELLED.to_string());
            }
            let completed_size = task
                .destination
                .metadata()
                .map(|metadata| metadata.len())
                .unwrap_or(0);
            completed_total += completed_size;
            if task.extract {
                self.update(|state| {
                    state.stage = "解压分词模型…".to_string();
                });
                let config = self.inner.config.clone();
                let destination = task.destination.clone();
                tokio::task::spawn_blocking(move || {
                    Self::extract_spacy_wheel(&config, &destination)
                })
                .await
                .map_err(|error| error.to_string())??;
                self.inner.chunker.reset();
                self.inner.chunker.warm_up_in_background();
            }
        }

        if self.is_cancel_requested() {
            return Err(DOWNLOAD_CANCELLED.to_string());
        }
        if matches!(kind, "all" | "kokoro") {
            let resolved = resolve_kokoro_precision(&self.inner.config, precision);
            self.inner.config.set_kokoro_precision(&resolved);
            self.inner.tts.reset();
        }

        let final_total = completed_total;
        self.update(|state| {
            state.status = "done".to_string();
            state.kind = None;
            state.stage = "模型已就绪".to_string();
            state.downloaded = final_total;
            state.total = Some(final_total);
            state.percent = Some(100.0);
            state.error = None;
            state.finished_at = Some(now_iso());
        });
        Ok(())
    }
}
