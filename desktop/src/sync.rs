use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::ApiError;
use crate::state::AppState;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncCollection {
    pub uid: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub fork_mode: String,
    #[serde(default)]
    pub source_collection_id: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncContent {
    pub uid: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub translation: Option<String>,
    #[serde(default)]
    pub meta: Value,
    #[serde(default)]
    pub collection_uids: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncProgressCard {
    #[serde(default)]
    pub card_json: Value,
    #[serde(default)]
    pub due: String,
    #[serde(default)]
    pub state: i64,
    #[serde(default)]
    pub reps: i64,
    #[serde(default)]
    pub lapses: i64,
    #[serde(default)]
    pub last_review: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncProgress {
    pub content_uid: String,
    #[serde(default)]
    pub practice_count: i64,
    #[serde(default)]
    pub last_practiced_at: Option<String>,
    #[serde(default)]
    pub best_accuracy: Option<f64>,
    #[serde(default)]
    pub card: Option<SyncProgressCard>,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncReview {
    pub uid: String,
    pub content_uid: String,
    #[serde(default)]
    pub rating: i64,
    #[serde(default)]
    pub review_json: Value,
    #[serde(default)]
    pub reviewed_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SyncChanges {
    #[serde(default)]
    pub collections: Vec<SyncCollection>,
    #[serde(default)]
    pub contents: Vec<SyncContent>,
    #[serde(default)]
    pub progress: Vec<SyncProgress>,
    #[serde(default)]
    pub reviews: Vec<SyncReview>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncReferenceRequest {
    pub collection_id: String,
    #[serde(default)]
    pub revision: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncReference {
    pub collection_id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub revision: i64,
    #[serde(default)]
    pub contents: Vec<SyncContent>,
    #[serde(default)]
    pub active_uids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncResponse {
    #[serde(default)]
    pub cursor: i64,
    #[serde(default)]
    pub changes: SyncChanges,
    #[serde(default)]
    pub references: Vec<SyncReference>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SyncReferenceOverride {
    pub source_content_uid: String,
    pub content: Option<SyncContent>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SyncReferenceFork {
    pub collection_uid: String,
    pub overrides: Vec<SyncReferenceOverride>,
}

#[derive(Debug, Serialize)]
struct SyncRequest<'a> {
    cursor: i64,
    changes: &'a SyncChanges,
    references: &'a [SyncReferenceRequest],
    reference_forks: &'a [SyncReferenceFork],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncReport {
    pub cursor: i64,
    pub pushed_collections: usize,
    pub pushed_contents: usize,
    pub pulled_collections: usize,
    pub pulled_contents: usize,
    #[serde(default)]
    pub logs: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncProgressEvent {
    pub stage: String,
    pub processed: usize,
    pub total: usize,
    pub percent: u8,
}

impl SyncProgressEvent {
    fn new(stage: &str, processed: usize, total: usize) -> Self {
        let total = total.max(1);
        let processed = processed.min(total);
        let percent = ((processed * 100) / total).min(100) as u8;
        Self {
            stage: stage.to_string(),
            processed,
            total,
            percent,
        }
    }
}

pub struct SyncExport {
    pub cursor: i64,
    pub max_outbox_id: i64,
    pub changes: SyncChanges,
}

const SYNC_COLLECTION_BATCH: usize = 100;
const SYNC_CONTENT_BATCH: usize = 200;

macro_rules! sync_log {
    ($logs:expr, $($arg:tt)*) => {{
        let line = format!($($arg)*);
        eprintln!("{line}");
        $logs.push(line);
    }};
}

#[cfg(test)]
pub async fn sync_with_cloud(
    state: &AppState,
    base_url: &str,
    token: &str,
) -> Result<SyncReport, ApiError> {
    sync_with_cloud_with_progress(state, base_url, token, |_| {}).await
}

pub async fn sync_with_cloud_with_progress<F>(
    state: &AppState,
    base_url: &str,
    token: &str,
    mut on_progress: F,
) -> Result<SyncReport, ApiError>
where
    F: FnMut(SyncProgressEvent),
{
    let base_url = base_url.trim().trim_end_matches('/');
    let url = reqwest::Url::parse(&format!("{base_url}/api/v1/sync"))
        .map_err(|error| ApiError::new(400, format!("云端服务地址无效：{error}"), None))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(ApiError::new(
            400,
            "云端服务地址必须以 http:// 或 https:// 开头。",
            None,
        ));
    }

    let client = crate::http::client_builder()
        .timeout(Duration::from_secs(30))
        .connect_timeout(Duration::from_secs(10))
        .build()
        .map_err(|error| ApiError::new(500, format!("无法初始化云端同步请求：{error}"), None))?;
    let mut report = SyncReport {
        cursor: 0,
        pushed_collections: 0,
        pushed_contents: 0,
        pulled_collections: 0,
        pulled_contents: 0,
        logs: Vec::new(),
    };
    let mut logs: Vec<String> = Vec::new();
    let initial_pending = state.storage.count_sync_outbox()?;
    let total_pending = initial_pending.max(1);
    let mut completed_pending = 0usize;
    on_progress(SyncProgressEvent::new("preparing", 0, total_pending));
    let references = state.storage.list_sync_references()?;
    let reference_forks = state.storage.list_reference_forks()?;
    let mut pushed_progress = 0usize;
    let mut pushed_reviews = 0usize;
    sync_log!(
        &mut logs,
        "[sync] start base_url={} references={} reference_forks={}",
        base_url,
        references.len(),
        reference_forks.len()
    );
    let mut sent_references = false;
    let mut first = true;
    loop {
        let export =
            state
                .storage
                .export_sync_batch(SYNC_COLLECTION_BATCH, SYNC_CONTENT_BATCH)?;
        let has_pending = export.max_outbox_id > 0;
        if !has_pending && !first {
            break;
        }
        first = false;
        let request_references: &[SyncReferenceRequest] = if sent_references {
            &[]
        } else {
            &references
        };
        let request_forks: &[SyncReferenceFork] = if sent_references {
            &[]
        } else {
            &reference_forks
        };
        let request = SyncRequest {
            cursor: export.cursor,
            changes: &export.changes,
            references: request_references,
            reference_forks: request_forks,
        };
        sync_log!(
            &mut logs,
            "[sync] batch request cursor={} outbox_max={} collections={} contents={} progress={} reviews={} references={} reference_forks={}",
            export.cursor,
            export.max_outbox_id,
            export.changes.collections.len(),
            export.changes.contents.len(),
            export.changes.progress.len(),
            export.changes.reviews.len(),
            request_references.len(),
            request_forks.len()
        );
        on_progress(SyncProgressEvent::new(
            "syncing",
            completed_pending,
            total_pending,
        ));
        sent_references = true;

        let response = client
            .post(url.clone())
            .bearer_auth(token)
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .header(reqwest::header::ACCEPT, "application/json")
            .json(&request)
            .send()
            .await
            .map_err(|error| {
                sync_log!(
                    &mut logs,
                    "[sync] request failed url={} error={}",
                    url,
                    error
                );
                ApiError::new(
                    0,
                    format!("无法连接云端同步服务：{error}"),
                    Some("network_error"),
                )
            })?;
        let status = response.status();
        let body = response.text().await.map_err(|error| {
            sync_log!(
                &mut logs,
                "[sync] read response failed status={} error={}",
                status,
                error
            );
            ApiError::new(502, format!("读取同步响应失败：{error}"), None)
        })?;
        if !status.is_success() {
            let detail = body.trim();
            let message = if detail.is_empty() {
                format!("云端同步失败：HTTP {}", status.as_u16())
            } else {
                serde_json::from_str::<Value>(detail)
                    .ok()
                    .and_then(|value| {
                        value
                            .get("message")
                            .and_then(Value::as_str)
                            .map(str::to_string)
                    })
                    .unwrap_or_else(|| detail.chars().take(300).collect::<String>())
            };
            sync_log!(
                &mut logs,
                "[sync] response error status={} message={}",
                status.as_u16(),
                message
            );
            return Err(ApiError::new(status.as_u16(), message, None));
        }
        let value: Value = serde_json::from_str(&body).map_err(|error| {
            sync_log!(
                &mut logs,
                "[sync] parse response json failed error={}",
                error
            );
            ApiError::new(502, format!("云端同步响应格式错误：{error}"), None)
        })?;
        let data = if let Some(code) = value.get("code").and_then(Value::as_i64) {
            if code != 0 {
                let message = value
                    .get("message")
                    .and_then(Value::as_str)
                    .unwrap_or("云端同步失败。");
                sync_log!(
                    &mut logs,
                    "[sync] response business error code={} message={}",
                    code,
                    message
                );
                return Err(ApiError::new(400, message.to_string(), None));
            }
            value.get("data").cloned().unwrap_or(Value::Null)
        } else {
            value
        };
        let payload: SyncResponse = serde_json::from_value(data).map_err(|error| {
            sync_log!(
                &mut logs,
                "[sync] decode response payload failed error={}",
                error
            );
            ApiError::new(502, format!("云端同步响应格式错误：{error}"), None)
        })?;
        let applied = state
            .storage
            .apply_sync_response(payload, export.max_outbox_id)
            .map_err(|error| {
                sync_log!(
                    &mut logs,
                    "[sync] apply response failed error={}",
                    error
                );
                error
            })?;
        let pushed_collections = export.changes.collections.len();
        let pushed_contents = export.changes.contents.len();
        let pushed_progress_count = export.changes.progress.len();
        let pushed_review_count = export.changes.reviews.len();
        report.cursor = applied.cursor;
        report.pushed_collections += pushed_collections;
        report.pushed_contents +=
            pushed_contents + pushed_progress_count + pushed_review_count;
        report.pulled_collections += applied.pulled_collections;
        report.pulled_contents += applied.pulled_contents;
        pushed_progress += pushed_progress_count;
        pushed_reviews += pushed_review_count;
        if has_pending {
            let remaining = state.storage.count_sync_outbox().unwrap_or(0);
            let next_completed = initial_pending.saturating_sub(remaining).min(initial_pending);
            completed_pending = completed_pending.max(next_completed);
        } else {
            completed_pending = total_pending;
        }
        on_progress(SyncProgressEvent::new(
            "syncing",
            completed_pending,
            total_pending,
        ));
        sync_log!(
            &mut logs,
            "[sync] batch applied status={} cursor={} pushed_collections={} pushed_contents={} pushed_progress={} pushed_reviews={} pulled_collections={} pulled_contents={}",
            status.as_u16(),
            applied.cursor,
            pushed_collections,
            pushed_contents,
            pushed_progress_count,
            pushed_review_count,
            applied.pulled_collections,
            applied.pulled_contents
        );
        if state.storage.count_sync_outbox()? == 0 {
            break;
        }
    }
    sync_log!(
        &mut logs,
        "[sync] complete cursor={} pushed_collections={} pushed_contents={} pushed_progress={} pushed_reviews={} pulled_collections={} pulled_contents={}",
        report.cursor,
        report.pushed_collections,
        report.pushed_contents,
        pushed_progress,
        pushed_reviews,
        report.pulled_collections,
        report.pulled_contents
    );
    report.logs = logs;
    on_progress(SyncProgressEvent::new(
        "done",
        total_pending,
        total_pending,
    ));
    Ok(report)
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use axum::Json;
    use axum::Router;
    use axum::extract::State;
    use axum::routing::post;
    use serde_json::{Value, json};
    use tempfile::TempDir;

    use super::*;
    use crate::chunker::ChunkerService;
    use crate::config::AppConfig;
    use crate::models::DownloadManager;
    use crate::services;
    use crate::services::types::{CollectionCreate, CreateContent};
    use crate::storage::Storage;
    use crate::tts::TtsService;

    fn setup_state() -> (TempDir, AppState) {
        let dir = tempfile::tempdir().expect("temp dir");
        let config = Arc::new(AppConfig::for_test(
            dir.path().join("data"),
            dir.path().join("models"),
            String::new(),
        ));
        let storage = Arc::new(Storage::new(config.database_path.clone()));
        storage.initialize().expect("initialize");
        let chunker = ChunkerService::for_tests(config.clone());
        let tts = TtsService::new(config.clone());
        let downloads = DownloadManager::new(config.clone(), chunker.clone(), tts.clone());
        let state = AppState {
            config,
            storage,
            downloads,
            chunker,
            tts,
        };
        (dir, state)
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "requires remote sync env vars"]
    async fn syncs_with_remote_environment_end_to_end() {
        let base = std::env::var("DIANWO_SYNC_TEST_BASE_URL").expect("base url");
        let email = std::env::var("DIANWO_SYNC_TEST_EMAIL").expect("email");
        let password = std::env::var("DIANWO_SYNC_TEST_PASSWORD").expect("password");
        let origin =
            std::env::var("DIANWO_SYNC_TEST_ORIGIN").unwrap_or_else(|_| base.clone());
        let http = reqwest::Client::new();
        let login = http
            .post(format!("{}/api/auth/sign-in/email", base.trim_end_matches('/')))
            .header(reqwest::header::ORIGIN, &origin)
            .json(&json!({ "email": email, "password": password }))
            .send()
            .await
            .expect("login request");
        assert!(login.status().is_success(), "login failed: {}", login.status());
        let login_json: Value = login.json().await.expect("login json");
        let token = login_json["token"].as_str().expect("token").to_string();
        let suffix = &uuid::Uuid::new_v4().simple().to_string()[..8];
        let collection_name = format!("Sync E2E {suffix}");
        let word_text = format!("betaword{suffix}");
        let phrase_text = format!("beta phrase {suffix}");

        let (_dir1, state1) = setup_state();
        let collection = services::collections::create(
            &state1,
            CollectionCreate {
                name: collection_name.clone(),
                color: Some("#22c55e".to_string()),
            },
        )
        .expect("collection");
        let word = services::contents::create(
            &state1,
            CreateContent {
                kind: "word".to_string(),
                text: word_text.clone(),
                translation: Some("测试单词".to_string()),
                collection_ids: Some(vec![collection.id]),
                chunks: None,
                chunk_translations: None,
                phonetic: Some("/test/".to_string()),
                upos: None,
                senses: None,
                language: Some("en".to_string()),
                inflections: None,
                collocations: None,
                examples: None,
            },
        )
        .await
        .expect("word");

        let pushed = sync_with_cloud(&state1, &base, &token)
            .await
            .expect("push sync");
        assert_eq!(pushed.pushed_collections, 1);
        assert_eq!(pushed.pushed_contents, 1);
        assert!(pushed.cursor > 0);

        let (_dir2, state2) = setup_state();
        let pulled = sync_with_cloud(&state2, &base, &token)
            .await
            .expect("pull sync");
        assert!(pulled.pulled_collections >= 1);
        assert!(pulled.pulled_contents >= 1);
        assert!(
            state2
                .storage
                .get_collection_by_uid(&collection.uid)
                .expect("lookup")
                .is_some()
        );

        state1
            .storage
            .record_practice(word.id, Some(0.9), None)
            .expect("practice")
            .expect("practised word");
        state1
            .storage
            .put_content_card(word.id)
            .expect("card")
            .expect("card content");
        state1
            .storage
            .create_content_review(word.id, 3)
            .expect("review")
            .expect("reviewed content");
        let pushed_progress = sync_with_cloud(&state1, &base, &token)
            .await
            .expect("push progress");
        assert!(pushed_progress.pushed_contents >= 2);
        let pulled_progress = sync_with_cloud(&state2, &base, &token)
            .await
            .expect("pull progress");
        assert!(pulled_progress.pulled_contents >= 2);
        let local_word = state2
            .storage
            .list_contents(Some(&word_text), None, None, 10)
            .expect("list local word")
            .into_iter()
            .find(|content| content.text == word_text)
            .expect("local word");
        assert_eq!(local_word.practice_count, 1);
        assert_eq!(local_word.best_accuracy, Some(0.9));
        assert!(local_word.card.is_some());
        let full_word = state2
            .storage
            .get_content(local_word.id)
            .expect("get local word")
            .expect("local word detail");
        assert_eq!(full_word.reviews.as_ref().map(Vec::len), Some(1));

        let collections_json: Value = http
            .get(format!("{}/api/v1/collections", base.trim_end_matches('/')))
            .bearer_auth(&token)
            .send()
            .await
            .expect("list collections")
            .json()
            .await
            .expect("collections json");
        let cloud_collection_id = collections_json["data"]
            .as_array()
            .expect("collections array")
            .iter()
            .find(|item| item["name"] == collection_name)
            .and_then(|item| item["id"].as_str())
            .expect("cloud collection id")
            .to_string();
        let cloud_content = http
            .post(format!("{}/api/v1/contents", base.trim_end_matches('/')))
            .bearer_auth(&token)
            .json(&json!({
                "kind": "phrase",
                "text": phrase_text,
                "translation": "云端短语",
                "examples": [{ "sentence": "Look it up.", "translation": "查一下。" }],
                "collection_ids": [cloud_collection_id]
            }))
            .send()
            .await
            .expect("create cloud content");
        let cloud_content_status = cloud_content.status();
        let cloud_content_json: Value = cloud_content.json().await.expect("cloud content json");
        assert!(
            cloud_content_status.is_success(),
            "cloud create failed: {cloud_content_status} {cloud_content_json}"
        );
        let cloud_content_id = cloud_content_json["data"]["id"]
            .as_str()
            .expect("cloud content id")
            .to_string();

        let pulled_after_web = sync_with_cloud(&state2, &base, &token)
            .await
            .expect("pull web change");
        assert!(pulled_after_web.pulled_contents >= 1);
        let found = state2
            .storage
            .list_contents(Some(suffix), None, None, 50)
            .expect("list")
            .into_iter()
            .any(|content| content.text == phrase_text);
        assert!(found, "web-created phrase was not pulled locally");

        let web_practice = http
            .post(format!(
                "{}/api/v1/contents/{cloud_content_id}/practice",
                base.trim_end_matches('/')
            ))
            .bearer_auth(&token)
            .json(&json!({ "accuracy": 0.75 }))
            .send()
            .await
            .expect("web practice");
        assert!(
            web_practice.status().is_success(),
            "web practice failed: {}",
            web_practice.status()
        );
        let web_review = http
            .post(format!(
                "{}/api/v1/contents/{cloud_content_id}/reviews",
                base.trim_end_matches('/')
            ))
            .bearer_auth(&token)
            .json(&json!({ "rating": 4 }))
            .send()
            .await
            .expect("web review");
        assert!(
            web_review.status().is_success(),
            "web review failed: {}",
            web_review.status()
        );
        let pulled_web_progress = sync_with_cloud(&state2, &base, &token)
            .await
            .expect("pull web progress");
        assert!(pulled_web_progress.pulled_contents >= 2);
        let local_phrase = state2
            .storage
            .list_contents(Some(&phrase_text), None, None, 10)
            .expect("list local phrase")
            .into_iter()
            .find(|content| content.text == phrase_text)
            .expect("local phrase");
        assert_eq!(local_phrase.practice_count, 1);
        assert_eq!(local_phrase.best_accuracy, Some(0.75));
        assert!(local_phrase.card.is_some());
        let full_phrase = state2
            .storage
            .get_content(local_phrase.id)
            .expect("get local phrase")
            .expect("local phrase detail");
        assert_eq!(full_phrase.reviews.as_ref().map(Vec::len), Some(1));

        let web_collection_name = format!("Web Deck {suffix}");
        let web_collection_response = http
            .post(format!("{}/api/v1/collections", base.trim_end_matches('/')))
            .bearer_auth(&token)
            .json(&json!({
                "name": web_collection_name,
                "color": "#f97316"
            }))
            .send()
            .await
            .expect("create web collection");
        let web_collection_status = web_collection_response.status();
        let web_collection_json: Value = web_collection_response
            .json()
            .await
            .expect("web collection json");
        assert!(
            web_collection_status.is_success(),
            "web collection create failed: {web_collection_status} {web_collection_json}"
        );
        let web_collection_id = web_collection_json["data"]["id"]
            .as_str()
            .expect("web collection id")
            .to_string();
        let web_word_text = format!("webword{suffix}");
        let web_word_response = http
            .post(format!("{}/api/v1/contents", base.trim_end_matches('/')))
            .bearer_auth(&token)
            .json(&json!({
                "kind": "word",
                "text": web_word_text,
                "translation": "网页单词",
                "collection_ids": [web_collection_id]
            }))
            .send()
            .await
            .expect("create web collection content");
        let web_word_status = web_word_response.status();
        let web_word_json: Value = web_word_response
            .json()
            .await
            .expect("web collection content json");
        assert!(
            web_word_status.is_success(),
            "web collection content create failed: {web_word_status} {web_word_json}"
        );

        let pulled_web_collection = sync_with_cloud(&state2, &base, &token)
            .await
            .expect("pull web collection");
        assert!(pulled_web_collection.pulled_collections >= 1);
        assert!(pulled_web_collection.pulled_contents >= 1);
        let local_web_collection = state2
            .storage
            .list_collections()
            .expect("list local collections")
            .into_iter()
            .find(|item| item.name == web_collection_name)
            .expect("web-created collection was not pulled locally");
        let local_web_content = state2
            .storage
            .list_contents(Some(&web_word_text), None, None, 10)
            .expect("list web word")
            .into_iter()
            .find(|item| item.text == web_word_text)
            .expect("web-created collection content was not pulled locally");
        assert_eq!(
            local_web_content
                .collections
                .iter()
                .map(|item| item.id)
                .collect::<Vec<_>>(),
            vec![local_web_collection.id]
        );

        // Clean up remote test data.
        let _ = http
            .delete(format!(
                "{}/api/v1/contents/{cloud_content_id}",
                base.trim_end_matches('/')
            ))
            .bearer_auth(&token)
            .send()
            .await;
        let _ = http
            .delete(format!(
                "{}/api/v1/collections/{cloud_collection_id}",
                base.trim_end_matches('/')
            ))
            .bearer_auth(&token)
            .send()
            .await;
        let _ = http
            .delete(format!(
                "{}/api/v1/contents/{}",
                base.trim_end_matches('/'),
                web_word_json["data"]["id"].as_str().unwrap_or_default()
            ))
            .bearer_auth(&token)
            .send()
            .await;
        let _ = http
            .delete(format!(
                "{}/api/v1/collections/{web_collection_id}",
                base.trim_end_matches('/')
            ))
            .bearer_auth(&token)
            .send()
            .await;
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "requires remote sync env vars"]
    async fn syncs_reference_collection_from_remote_environment() {
        let base = std::env::var("DIANWO_SYNC_TEST_BASE_URL").expect("base url");
        let email = std::env::var("DIANWO_SYNC_TEST_EMAIL").expect("email");
        let password = std::env::var("DIANWO_SYNC_TEST_PASSWORD").expect("password");
        let source_collection_id =
            std::env::var("DIANWO_SYNC_TEST_REFERENCE_ID").expect("reference id");
        let origin =
            std::env::var("DIANWO_SYNC_TEST_ORIGIN").unwrap_or_else(|_| base.clone());
        let http = reqwest::Client::new();
        let login = http
            .post(format!("{}/api/auth/sign-in/email", base.trim_end_matches('/')))
            .header(reqwest::header::ORIGIN, &origin)
            .json(&json!({ "email": email, "password": password }))
            .send()
            .await
            .expect("login request");
        assert!(login.status().is_success(), "login failed: {}", login.status());
        let login_json: Value = login.json().await.expect("login json");
        let token = login_json["token"].as_str().expect("token").to_string();

        let (_dir1, state1) = setup_state();
        let imported = state1
            .storage
            .import_collection(&crate::storage::types::CollectionImport {
                collection_id: source_collection_id.clone(),
                revision: 0,
                name: "Reference Deck".to_string(),
                color: "#8b5cf6".to_string(),
                local_origin: false,
                contents: vec![],
            })
            .expect("import reference");
        state1
            .storage
            .enable_collection_sync(imported.id)
            .expect("enable reference sync");

        sync_with_cloud(&state1, &base, &token)
            .await
            .expect("push reference collection");
        let first_device_contents = state1
            .storage
            .list_contents(None, Some(imported.id), None, 50)
            .expect("first device contents");
        assert!(first_device_contents.iter().any(|item| item.text == "refword"));

        let (_dir2, state2) = setup_state();
        sync_with_cloud(&state2, &base, &token)
            .await
            .expect("pull reference collection");
        let pulled_collection = state2
            .storage
            .get_collection_by_uid(&imported.uid)
            .expect("lookup collection")
            .expect("reference collection pulled");
        assert_eq!(pulled_collection.fork_mode, "reference");
        assert_eq!(pulled_collection.source_collection_id, source_collection_id);
        let pulled_contents = state2
            .storage
            .list_contents(None, Some(pulled_collection.id), None, 50)
            .expect("second device contents");
        assert!(pulled_contents.iter().any(|item| item.text == "refword"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn sync_with_cloud_uploads_contents_after_reference_downgrade() {
        let (_dir, state) = setup_state();
        let imported = state
            .storage
            .import_collection(&crate::storage::types::CollectionImport {
                collection_id: "dcol_missing".to_string(),
                revision: 1,
                name: "Old Deck".to_string(),
                color: "#0ea5e9".to_string(),
                local_origin: false,
                contents: vec![crate::storage::types::CollectionImportContent {
                    uid: "ct_apple".to_string(),
                    kind: crate::storage::types::ContentKind::Word,
                    text: "apple".to_string(),
                    translation: Some("苹果".to_string()),
                    meta: crate::storage::types::ContentMeta::default(),
                }],
            })
            .expect("import reference");
        state
            .storage
            .enable_collection_sync(imported.id)
            .expect("enable")
            .expect("collection");

        async fn handler(
            State(requests): State<Arc<std::sync::Mutex<Vec<Value>>>>,
            Json(request): Json<Value>,
        ) -> Json<Value> {
            let mut requests = requests.lock().expect("requests lock");
            requests.push(request);
            let first = requests.len() == 1;
            let data = if first {
                json!({
                    "cursor": 10,
                    "changes": {
                        "collections": [{
                            "uid": requests[0]["changes"]["collections"][0]["uid"],
                            "name": "Old Deck",
                            "color": "#0ea5e9",
                            "fork_mode": "copy",
                            "source_collection_id": "",
                            "created_at": "2026-12-24T00:00:00.000Z",
                            "updated_at": "2099-01-01T00:00:00.000Z",
                            "deleted": false
                        }],
                        "contents": []
                    }
                })
            } else {
                json!({
                    "cursor": 11,
                    "changes": {
                        "collections": [],
                        "contents": []
                    }
                })
            };
            Json(json!({ "code": 0, "message": "ok", "data": data }))
        }

        let requests = Arc::new(std::sync::Mutex::new(Vec::new()));
        let app = Router::new()
            .route("/api/v1/sync", post(handler))
            .with_state(requests.clone());
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind");
        let address = listener.local_addr().expect("address");
        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        let report = sync_with_cloud(&state, &format!("http://{address}"), "test-token")
            .await
            .expect("sync");
        assert_eq!(report.pushed_collections, 1);
        assert_eq!(report.pushed_contents, 1);

        let requests = requests.lock().expect("requests lock");
        assert_eq!(requests.len(), 2);
        assert_eq!(
            requests[1]["changes"]["contents"][0]["text"],
            json!("apple")
        );
        assert_eq!(
            requests[1]["changes"]["contents"][0]["collection_uids"],
            json!([imported.uid])
        );
        drop(requests);

        let collection = state
            .storage
            .get_collection(imported.id)
            .expect("lookup")
            .expect("collection");
        assert_eq!(collection.fork_mode, "copy");
        assert_eq!(collection.source_collection_id, "");
        let pending = state.storage.export_sync().expect("pending");
        assert!(pending.changes.contents.is_empty());
        assert!(pending.changes.collections.is_empty());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn sync_with_cloud_pushes_outbox_and_applies_enveloped_response() {
        let (_dir, state) = setup_state();
        let collection = services::collections::create(
            &state,
            CollectionCreate {
                name: "Deck".to_string(),
                color: None,
            },
        )
        .expect("collection");

        async fn handler(State(received): State<Arc<std::sync::Mutex<Value>>>) -> Json<Value> {
            let _ = received;
            Json(json!({
                "code": 0,
                "message": "ok",
                "data": {
                    "cursor": 42,
                    "changes": {
                        "collections": [{
                            "uid": "remote-collection",
                            "name": "Cloud Deck",
                            "color": "#22c55e",
                            "created_at": "2026-12-24T00:00:00.000Z",
                            "updated_at": "2026-12-24T00:00:00.000Z",
                            "deleted": false
                        }],
                        "contents": []
                    }
                }
            }))
        }

        let received = Arc::new(std::sync::Mutex::new(json!({})));
        let app = Router::new()
            .route("/api/v1/sync", post(handler))
            .with_state(received);
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind");
        let address = listener.local_addr().expect("address");
        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        let events = Arc::new(std::sync::Mutex::new(Vec::new()));
        let capture = events.clone();
        let report = sync_with_cloud_with_progress(
            &state,
            &format!("http://{address}"),
            "test-token",
            |progress| {
                capture.lock().expect("progress lock").push(progress);
            },
        )
        .await
        .expect("sync");
        assert_eq!(report.cursor, 42);
        assert!(report.logs.iter().any(|line| line.contains("complete")));
        let events = events.lock().expect("events lock");
        assert!(events.iter().any(|event| event.stage == "preparing"));
        assert!(events.iter().any(|event| event.stage == "syncing"));
        assert_eq!(
            events.last().map(|event| (event.stage.as_str(), event.percent)),
            Some(("done", 100))
        );
        assert_eq!(report.pushed_collections, 1);
        assert_eq!(report.pushed_contents, 0);
        assert_eq!(report.pulled_collections, 1);
        assert_eq!(report.pulled_contents, 0);
        assert!(
            state
                .storage
                .get_collection_by_uid(&collection.uid)
                .expect("lookup")
                .is_some()
        );
        assert!(
            state
                .storage
                .get_collection_by_uid("remote-collection")
                .expect("lookup remote")
                .is_some()
        );
        let pending = state.storage.export_sync().expect("export");
        assert_eq!(pending.cursor, 42);
        assert!(pending.changes.collections.is_empty());
    }
}
