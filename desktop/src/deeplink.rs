use std::process::Command;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, Runtime};

pub const DEEP_LINK_SCHEME: &str = "dianwo";
pub const DEEP_LINK_EVENT: &str = "deep-link";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DeepLinkPayload {
    pub urls: Vec<String>,
    pub route: Option<String>,
}

#[derive(Default)]
pub struct DeepLinkState {
    pending: Mutex<Vec<DeepLinkPayload>>,
}

impl DeepLinkState {
    pub fn push(&self, payload: DeepLinkPayload) {
        let mut pending = self
            .pending
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        pending.push(payload);
    }

    pub fn take(&self) -> Vec<DeepLinkPayload> {
        let mut pending = self
            .pending
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        std::mem::take(&mut *pending)
    }
}

fn numeric_id(value: &str) -> Option<&str> {
    if !value.is_empty() && value.chars().all(|character| character.is_ascii_digit()) {
        Some(value)
    } else {
        None
    }
}

pub fn route_for_url(raw: &str) -> Option<String> {
    let url = reqwest::Url::parse(raw).ok()?;
    if url.scheme() != DEEP_LINK_SCHEME {
        return None;
    }
    let mut segments: Vec<String> = Vec::new();
    if let Some(host) = url.host_str().filter(|value| !value.is_empty()) {
        segments.push(host.to_string());
    }
    if let Some(path_segments) = url.path_segments() {
        for segment in path_segments {
            if !segment.is_empty() {
                segments.push(segment.to_string());
            }
        }
    }
    let Some(first) = segments.first().map(|value| value.to_ascii_lowercase()) else {
        return Some("/".to_string());
    };
    let second = segments.get(1).map(String::as_str);
    let third = segments.get(2).map(String::as_str);
    match first.as_str() {
        "home" | "index" => Some("/".to_string()),
        "collections" => match second.and_then(numeric_id) {
            Some(id) => Some(format!("/collections/{id}")),
            None => Some("/collections".to_string()),
        },
        "collection" => match second.and_then(numeric_id) {
            Some(id) => Some(format!("/collections/{id}")),
            None => Some("/collections".to_string()),
        },
        "words" | "word" => match second {
            Some("new") => Some("/words/new".to_string()),
            Some(value) => match numeric_id(value) {
                Some(id) if third == Some("edit") => Some(format!("/words/{id}/edit")),
                Some(id) => Some(format!("/words/{id}")),
                None => None,
            },
            None => None,
        },
        "sentences" | "sentence" => match second {
            Some("new") => Some("/sentences/new".to_string()),
            Some(value) => match numeric_id(value) {
                Some(id) if third == Some("edit") => Some(format!("/sentences/{id}/edit")),
                Some(id) => Some(format!("/sentences/{id}")),
                None => None,
            },
            None => None,
        },
        "practice" => second
            .and_then(numeric_id)
            .map(|id| format!("/practice/{id}")),
        "review" => Some("/review".to_string()),
        "spell" => Some("/spell".to_string()),
        _ => None,
    }
}

pub fn url_for_target(target: &str) -> Result<String, String> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Ok("dianwo://home".to_string());
    }
    if trimmed.to_ascii_lowercase().starts_with("dianwo://") {
        let parsed = reqwest::Url::parse(trimmed).map_err(|error| format!("链接无效：{error}"))?;
        if route_for_url(&parsed.to_string()).is_none() {
            return Err(format!("不支持的页面路径：{trimmed}"));
        }
        return Ok(parsed.to_string());
    }
    let path = if trimmed.starts_with('/') {
        trimmed.to_string()
    } else {
        format!("/{trimmed}")
    };
    let candidate = if path == "/" {
        "dianwo://home".to_string()
    } else {
        format!("dianwo://{}", path.trim_start_matches('/'))
    };
    if route_for_url(&candidate).is_none() {
        return Err(format!("不支持的页面路径：{trimmed}"));
    }
    Ok(candidate)
}

fn spawn_os_opener(url: &str) -> bool {
    #[cfg(target_os = "macos")]
    let command = Command::new("open").arg(url).spawn();
    #[cfg(target_os = "windows")]
    let command = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let command = Command::new("xdg-open").arg(url).spawn();
    #[cfg(not(any(unix, target_os = "windows")))]
    let command: Result<std::process::Child, std::io::Error> =
        Err(std::io::Error::other("unsupported platform"));

    command.is_ok()
}

