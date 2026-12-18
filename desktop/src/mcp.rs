use serde_json::{Map, Value, json};

use crate::deeplink;
use crate::importer::{
    find_collection_id, import_sentences, import_words, parse_sentence_value, parse_word_value,
};
use crate::services::{collections, sentences, words};
use crate::state::AppState;

pub struct McpServer {
    state: AppState,
}

impl McpServer {
    pub fn new(state: AppState) -> Self {
        Self { state }
    }

    pub async fn handle_line(&mut self, line: &str) -> Option<Value> {
        let value: Value = match serde_json::from_str(line) {
            Ok(value) => value,
            Err(error) => {
                return Some(error_response(
                    Value::Null,
                    -32700,
                    format!("JSON 解析失败：{error}"),
                ));
            }
        };
        self.handle_value(value).await
    }

    async fn handle_value(&mut self, value: Value) -> Option<Value> {
        match value {
            Value::Array(messages) => {
                let mut responses = Vec::new();
                for message in messages {
                    let response = self.handle_object(message).await;
                    if let Some(response) = response {
                        responses.push(response);
                    }
                }
                if responses.is_empty() {
                    None
                } else {
                    Some(Value::Array(responses))
                }
            }
            other => self.handle_object(other).await,
        }
    }

    async fn handle_object(&mut self, message: Value) -> Option<Value> {
        let Value::Object(map) = message else {
            return Some(error_response(
                Value::Null,
                -32600,
                "请求必须是 JSON 对象。".to_string(),
            ));
        };
        let id = map.get("id").cloned();
        let Some(method) = map.get("method").and_then(Value::as_str) else {
            return id.map(|id| {
                error_response(id, -32600, "缺少 JSON-RPC 的 method 字段。".to_string())
            });
        };
        // Notifications do not receive a response.
        let Some(id) = id else {
            return None;
        };
        let params = map.get("params").cloned().unwrap_or(Value::Null);
        let result = match method {
            "initialize" => {
                let protocol_version = params
                    .get("protocolVersion")
                    .and_then(Value::as_str)
                    .filter(|value| !value.is_empty())
                    .unwrap_or("2025-06-18");
                Some(json!({
                    "protocolVersion": protocol_version,
                    "capabilities": {
                        "tools": { "listChanged": false },
                        "resources": { "subscribe": false, "listChanged": false }
                    },
                    "serverInfo": {
                        "name": "dianwo",
                        "title": "Dianwo 英语",
                        "version": env!("CARGO_PKG_VERSION")
                    },
                    "instructions": "Dianwo 英语本地词库 MCP 服务。可以调用 import_words、import_phrases、import_sentences 导入单词、短语和句子到桌面应用数据库，也可以读取单词、句子和集合，或通过 open_dianwo 打开桌面应用并跳转到指定页面。"
                }))
            }
            "ping" => Some(json!({})),
            "tools/list" => Some(json!({ "tools": tool_definitions() })),
            "tools/call" => match self.call_tool(&params).await {
                Ok(result) => Some(result),
                Err(message_value) => {
                    // call_tool only returns Err for JSON-RPC protocol errors.
                    return Some(error_response(id, -32602, message_value));
                }
            },
            "resources/list" => Some(json!({ "resources": resource_definitions() })),
            "resources/templates/list" => Some(json!({ "resourceTemplates": [] })),
            "resources/read" => match self.read_resource(&params) {
                Ok(result) => Some(result),
                Err(message) => return Some(error_response(id, -32602, message)),
            },
            "prompts/list" => Some(json!({ "prompts": [] })),
            "logging/setLevel" => Some(json!({})),
            other => {
                return Some(error_response(id, -32601, format!("不支持的方法：{other}")));
            }
        };
        Some(result_response(id, result.unwrap_or(Value::Null)))
    }

    async fn call_tool(&self, params: &Value) -> Result<Value, String> {
        let params = params
            .as_object()
            .ok_or_else(|| "tools/call 的 params 必须是对象。".to_string())?;
        let name = params
            .get("name")
            .and_then(Value::as_str)
            .ok_or_else(|| "缺少工具名称。".to_string())?;
        let arguments = params
            .get("arguments")
            .cloned()
            .unwrap_or_else(|| json!({}));
        match name {
            "import_words" => Ok(tool_result(
                tool_import_words(&self.state, &arguments, "word").await,
            )),
            "import_phrases" => Ok(tool_result(
                tool_import_words(&self.state, &arguments, "phrase").await,
            )),
            "import_sentences" => Ok(tool_result(
                tool_import_sentences(&self.state, &arguments).await,
            )),
            "list_words" => Ok(tool_result(tool_list_words(&self.state, &arguments))),
            "get_word" => Ok(tool_result(tool_get_word(&self.state, &arguments))),
            "list_sentences" => Ok(tool_result(tool_list_sentences(&self.state, &arguments))),
            "get_sentence" => Ok(tool_result(tool_get_sentence(&self.state, &arguments))),
            "list_collections" => Ok(tool_result(tool_list_collections(&self.state))),
            "open_dianwo" => Ok(tool_result(tool_open_dianwo(&arguments))),
            other => Err(format!("未知工具：{other}")),
        }
    }

