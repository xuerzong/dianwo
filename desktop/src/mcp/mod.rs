pub mod tools;

use serde_json::{Value, json};

use crate::state::AppState;

pub const MCP_PROTOCOL_VERSION: &str = "2025-06-18";
pub const MCP_SERVER_NAME: &str = "dianwo";
pub const MCP_SERVER_VERSION: &str = "1.0.0";

const SERVER_INSTRUCTIONS: &str = "本服务用于在本地英语学习应用中创建和查询单词、短语和句子内容。建议先调用 list_collections 获取集合，再使用 create_collection / create_word / create_phrase / create_sentence 创建内容；可调用 list_public_collections 与 list_public_contents 浏览本地集合及其内容。桌面端本地模式的所有数据都保存在本机数据库中。";

#[derive(Debug, Clone)]
pub(crate) struct ToolError {
    pub code: String,
    pub message: String,
}

impl ToolError {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }

    pub fn invalid(message: impl Into<String>) -> Self {
        Self::new("INVALID_ARGUMENTS", message)
    }
}

fn jsonrpc_result(id: Value, result: Value) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": result,
    })
}

fn jsonrpc_error(id: Value, code: i64, message: impl Into<String>) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": {
            "code": code,
            "message": message.into(),
        },
    })
}

fn tool_success(result: Value) -> Value {
    let text = serde_json::to_string_pretty(&result)
        .unwrap_or_else(|error| format!("序列化结果失败：{error}"));
    json!({
        "content": [{ "type": "text", "text": text }],
    })
}

fn tool_error(error: ToolError) -> Value {
    let payload = json!({
        "ok": false,
        "error": {
            "code": error.code,
            "message": error.message,
        },
    });
    let text = serde_json::to_string_pretty(&payload)
        .unwrap_or_else(|error| format!("序列化错误失败：{error}"));
    json!({
        "content": [{ "type": "text", "text": text }],
        "isError": true,
    })
}

pub(crate) async fn handle_message(state: &AppState, message: Value) -> Option<Value> {
    let Value::Object(map) = message else {
        return Some(jsonrpc_error(
            Value::Null,
            -32600,
            "Invalid Request: 请求必须是 JSON-RPC 对象。",
        ));
    };

    let id = map.get("id").cloned();
    let Some(method) = map.get("method").and_then(Value::as_str) else {
        return Some(jsonrpc_error(
            id.unwrap_or(Value::Null),
            -32600,
            "Invalid Request: 缺少 method 字段。",
        ));
    };

    // Notifications never receive a response.
    let Some(id) = id else {
        return None;
    };

    let params = map.get("params").cloned().unwrap_or(Value::Null);
    let response = match method {
        "initialize" => {
            let protocol_version = params
                .get("protocolVersion")
                .and_then(Value::as_str)
                .filter(|value| !value.is_empty())
                .unwrap_or(MCP_PROTOCOL_VERSION);
            jsonrpc_result(
                id,
                json!({
                    "protocolVersion": protocol_version,
                    "capabilities": {
                        "tools": {}
                    },
                    "serverInfo": {
                        "name": MCP_SERVER_NAME,
                        "version": MCP_SERVER_VERSION,
                    },
                    "instructions": SERVER_INSTRUCTIONS,
                }),
            )
        }
        "ping" => jsonrpc_result(id, json!({})),
        "tools/list" => jsonrpc_result(id, json!({ "tools": tools::definitions() })),
        "tools/call" => {
            let Some(params_object) = params.as_object() else {
                return Some(jsonrpc_error(
                    id,
                    -32602,
                    "Invalid params: tools/call 的 params 必须是对象。",
                ));
            };
            let Some(name) = params_object.get("name").and_then(Value::as_str) else {
                return Some(jsonrpc_error(id, -32602, "Invalid params: 缺少工具名称。"));
            };
            let arguments = params_object
                .get("arguments")
                .cloned()
                .unwrap_or(Value::Null);
            let result = match tools::call(state, name, arguments).await {
                Ok(result) => tool_success(result),
                Err(error) => tool_error(error),
            };
            jsonrpc_result(id, result)
        }
        other => jsonrpc_error(id, -32601, format!("Method not found: {other}")),
    };
    Some(response)
}

