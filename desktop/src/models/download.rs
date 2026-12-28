use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::Path;
use std::time::{Duration, Instant};

use crate::config::{AppConfig, SPACY_MODEL_NAME};

use super::{DOWNLOAD_CANCELLED, DownloadManager, USER_AGENT};

impl DownloadManager {
    pub(super) async fn download_file(
        &self,
        url: &str,
        destination: &Path,
        progress: &mut (dyn FnMut(u64, Option<u64>) + Send),
    ) -> Result<(), String> {
        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        if destination.is_file() {
            let size = destination
                .metadata()
                .map_err(|error| error.to_string())?
                .len();
            progress(size, Some(size));
            return Ok(());
        }
        let name = destination
            .file_name()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_default();
        let temporary = destination.with_file_name(format!("{name}.part"));
        if self.is_cancel_requested() {
            let _ = fs::remove_file(&temporary);
            return Err(DOWNLOAD_CANCELLED.to_string());
        }
        let mut offset = if temporary.is_file() {
            temporary
                .metadata()
                .map_err(|error| error.to_string())?
                .len()
        } else {
            0
        };

        let mut request = self
            .inner
            .client
            .get(url)
            .header(reqwest::header::USER_AGENT, USER_AGENT)
            .timeout(Duration::from_secs(60));
        if offset > 0 {
            request = request.header(reqwest::header::RANGE, format!("bytes={offset}-"));
        }
        let mut response = tokio::select! {
            _ = self.wait_cancelled() => {
                let _ = fs::remove_file(&temporary);
                return Err(DOWNLOAD_CANCELLED.to_string());
            }
            result = request.send() => match result {
                Ok(response) => response,
                Err(error) => return Err(error.to_string()),
            },
        };
        if response.status() == reqwest::StatusCode::RANGE_NOT_SATISFIABLE && offset > 0 {
            fs::rename(&temporary, destination).map_err(|error| error.to_string())?;
            let size = destination
                .metadata()
                .map_err(|error| error.to_string())?
                .len();
            progress(size, Some(size));
            return Ok(());
        }
        if !response.status().is_success() {
            return Err(format!(
                "{name} 下载失败：HTTP {}",
                response.status().as_u16()
            ));
        }

        let mut truncate = offset == 0;
        if offset > 0 && response.status() != reqwest::StatusCode::PARTIAL_CONTENT {
            offset = 0;
            truncate = true;
        }
        let remaining = response
            .headers()
            .get(reqwest::header::CONTENT_LENGTH)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.parse::<u64>().ok());
        let total = remaining.map(|value| offset + value);
        let mut downloaded = offset;
        let mut last_update = Instant::now();

        let mut file = if truncate {
            File::create(&temporary).map_err(|error| error.to_string())?
        } else {
            OpenOptions::new()
                .create(true)
                .append(true)
                .open(&temporary)
                .map_err(|error| error.to_string())?
        };