    fn read_resource(&self, params: &Value) -> Result<Value, String> {
        let params = params
            .as_object()
            .ok_or_else(|| "resources/read 的 params 必须是对象。".to_string())?;
        let uri = params
            .get("uri")
            .and_then(Value::as_str)
            .ok_or_else(|| "缺少资源 URI。".to_string())?;
        let value = match uri {
            "dianwo://words" => {
                let words = self
                    .state
                    .storage
                    .list_words(None, None, None, 1000)
                    .map_err(|error| error.to_string())?;
                serde_json::to_value(words).map_err(|error| error.to_string())?
            }
            "dianwo://sentences" => {
                let sentences = self
                    .state
                    .storage
                    .list_sentences()
                    .map_err(|error| error.to_string())?;
                serde_json::to_value(sentences).map_err(|error| error.to_string())?
            }
            "dianwo://collections" => {
                let collections = self
                    .state
                    .storage
                    .list_collections()
                    .map_err(|error| error.to_string())?;
                serde_json::to_value(collections).map_err(|error| error.to_string())?
            }
            other => return Err(format!("未知资源：{other}")),
        };
        let text = serde_json::to_string_pretty(&value).map_err(|error| error.to_string())?;
        Ok(json!({
            "contents": [{
                "uri": uri,
                "mimeType": "application/json",
                "text": text
            }]
        }))
    }
}

fn resource_definitions() -> Value {
    json!([
        {
            "uri": "dianwo://words",
            "name": "words",
            "title": "Dianwo 单词和短语",
            "description": "本地词库中的全部单词和短语（JSON）。",
            "mimeType": "application/json"
        },
        {
            "uri": "dianwo://sentences",
            "name": "sentences",
            "title": "Dianwo 句子",
            "description": "本地词库中的全部句子及其分块（JSON）。",
            "mimeType": "application/json"
        },
        {
            "uri": "dianwo://collections",
            "name": "collections",
            "title": "Dianwo 集合",
            "description": "本地词库中的全部集合（JSON）。",
            "mimeType": "application/json"
        }
    ])
}

fn word_item_schema() -> Value {
    json!({
        "oneOf": [
            { "type": "string" },
            {
                "type": "object",
                "properties": {
                    "word": { "type": "string", "description": "单词或短语文本" },
                    "phonetic": { "type": "string" },
                    "meaning": { "type": "string" },
                    "inflections": { "type": "array", "items": { "type": "object" } },
                    "collocations": { "type": "array", "items": { "type": "object" } },
                    "examples": { "type": "array", "items": { "type": "object" } },
                    "kind": { "type": "string", "enum": ["word", "phrase"] },
                    "collection": { "type": "string" }
                },
                "required": ["word"]
            }
        ]
    })
}

fn sentence_item_schema() -> Value {
    json!({
        "oneOf": [
            { "type": "string" },
            {
                "type": "object",
                "properties": {
                    "text": { "type": "string", "description": "英文句子" },
                    "translation": { "type": "string" },
                    "voice": { "type": "string" },
                    "speed": { "type": "number" },
                    "chunks": { "type": "array", "items": { "type": "string" } },
                    "chunk_translations": {
                        "type": "array",
                        "items": { "type": ["string", "null"] }
                    },
                    "collection": { "type": "string" }
                },
                "required": ["text"]
            }
        ]
    })
}

