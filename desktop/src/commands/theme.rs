use tauri::AppHandle;

#[tauri::command]
pub fn set_native_app_theme(
    app: AppHandle,
    dark: bool,
    background: Option<[u8; 4]>,
) -> Result<(), String> {
    #[cfg(target_os = "ios")]
    {
        app.run_on_main_thread(move || {
            apply_ios_theme(dark, background);
        })
        .map_err(|error| error.to_string())?;
        apply_ios_background(&app, background);
    }
    #[cfg(not(target_os = "ios"))]
    let _ = (app, dark, background);
    Ok(())
}

#[cfg(target_os = "ios")]
pub(crate) fn apply_saved_ios_theme(app: &AppHandle) {
    use objc2::MainThreadMarker;
    use objc2_foundation::{NSUserDefaults, ns_string};

    if MainThreadMarker::new().is_none() {
        return;
    }
    let defaults = unsafe { NSUserDefaults::standardUserDefaults() };
    if defaults
        .objectForKey(ns_string!("dianwo.theme.dark"))
        .is_none()
    {
        return;
    }
    let dark = defaults.boolForKey(ns_string!("dianwo.theme.dark"));
    let background = if defaults.boolForKey(ns_string!("dianwo.theme.hasColor")) {
        Some([
            clamp_channel(defaults.integerForKey(ns_string!("dianwo.theme.r"))),
            clamp_channel(defaults.integerForKey(ns_string!("dianwo.theme.g"))),
            clamp_channel(defaults.integerForKey(ns_string!("dianwo.theme.b"))),
            clamp_channel(defaults.integerForKey(ns_string!("dianwo.theme.a"))),
        ])
    } else {
        None
    };
    apply_ios_theme(dark, background);
    apply_ios_background(app, background);
}

#[cfg(target_os = "ios")]
fn clamp_channel(value: isize) -> u8 {
    value.clamp(0, 255) as u8
}

#[cfg(target_os = "ios")]
#[allow(deprecated)]
fn apply_ios_theme(dark: bool, background: Option<[u8; 4]>) {
    use objc2::MainThreadMarker;
    use objc2_foundation::{NSUserDefaults, ns_string};
    use objc2_ui_kit::{UIApplication, UIStatusBarStyle, UIUserInterfaceStyle};

    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let style = if dark {
        UIUserInterfaceStyle::Dark
    } else {
        UIUserInterfaceStyle::Light
    };
    let status_style = if dark {
        UIStatusBarStyle::LightContent
    } else {
        UIStatusBarStyle::DarkContent
    };
    let application = UIApplication::sharedApplication(mtm);
    let windows = application.windows();
    for window in windows.iter() {
        window.setOverrideUserInterfaceStyle(style);
        if let Some(controller) = window.rootViewController() {
            controller.setOverrideUserInterfaceStyle(style);
        }
    }
    application.setStatusBarStyle(status_style);

    let defaults = unsafe { NSUserDefaults::standardUserDefaults() };
    defaults.setBool_forKey(dark, ns_string!("dianwo.theme.dark"));
    if let Some(color) = background {
        defaults.setBool_forKey(true, ns_string!("dianwo.theme.hasColor"));
        defaults.setInteger_forKey(color[0] as isize, ns_string!("dianwo.theme.r"));
        defaults.setInteger_forKey(color[1] as isize, ns_string!("dianwo.theme.g"));
        defaults.setInteger_forKey(color[2] as isize, ns_string!("dianwo.theme.b"));
        defaults.setInteger_forKey(color[3] as isize, ns_string!("dianwo.theme.a"));
    } else {
        defaults.setBool_forKey(false, ns_string!("dianwo.theme.hasColor"));
    }
}

#[cfg(target_os = "ios")]
fn apply_ios_background(app: &AppHandle, background: Option<[u8; 4]>) {
    use tauri::Manager;

    let Some(color) = background else {
        return;
    };
    let window = app
        .get_webview_window("main")
        .or_else(|| app.webview_windows().into_values().next());
    if let Some(window) = window {
        let _ = window.set_background_color(Some(tauri::window::Color(
            color[0], color[1], color[2], color[3],
        )));
    }
}
