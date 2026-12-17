#[tauri::command]
pub fn list_system_fonts() -> crate::SystemFonts {
    crate::SYSTEM_FONTS
        .get_or_init(crate::load_system_fonts)
        .clone()
}
