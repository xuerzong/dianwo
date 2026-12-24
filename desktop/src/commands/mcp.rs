use serde::Serialize;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpStdioConfig {
    command: String,
    args: Vec<String>,
}

#[tauri::command]
pub fn mcp_config() -> McpStdioConfig {
    let command = std::env::current_exe()
        .map(|path| path.to_string_lossy().to_string())
        .unwrap_or_else(|_| "dianwo".to_string());
    McpStdioConfig {
        command,
        args: vec!["mcp".to_string()],
    }
}
