use std::collections::{BTreeMap, BTreeSet};
use std::env;
use std::ffi::OsStr;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

#[cfg(unix)]
use std::os::unix::process::CommandExt;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

use serde::{Deserialize, Serialize};
use tauri::{Emitter, Manager, RunEvent};

const HEALTH_INTERVAL: Duration = Duration::from_secs(5);
const HEALTH_TIMEOUT: Duration = Duration::from_secs(3);
const HEALTH_FAILURE_THRESHOLD: u32 = 3;
const STARTUP_GRACE: Duration = Duration::from_secs(60);
const MAX_RESTART_BACKOFF: Duration = Duration::from_secs(30);

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

// Spawn console programs without opening a console window on Windows. The
// release app is built as a GUI-subsystem executable, so without this flag
// Windows allocates a visible console (often hosted by Windows Terminal /
// PowerShell) for the sidecar, taskkill, and interpreter probes.
fn hidden_command(program: impl AsRef<OsStr>) -> Command {
    let command = Command::new(program);
    #[cfg(windows)]
    {
        let mut command = command;
        command.creation_flags(CREATE_NO_WINDOW);
        command
    }
    #[cfg(not(windows))]
    {
        command
    }
}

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

struct BackendRuntime {
    info: BackendInfo,
    child: Option<Child>,
    external: bool,
    shutting_down: bool,
    restarting: bool,
    healthy_once: bool,
    started_at: Instant,
}

struct BackendSnapshot {
    info: BackendInfo,
    external: bool,
    shutting_down: bool,
    restarting: bool,
    healthy_once: bool,
    child_exited: bool,
    started_at: Instant,
}

struct BackendManager {
    inner: Mutex<BackendRuntime>,
    restart_lock: Mutex<()>,
}

impl BackendManager {
    fn new(runtime: BackendRuntime) -> Self {
        Self {
            inner: Mutex::new(runtime),
            restart_lock: Mutex::new(()),
        }
    }

    fn info(&self) -> BackendInfo {
        self.inner
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .info
            .clone()
    }

    fn snapshot(&self) -> BackendSnapshot {
        let mut runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
        let child_exited = match runtime.child.as_mut() {
            Some(child) => !matches!(child.try_wait(), Ok(None)),
            None => true,
        };
        BackendSnapshot {
            info: runtime.info.clone(),
            external: runtime.external,
            shutting_down: runtime.shutting_down,
            restarting: runtime.restarting,
            healthy_once: runtime.healthy_once,
            child_exited,
            started_at: runtime.started_at,
        }
    }

    fn mark_healthy(&self) {
        let mut runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
        runtime.healthy_once = true;
    }

    fn shutdown(&self) {
        let _serial = self
            .restart_lock
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let mut runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
        runtime.shutting_down = true;
        stop_child(&mut runtime.child);
    }

