use std::sync::Arc;

use tempfile::TempDir;

use crate::chunker::ChunkerService;
use crate::config::AppConfig;
use crate::error::ApiError;
use crate::models::DownloadManager;
use crate::state::AppState;
use crate::storage::Storage;
use crate::tts::TtsService;

pub(super) struct TestContext {
    pub(super) _dir: TempDir,
    pub(super) state: AppState,
}

fn build_state(config: Arc<AppConfig>, chunker: ChunkerService) -> AppState {
    let storage = Arc::new(Storage::new(config.database_path.clone()));
    storage.initialize().expect("initialise");
    let tts = TtsService::new(config.clone());
    let downloads = DownloadManager::new(config.clone(), chunker.clone(), tts.clone());
    AppState {
        config,
        storage,
        downloads,
        chunker,
        tts,
    }
}

pub(super) async fn setup() -> TestContext {
    let dir = tempfile::tempdir().expect("temp dir");
    let config = Arc::new(AppConfig::for_test(
        dir.path().join("data"),
        dir.path().join("models"),
        String::new(),
    ));
    // The test chunker is a deterministic stand-in; mark the model as present
    // so availability checks match the old mock sidecar.
    let model_dir = config
        .spacy_dir
        .join("en_core_web_sm")
        .join("en_core_web_sm-3.8.0");
    std::fs::create_dir_all(&model_dir).expect("create model dir");
    std::fs::write(model_dir.join("config.cfg"), b"[nlp]\nlang = \"en\"\n").expect("write config");
    let chunker = ChunkerService::for_tests(config.clone());
    let state = build_state(config, chunker);
    TestContext { _dir: dir, state }
}

pub(super) fn setup_without_models() -> (TempDir, AppState) {
    let dir = tempfile::tempdir().expect("temp dir");
    let config = Arc::new(AppConfig::for_test(
        dir.path().join("data"),
        dir.path().join("models"),
        String::new(),
    ));
    let chunker = ChunkerService::new(config.clone());
    let state = build_state(config, chunker);
    (dir, state)
}

pub(super) fn expect_err<T>(result: Result<T, ApiError>) -> ApiError {
    match result {
        Ok(_) => panic!("expected an error"),
        Err(error) => error,
    }
}

pub(super) fn create_collection(state: &AppState, name: &str) -> i64 {
    crate::services::collections::create(
        state,
        crate::services::types::CollectionCreate {
            name: name.to_string(),
            color: None,
        },
    )
    .expect("collection")
    .id
}

pub(super) async fn create_word(
    state: &AppState,
    word: &str,
    collection_id: Option<i64>,
) -> crate::storage::types::Content {
    crate::services::contents::create(
        state,
        crate::services::types::CreateContent {
            kind: "word".to_string(),
            text: word.to_string(),
            translation: None,
            collection_ids: collection_id.map(|id| vec![id]),
            chunks: None,
            chunk_translations: None,
            phonetic: None,
            upos: None,
            senses: None,
            language: None,
            inflections: None,
            collocations: None,
            examples: None,
        },
    )
    .await
    .expect("word")
}

pub(super) async fn create_sentence(
    state: &AppState,
    text: &str,
    collection_id: Option<i64>,
) -> crate::storage::types::Content {
    crate::services::contents::create(
        state,
        crate::services::types::CreateContent {
            kind: "sentence".to_string(),
            text: text.to_string(),
            translation: None,
            collection_ids: collection_id.map(|id| vec![id]),
            chunks: None,
            chunk_translations: None,
            phonetic: None,
            upos: None,
            senses: None,
            language: None,
            inflections: None,
            collocations: None,
            examples: None,
        },
    )
    .await
    .expect("sentence")
}
