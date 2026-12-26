use tauri::ipc::Response;

use crate::error::ApiError;

#[tauri::command]
pub fn list_system_fonts() -> crate::SystemFonts {
    crate::SYSTEM_FONTS
        .get_or_init(crate::load_system_fonts)
        .clone()
}

#[tauri::command]
pub fn read_system_font(family: String) -> Result<Response, ApiError> {
    let _ = crate::SYSTEM_FONTS.get_or_init(crate::load_system_fonts);
    let path = crate::system_font_file(family.trim())
        .ok_or_else(|| ApiError::not_found("字体文件不存在。"))?;
    let bytes = std::fs::read(&path).map_err(|error| {
        ApiError::new(
            500,
            format!("读取字体文件失败：{error}"),
            Some("font_read_failed"),
        )
    })?;
    Ok(Response::new(bytes))
}
