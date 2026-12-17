use std::sync::Arc;

use crate::config::AppConfig;
use crate::models::DownloadManager;
use crate::python::PythonClient;
use crate::storage::Storage;
use crate::tts::TtsService;

pub struct AppState {
    pub config: Arc<AppConfig>,
    pub storage: Arc<Storage>,
    pub downloads: DownloadManager,
    pub python: PythonClient,
    pub tts: TtsService,
}
