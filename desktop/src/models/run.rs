use crate::python::ReloadModelsRequest;
use crate::util::now_iso;

use super::DownloadManager;
use super::plan::resolve_kokoro_precision;

impl DownloadManager {
    pub(super) async fn notify_python(&self, payload: ReloadModelsRequest) {
        if let Err(error) = self.inner.python.reload_models(&payload).await {
            eprintln!("[models] Could not notify Python backend: {error}");
        }
    }

    pub(super) async fn run(&self, kind: String, precision: Option<String>) {
        let result = self.run_inner(&kind, precision.as_deref()).await;
        if let Err(error) = result {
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

        let mut sizes = Vec::new();
        for task in &tasks {
            sizes.push(self.remote_size(&task.sources).await);
        }
        let overall_total = if sizes.iter().all(Option::is_some) {
            Some(sizes.iter().filter_map(|size| *size).sum::<u64>())
        } else {
            None
        };
        self.update(|state| {
            state.stage = "准备下载模型…".to_string();
            state.downloaded = 0;
            state.total = overall_total;
            state.percent = overall_total.map(|_| 0.0);
        });

        let mut completed_base: u64 = 0;
        for task in &tasks {
            self.update(|state| {
                state.kind = Some(task.kind.clone());
                state.stage = task.stage.clone();
            });
            let base = completed_base;
            let mut progress = |downloaded: u64, _total: Option<u64>| {
                let combined = base + downloaded;
                let percent = overall_total.map(|total| {
                    if total == 0 {
                        0.0
                    } else {
                        (combined as f64 / total as f64 * 100.0).min(99.0)
                    }
                });
                self.update(|state| {
                    state.downloaded = combined;
                    state.total = overall_total;
                    state.percent = percent;
                });
            };
            self.download_with_sources(&task.sources, &task.destination, &mut progress)
                .await?;
            let completed_size = task
                .destination
                .metadata()
                .map(|metadata| metadata.len())
                .unwrap_or(0);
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
                self.notify_python(ReloadModelsRequest {
                    spacy_changed: true,
                    ..Default::default()
                })
                .await;
            }
            completed_base += completed_size;
        }

        if matches!(kind, "all" | "kokoro") {
            let resolved = resolve_kokoro_precision(&self.inner.config, precision);
            self.inner.config.set_kokoro_precision(&resolved);
            self.notify_python(ReloadModelsRequest {
                kokoro_changed: true,
                kokoro_precision: Some(resolved),
                ..Default::default()
            })
            .await;
        }

        let final_total = overall_total.unwrap_or(completed_base);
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