        loop {
            let next_chunk = tokio::select! {
                _ = self.wait_cancelled() => {
                    drop(file);
                    let _ = fs::remove_file(&temporary);
                    return Err(DOWNLOAD_CANCELLED.to_string());
                }
                chunk = response.chunk() => chunk,
            };
            let Some(chunk) = next_chunk.map_err(|error| error.to_string())? else {
                break;
            };
            file.write_all(&chunk).map_err(|error| error.to_string())?;
            downloaded += chunk.len() as u64;
            if last_update.elapsed() >= Duration::from_millis(150) {
                progress(downloaded, total);
                last_update = Instant::now();
            }
        }
        file.flush().map_err(|error| error.to_string())?;
        drop(file);
        progress(downloaded, total);
        if let Some(total) = total {
            if downloaded != total {
                return Err(format!(
                    "{name} 下载不完整：收到 {downloaded}/{total} 字节，请重试。"
                ));
            }
        }
        if self.is_cancel_requested() {
            let _ = fs::remove_file(&temporary);
            return Err(DOWNLOAD_CANCELLED.to_string());
        }
        fs::rename(&temporary, destination).map_err(|error| error.to_string())?;
        Ok(())
    }

    pub(super) async fn download_with_sources(
        &self,
        sources: &[String],
        destination: &Path,
        progress: &mut (dyn FnMut(u64, Option<u64>) + Send),
    ) -> Result<(), String> {
        let mut last_error: Option<String> = None;
        for (index, url) in sources.iter().enumerate() {
            match self.download_file(url, destination, progress).await {
                Ok(()) => return Ok(()),
                Err(error) => {
                    if error == DOWNLOAD_CANCELLED {
                        return Err(error);
                    }
                    last_error = Some(error);
                    if index + 1 < sources.len() {
                        eprintln!("[models] Download failed from {url}: {:?}", last_error);
                    }
                }
            }
        }
        if let Some(error) = last_error {
            Err(error)
        } else {
            let name = destination
                .file_name()
                .map(|value| value.to_string_lossy().to_string())
                .unwrap_or_default();
            Err(format!("没有可用的下载地址：{name}"))
        }
    }

    pub(super) fn extract_spacy_wheel(config: &AppConfig, wheel_path: &Path) -> Result<(), String> {
        fs::create_dir_all(&config.spacy_dir).map_err(|error| error.to_string())?;
        let file = File::open(wheel_path).map_err(|error| error.to_string())?;
        let mut archive = zip::ZipArchive::new(file).map_err(|error| error.to_string())?;
        for index in 0..archive.len() {
            let mut entry = archive.by_index(index).map_err(|error| error.to_string())?;
            let Some(enclosed) = entry.enclosed_name() else {
                continue;
            };
            let output = config.spacy_dir.join(enclosed);
            if entry.is_dir() {
                fs::create_dir_all(&output).map_err(|error| error.to_string())?;
                continue;
            }
            if let Some(parent) = output.parent() {
                fs::create_dir_all(parent).map_err(|error| error.to_string())?;
            }
            let mut target = File::create(&output).map_err(|error| error.to_string())?;
            io::copy(&mut entry, &mut target).map_err(|error| error.to_string())?;
        }
        let _ = fs::remove_file(wheel_path);
        if !config.spacy_models_present() {
            return Err(format!("{SPACY_MODEL_NAME} 解压后缺少 config.cfg。"));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::SPACY_WHEEL_FILE;
    use crate::models::test_support::*;

    #[test]
    fn extract_spacy_wheel_requires_config_and_removes_archive() {
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "");
        let wheel = config.spacy_dir.join(SPACY_WHEEL_FILE);
        fs::create_dir_all(&config.spacy_dir).unwrap();
        fs::write(&wheel, spacy_wheel_bytes()).unwrap();

        DownloadManager::extract_spacy_wheel(&config, &wheel).expect("extract");
        assert!(!wheel.exists());
        assert!(config.spacy_models_present());
        assert!(
            config
                .spacy_model_path()
                .unwrap()
                .ends_with("en_core_web_sm-3.8.0")
        );

        let bad_dir = tempfile::tempdir().unwrap();
        let bad_config = test_config(&bad_dir, "");
        fs::create_dir_all(&bad_config.spacy_dir).unwrap();
        let bad_wheel = bad_config.spacy_dir.join("bad.whl");
        fs::write(&bad_wheel, wheel_without_config()).unwrap();
        let result = DownloadManager::extract_spacy_wheel(&bad_config, &bad_wheel);
        assert!(result.is_err());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn delete_model_clears_files_and_rejects_unknown_kind() {
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "");
        fs::create_dir_all(&config.kokoro_dir).unwrap();
        fs::write(config.kokoro_dir.join("kokoro.onnx"), b"x").unwrap();
        fs::write(config.kokoro_dir.join("voices.bin"), b"x").unwrap();
        let manager = test_manager(config.clone());

        manager.delete_model("kokoro").await.expect("delete kokoro");
        assert!(config.kokoro_dir.is_dir());
        assert_eq!(fs::read_dir(&config.kokoro_dir).unwrap().count(), 0);

        assert!(manager.delete_model("unknown").await.is_err());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn download_file_streams_to_destination() {
        let (base, state) = start_mock_server(spacy_wheel_bytes(), 0).await;
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "");
        let manager = test_manager(config);
        let destination = dir.path().join("downloads/file.bin");

        let mut progress_calls: Vec<(u64, Option<u64>)> = Vec::new();
        let mut progress = |downloaded: u64, total: Option<u64>| {
            progress_calls.push((downloaded, total));
        };
        manager
            .download_file(&format!("{base}/file.bin"), &destination, &mut progress)
            .await
            .expect("download");
        assert_eq!(
            fs::read_to_string(&destination).unwrap(),
            "hello world from mock server"
        );
        assert!(!dir.path().join("downloads/file.bin.part").exists());
        assert_eq!(progress_calls.last().copied(), Some((28, Some(28))));
        assert_eq!(state.requests.lock().unwrap().len(), 1);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn download_file_resumes_partial_download() {
        let (base, _state) = start_mock_server(spacy_wheel_bytes(), 0).await;
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "");
        let manager = test_manager(config);
        let destination = dir.path().join("file.bin");
        let temporary = dir.path().join("file.bin.part");
        fs::write(&temporary, b"hello ").unwrap();

        let mut progress = |_downloaded: u64, _total: Option<u64>| {};
        manager
            .download_file(&format!("{base}/file.bin"), &destination, &mut progress)
            .await
            .expect("download");
        assert_eq!(
            fs::read_to_string(&destination).unwrap(),
            "hello world from mock server"
        );
        assert!(!temporary.exists());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn download_file_skips_existing_file_without_network() {
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "");
        let manager = test_manager(config);
        let destination = dir.path().join("already.bin");
        fs::write(&destination, b"existing").unwrap();
        let mut last = None;
        let mut progress = |downloaded: u64, total: Option<u64>| {
            last = Some((downloaded, total));
        };
        manager
            .download_file("http://127.0.0.1:1/never", &destination, &mut progress)
            .await
            .expect("skip");
        assert_eq!(last, Some((8, Some(8))));
        assert_eq!(fs::read(&destination).unwrap(), b"existing");
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn download_with_sources_falls_back_to_next_mirror() {
        let (base, state) = start_mock_server(spacy_wheel_bytes(), 0).await;
        let dir = tempfile::tempdir().unwrap();
        let config = test_config(&dir, "");
        let manager = test_manager(config);
        let destination = dir.path().join("file.bin");
        let sources = vec![format!("{base}/404"), format!("{base}/file.bin")];
        let mut progress = |_downloaded: u64, _total: Option<u64>| {};
        manager
            .download_with_sources(&sources, &destination, &mut progress)
            .await
            .expect("fallback");
        assert_eq!(
            fs::read_to_string(&destination).unwrap(),
            "hello world from mock server"
        );
        let requests = state.requests.lock().unwrap().clone();
        assert_eq!(requests, vec!["404".to_string(), "file.bin".to_string()]);
    }
}
