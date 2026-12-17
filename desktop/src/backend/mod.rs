use std::ffi::OsStr;
use std::process::{Child, Command};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Instant;

use serde::Serialize;
use tauri::Emitter;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

mod spawn;
mod supervisor;

pub(crate) use spawn::spawn_backend;
pub(crate) use supervisor::start_health_monitor;
use supervisor::stop_child;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

// Spawn console programs without opening a console window on Windows. The
// release app is built as a GUI-subsystem executable, so without this flag
// Windows allocates a visible console (often hosted by Windows Terminal /
// PowerShell) for the sidecar, taskkill, and interpreter probes.
pub(super) fn hidden_command(program: impl AsRef<OsStr>) -> Command {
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
pub(crate) struct BackendInfo {
    data_dir: String,
    model_dir: String,
    log_path: String,
    mode: String,
    pub(crate) error: Option<String>,
}

pub(crate) struct BackendRuntime {
    info: BackendInfo,
    child: Option<Child>,
    python_port: u16,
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

pub(crate) struct BackendManager {
    inner: Mutex<BackendRuntime>,
    restart_lock: Mutex<()>,
    python_url: Arc<RwLock<String>>,
}

impl BackendManager {
    pub(crate) fn new(runtime: BackendRuntime, python_url: Arc<RwLock<String>>) -> Self {
        Self {
            inner: Mutex::new(runtime),
            restart_lock: Mutex::new(()),
            python_url,
        }
    }

    fn python_url(&self) -> String {
        self.python_url
            .read()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    pub(crate) fn info(&self) -> BackendInfo {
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

    pub(crate) fn shutdown(&self) {
        let _serial = self
            .restart_lock
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let mut runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
        runtime.shutting_down = true;
        stop_child(&mut runtime.child);
    }

    pub(crate) fn restart(&self, app: &tauri::AppHandle) -> BackendInfo {
        let _serial = self
            .restart_lock
            .lock()
            .unwrap_or_else(|error| error.into_inner());

        let (old_info, old_python_port, external, shutting_down) = {
            let runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
            (
                runtime.info.clone(),
                runtime.python_port,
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

        let preferred = if old_python_port > 0 {
            Some(old_python_port)
        } else {
            None
        };
        let next = spawn_backend(app, preferred, &self.python_url);
        let BackendRuntime {
            info,
            child,
            python_port,
            external,
            ..
        } = next;

        {
            let mut runtime = self.inner.lock().unwrap_or_else(|error| error.into_inner());
            runtime.info = info.clone();
            runtime.child = child;
            runtime.python_port = python_port;
            runtime.external = external;
            runtime.restarting = false;
            runtime.healthy_once = false;
            runtime.started_at = Instant::now();
        }

        let _ = app.emit("backend-restarted", info.clone());
        info
    }
}