fn tool_definitions() -> Value {
    json!([
        {
            "name": "import_words",
            "description": "导入单词到 Dianwo 本地词库。支持字符串数组或包含 word、phonetic、meaning、inflections、collocations、examples 的对象数组；已存在的条目会按提供字段更新。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": word_item_schema()
                    },
                    "collection": { "type": "string", "description": "目标集合名称，不存在时自动创建" },
                    "kind": { "type": "string", "enum": ["word", "phrase"], "description": "默认类型，默认 word" }
                },
                "required": ["items"]
            }
        },
        {
            "name": "import_phrases",
            "description": "导入短语到 Dianwo 本地词库。支持字符串数组或对象数组；已存在的条目会按提供字段更新。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": word_item_schema()
                    },
                    "collection": { "type": "string", "description": "目标集合名称，不存在时自动创建" }
                },
                "required": ["items"]
            }
        },
        {
            "name": "import_sentences",
            "description": "导入句子到 Dianwo 本地词库。支持字符串数组或包含 text、translation、chunks、chunk_translations 的对象数组；已存在的句子会更新翻译。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": sentence_item_schema()
                    },
                    "collection": { "type": "string", "description": "目标集合名称，不存在时自动创建" },
                    "no_chunk": { "type": "boolean", "description": "不调用分词模型，整句作为单个分块导入" }
                },
                "required": ["items"]
            }
        },
        {
            "name": "list_words",
            "description": "列出或搜索 Dianwo 本地词库中的单词和短语。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string" },
                    "kind": { "type": "string", "enum": ["word", "phrase"] },
                    "collection": { "type": "string" },
                    "limit": { "type": "integer", "minimum": 1, "maximum": 1000 }
                }
            }
        },
        {
            "name": "get_word",
            "description": "按 ID 或文本获取一个单词/短语的详细信息。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": { "type": "integer" },
                    "word": { "type": "string" }
                }
            }
        },
        {
            "name": "list_sentences",
            "description": "列出 Dianwo 本地词库中的句子。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "collection": { "type": "string" },
                    "limit": { "type": "integer", "minimum": 1, "maximum": 1000 }
                }
            }
        },
        {
            "name": "get_sentence",
            "description": "按 ID 获取句子及其分块。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": { "type": "integer" }
                },
                "required": ["id"]
            }
        },
        {
            "name": "list_collections",
            "description": "列出 Dianwo 本地词库中的全部集合。",
            "inputSchema": {
                "type": "object",
                "properties": {}
            }
        },
        {
            "name": "open_dianwo",
            "description": "打开 Dianwo 英语桌面应用，并通过 deep link 跳转到指定页面。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "route": {
                        "type": "string",
                        "description": "页面路径，例如 /、/collections、/collections/1、/words/1、/sentences/1、/review、/spell；也支持直接传 dianwo:// URL。默认 /"
                    }
                }
            }
        }
    ])
}

fn tool_result(result: Result<Value, String>) -> Value {
    match result {
        Ok(value) => {
            let text = match value {
                Value::String(text) => text,
                other => serde_json::to_string_pretty(&other)
                    .unwrap_or_else(|error| format!("序列化失败：{error}")),
            };
            json!({
                "content": [{ "type": "text", "text": text }],
                "isError": false
            })
        }
        Err(message) => json!({
            "content": [{ "type": "text", "text": message }],
            "isError": true
        }),
    }
}

fn args_object(args: &Value) -> Result<&Map<String, Value>, String> {
    args.as_object()
        .ok_or_else(|| "arguments 必须是对象。".to_string())
}

fn optional_string(map: &Map<String, Value>, key: &str) -> Result<Option<String>, String> {
    match map.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) => Ok(Some(value.clone())),
        Some(Value::Number(number)) => Ok(Some(number.to_string())),
        Some(_) => Err(format!("参数 {key} 必须是字符串。")),
    }
}

fn optional_bool(map: &Map<String, Value>, keys: &[&str]) -> Result<Option<bool>, String> {
    for key in keys {
        if let Some(value) = map.get(*key) {
            return match value {
                Value::Null => Ok(None),
                Value::Bool(value) => Ok(Some(*value)),
                _ => Err(format!("参数 {key} 必须是布尔值。")),
            };
        }
    }
    Ok(None)
}

fn optional_i64(map: &Map<String, Value>, key: &str) -> Result<Option<i64>, String> {
    match map.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Number(number)) => number
            .as_i64()
            .map(Some)
            .ok_or_else(|| format!("参数 {key} 必须是整数。")),
        Some(Value::String(value)) => value
            .trim()
            .parse::<i64>()
            .map(Some)
            .map_err(|_| format!("参数 {key} 必须是整数。")),
        Some(_) => Err(format!("参数 {key} 必须是整数。")),
    }
}

