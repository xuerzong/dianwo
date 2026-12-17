use std::env;
use std::fs::{self, OpenOptions};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, RwLock};
use std::time::Instant;

#[cfg(unix)]
use std::os::unix::process::CommandExt;
use tauri::Manager;

use super::{BackendInfo, BackendRuntime, hidden_command};

fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .and_then(|listener| listener.local_addr())
        .map(|address| address.port())
        .unwrap_or(43123)
}

fn port_available(port: u16) -> bool {
    TcpListener::bind(("127.0.0.1", port)).is_ok()
}

fn backend_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    if let Ok(value) = env::var("DIANWO_BACKEND_DIR") {
        let path = PathBuf::from(value);
        if path.is_dir() {
            return Some(path);
        }
    }

    if let Ok(resource_dir) = app.path().resource_dir() {
        for candidate in [resource_dir.join("api"), resource_dir.join("resources/api")] {
            if candidate.is_dir() {
                return Some(candidate);
            }
        }
    }

    // Development-only fallbacks. A release build must not probe the project
    // directory, otherwise macOS asks for Documents access on every launch.
    #[cfg(debug_assertions)]
    {
        // `tauri dev` runs with the project root as the manifest's parent folder.
        let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        if let Some(project_root) = manifest_dir.parent() {
            let candidate = project_root.join("api");
            if candidate.is_dir() {
                return Some(candidate);
            }
        }

        if let Ok(current_dir) = env::current_dir() {
            let candidate = current_dir.join("api");
            if candidate.is_dir() {
                return Some(candidate);
            }
        }
    }
    None
}

fn sidecar_binary(app: &tauri::AppHandle) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(executable) = env::current_exe() {
        if let Some(parent) = executable.parent() {
            candidates.push(parent.join("dianwo-backend"));
            candidates.push(parent.join("dianwo-backend.exe"));
        }
    }
    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(resource_dir.join("dianwo-backend"));
        candidates.push(resource_dir.join("dianwo-backend.exe"));
    }
    candidates.into_iter().find(|path| path.is_file())
}

fn venv_python(backend_dir: &Path) -> Option<PathBuf> {
    let candidates = [
        backend_dir.join(".venv/bin/python"),
        backend_dir.join(".venv/bin/python3"),
        backend_dir.join(".venv/Scripts/python.exe"),
    ];
    candidates.into_iter().find(|path| path.is_file())
}

pub(crate) fn spawn_backend(
    app: &tauri::AppHandle,
    preferred_python_port: Option<u16>,
    python_url_shared: &Arc<RwLock<String>>,
) -> BackendRuntime {
    let set_python_url = |value: &str| {
        let mut guard = python_url_shared
            .write()
            .unwrap_or_else(|error| error.into_inner());
        *guard = value.trim_end_matches('/').to_string();
    };
    let data_root = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let data_dir = env::var("DIANWO_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| data_root.join("data"));
    let model_dir = env::var("DIANWO_MODEL_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| data_root.join("models"));
    let _ = fs::create_dir_all(&data_root);
    let _ = fs::create_dir_all(&data_dir);
    let _ = fs::create_dir_all(&model_dir);
    let log_path = data_root.join("backend.log");

    // Models are not bundled with the app; the backend downloads them into
    // the per-user model directory on first launch.
    let kokoro_dir = env::var("DIANWO_KOKORO_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| model_dir.join("kokoro"));

    // An explicitly configured URL wins (useful with `uv run uvicorn --reload`).
    if let Ok(url) = env::var("DIANWO_BACKEND_URL") {
        set_python_url(&url);
        return BackendRuntime {
            info: BackendInfo {
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "external".to_string(),
                error: None,
            },
            child: None,
            python_port: 0,
            external: true,
            shutting_down: false,
            restarting: false,
            healthy_once: false,
            started_at: Instant::now(),
        };
    }

    let python_port = preferred_python_port
        .filter(|port| port_available(*port))
        .unwrap_or_else(free_port);
    let python_url = format!("http://127.0.0.1:{python_port}");
    set_python_url(&python_url);

    let log_file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
        .ok();
    let log_out = log_file.as_ref().and_then(|file| file.try_clone().ok());
    let log_err = log_file.as_ref().and_then(|file| file.try_clone().ok());

    let mut command = match sidecar_binary(app) {
        Some(binary) => {
            let mut command = hidden_command(binary);
            command.env("DIANWO_SIDECAR", "1");
            command
        }
        None => {
            let Some(backend_dir) = backend_dir(app) else {
                return BackendRuntime {
                    info: BackendInfo {
                        data_dir: data_dir.display().to_string(),
                        model_dir: model_dir.display().to_string(),
                        log_path: log_path.display().to_string(),
                        mode: "missing".to_string(),
                        error: Some(
                            "找不到 api 目录。请确认项目里有 api/，或在环境变量里设置 DIANWO_BACKEND_DIR。"
                                .to_string(),
                        ),
                    },
                    child: None,
                    python_port,
                    external: false,
                    shutting_down: false,
                    restarting: false,
                    healthy_once: false,
                    started_at: Instant::now(),
                };
            };

            let python = venv_python(&backend_dir).or_else(|| {
                for candidate in ["python3", "python"] {
                    if hidden_command(candidate)
                        .arg("--version")
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .status()
                        .is_ok()
                    {
                        return Some(PathBuf::from(candidate));
                    }
                }
                None
            });

            let Some(python) = python else {
                return BackendRuntime {
                    info: BackendInfo {
                        data_dir: data_dir.display().to_string(),
                        model_dir: model_dir.display().to_string(),
                        log_path: log_path.display().to_string(),
                        mode: "missing".to_string(),
                        error: Some(
                            "找不到 Python 解释器。请先在 api/ 目录执行 `uv sync`。".to_string(),
                        ),
                    },
                    child: None,
                    python_port,
                    external: false,
                    shutting_down: false,
                    restarting: false,
                    healthy_once: false,
                    started_at: Instant::now(),
                };
            };

            let mut command = hidden_command(python);
            command.arg("-m").arg("app");
            command.current_dir(&backend_dir);
            command
        }
    };

    command
        .env("PORT", python_port.to_string())
        .env("DIANWO_DATA_DIR", &data_dir)
        .env("DIANWO_MODEL_DIR", &model_dir)
        .env("DIANWO_KOKORO_DIR", &kokoro_dir)
        .env("PYTHONUNBUFFERED", "1")
        .stdin(Stdio::null());

    // Put the backend in its own process group so we can stop the whole
    // PyInstaller bootloader + Python process tree on exit or restart.
    #[cfg(unix)]
    command.process_group(0);

    if let Some(file) = log_out {
        command.stdout(Stdio::from(file));
    } else {
        command.stdout(Stdio::null());
    }
    if let Some(file) = log_err {
        command.stderr(Stdio::from(file));
    } else {
        command.stderr(Stdio::null());
    }

    match command.spawn() {
        Ok(child) => BackendRuntime {
            info: BackendInfo {
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "python".to_string(),
                error: None,
            },
            child: Some(child),
            python_port,
            external: false,
            shutting_down: false,
            restarting: false,
            healthy_once: false,
            started_at: Instant::now(),
        },
        Err(error) => BackendRuntime {
            info: BackendInfo {
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "error".to_string(),
                error: Some(format!(
                    "无法启动 Python 后端：{error}。请先在 api/ 目录执行 `uv sync`。"
                )),
            },
            child: None,
            python_port,
            external: false,
            shutting_down: false,
            restarting: false,
            healthy_once: false,
            started_at: Instant::now(),
        },
    }
}
