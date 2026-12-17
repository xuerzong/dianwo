use std::sync::Arc;

use crate::config::AppConfig;
use crate::models::DownloadManager;
use crate::python::PythonClient;
use crate::storage::Storage;

pub struct AppState {
    pub config: Arc<AppConfig>,
    pub storage: Arc<Storage>,
    pub downloads: DownloadManager,
    pub python: PythonClient,
}
