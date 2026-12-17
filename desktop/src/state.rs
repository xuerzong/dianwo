use std::sync::Arc;

use crate::chunker::ChunkerService;
use crate::config::AppConfig;
use crate::models::DownloadManager;
use crate::storage::Storage;
use crate::tts::TtsService;

pub struct AppState {
    pub config: Arc<AppConfig>,
    pub storage: Arc<Storage>,
    pub downloads: DownloadManager,
    pub chunker: ChunkerService,
    pub tts: TtsService,
}
