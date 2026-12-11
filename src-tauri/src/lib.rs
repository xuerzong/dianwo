use std::collections::BTreeSet;
use std::env;
use std::fs::{self, OpenOptions};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};

use serde::Serialize;
use tauri::{Manager, RunEvent};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BackendInfo {
    url: String,
    port: u16,
    data_dir: String,
    model_dir: String,
    log_path: String,
    mode: String,
    error: Option<String>,
}

struct BackendState {
    info: BackendInfo,
    child: Mutex<Option<Child>>,
}

impl BackendState {
    fn stop(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemFonts {
    all: Vec<String>,
    chinese: Vec<String>,
    english: Vec<String>,
}

static SYSTEM_FONTS: OnceLock<SystemFonts> = OnceLock::new();

fn is_cjk_font(family: &str) -> bool {
    let lower = family.to_lowercase();
    const KEYWORDS: &[&str] = &[
        "pingfang",
        "hiragino sans gb",
        "hiragino sans cjk",
        "heiti",
        "songti",
        "kaiti",
        "fangsong",
        "yuanti",
        "stheiti",
        "stsong",
        "stkaiti",
        "stfangsong",
        "noto sans cjk",
        "noto serif cjk",
        "source han",
        "microsoft yahei",
        "microsoft jhenghei",
        "simsun",
        "simhei",
        "simkai",
        "simfang",
        "nsimsun",
        "dengxian",
        "wenquanyi",
        "sarasa",
        "lxgw",
        "alibaba pu hui ti",
        "harmonyos sans sc",
        "unicode ms",
        "cjk",
        "chinese",
    ];
    if KEYWORDS.iter().any(|keyword| lower.contains(keyword)) {
        return true;
    }
    family.chars().any(|character| {
        matches!(
            character as u32,
            0x2E80..=0x2FDF
                | 0x3040..=0x30FF
                | 0x3400..=0x4DBF
                | 0x4E00..=0x9FFF
                | 0xAC00..=0xD7AF
                | 0xF900..=0xFAFF
        )
    })
}

fn load_system_fonts() -> SystemFonts {
    let mut database = fontdb::Database::new();
    database.load_system_fonts();

    let mut names = BTreeSet::new();
    for face in database.faces() {
        for (family, _) in &face.families {
            let family = family.trim();
            if !family.is_empty() {
                names.insert(family.to_string());
            }
        }
    }

    let mut all: Vec<String> = names.into_iter().collect();
    all.sort_by_key(|name| name.to_lowercase());

    let mut chinese = Vec::new();
    let mut english = Vec::new();
    for name in &all {
        if is_cjk_font(name) {
            chinese.push(name.clone());
        } else {
            english.push(name.clone());
        }
    }

    SystemFonts {
        all,
        chinese,
        english,
    }
}

#[tauri::command]
fn list_system_fonts() -> SystemFonts {
    SYSTEM_FONTS.get_or_init(load_system_fonts).clone()
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {name}! You've been greeted from Rust!")
}

#[tauri::command]
fn backend_info(state: tauri::State<'_, BackendState>) -> BackendInfo {
    state.info.clone()
}

fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .and_then(|listener| listener.local_addr())
        .map(|address| address.port())
        .unwrap_or(43123)
}

fn backend_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    if let Ok(value) = env::var("DIANWO_BACKEND_DIR") {
        let path = PathBuf::from(value);
        if path.is_dir() {
            return Some(path);
        }
    }

    if let Ok(resource_dir) = app.path().resource_dir() {
        for candidate in [resource_dir.join("api"), resource_dir.join("resources/api")]
        {
            if candidate.is_dir() {
                return Some(candidate);
            }
        }
    }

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

fn spawn_backend(app: &tauri::AppHandle) -> BackendState {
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

    // An explicitly configured URL wins (useful with `uv run uvicorn --reload`).
    if let Ok(url) = env::var("DIANWO_BACKEND_URL") {
        let parsed_port = url
            .rsplit(':')
            .next()
            .and_then(|value| value.trim_end_matches('/').parse::<u16>().ok())
            .unwrap_or(0);
        return BackendState {
            info: BackendInfo {
                url,
                port: parsed_port,
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "external".to_string(),
                error: None,
            },
            child: Mutex::new(None),
        };
    }

    let port = free_port();
    let url = format!("http://127.0.0.1:{port}");

    let log_file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
        .ok();
    let log_out = log_file.as_ref().and_then(|file| file.try_clone().ok());
    let log_err = log_file.as_ref().and_then(|file| file.try_clone().ok());

    let mut command = match sidecar_binary(app) {
        Some(binary) => {
            let mut command = Command::new(binary);
            command.env("DIANWO_SIDECAR", "1");
            command
        }
        None => {
            let Some(backend_dir) = backend_dir(app) else {
                return BackendState {
                    info: BackendInfo {
                        url,
                        port,
                        data_dir: data_dir.display().to_string(),
                        model_dir: model_dir.display().to_string(),
                        log_path: log_path.display().to_string(),
                        mode: "missing".to_string(),
                        error: Some(
                            "找不到 api 目录。请确认项目里有 api/，或在环境变量里设置 DIANWO_BACKEND_DIR。"
                                .to_string(),
                        ),
                    },
                    child: Mutex::new(None),
                };
            };

            let python = venv_python(&backend_dir).or_else(|| {
                for candidate in ["python3", "python"] {
                    if Command::new(candidate)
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
                return BackendState {
                    info: BackendInfo {
                        url,
                        port,
                        data_dir: data_dir.display().to_string(),
                        model_dir: model_dir.display().to_string(),
                        log_path: log_path.display().to_string(),
                        mode: "missing".to_string(),
                        error: Some(
                            "找不到 Python 解释器。请先在 api/ 目录执行 `uv sync`。"
                                .to_string(),
                        ),
                    },
                    child: Mutex::new(None),
                };
            };

            let mut command = Command::new(python);
            command.arg("-m").arg("app");
            command.current_dir(&backend_dir);
            command
        }
    };

    command
        .env("PORT", port.to_string())
        .env("DIANWO_DATA_DIR", &data_dir)
        .env("DIANWO_MODEL_DIR", &model_dir)
        .env("PYTHONUNBUFFERED", "1")
        .stdin(Stdio::null());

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
        Ok(child) => BackendState {
            info: BackendInfo {
                url,
                port,
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "python".to_string(),
                error: None,
            },
            child: Mutex::new(Some(child)),
        },
        Err(error) => BackendState {
            info: BackendInfo {
                url,
                port,
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "error".to_string(),
                error: Some(format!(
                    "无法启动 Python 后端：{error}。请先在 api/ 目录执行 `uv sync`。"
                )),
            },
            child: Mutex::new(None),
        },
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            backend_info,
            list_system_fonts
        ])
        .setup(|app| {
            let state = spawn_backend(app.handle());
            if let Some(error) = &state.info.error {
                eprintln!("{error}");
            }
            app.manage(state);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::ExitRequested { .. } | RunEvent::Exit) {
            if let Some(state) = app_handle.try_state::<BackendState>() {
                state.stop();
            }
        }
    });
}
