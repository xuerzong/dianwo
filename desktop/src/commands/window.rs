use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

pub const SETTINGS_WINDOW_LABEL: &str = "settings";
const SETTINGS_OPEN_EVENT: &str = "settings://open";

fn sanitize_tab(tab: Option<String>) -> String {
    let value = tab.unwrap_or_else(|| "appearance".to_string());
    match value.as_str() {
        "appearance" | "sound" | "models" | "keyboard" | "updates" | "account" | "cloudSync" => {
            value
        }
        _ => "appearance".to_string(),
    }
}

#[tauri::command]
pub fn open_settings_window(app: AppHandle, tab: Option<String>) -> Result<(), String> {
    let tab = sanitize_tab(tab);

    if let Some(existing) = app.get_webview_window(SETTINGS_WINDOW_LABEL) {
        existing
            .emit(SETTINGS_OPEN_EVENT, tab)
            .map_err(|error| format!("打开设置失败：{error}"))?;
        #[cfg(not(any(target_os = "ios", target_os = "android")))]
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let url = format!("index.html?settingsTab={tab}");
    let builder =
        WebviewWindowBuilder::new(&app, SETTINGS_WINDOW_LABEL, WebviewUrl::App(url.into()))
            .title("设置")
            .inner_size(960.0, 720.0)
            .min_inner_size(560.0, 420.0)
            .resizable(true)
            .maximizable(true)
            .fullscreen(false);
    #[cfg(not(any(target_os = "ios", target_os = "android")))]
    let builder = builder.center();
    builder
        .build()
        .map_err(|error| format!("打开设置失败：{error}"))?;

    Ok(())
}

pub fn close_settings_window(app: &AppHandle) {
    if let Some(settings) = app.get_webview_window(SETTINGS_WINDOW_LABEL) {
        let _ = settings.close();
    }
}