    fn restart(&self, app: &tauri::AppHandle) -> BackendInfo {
        let _serial = self
            .restart_lock
            .lock()
            .unwrap_or_else(|error| error.into_inner());

        let (old_info, external, shutting_down) = {
            let runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
            (
                runtime.info.clone(),
                runtime.external,
                runtime.shutting_down,
            )
        };

        if shutting_down {
            return old_info;
        }

        if external {
            let _ = app.emit("backend-restarted", old_info.clone());
            return old_info;
        }

        {
            let mut runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
            runtime.restarting = true;
            stop_child(&mut runtime.child);
            runtime.started_at = Instant::now();
            runtime.healthy_once = false;
        }

        let preferred = if old_info.port > 0 {
            Some(old_info.port)
        } else {
            None
        };
        let next = spawn_backend(app, preferred);
        let BackendRuntime {
            info,
            child,
            external,
            ..
        } = next;

        {
            let mut runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
            runtime.info = info.clone();
            runtime.child = child;
            runtime.external = external;
            runtime.restarting = false;
            runtime.healthy_once = false;
            runtime.started_at = Instant::now();
        }

        let _ = app.emit("backend-restarted", info.clone());
        info
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemFont {
    name: String,
    aliases: Vec<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemFonts {
    all: Vec<SystemFont>,
}

static SYSTEM_FONTS: OnceLock<SystemFonts> = OnceLock::new();

fn load_system_fonts() -> SystemFonts {
    let mut database = fontdb::Database::new();
    database.load_system_fonts();

    // fontdb exposes every localized family name (e.g. "抖音美好体" and
    // "DouyinSans"). WebKit may only resolve one of them, so group all the
    // aliases of a family together and let the frontend use them as a stack.
    let mut groups: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    for face in database.faces() {
        let mut families = BTreeSet::new();
        for (family, _) in &face.families {
            let family = family.trim();
            if !family.is_empty() {
                families.insert(family.to_string());
            }
        }
        if families.is_empty() {
            continue;
        }
        for family in &families {
            groups
                .entry(family.clone())
                .or_default()
                .extend(families.iter().cloned());
        }
    }

    let mut all: Vec<SystemFont> = groups
        .into_iter()
        .map(|(name, aliases)| SystemFont {
            name,
            aliases: aliases.into_iter().collect(),
        })
        .collect();
    all.sort_by_key(|font| font.name.to_lowercase());

    SystemFonts { all }
}

#[tauri::command]
fn list_system_fonts() -> SystemFonts {
    SYSTEM_FONTS.get_or_init(load_system_fonts).clone()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LlmChatRequest {
    url: String,
    api_key: String,
    body: serde_json::Value,
    timeout_secs: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LlmHttpResponse {
    status: u16,
    body: String,
}

#[tauri::command]
async fn llm_chat_completion(request: LlmChatRequest) -> Result<LlmHttpResponse, String> {
    let url = reqwest::Url::parse(&request.url)
        .map_err(|error| format!("大模型接口地址无效：{error}"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("大模型接口地址必须以 http:// 或 https:// 开头。".to_string());
    }

    let timeout = Duration::from_secs(request.timeout_secs.unwrap_or(60).clamp(5, 180));
    let client = reqwest::Client::builder()
        .timeout(timeout)
        .connect_timeout(Duration::from_secs(10))
        .build()
        .map_err(|error| format!("无法初始化大模型请求：{error}"))?;

    let response = client
        .post(url)
        .header(
            reqwest::header::AUTHORIZATION,
            format!("Bearer {}", request.api_key),
        )
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .header(reqwest::header::ACCEPT, "application/json")
        .json(&request.body)
        .send()
        .await
        .map_err(|error| format!("无法连接大模型接口：{error}"))?;

    let status = response.status().as_u16();
    let body = response
        .text()
        .await
        .map_err(|error| format!("读取大模型响应失败：{error}"))?;
    Ok(LlmHttpResponse { status, body })
}

#[tauri::command]
fn backend_info(state: tauri::State<'_, BackendManager>) -> BackendInfo {
    state.info()
}

#[tauri::command]
fn restart_backend(app: tauri::AppHandle) -> BackendInfo {
    let state = app.state::<BackendManager>();
    state.restart(&app)
}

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

fn supervisor_log(info: &BackendInfo, message: &str) {
    if let Ok(mut file) = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&info.log_path)
    {
        let _ = writeln!(file, "[supervisor] {message}");
    }
}

fn backend_healthy(info: &BackendInfo) -> bool {
    let Some(rest) = info.url.strip_prefix("http://") else {
        // A non-HTTP URL is not managed locally; do not report it as unhealthy.
        return true;
    };
    let authority = rest.split('/').next().unwrap_or(rest);
    let (host, port) = match authority.rsplit_once(':') {
        Some((host, value)) => match value.parse::<u16>() {
            Ok(port) => (host.to_string(), port),
            Err(_) => return false,
        },
        None => (authority.to_string(), 80),
    };

    let Some(address) = (host.as_str(), port)
        .to_socket_addrs()
        .ok()
        .and_then(|mut addresses| addresses.next())
    else {
        return false;
    };

    let Ok(mut stream) = TcpStream::connect_timeout(&address, HEALTH_TIMEOUT) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(HEALTH_TIMEOUT));
    let _ = stream.set_write_timeout(Some(HEALTH_TIMEOUT));

    let request =
        format!("GET /health HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n");
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }

    let mut buffer = [0u8; 64];
    let Ok(read) = stream.read(&mut buffer) else {
        return false;
    };
    let status = String::from_utf8_lossy(&buffer[..read]);
    status.starts_with("HTTP/1.1 200") || status.starts_with("HTTP/1.0 200")
}

fn stop_child(child: &mut Option<Child>) {
    let Some(mut child) = child.take() else {
        return;
    };
    let pid = child.id();

    #[cfg(unix)]
    unsafe {
        // The sidecar is spawned as its own process group. Killing the group
        // also stops PyInstaller's actual Python process, not just the
        // bootloader.
        libc::kill(-(pid as i32), libc::SIGTERM);
    }

    #[cfg(windows)]
    {
        let _ = hidden_command("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .status();
    }

    #[cfg(not(any(unix, windows)))]
    {
        let _ = child.kill();
    }

    let deadline = Instant::now() + Duration::from_secs(3);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(100)),
            _ => break,
        }
    }

    #[cfg(unix)]
    unsafe {
        libc::kill(-(pid as i32), libc::SIGKILL);
    }
    let _ = child.kill();
    let _ = child.wait();
}

fn spawn_backend(app: &tauri::AppHandle, preferred_port: Option<u16>) -> BackendRuntime {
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
        let parsed_port = url
            .rsplit(':')
            .next()
            .and_then(|value| value.trim_end_matches('/').parse::<u16>().ok())
            .unwrap_or(0);
        return BackendRuntime {
            info: BackendInfo {
                url,
                port: parsed_port,
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "external".to_string(),
                error: None,
            },
            child: None,
            external: true,
            shutting_down: false,
            restarting: false,
            healthy_once: false,
            started_at: Instant::now(),
        };
    }