/// Process a single JSON-RPC message or a batch. Returns `None` when only
/// notifications were received and the stdio transport should not write a reply.
pub async fn handle_payload(state: &AppState, payload: Value) -> Option<Value> {
    match payload {
        Value::Array(items) => {
            if items.is_empty() {
                return Some(jsonrpc_error(
                    Value::Null,
                    -32600,
                    "Invalid Request: 空的批量请求。",
                ));
            }
            let mut responses = Vec::new();
            for item in items {
                if let Some(response) = handle_message(state, item).await {
                    responses.push(response);
                }
            }
            if responses.is_empty() {
                None
            } else {
                Some(Value::Array(responses))
            }
        }
        other => handle_message(state, other).await,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use serde_json::{Value, json};
    use tempfile::TempDir;

    use super::*;
    use crate::chunker::ChunkerService;
    use crate::config::AppConfig;
    use crate::models::DownloadManager;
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

    async fn call_tool(state: &AppState, name: &str, arguments: Value) -> Value {
        let response = handle_payload(
            state,
            json!({
                "jsonrpc": "2.0",
                "id": 1,
                "method": "tools/call",
                "params": {
                    "name": name,
                    "arguments": arguments,
                },
            }),
        )
        .await
        .expect("response");
        response["result"].clone()
    }

    fn tool_text(result: &Value) -> Value {
        let text = result["content"][0]["text"].as_str().expect("text");
        serde_json::from_str(text).expect("json")
    }

    fn assert_tool_error(result: &Value, code: &str) {
        assert_eq!(result["isError"], true, "expected error result: {result}");
        let payload = tool_text(result);
        assert_eq!(payload["ok"], false);
        assert_eq!(payload["error"]["code"], code, "{result}");
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn initialize_lists_web_aligned_tools_and_handles_notifications() {
        let (_dir, state) = setup_state();
        let response = handle_payload(
            &state,
            json!({
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2025-03-26",
                    "capabilities": {},
                    "clientInfo": { "name": "test", "version": "1" }
                }
            }),
        )
        .await
        .expect("initialize response");
        assert_eq!(response["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(response["result"]["serverInfo"]["name"], "dianwo");
        assert!(response["result"]["instructions"].as_str().is_some());

        assert!(
            handle_payload(
                &state,
                json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })
            )
            .await
            .is_none()
        );

        let listed = handle_payload(
            &state,
            json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list" }),
        )
        .await
        .expect("tools/list response");
        let names: Vec<&str> = listed["result"]["tools"]
            .as_array()
            .expect("tools")
            .iter()
            .filter_map(|tool| tool["name"].as_str())
            .collect();
        for expected in [
            "list_collections",
            "list_public_collections",
            "list_public_contents",
            "list_contents",
            "create_collection",
            "create_word",
            "create_phrase",
            "create_sentence",
        ] {
            assert!(
                names.contains(&expected),
                "missing tool {expected}: {names:?}"
            );
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn imports_collections_words_and_queries_local_data() {
        let (dir, state) = setup_state();
        let collection =
            tool_text(&call_tool(&state, "create_collection", json!({ "name": "Deck" })).await);
        let collection_id = collection["collection"]["id"]
            .as_str()
            .expect("id")
            .to_string();
        assert_eq!(collection["collection"]["role"], "owner");

        let word_result = call_tool(
            &state,
            "create_word",
            json!({
                "text": " patient ",
                "phonetic": " /ˈpeɪ.ʃənt/ ",
                "senses": [
                    {
                        "upos": "noun",
                        "translation": "病人",
                        "phrases": [
                            {
                                "phrase": "cancer patient",
                                "translation": "癌症患者",
                                "examples": [
                                    { "sentence": "The doctor spoke with each cancer patient.", "translation": "医生与每位癌症患者交谈。" }
                                ]
                            }
                        ]
                    },
                    { "upos": "adjective", "translation": "有耐心的" }
                ],
                "inflections": [{ "label": "复数", "form": "patients" }],
                "collection_names": ["deck"]
            }),
        )
        .await;
        assert_eq!(word_result["isError"], Value::Null, "{word_result}");
        let word = tool_text(&word_result);
        assert_eq!(word["ok"], true);
        assert_eq!(word["content"]["kind"], "word");
        assert_eq!(word["content"]["text"], "patient");
        assert_eq!(word["content"]["translation"], "病人；有耐心的");
        assert_eq!(
            word["content"]["meta"]["senses"][0]["phrases"][0]["phrase"],
            "cancer patient"
        );
        assert_eq!(word["content"]["collections"][0]["id"], collection_id);

        let listed = tool_text(&call_tool(&state, "list_collections", json!({})).await);
        assert_eq!(listed["collections"][0]["id"], collection_id);
        assert_eq!(listed["collections"][0]["word_count"], 1);

        let public_collections = tool_text(
            &call_tool(
                &state,
                "list_public_collections",
                json!({ "query": "de", "limit": 20 }),
            )
            .await,
        );
        assert_eq!(public_collections["count"], 1);
        assert_eq!(public_collections["total"], 1);

        let contents = tool_text(
            &call_tool(
                &state,
                "list_contents",
                json!({ "collection_id": collection_id, "query": "patient", "kind": "word" }),
            )
            .await,
        );
        assert_eq!(contents["count"], 1);
        assert_eq!(contents["contents"][0]["id"], word["content"]["id"]);

        let public_contents = tool_text(
            &call_tool(
                &state,
                "list_public_contents",
                json!({ "collection_id": collection_id, "kind": "word" }),
            )
            .await,
        );
        assert_eq!(public_contents["count"], 1);
        assert_eq!(public_contents["total"], 1);

        let duplicate = call_tool(
            &state,
            "create_word",
            json!({
                "text": "patient",
                "senses": [{ "upos": "noun", "translation": "病人" }],
                "collection_ids": [collection_id]
            }),
        )
        .await;
        assert_tool_error(&duplicate, "CONFLICT");

        // The imported data must live in the local SQLite database on disk.
        let reopened = Storage::new(dir.path().join("data").join("dianwo.db"));
        reopened.initialize().expect("reopen");
        assert_eq!(reopened.list_collections().expect("collections").len(), 1);
        assert_eq!(
            reopened
                .list_contents(Some("patient"), None, None, 10)
                .expect("contents")
                .len(),
            1
        );
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn creates_phrases_and_sentences_with_manual_chunks() {
        let (_dir, state) = setup_state();
        tool_text(&call_tool(&state, "create_collection", json!({ "name": "Sentences" })).await);

        let phrase_result = call_tool(
            &state,
            "create_phrase",
            json!({
                "text": "look up",
                "translation": "查阅",
                "examples": [
                    { "sentence": "Look up the word.", "translation": "查阅这个词。" }
                ],
                "collection_names": ["Sentences"]
            }),
        )
        .await;
        assert_eq!(phrase_result["isError"], Value::Null, "{phrase_result}");
        let phrase = tool_text(&phrase_result);
        assert_eq!(phrase["content"]["kind"], "phrase");
        assert_eq!(
            phrase["content"]["meta"]["examples"][0]["sentence"],
            "Look up the word."
        );

        let sentence_result = call_tool(
            &state,
            "create_sentence",
            json!({
                "text": "I have a dream.",
                "translation": "我有一个梦想。",
                "chunks": [
                    {
                        "text": "I have",
                        "translation": "我有",
                        "role": "main",
                        "role_label": "主干",
                        "start_char": 0,
                        "end_char": 6
                    },
                    { "text": "a dream.", "translation": "一个梦想。" }
                ],
                "collection_names": ["Sentences"]
            }),
        )
        .await;
        assert_eq!(sentence_result["isError"], Value::Null, "{sentence_result}");
        let sentence = tool_text(&sentence_result);
        assert_eq!(sentence["content"]["kind"], "sentence");
        assert_eq!(sentence["content"]["meta"]["chunks"][0]["text"], "I have");
        assert_eq!(sentence["content"]["meta"]["chunks"][0]["role"], "main");
        assert_eq!(
            sentence["content"]["meta"]["chunks"][1]["translation"],
            "一个梦想。"
        );
        assert!(
            !sentence["content"]["meta"]["units"]
                .as_array()
                .expect("units")
                .is_empty()
        );

        let string_chunks = tool_text(
            &call_tool(
                &state,
                "list_contents",
                json!({ "kind": "sentence", "query": "dream" }),
            )
            .await,
        );
        assert_eq!(string_chunks["count"], 1);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn returns_web_aligned_errors_for_invalid_args_and_missing_collections() {
        let (_dir, state) = setup_state();
        let unknown = call_tool(&state, "missing_tool", json!({})).await;
        assert_tool_error(&unknown, "TOOL_NOT_FOUND");

        let invalid = call_tool(&state, "create_collection", json!({ "name": "" })).await;
        assert_tool_error(&invalid, "INVALID_ARGUMENTS");

        let too_many = call_tool(&state, "list_public_collections", json!({ "limit": 101 })).await;
        assert_tool_error(&too_many, "INVALID_ARGUMENTS");

        let missing = call_tool(
            &state,
            "create_phrase",
            json!({ "text": "look up", "collection_names": ["不存在"] }),
        )
        .await;
        assert_tool_error(&missing, "COLLECTION_NOT_FOUND");

        let missing_public = call_tool(
            &state,
            "list_public_contents",
            json!({ "collection_id": "999" }),
        )
        .await;
        assert_tool_error(&missing_public, "COLLECTION_NOT_FOUND");
    }
}
