mod backend;
mod commands;
mod config;
mod error;
mod json_fields;
mod models;
mod python;
mod services;
mod state;
mod storage;
mod tts;
mod util;
mod validate;

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};

use serde::Serialize;
use tauri::{Manager, RunEvent};

use crate::state::AppState;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemFont {
    name: String,
    aliases: Vec<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemFonts {
    all: Vec<SystemFont>,
}

static SYSTEM_FONTS: OnceLock<SystemFonts> = OnceLock::new();

fn load_system_fonts() -> SystemFonts {
    let mut database = fontdb::Database::new();
    database.load_system_fonts();
    let mut groups: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    for face in database.faces() {
        let mut families = BTreeSet::new();
        for (family, _) in &face.families {
            let family = family.trim();
            if !family.is_empty() {
                families.insert(family.to_string());
            }
        }
        if families.is_empty() {
            continue;
        }
        for family in &families {
            groups
                .entry(family.clone())
                .or_default()
                .extend(families.iter().cloned());
        }
    }
    let mut all: Vec<SystemFont> = groups
        .into_iter()
        .map(|(name, aliases)| SystemFont {
            name,
            aliases: aliases.into_iter().collect(),
        })
        .collect();
    all.sort_by_key(|font| font.name.to_lowercase());
    SystemFonts { all }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            commands::backend::backend_info,
            commands::backend::restart_backend,
            commands::fonts::list_system_fonts,
            commands::llm::llm_chat_completion,
            commands::meta::health,
            commands::meta::voices,
            commands::meta::models_status,
            commands::collections::list_collections,
            commands::collections::get_collection,
            commands::collections::create_collection,
            commands::collections::update_collection,
            commands::collections::delete_collection,
            commands::sentences::list_sentences,
            commands::sentences::get_sentence,
            commands::sentences::create_sentence,
            commands::sentences::update_sentence,
            commands::sentences::delete_sentence,
            commands::sentences::add_sentence_card,
            commands::sentences::remove_sentence_card,
            commands::sentences::review_sentence,
            commands::sentences::record_practice,
            commands::words::list_words,
            commands::words::word_stats,
            commands::words::word_review_queue,
            commands::words::get_word,
            commands::words::create_word,
            commands::words::update_word,
            commands::words::delete_word,
            commands::words::add_word_card,
            commands::words::remove_word_card,
            commands::words::review_word,
            commands::reviews::review_queue,
            commands::stats::activity_for_year,
            commands::stats::dashboard_stats,
            commands::models::start_download,
            commands::models::download_status,
            commands::media::preview_chunks,
            commands::media::synthesize
        ])
        .setup(|app| {
            let data_root = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let config = Arc::new(config::AppConfig::from_env(
                data_root.join("data"),
                data_root.join("models"),
            ));
            let storage = Arc::new(storage::Storage::new(config.database_path.clone()));
            if let Err(error) = storage.initialize() {
                eprintln!("[storage] failed to initialise database: {error}");
            }
            let python = python::PythonClient::new();
            let tts = tts::TtsService::new(config.clone());
            let downloads =
                models::DownloadManager::new(config.clone(), python.clone(), tts.clone());
            let state = AppState {
                config,
                storage,
                downloads: downloads.clone(),
                python,
                tts,
            };
            let python_shared_url = state.python.shared_base_url();
            let manager = backend::BackendManager::new(
                backend::spawn_backend(app.handle(), None, &python_shared_url),
                python_shared_url,
            );
            if let Some(error) = &manager.info().error {
                eprintln!("{error}");
            }
            app.manage(state);
            app.manage(manager);
            backend::start_health_monitor(app.handle().clone());
            tauri::async_runtime::spawn(async move {
                downloads.ensure_models(None);
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::ExitRequested { .. } | RunEvent::Exit) {
            if let Some(state) = app_handle.try_state::<backend::BackendManager>() {
                state.shutdown();
            }
        }
    });
}