    let port = preferred_port
        .filter(|port| port_available(*port))
        .unwrap_or_else(free_port);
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
            let mut command = hidden_command(binary);
            command.env("DIANWO_SIDECAR", "1");
            command
        }
        None => {
            let Some(backend_dir) = backend_dir(app) else {
                return BackendRuntime {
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
                    child: None,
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
                        url,
                        port,
                        data_dir: data_dir.display().to_string(),
                        model_dir: model_dir.display().to_string(),
                        log_path: log_path.display().to_string(),
                        mode: "missing".to_string(),
                        error: Some(
                            "找不到 Python 解释器。请先在 api/ 目录执行 `uv sync`。".to_string(),
                        ),
                    },
                    child: None,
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
        .env("PORT", port.to_string())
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
                url,
                port,
                data_dir: data_dir.display().to_string(),
                model_dir: model_dir.display().to_string(),
                log_path: log_path.display().to_string(),
                mode: "python".to_string(),
                error: None,
            },
            child: Some(child),
            external: false,
            shutting_down: false,
            restarting: false,
            healthy_once: false,
            started_at: Instant::now(),
        },
        Err(error) => BackendRuntime {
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
            child: None,
            external: false,
            shutting_down: false,
            restarting: false,
            healthy_once: false,
            started_at: Instant::now(),
        },
    }
}

fn start_health_monitor(app: tauri::AppHandle) {
    let _ = thread::Builder::new()
        .name("backend-health".to_string())
        .spawn(move || {
            let mut consecutive_failures = 0u32;
            let mut backoff = Duration::from_secs(1);

            loop {
                thread::sleep(HEALTH_INTERVAL);

                let Some(state) = app.try_state::<BackendManager>() else {
                    break;
                };
                let snapshot = state.snapshot();

                if snapshot.shutting_down {
                    break;
                }
                if snapshot.external {
                    continue;
                }
                if snapshot.info.mode == "missing" {
                    continue;
                }

                if snapshot.info.mode == "error" {
                    supervisor_log(&snapshot.info, "backend failed to start; retrying");
                    state.restart(&app);
                    thread::sleep(backoff);
                    backoff = (backoff * 2).min(MAX_RESTART_BACKOFF);
                    continue;
                }

                if snapshot.restarting {
                    continue;
                }

                if snapshot.child_exited {
                    supervisor_log(&snapshot.info, "backend process exited; restarting");
                    state.restart(&app);
                    consecutive_failures = 0;
                    thread::sleep(backoff);
                    backoff = (backoff * 2).min(MAX_RESTART_BACKOFF);
                    continue;
                }

                if !snapshot.healthy_once && snapshot.started_at.elapsed() < STARTUP_GRACE {
                    continue;
                }

                if backend_healthy(&snapshot.info) {
                    consecutive_failures = 0;
                    backoff = Duration::from_secs(1);
                    state.mark_healthy();
                } else {
                    consecutive_failures += 1;
                    if consecutive_failures >= HEALTH_FAILURE_THRESHOLD {
                        supervisor_log(&snapshot.info, "health check failed; restarting");
                        state.restart(&app);
                        consecutive_failures = 0;
                        thread::sleep(backoff);
                        backoff = (backoff * 2).min(MAX_RESTART_BACKOFF);
                    }
                }
            }
        });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            backend_info,
            restart_backend,
            list_system_fonts,
            llm_chat_completion
        ])
        .setup(|app| {
            let manager = BackendManager::new(spawn_backend(app.handle(), None));
            if let Some(error) = &manager.info().error {
                eprintln!("{error}");
            }
            app.manage(manager);
            start_health_monitor(app.handle().clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::ExitRequested { .. } | RunEvent::Exit) {
            if let Some(state) = app_handle.try_state::<BackendManager>() {
                state.shutdown();
            }
        }
    });
}
