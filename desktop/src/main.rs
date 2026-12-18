// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if let Some(code) = dianwo_desktop_lib::try_run_cli() {
        std::process::exit(code);
    }
    dianwo_desktop_lib::run()
}
