use crate::backend::{BackendInfo, BackendManager};

#[tauri::command]
pub fn backend_info(state: tauri::State<'_, BackendManager>) -> BackendInfo {
    state.info()
}

#[tauri::command]
pub fn restart_backend(app: tauri::AppHandle) -> BackendInfo {
    use tauri::Manager;

    let state = app.state::<BackendManager>();
    state.restart(&app)
}
