use tauri::AppHandle;

use crate::deeplink::{self, DeepLinkPayload};

#[tauri::command]
pub fn take_pending_deep_links(app: AppHandle) -> Vec<DeepLinkPayload> {
    deeplink::take_pending(&app)
}
