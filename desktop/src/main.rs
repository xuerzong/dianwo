// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if dianwo_desktop_lib::try_run_mcp_stdio() {
        return;
    }
    dianwo_desktop_lib::run()
}