pub fn open_target(target: &str) -> Result<String, String> {
    let url = url_for_target(target)?;
    if spawn_os_opener(&url) {
        return Ok(url);
    }
    let executable =
        std::env::current_exe().map_err(|error| format!("无法找到应用可执行文件：{error}"))?;
    Command::new(executable)
        .arg(&url)
        .spawn()
        .map_err(|error| format!("无法打开 Dianwo：{error}"))?;
    Ok(url)
}

fn focus_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn handle_urls<R: Runtime>(app: &AppHandle<R>, urls: Vec<String>) {
    let urls: Vec<String> = urls
        .into_iter()
        .filter(|url| {
            reqwest::Url::parse(url).is_ok_and(|parsed| parsed.scheme() == DEEP_LINK_SCHEME)
        })
        .collect();
    if urls.is_empty() {
        return;
    }
    let route = urls.iter().find_map(|url| route_for_url(url));
    let payload = DeepLinkPayload { urls, route };
    if let Some(state) = app.try_state::<DeepLinkState>() {
        state.push(payload.clone());
    }
    focus_main_window(app);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit(DEEP_LINK_EVENT, payload);
    }
}

pub fn take_pending<R: Runtime>(app: &AppHandle<R>) -> Vec<DeepLinkPayload> {
    app.try_state::<DeepLinkState>()
        .map(|state| state.take())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_supported_deep_links_to_routes() {
        assert_eq!(route_for_url("dianwo://").as_deref(), Some("/"));
        assert_eq!(route_for_url("dianwo://home").as_deref(), Some("/"));
        assert_eq!(
            route_for_url("dianwo://collections").as_deref(),
            Some("/collections")
        );
        assert_eq!(
            route_for_url("dianwo://collections/12").as_deref(),
            Some("/collections/12")
        );
        assert_eq!(
            route_for_url("dianwo:///collection/7").as_deref(),
            Some("/collections/7")
        );
        assert_eq!(
            route_for_url("dianwo://word/3").as_deref(),
            Some("/words/3")
        );
        assert_eq!(
            route_for_url("dianwo://words/3/edit").as_deref(),
            Some("/words/3/edit")
        );
        assert_eq!(
            route_for_url("dianwo://words/new").as_deref(),
            Some("/words/new")
        );
        assert_eq!(
            route_for_url("dianwo://sentence/4?from=share").as_deref(),
            Some("/sentences/4")
        );
        assert_eq!(
            route_for_url("dianwo://sentences/4/edit").as_deref(),
            Some("/sentences/4/edit")
        );
        assert_eq!(
            route_for_url("dianwo://practice/9").as_deref(),
            Some("/practice/9")
        );
        assert_eq!(route_for_url("dianwo://review").as_deref(), Some("/review"));
        assert_eq!(route_for_url("dianwo://spell").as_deref(), Some("/spell"));
    }

    #[test]
    fn builds_deep_link_urls_from_routes() {
        assert_eq!(url_for_target("").as_deref(), Ok("dianwo://home"));
        assert_eq!(url_for_target("/").as_deref(), Ok("dianwo://home"));
        assert_eq!(
            url_for_target("/collections/12").as_deref(),
            Ok("dianwo://collections/12")
        );
        assert_eq!(
            url_for_target("words/3/edit").as_deref(),
            Ok("dianwo://words/3/edit")
        );
        assert_eq!(
            url_for_target("dianwo://sentence/4").as_deref(),
            Ok("dianwo://sentence/4")
        );
        assert!(url_for_target("/unknown").is_err());
        assert!(url_for_target("https://example.com").is_err());
    }

    #[test]
    fn rejects_unknown_schemes_and_paths() {
        assert_eq!(route_for_url("https://example.com/word/1"), None);
        assert_eq!(route_for_url("dianwo://unknown/1"), None);
        assert_eq!(route_for_url("dianwo://word/not-a-number"), None);
        assert_eq!(route_for_url("dianwo://practice"), None);
        assert_eq!(route_for_url("not a url"), None);
    }
}
