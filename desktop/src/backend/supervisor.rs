use std::fs::OpenOptions;
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::process::Child;
use std::thread;
use std::time::{Duration, Instant};

use tauri::Manager;

use super::{BackendInfo, BackendManager};

const HEALTH_INTERVAL: Duration = Duration::from_secs(5);
const HEALTH_TIMEOUT: Duration = Duration::from_secs(3);
const HEALTH_FAILURE_THRESHOLD: u32 = 3;
const STARTUP_GRACE: Duration = Duration::from_secs(60);
const MAX_RESTART_BACKOFF: Duration = Duration::from_secs(30);

fn supervisor_log(info: &BackendInfo, message: &str) {
    if let Ok(mut file) = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&info.log_path)
    {
        let _ = writeln!(file, "[supervisor] {message}");
    }
}

fn backend_healthy(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("http://") else {
        return false;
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

pub(super) fn stop_child(child: &mut Option<Child>) {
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
        let _ = super::hidden_command("taskkill")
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

pub(crate) fn start_health_monitor(app: tauri::AppHandle) {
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

                if backend_healthy(&state.python_url()) {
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
