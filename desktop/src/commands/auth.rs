use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const LOGIN_WINDOW_LABEL: &str = "login";
const AUTH_CALLBACK_EVENT: &str = "auth://callback";

fn is_auth_callback(url: &Url) -> bool {
    if url.scheme() != "dianwo" {
        return false;
    }
    let host = url.host_str().unwrap_or_default();
    if host == "auth" || host == "login" {
        return true;
    }
    let first_segment = url
        .path()
        .trim_start_matches('/')
        .split('/')
        .next()
        .unwrap_or_default();
    first_segment == "auth" || first_segment == "login"
}

fn focus_main_window(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        #[cfg(not(any(target_os = "ios", target_os = "android")))]
        let _ = main.unminimize();
        let _ = main.show();
        let _ = main.set_focus();
    }
}

#[tauri::command]
pub fn open_login_window(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = Url::parse(&url).map_err(|error| format!("登录地址无效：{error}"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("登录地址必须以 http:// 或 https:// 开头。".to_string());
    }

    if let Some(existing) = app.get_webview_window(LOGIN_WINDOW_LABEL) {
        existing
            .navigate(parsed)
            .map_err(|error| format!("打开登录窗口失败：{error}"))?;
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let callback_app = app.clone();
    let builder = WebviewWindowBuilder::new(&app, LOGIN_WINDOW_LABEL, WebviewUrl::External(parsed))
        .title("登录 Dianwo")
        .inner_size(480.0, 720.0)
        .min_inner_size(360.0, 560.0);
    #[cfg(not(any(target_os = "ios", target_os = "android")))]
    let builder = builder.center();
    builder
        .on_navigation(move |url| {
            if is_auth_callback(url) {
                let _ = callback_app.emit(AUTH_CALLBACK_EVENT, url.to_string());
                if let Some(window) = callback_app.get_webview_window(LOGIN_WINDOW_LABEL) {
                    let _ = window.close();
                }
                focus_main_window(&callback_app);
                return false;
            }
            matches!(url.scheme(), "http" | "https" | "about" | "data" | "blob")
        })
        .build()
        .map_err(|error| format!("打开登录窗口失败：{error}"))?;

    Ok(())
}