fn collection_filter(
    state: &AppState,
    map: &Map<String, Value>,
) -> Result<(Option<String>, Option<i64>), String> {
    let name = optional_string(map, "collection")?;
    let explicit_id = optional_i64(map, "collection_id")?.or(optional_i64(map, "collectionId")?);
    if let Some(id) = explicit_id {
        let collection = state
            .storage
            .get_collection(id)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| format!("集合不存在：{id}"))?;
        return Ok((Some(collection.name.clone()), Some(collection.id)));
    }
    if let Some(name) = name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        let id = find_collection_id(state, name).map_err(|error| error.detail)?;
        return Ok((Some(name.to_string()), id));
    }
    Ok((None, None))
}

fn collection_name(state: &AppState, map: &Map<String, Value>) -> Result<Option<String>, String> {
    let (name, _) = collection_filter(state, map)?;
    Ok(name)
}

async fn tool_import_words(
    state: &AppState,
    args: &Value,
    default_kind: &str,
) -> Result<Value, String> {
    let map = args_object(args)?;
    let items_value = map
        .get("items")
        .or_else(|| map.get("words"))
        .or_else(|| map.get("phrases"))
        .or_else(|| map.get("word"))
        .or_else(|| map.get("text"))
        .cloned()
        .ok_or_else(|| "缺少 items 参数。".to_string())?;
    let items = parse_word_value(&items_value)?;
    let collection = collection_name(state, map)?;
    let kind = if default_kind == "phrase" {
        "phrase".to_string()
    } else {
        optional_string(map, "kind")?
            .map(|value| value.trim().to_ascii_lowercase())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| "word".to_string())
    };
    let report = import_words(state, items, &kind, collection).await?;
    serde_json::to_value(report).map_err(|error| error.to_string())
}

async fn tool_import_sentences(state: &AppState, args: &Value) -> Result<Value, String> {
    let map = args_object(args)?;
    let items_value = map
        .get("items")
        .or_else(|| map.get("sentences"))
        .or_else(|| map.get("sentence"))
        .or_else(|| map.get("text"))
        .cloned()
        .ok_or_else(|| "缺少 items 参数。".to_string())?;
    let items = parse_sentence_value(&items_value)?;
    let collection = collection_name(state, map)?;
    let no_chunk = optional_bool(map, &["no_chunk", "noChunk"])?.unwrap_or(false);
    let report = import_sentences(state, items, collection, no_chunk).await?;
    serde_json::to_value(report).map_err(|error| error.to_string())
}

fn tool_list_words(state: &AppState, args: &Value) -> Result<Value, String> {
    let map = args_object(args)?;
    let query = optional_string(map, "query")?;
    let kind = optional_string(map, "kind")?;
    let (_, collection_id) = collection_filter(state, map)?;
    let limit = optional_i64(map, "limit")?.unwrap_or(500);
    let listed = words::list(state, query, collection_id, kind).map_err(|error| error.detail)?;
    let limit = limit.clamp(1, 1000) as usize;
    let listed: Vec<_> = listed.into_iter().take(limit).collect();
    serde_json::to_value(listed).map_err(|error| error.to_string())
}

fn tool_get_word(state: &AppState, args: &Value) -> Result<Value, String> {
    let map = args_object(args)?;
    let id = optional_i64(map, "id")?;
    let text = optional_string(map, "word")?
        .or(optional_string(map, "text")?)
        .or(optional_string(map, "phrase")?);
    let record = if let Some(id) = id {
        words::get(state, id).map_err(|error| error.detail)?
    } else if let Some(text) = text {
        let existing = state
            .storage
            .get_word_by_text(&text)
            .map_err(|error| error.to_string())?
            .ok_or_else(|| format!("单词不存在：{text}"))?;
        words::get(state, existing.id).map_err(|error| error.detail)?
    } else {
        return Err("需要提供 id 或 word 参数。".to_string());
    };
    serde_json::to_value(record).map_err(|error| error.to_string())
}

fn tool_list_sentences(state: &AppState, args: &Value) -> Result<Value, String> {
    let map = args_object(args)?;
    let (_, collection_id) = collection_filter(state, map)?;
    let limit = optional_i64(map, "limit")?.unwrap_or(500).clamp(1, 1000) as usize;
    let listed = sentences::list(state).map_err(|error| error.detail)?;
    let listed: Vec<_> = listed
        .into_iter()
        .filter(|sentence| collection_id.is_none() || sentence.collection_id == collection_id)
        .take(limit)
        .collect();
    serde_json::to_value(listed).map_err(|error| error.to_string())
}

fn tool_get_sentence(state: &AppState, args: &Value) -> Result<Value, String> {
    let map = args_object(args)?;
    let id = optional_i64(map, "id")?.ok_or_else(|| "缺少 id 参数。".to_string())?;
    let record = sentences::get(state, id).map_err(|error| error.detail)?;
    serde_json::to_value(record).map_err(|error| error.to_string())
}

fn tool_list_collections(state: &AppState) -> Result<Value, String> {
    let listed = collections::list(state).map_err(|error| error.detail)?;
    serde_json::to_value(listed).map_err(|error| error.to_string())
}

fn tool_open_dianwo(args: &Value) -> Result<Value, String> {
    let map = args_object(args)?;
    let target = optional_string(map, "route")?
        .or(optional_string(map, "path")?)
        .or(optional_string(map, "url")?)
        .unwrap_or_else(|| "/".to_string());
    let url = deeplink::open_target(&target)?;
    Ok(json!({ "opened": true, "url": url }))
}

fn result_response(id: Value, result: Value) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": result
    })
}

fn error_response(id: Value, code: i64, message: String) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": {
            "code": code,
            "message": message
        }
    })
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::chunker::ChunkerService;
    use crate::config::AppConfig;
    use crate::models::DownloadManager;
    use crate::storage::Storage;
    use crate::tts::TtsService;

    fn setup() -> (tempfile::TempDir, McpServer) {
        let dir = tempfile::tempdir().expect("temp dir");
        let config = Arc::new(AppConfig::for_test(
            dir.path().join("data"),
            dir.path().join("models"),
            String::new(),
        ));
        let storage = Arc::new(Storage::new(config.database_path.clone()));
        storage.initialize().expect("initialise");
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
        (dir, McpServer::new(state))
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn initialize_and_list_tools() {
        let (_dir, mut server) = setup();
        let response = server
            .handle_line(
                r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}"#,
            )
            .await
            .expect("response");
        assert_eq!(response["result"]["serverInfo"]["name"], "dianwo");
        assert_eq!(response["result"]["protocolVersion"], "2025-06-18");

        // Notifications do not produce a response.
        assert!(
            server
                .handle_line(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#)
                .await
                .is_none()
        );

        let response = server
            .handle_line(r#"{"jsonrpc":"2.0","id":2,"method":"tools/list"}"#)
            .await
            .expect("response");
        let tools = response["result"]["tools"].as_array().expect("tools");
        let names: Vec<&str> = tools
            .iter()
            .map(|tool| tool["name"].as_str().unwrap_or_default())
            .collect();
        assert!(names.contains(&"import_words"));
        assert!(names.contains(&"import_phrases"));
        assert!(names.contains(&"import_sentences"));
        assert!(names.contains(&"list_words"));
        assert!(names.contains(&"open_dianwo"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn calls_import_tools_and_reads_resources() {
        let (_dir, mut server) = setup();
        let response = server
            .handle_line(
                r#"{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"import_words","arguments":{"collection":"Deck","items":["apple",{"word":"look forward to","meaning":"期待"}]}}}"#,
            )
            .await
            .expect("response");
        assert_eq!(response["result"]["isError"], false);
        let report: Value = serde_json::from_str(
            response["result"]["content"][0]["text"]
                .as_str()
                .expect("text"),
        )
        .expect("report json");
        assert_eq!(report["created"], 2);

        let response = server
            .handle_line(
                r#"{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"import_sentences","arguments":{"collection":"Deck","items":[{"text":"I like apples.","translation":"我喜欢苹果。"}]}}}"#,
            )
            .await
            .expect("response");
        let report: Value = serde_json::from_str(
            response["result"]["content"][0]["text"]
                .as_str()
                .expect("text"),
        )
        .expect("report json");
        assert_eq!(report["created"], 1);

        let response = server
            .handle_line(
                r#"{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"list_words","arguments":{"collection":"Deck"}}}"#,
            )
            .await
            .expect("response");
        let words: Value = serde_json::from_str(
            response["result"]["content"][0]["text"]
                .as_str()
                .expect("text"),
        )
        .expect("words json");
        assert_eq!(words.as_array().map(Vec::len), Some(2));

        let response = server
            .handle_line(
                r#"{"jsonrpc":"2.0","id":6,"method":"resources/read","params":{"uri":"dianwo://words"}}"#,
            )
            .await
            .expect("response");
        let resource: Value = serde_json::from_str(
            response["result"]["contents"][0]["text"]
                .as_str()
                .expect("text"),
        )
        .expect("resource json");
        assert_eq!(resource.as_array().map(Vec::len), Some(2));

        let response = server
            .handle_line(
                r#"{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"open_dianwo","arguments":{"route":"/unknown"}}}"#,
            )
            .await
            .expect("response");
        assert_eq!(response["result"]["isError"], true);
    }
}
