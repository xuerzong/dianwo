use serde_json::{Map, Value, json};

use crate::error::ApiError;
use crate::services;
use crate::services::types::{CollectionCreate, CreateContent};
use crate::state::AppState;
use crate::storage::types::{
    Chunk, Content, ContentKind, Unit, WordExample, WordInflection, WordPhrase, WordSense,
};
use crate::storage::{ContentPatch, StorageError};

use super::ToolError;

const TOOL_NAMES: [&str; 8] = [
    "list_collections",
    "list_public_collections",
    "list_public_contents",
    "list_contents",
    "create_collection",
    "create_word",
    "create_phrase",
    "create_sentence",
];

fn with_path(prefix: &str, key: &str) -> String {
    if prefix.is_empty() {
        key.to_string()
    } else {
        format!("{prefix}.{key}")
    }
}

fn validate_len(value: &str, min: usize, max: usize, path: &str) -> Result<(), ToolError> {
    let length = value.chars().count();
    if length < min || length > max {
        return Err(ToolError::invalid(format!(
            "{path}：长度需在 {min} 到 {max} 个字符之间"
        )));
    }
    Ok(())
}

fn reject_unknown_keys(map: &Map<String, Value>, allowed: &[&str]) -> Result<(), ToolError> {
    for key in map.keys() {
        if !allowed.iter().any(|allowed_key| *allowed_key == key) {
            return Err(ToolError::invalid(format!("{key}：Unrecognized key")));
        }
    }
    Ok(())
}

fn object_arg<'a>(value: &'a Value, path: &str) -> Result<&'a Map<String, Value>, ToolError> {
    match value {
        Value::Object(map) => Ok(map),
        _ => Err(ToolError::invalid(format!("{path}：必须是对象"))),
    }
}

fn required_string(
    map: &Map<String, Value>,
    key: &str,
    prefix: &str,
    min: usize,
    max: usize,
) -> Result<String, ToolError> {
    let path = with_path(prefix, key);
    let Some(value) = map.get(key) else {
        return Err(ToolError::invalid(format!("{path}：必填")));
    };
    let Value::String(raw) = value else {
        return Err(ToolError::invalid(format!("{path}：必须是字符串")));
    };
    let trimmed = raw.trim();
    validate_len(trimmed, min, max, &path)?;
    Ok(trimmed.to_string())
}

fn optional_text(
    map: &Map<String, Value>,
    key: &str,
    prefix: &str,
    max: usize,
) -> Result<Option<String>, ToolError> {
    let path = with_path(prefix, key);
    match map.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(raw)) => {
            let trimmed = raw.trim();
            if trimmed.chars().count() > max {
                return Err(ToolError::invalid(format!(
                    "{path}：长度需在 0 到 {max} 个字符之间"
                )));
            }
            if trimmed.is_empty() {
                Ok(None)
            } else {
                Ok(Some(trimmed.to_string()))
            }
        }
        Some(_) => Err(ToolError::invalid(format!("{path}：必须是字符串或 null"))),
    }
}

fn optional_bounded_string(
    map: &Map<String, Value>,
    key: &str,
    prefix: &str,
    min: usize,
    max: usize,
) -> Result<Option<String>, ToolError> {
    let path = with_path(prefix, key);
    match map.get(key) {
        None => Ok(None),
        Some(Value::String(raw)) => {
            let trimmed = raw.trim();
            validate_len(trimmed, min, max, &path)?;
            Ok(Some(trimmed.to_string()))
        }
        Some(_) => Err(ToolError::invalid(format!("{path}：必须是字符串"))),
    }
}

fn optional_bool(map: &Map<String, Value>, key: &str, default: bool) -> Result<bool, ToolError> {
    match map.get(key) {
        None => Ok(default),
        Some(Value::Bool(value)) => Ok(*value),
        Some(_) => Err(ToolError::invalid(format!("{key}：必须是布尔值"))),
    }
}

fn parse_int_value(value: &Value, path: &str) -> Result<i64, ToolError> {
    if let Some(number) = value.as_i64() {
        return Ok(number);
    }
    if let Some(number) = value.as_f64() {
        if number.is_finite() && number.fract() == 0.0 && number >= i64::MIN as f64 {
            return Ok(number as i64);
        }
    }
    Err(ToolError::invalid(format!("{path}：必须是整数")))
}

fn optional_limit(
    map: &Map<String, Value>,
    key: &str,
    default: i64,
    min: i64,
    max: i64,
) -> Result<i64, ToolError> {
    let Some(value) = map.get(key) else {
        return Ok(default);
    };
    let parsed = parse_int_value(value, key)?;
    if !(min..=max).contains(&parsed) {
        return Err(ToolError::invalid(format!(
            "{key}：必须是 {min} 到 {max} 之间的整数"
        )));
    }
    Ok(parsed)
}

fn optional_non_negative_int(
    map: &Map<String, Value>,
    key: &str,
    prefix: &str,
) -> Result<Option<i64>, ToolError> {
    let path = with_path(prefix, key);
    match map.get(key) {
        None => Ok(None),
        Some(Value::Null) => Ok(None),
        Some(value) => {
            let parsed = parse_int_value(value, &path)?;
            if parsed < 0 {
                return Err(ToolError::invalid(format!(
                    "{path}：必须是大于等于 0 的整数"
                )));
            }
            Ok(Some(parsed))
        }
    }
}

fn required_non_negative_int(
    map: &Map<String, Value>,
    key: &str,
    prefix: &str,
) -> Result<i64, ToolError> {
    let path = with_path(prefix, key);
    let Some(value) = map.get(key) else {
        return Err(ToolError::invalid(format!("{path}：必填")));
    };
    let parsed = parse_int_value(value, &path)?;
    if parsed < 0 {
        return Err(ToolError::invalid(format!(
            "{path}：必须是大于等于 0 的整数"
        )));
    }
    Ok(parsed)
}

fn optional_array<'a>(
    map: &'a Map<String, Value>,
    key: &str,
    prefix: &str,
    max: usize,
) -> Result<Option<&'a Vec<Value>>, ToolError> {
    let path = with_path(prefix, key);
    match map.get(key) {
        None => Ok(None),
        Some(Value::Array(items)) => {
            if items.len() > max {
                return Err(ToolError::invalid(format!("{path}：最多包含 {max} 项")));
            }
            Ok(Some(items))
        }
        Some(_) => Err(ToolError::invalid(format!("{path}：必须是数组"))),
    }
}

fn required_array<'a>(
    map: &'a Map<String, Value>,
    key: &str,
    prefix: &str,
) -> Result<&'a Vec<Value>, ToolError> {
    let path = with_path(prefix, key);
    let Some(value) = map.get(key) else {
        return Err(ToolError::invalid(format!("{path}：必填")));
    };
    match value {
        Value::Array(items) => Ok(items),
        _ => Err(ToolError::invalid(format!("{path}：必须是数组"))),
    }
}

fn parse_examples_items(
    items: &[Value],
    path: &str,
    max: usize,
) -> Result<Vec<WordExample>, ToolError> {
    if items.len() > max {
        return Err(ToolError::invalid(format!("{path}：最多包含 {max} 项")));
    }
    let mut examples = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        let item_path = format!("{path}.{index}");
        let object = object_arg(item, &item_path)?;
        let sentence = required_string(object, "sentence", &item_path, 1, 300)?;
        let translation = optional_text(object, "translation", &item_path, 300)?;
        examples.push(WordExample {
            sentence,
            translation,
        });
    }
    Ok(examples)
}

fn optional_examples(
    map: &Map<String, Value>,
    key: &str,
    prefix: &str,
    max: usize,
) -> Result<Option<Vec<WordExample>>, ToolError> {
    let path = with_path(prefix, key);
    match map.get(key) {
        None => Ok(None),
        Some(Value::Array(items)) => Ok(Some(parse_examples_items(items, &path, max)?)),
        Some(_) => Err(ToolError::invalid(format!("{path}：必须是数组"))),
    }
}

fn parse_senses(map: &Map<String, Value>) -> Result<Vec<WordSense>, ToolError> {
    let items = required_array(map, "senses", "")?;
    if items.is_empty() || items.len() > 20 {
        return Err(ToolError::invalid(
            "senses：必须包含 1 到 20 项".to_string(),
        ));
    }
    let mut senses = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        let path = format!("senses.{index}");
        let object = object_arg(item, &path)?;
        let upos = required_string(object, "upos", &path, 1, 32)?;
        let translation = required_string(object, "translation", &path, 1, 1000)?;
        let mut phrases = Vec::new();
        if let Some(phrase_items) = optional_array(object, "phrases", &path, 50)? {
            for (phrase_index, phrase_item) in phrase_items.iter().enumerate() {
                let phrase_path = format!("{path}.phrases.{phrase_index}");
                let phrase_object = object_arg(phrase_item, &phrase_path)?;
                let phrase = required_string(phrase_object, "phrase", &phrase_path, 1, 200)?;
                let translation =
                    required_string(phrase_object, "translation", &phrase_path, 1, 1000)?;
                let examples = optional_examples(phrase_object, "examples", &phrase_path, 20)?
                    .unwrap_or_default();
                phrases.push(WordPhrase {
                    phrase,
                    translation,
                    examples,
                });
            }
        }
        senses.push(WordSense {
            upos,
            translation,
            phrases,
        });
    }
    Ok(senses)
}

fn parse_inflections(map: &Map<String, Value>) -> Result<Option<Vec<WordInflection>>, ToolError> {
    let Some(items) = optional_array(map, "inflections", "", 20)? else {
        return Ok(None);
    };
    let mut inflections = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        let path = format!("inflections.{index}");
        let object = object_arg(item, &path)?;
        let label = required_string(object, "label", &path, 1, 40)?;
        let form = required_string(object, "form", &path, 1, 100)?;
        inflections.push(WordInflection { label, form });
    }
    Ok(Some(inflections))
}

fn parse_collection_refs(
    map: &Map<String, Value>,
    key: &str,
) -> Result<Option<Vec<String>>, ToolError> {
    let Some(items) = optional_array(map, key, "", 100)? else {
        return Ok(None);
    };
    let mut values = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        let path = format!("{key}.{index}");
        let Value::String(raw) = item else {
            return Err(ToolError::invalid(format!("{path}：必须是字符串")));
        };
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Err(ToolError::invalid(format!(
                "{path}：长度需在 1 到 200 个字符之间"
            )));
        }
        values.push(trimmed.to_string());
    }
    Ok(Some(values))
}

fn parse_kind(map: &Map<String, Value>, key: &str) -> Result<Option<ContentKind>, ToolError> {
    match map.get(key) {
        None => Ok(None),
        Some(Value::String(value)) => match ContentKind::parse(value) {
            Some(kind) => Ok(Some(kind)),
            None => Err(ToolError::invalid(format!(
                "{key}：只能是 word、phrase 或 sentence"
            ))),
        },
        Some(_) => Err(ToolError::invalid(format!(
            "{key}：只能是 word、phrase 或 sentence"
        ))),
    }
}

struct ChunkObjectInput {
    index: Option<i64>,
    text: String,
    translation: Option<String>,
    role: Option<String>,
    role_label: Option<String>,
    start_char: Option<i64>,
    end_char: Option<i64>,
}

enum ChunksInput {
    Strings(Vec<String>),
    Objects(Vec<ChunkObjectInput>),
}

impl ChunksInput {
    fn texts(&self) -> Vec<String> {
        match self {
            Self::Strings(items) => items.clone(),
            Self::Objects(items) => items.iter().map(|item| item.text.clone()).collect(),
        }
    }

    fn is_empty(&self) -> bool {
        match self {
            Self::Strings(items) => items.is_empty(),
            Self::Objects(items) => items.is_empty(),
        }
    }
}

fn parse_chunks(map: &Map<String, Value>) -> Result<Option<ChunksInput>, ToolError> {
    let Some(value) = map.get("chunks") else {
        return Ok(None);
    };
    let Value::Array(items) = value else {
        return Err(ToolError::invalid("chunks：必须是数组"));
    };
    if items.len() > 100 {
        return Err(ToolError::invalid("chunks：最多包含 100 项"));
    }
    if items.is_empty() {
        return Ok(Some(ChunksInput::Strings(Vec::new())));
    }
    if items[0].is_string() {
        let mut chunks = Vec::with_capacity(items.len());
        for (index, item) in items.iter().enumerate() {
            let path = format!("chunks.{index}");
            let Value::String(raw) = item else {
                return Err(ToolError::invalid(format!(
                    "{path}：分块数组不能混用字符串和对象"
                )));
            };
            let trimmed = raw.trim();
            validate_len(trimmed, 1, 1000, &path)?;
            chunks.push(trimmed.to_string());
        }
        return Ok(Some(ChunksInput::Strings(chunks)));
    }

    let mut chunks = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        let path = format!("chunks.{index}");
        let object = object_arg(item, &path)?;
        let chunk_index = optional_non_negative_int(object, "index", &path)?;
        let text = required_string(object, "text", &path, 1, 1000)?;
        let translation = optional_text(object, "translation", &path, 1000)?;
        let role = optional_bounded_string(object, "role", &path, 1, 64)?;
        let role_label = optional_bounded_string(object, "role_label", &path, 1, 64)?;
        let start_char = optional_non_negative_int(object, "start_char", &path)?;
        let end_char = optional_non_negative_int(object, "end_char", &path)?;
        chunks.push(ChunkObjectInput {
            index: chunk_index,
            text,
            translation,
            role,
            role_label,
            start_char,
            end_char,
        });
    }
    Ok(Some(ChunksInput::Objects(chunks)))
}

fn parse_units(map: &Map<String, Value>) -> Result<Option<Vec<Unit>>, ToolError> {
    let Some(items) = optional_array(map, "units", "", 100)? else {
        return Ok(None);
    };
    let mut units = Vec::with_capacity(items.len());
    for (unit_index, item) in items.iter().enumerate() {
        let path = format!("units.{unit_index}");
        let object = object_arg(item, &path)?;
        let index = required_non_negative_int(object, "index", &path)?;
        let text = required_string(object, "text", &path, 1, 1000)?;
        let kind = match object.get("kind") {
            Some(Value::String(value))
                if matches!(value.as_str(), "chunk" | "cumulative" | "full") =>
            {
                value.clone()
            }
            _ => {
                return Err(ToolError::invalid(format!(
                    "{path}.kind：只能是 chunk、cumulative 或 full"
                )));
            }
        };
        let sentence_index =
            optional_non_negative_int(object, "sentence_index", &path)?.unwrap_or(0);
        let chunk_indexes =
            if let Some(values) = optional_array(object, "chunk_indexes", &path, 100)? {
                let mut parsed = Vec::with_capacity(values.len());
                for (chunk_index, value) in values.iter().enumerate() {
                    let chunk_path = format!("{path}.chunk_indexes.{chunk_index}");
                    let parsed_index = parse_int_value(value, &chunk_path)?;
                    if parsed_index < 0 {
                        return Err(ToolError::invalid(format!(
                            "{chunk_path}：必须是大于等于 0 的整数"
                        )));
                    }
                    parsed.push(parsed_index);
                }
                parsed
            } else {
                Vec::new()
            };
        units.push(Unit {
            index,
            text,
            kind,
            sentence_index,
            chunk_indexes,
        });
    }
    Ok(Some(units))
}

fn map_api_error(error: ApiError) -> ToolError {
    let code = match error.status {
        400 => "BAD_REQUEST",
        401 => "UNAUTHORIZED",
        403 => "FORBIDDEN",
        404 if error.detail.starts_with("集合「") => "COLLECTION_NOT_FOUND",
        404 => "NOT_FOUND",
        409 => "CONFLICT",
        422 => "INVALID_ARGUMENTS",
        _ => "INTERNAL_ERROR",
    };
    ToolError::new(code, error.detail)
}

fn map_storage_error(error: StorageError) -> ToolError {
    map_api_error(ApiError::from(error))
}

fn resolve_collection_ids(
    state: &AppState,
    collection_ids: Option<&[String]>,
    collection_names: Option<&[String]>,
) -> Result<Vec<i64>, ToolError> {
    let mut resolved = Vec::new();
    for raw_id in collection_ids.unwrap_or(&[]) {
        let parsed = raw_id
            .trim()
            .parse::<i64>()
            .ok()
            .filter(|id| *id > 0)
            .ok_or_else(|| {
                ToolError::new("COLLECTION_NOT_FOUND", format!("集合「{raw_id}」不存在。"))
            })?;
        let exists = state
            .storage
            .get_collection(parsed)
            .map_err(map_storage_error)?
            .is_some();
        if !exists {
            return Err(ToolError::new(
                "COLLECTION_NOT_FOUND",
                format!("集合「{raw_id}」不存在。"),
            ));
        }
        if !resolved.contains(&parsed) {
            resolved.push(parsed);
        }
    }

    if let Some(names) = collection_names {
        if !names.is_empty() {
            let collections = state
                .storage
                .list_collections()
                .map_err(map_storage_error)?;
            for name in names {
                let target = name.trim().to_lowercase();
                let matched = collections
                    .iter()
                    .find(|collection| collection.name.trim().to_lowercase() == target);
                match matched {
                    Some(collection) => {
                        if !resolved.contains(&collection.id) {
                            resolved.push(collection.id);
                        }
                    }
                    None => {
                        let available = collections
                            .iter()
                            .map(|collection| collection.name.as_str())
                            .collect::<Vec<_>>()
                            .join("、");
                        let available = if available.is_empty() {
                            "（无）".to_string()
                        } else {
                            available
                        };
                        return Err(ToolError::new(
                            "COLLECTION_NOT_FOUND",
                            format!(
                                "集合「{name}」不存在或你不是该集合的创建者。可用集合：{available}"
                            ),
                        ));
                    }
                }
            }
        }
    }
    Ok(resolved)
}

fn collection_summary(collection: &crate::storage::types::Collection) -> Value {
    json!({
        "id": collection.id.to_string(),
        "name": collection.name,
        "color": collection.color,
        "role": "owner",
        "sentence_count": collection.sentence_count,
        "word_count": collection.word_count,
    })
}

fn collection_detail(collection: &crate::storage::types::Collection) -> Value {
    json!({
        "id": collection.id.to_string(),
        "name": collection.name,
        "color": collection.color,
        "owner_id": "local",
        "visibility": "private",
        "role": "owner",
        "editable": true,
        "sentence_count": collection.sentence_count,
        "word_count": collection.word_count,
        "add_count": 0,
        "forked_from_collection_id": null,
        "forked_from_owner_id": null,
        "forked_from_owner_name": null,
        "share_id": null,
        "created_at": collection.created_at,
        "updated_at": collection.updated_at,
    })
}

fn content_collections(content: &Content) -> Value {
    Value::Array(
        content
            .collections
            .iter()
            .map(|collection| {
                json!({
                    "id": collection.id.to_string(),
                    "name": collection.name,
                    "color": collection.color,
                })
            })
            .collect(),
    )
}

fn summarize_content(content: &Content) -> Value {
    json!({
        "id": content.id.to_string(),
        "owner_id": "local",
        "visibility": "private",
        "editable": true,
        "kind": content.kind.as_str(),
        "text": content.text,
        "translation": content.translation,
        "collections": content_collections(content),
        "card": content.card,
        "created_at": content.created_at,
        "updated_at": content.updated_at,
    })
}

fn full_content(content: &Content) -> Value {
    json!({
        "id": content.id.to_string(),
        "owner_id": "local",
        "visibility": "private",
        "editable": true,
        "kind": content.kind.as_str(),
        "collections": content_collections(content),
        "text": content.text,
        "lemma": content.lemma,
        "text_hash": content.text_hash,
        "translation": content.translation,
        "practice_count": content.practice_count,
        "last_practiced_at": content.last_practiced_at,
        "best_accuracy": content.best_accuracy,
        "meta": content.meta,
        "card": content.card,
        "created_at": content.created_at,
        "updated_at": content.updated_at,
    })
}

fn list_collections(state: &AppState, args: &Map<String, Value>) -> Result<Value, ToolError> {
    reject_unknown_keys(args, &["limit"])?;
    let limit = optional_limit(args, "limit", 100, 1, 100)? as usize;
    let collections = state
        .storage
        .list_collections()
        .map_err(map_storage_error)?;
    Ok(json!({
        "ok": true,
        "collections": collections
            .iter()
            .take(limit)
            .map(collection_summary)
            .collect::<Vec<_>>(),
    }))
}

fn list_public_collections(
    state: &AppState,
    args: &Map<String, Value>,
) -> Result<Value, ToolError> {
    reject_unknown_keys(args, &["query", "limit"])?;
    let query = optional_bounded_string(args, "query", "", 1, 200)?;
    let limit = optional_limit(args, "limit", 20, 1, 100)? as usize;
    let collections = state
        .storage
        .list_collections()
        .map_err(map_storage_error)?;
    let keyword = query.map(|value| value.to_lowercase());
    let matched: Vec<_> = collections
        .iter()
        .filter(|collection| {
            keyword
                .as_deref()
                .map(|keyword| collection.name.to_lowercase().contains(keyword))
                .unwrap_or(true)
        })
        .collect();
    let limited: Vec<_> = matched.iter().take(limit).copied().collect();
    Ok(json!({
        "ok": true,
        "count": limited.len(),
        "total": matched.len(),
        "collections": limited.into_iter().map(collection_detail).collect::<Vec<_>>(),
    }))
}

fn list_public_contents(state: &AppState, args: &Map<String, Value>) -> Result<Value, ToolError> {
    reject_unknown_keys(args, &["collection_id", "query", "kind", "limit"])?;
    let collection_id = required_string(args, "collection_id", "", 1, 200)?;
    let parsed_collection_id = collection_id
        .parse::<i64>()
        .ok()
        .filter(|id| *id > 0)
        .ok_or_else(|| {
            ToolError::new(
                "COLLECTION_NOT_FOUND",
                format!("集合「{collection_id}」不存在或不是公共集合。"),
            )
        })?;
    let exists = state
        .storage
        .get_collection(parsed_collection_id)
        .map_err(map_storage_error)?
        .is_some();
    if !exists {
        return Err(ToolError::new(
            "COLLECTION_NOT_FOUND",
            format!("集合「{collection_id}」不存在或不是公共集合。"),
        ));
    }
    let query = optional_bounded_string(args, "query", "", 1, 200)?;
    let kind = parse_kind(args, "kind")?;
    let limit = optional_limit(args, "limit", 20, 1, 100)? as usize;
    let all = state
        .storage
        .list_contents(query.as_deref(), Some(parsed_collection_id), kind, 1000)
        .map_err(map_storage_error)?;
    let total = all.len();
    let items: Vec<_> = all.iter().take(limit).map(summarize_content).collect();
    Ok(json!({
        "ok": true,
        "collection_id": parsed_collection_id.to_string(),
        "count": items.len(),
        "total": total,
        "contents": items,
    }))
}

fn list_contents(state: &AppState, args: &Map<String, Value>) -> Result<Value, ToolError> {
    let kind = parse_kind(args, "kind")?;
    let query = optional_bounded_string(args, "query", "", 1, 200)?;
    if let Some(scope) = optional_bounded_string(args, "scope", "", 1, 16)? {
        if !matches!(scope.as_str(), "mine" | "public" | "all") {
            return Err(ToolError::invalid(
                "scope：只能是 mine、public 或 all".to_string(),
            ));
        }
    }
    let limit = optional_limit(args, "limit", 20, 1, 100)? as i64;
    let collection_id_raw = optional_bounded_string(args, "collection_id", "", 1, 200)?;
    let collection_id = match collection_id_raw {
        Some(raw) => match raw.parse::<i64>().ok().filter(|id| *id > 0) {
            Some(id) => Some(id),
            None => {
                return Ok(json!({
                    "ok": true,
                    "count": 0,
                    "contents": [],
                }));
            }
        },
        None => None,
    };
    let contents = state
        .storage
        .list_contents(query.as_deref(), collection_id, kind, limit)
        .map_err(map_storage_error)?;
    Ok(json!({
        "ok": true,
        "count": contents.len(),
        "contents": contents.iter().map(summarize_content).collect::<Vec<_>>(),
    }))
}

fn create_collection(state: &AppState, args: &Map<String, Value>) -> Result<Value, ToolError> {
    let name = required_string(args, "name", "", 1, 50)?;
    let color = match args.get("color") {
        None => None,
        Some(Value::String(raw)) => {
            let trimmed = raw.trim();
            let bytes = trimmed.as_bytes();
            if bytes.len() != 7
                || bytes[0] != b'#'
                || !bytes[1..].iter().all(|byte| byte.is_ascii_hexdigit())
            {
                return Err(ToolError::invalid("color：颜色格式无效，应为 #RRGGBB"));
            }
            Some(trimmed.to_string())
        }
        Some(_) => return Err(ToolError::invalid("color：必须是字符串")),
    };
    let collection = services::collections::create(state, CollectionCreate { name, color })
        .map_err(map_api_error)?;
    Ok(json!({
        "ok": true,
        "collection": collection_detail(&collection),
    }))
}

async fn create_word(state: &AppState, args: &Map<String, Value>) -> Result<Value, ToolError> {
    let text = required_string(args, "text", "", 1, 100)?;
    let phonetic = optional_text(args, "phonetic", "", 100)?;
    let language = optional_text(args, "language", "", 16)?;
    let senses = parse_senses(args)?;
    let inflections = parse_inflections(args)?;
    let collection_ids = parse_collection_refs(args, "collection_ids")?;
    let collection_names = parse_collection_refs(args, "collection_names")?;
    let _auto_fill = optional_bool(args, "auto_fill", false)?;
    let resolved_collections = resolve_collection_ids(
        state,
        collection_ids.as_deref(),
        collection_names.as_deref(),
    )?;
    let translation = senses
        .iter()
        .map(|sense| sense.translation.as_str())
        .collect::<Vec<_>>()
        .join("；");
    let content = services::contents::create(
        state,
        CreateContent {
            kind: "word".to_string(),
            text,
            translation: Some(translation),
            collection_ids: Some(resolved_collections),
            chunks: None,
            chunk_translations: None,
            phonetic,
            upos: None,
            senses: Some(senses),
            language,
            inflections,
            collocations: None,
            examples: None,
        },
    )
    .await
    .map_err(map_api_error)?;
    Ok(json!({
        "ok": true,
        "content": full_content(&content),
    }))
}

async fn create_phrase(state: &AppState, args: &Map<String, Value>) -> Result<Value, ToolError> {
    let text = required_string(args, "text", "", 1, 100)?;
    let translation = optional_text(args, "translation", "", 1000)?;
    let examples = optional_examples(args, "examples", "", 20)?;
    let collection_ids = parse_collection_refs(args, "collection_ids")?;
    let collection_names = parse_collection_refs(args, "collection_names")?;
    let _auto_fill = optional_bool(args, "auto_fill", false)?;
    let resolved_collections = resolve_collection_ids(
        state,
        collection_ids.as_deref(),
        collection_names.as_deref(),
    )?;
    let content = services::contents::create(
        state,
        CreateContent {
            kind: "phrase".to_string(),
            text,
            translation,
            collection_ids: Some(resolved_collections),
            chunks: None,
            chunk_translations: None,
            phonetic: None,
            upos: None,
            senses: None,
            language: None,
            inflections: None,
            collocations: None,
            examples,
        },
    )
    .await
    .map_err(map_api_error)?;
    Ok(json!({
        "ok": true,
        "content": full_content(&content),
    }))
}

async fn create_sentence(state: &AppState, args: &Map<String, Value>) -> Result<Value, ToolError> {
    let text = required_string(args, "text", "", 1, 500)?;
    let translation = optional_text(args, "translation", "", 1000)?;
    let chunks = parse_chunks(args)?;
    let units = parse_units(args)?;
    let collection_ids = parse_collection_refs(args, "collection_ids")?;
    let collection_names = parse_collection_refs(args, "collection_names")?;
    let _auto_fill = optional_bool(args, "auto_fill", false)?;
    let resolved_collections = resolve_collection_ids(
        state,
        collection_ids.as_deref(),
        collection_names.as_deref(),
    )?;

    let manual_chunks = chunks.as_ref().filter(|chunks| !chunks.is_empty());
    let chunk_texts = manual_chunks.map(ChunksInput::texts);
    let chunk_translations = match manual_chunks {
        Some(ChunksInput::Objects(items)) => Some(
            items
                .iter()
                .map(|item| item.translation.clone())
                .collect::<Vec<_>>(),
        ),
        _ => None,
    };

    let content = services::contents::create(
        state,
        CreateContent {
            kind: "sentence".to_string(),
            text,
            translation,
            collection_ids: Some(resolved_collections),
            chunks: chunk_texts,
            chunk_translations,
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
    .map_err(map_api_error)?;

    let mut meta = content.meta.clone();
    let mut meta_changed = false;

    if let Some(chunks_input) = manual_chunks {
        let normalized: Vec<Chunk> = match chunks_input {
            ChunksInput::Strings(texts) => {
                let mut next = Vec::with_capacity(texts.len());
                for (index, text) in texts.iter().enumerate() {
                    let existing = content.meta.chunks.get(index).cloned();
                    let mut chunk = existing.unwrap_or(Chunk {
                        index: index as i64,
                        text: text.clone(),
                        translation: None,
                        role: "other".to_string(),
                        role_label: "其他".to_string(),
                        start_char: None,
                        end_char: None,
                    });
                    chunk.index = index as i64;
                    chunk.text = text.clone();
                    chunk.translation = None;
                    chunk.role = "other".to_string();
                    chunk.role_label = "其他".to_string();
                    next.push(chunk);
                }
                next
            }
            ChunksInput::Objects(items) => items
                .iter()
                .enumerate()
                .map(|(position, item)| Chunk {
                    index: item.index.unwrap_or(position as i64),
                    text: item.text.clone(),
                    translation: item.translation.clone(),
                    role: item.role.clone().unwrap_or_else(|| "other".to_string()),
                    role_label: item
                        .role_label
                        .clone()
                        .unwrap_or_else(|| "其他".to_string()),
                    start_char: item.start_char,
                    end_char: item.end_char,
                })
                .collect(),
        };
        meta.chunks = normalized;
        meta_changed = true;
    }

    if let Some(units) = units {
        meta.units = units;
        meta_changed = true;
    }

    let content = if meta_changed {
        state
            .storage
            .update_content(
                content.id,
                ContentPatch {
                    meta: Some(meta),
                    ..Default::default()
                },
            )
            .map_err(map_storage_error)?
            .ok_or_else(|| ToolError::new("NOT_FOUND", "内容不存在。"))?
    } else {
        content
    };

    Ok(json!({
        "ok": true,
        "content": full_content(&content),
    }))
}

pub async fn call(state: &AppState, name: &str, arguments: Value) -> Result<Value, ToolError> {
    if !TOOL_NAMES.contains(&name) {
        return Err(ToolError::new(
            "TOOL_NOT_FOUND",
            format!("未知工具：{name}"),
        ));
    }
    let map = match arguments {
        Value::Object(map) => map,
        Value::Null => Map::new(),
        _ => return Err(ToolError::invalid("工具参数必须是 JSON 对象。")),
    };
    match name {
        "list_collections" => list_collections(state, &map),
        "list_public_collections" => list_public_collections(state, &map),
        "list_public_contents" => list_public_contents(state, &map),
        "list_contents" => list_contents(state, &map),
        "create_collection" => create_collection(state, &map),
        "create_word" => create_word(state, &map).await,
        "create_phrase" => create_phrase(state, &map).await,
        "create_sentence" => create_sentence(state, &map).await,
        _ => Err(ToolError::new(
            "TOOL_NOT_FOUND",
            format!("未知工具：{name}"),
        )),
    }
}

fn nullable_string_schema(max: usize, description: &str) -> Value {
    json!({
        "anyOf": [
            { "type": "string", "maxLength": max },
            { "type": "null" }
        ],
        "description": description,
    })
}

fn collection_ids_schema() -> Value {
    json!({
        "type": "array",
        "items": { "type": "string", "minLength": 1 },
        "maxItems": 100,
        "description": "目标集合 ID 列表。可先调用 list_collections 获取。",
    })
}

fn collection_names_schema() -> Value {
    json!({
        "type": "array",
        "items": { "type": "string", "minLength": 1 },
        "maxItems": 100,
        "description": "目标集合名称列表，会按名称解析为集合 ID，与 collection_ids 合并使用。",
    })
}

fn word_example_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "sentence": {
                "type": "string",
                "minLength": 1,
                "maxLength": 300,
                "description": "英文例句"
            },
            "translation": {
                "anyOf": [
                    { "type": "string", "maxLength": 300 },
                    { "type": "null" }
                ],
                "description": "例句中文翻译"
            }
        },
        "required": ["sentence"]
    })
}

fn examples_schema(description: &str) -> Value {
    json!({
        "type": "array",
        "items": word_example_schema(),
        "maxItems": 20,
        "description": description,
    })
}

pub fn definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "list_collections",
            "description": "列出内容集合（单词本/句库），返回集合 id、名称、角色与内容数量。桌面端本地模式返回本机数据库中的全部集合。创建内容前可先调用本工具获取 collection_ids 或确认 collection_names。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "limit": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": 100,
                        "default": 100,
                        "description": "返回数量，默认 100，最大 100"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "list_public_collections",
            "description": "查询公共集合（单词本/句库），支持按名称搜索和 limit 限制数量。桌面端本地模式没有公共集合概念，会列出本地集合。返回集合 id、名称、颜色、内容数量与更新时间。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 200,
                        "description": "按集合名称模糊搜索"
                    },
                    "limit": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": 100,
                        "default": 20,
                        "description": "返回数量，默认 20，最大 100"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "list_public_contents",
            "description": "查询指定公共集合中的内容列表（单词/短语/句子）。桌面端本地模式会查询本地集合。可按 kind、query 过滤，并通过 limit 限制返回数量。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "collection_id": {
                        "type": "string",
                        "minLength": 1,
                        "description": "集合 ID，可先调用 list_public_collections 或 list_collections 获取"
                    },
                    "query": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 200,
                        "description": "按文本、lemma 或中文翻译模糊搜索"
                    },
                    "kind": {
                        "type": "string",
                        "enum": ["word", "phrase", "sentence"],
                        "description": "内容类型：word / phrase / sentence"
                    },
                    "limit": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": 100,
                        "default": 20,
                        "description": "返回数量，默认 20，最大 100"
                    }
                },
                "required": ["collection_id"],
                "additionalProperties": false
            }
        }),
        json!({
            "name": "list_contents",
            "description": "查询已有内容（单词/短语/句子），可按 kind、关键字 query、collection_id 过滤，用于查看或避免重复创建。桌面端本地模式查询本机数据库内容。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "kind": {
                        "type": "string",
                        "enum": ["word", "phrase", "sentence"],
                        "description": "内容类型：word / phrase / sentence"
                    },
                    "query": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 200,
                        "description": "按文本、lemma 或中文翻译模糊搜索"
                    },
                    "collection_id": {
                        "type": "string",
                        "minLength": 1,
                        "description": "只查询指定集合中的内容"
                    },
                    "scope": {
                        "type": "string",
                        "enum": ["mine", "public", "all"],
                        "default": "all",
                        "description": "查询范围：mine / public / all，默认 all；本地模式均查询本地内容"
                    },
                    "limit": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": 100,
                        "default": 20,
                        "description": "返回数量，默认 20，最大 100"
                    }
                }
            }
        }),
        json!({
            "name": "create_collection",
            "description": "创建一个集合（单词本/句库），保存在桌面端本地数据库中。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 50,
                        "description": "集合名称"
                    },
                    "color": {
                        "type": "string",
                        "pattern": "^#[0-9a-fA-F]{6}$",
                        "description": "集合颜色，格式为 #RRGGBB"
                    }
                },
                "required": ["name"]
            }
        }),
        json!({
            "name": "create_word",
            "description": "创建一个英文单词内容并保存到桌面端本地数据库。必须按词性提供 senses：每个词性对应一个 translation，并可包含该词性下的 phrases（每个短语包含翻译和例句）。可附带音标、词形变化，并可加入一个或多个本地集合。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "text": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 100,
                        "description": "英文单词"
                    },
                    "phonetic": nullable_string_schema(100, "IPA 音标，需要用斜杠包裹，例如 /ˈæpəl/"),
                    "language": nullable_string_schema(16, "语言代码，默认 en"),
                    "senses": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 20,
                        "description": "按词性拆分的释义列表：每个词性对应一个 translation，并可包含 phrases 短语及例句",
                        "items": {
                            "type": "object",
                            "properties": {
                                "upos": {
                                    "type": "string",
                                    "minLength": 1,
                                    "maxLength": 32,
                                    "description": "词性，例如 noun、verb、adjective、adverb"
                                },
                                "translation": {
                                    "type": "string",
                                    "minLength": 1,
                                    "maxLength": 1000,
                                    "description": "该词性对应的中文释义"
                                },
                                "phrases": {
                                    "type": "array",
                                    "maxItems": 50,
                                    "description": "该词性对应的短语，每个短语可带例句",
                                    "items": {
                                        "type": "object",
                                        "properties": {
                                            "phrase": {
                                                "type": "string",
                                                "minLength": 1,
                                                "maxLength": 200,
                                                "description": "英文短语或固定搭配"
                                            },
                                            "translation": {
                                                "type": "string",
                                                "minLength": 1,
                                                "maxLength": 1000,
                                                "description": "短语中文翻译"
                                            },
                                            "examples": examples_schema("短语例句列表，每项包含 sentence 与 translation")
                                        },
                                        "required": ["phrase", "translation"]
                                    }
                                }
                            },
                            "required": ["upos", "translation"]
                        }
                    },
                    "inflections": {
                        "type": "array",
                        "maxItems": 20,
                        "description": "词形变化列表，例如复数、过去式、过去分词、现在分词等",
                        "items": {
                            "type": "object",
                            "properties": {
                                "label": {
                                    "type": "string",
                                    "minLength": 1,
                                    "maxLength": 40,
                                    "description": "词形变化类型，例如 复数、过去式、过去分词"
                                },
                                "form": {
                                    "type": "string",
                                    "minLength": 1,
                                    "maxLength": 100,
                                    "description": "词形变化后的拼写"
                                }
                            },
                            "required": ["label", "form"]
                        }
                    },
                    "collection_ids": collection_ids_schema(),
                    "collection_names": collection_names_schema(),
                    "auto_fill": {
                        "type": "boolean",
                        "default": false,
                        "description": "桌面端本地模式兼容该字段；本地模式不会联网调用模型自动补全缺失字段"
                    }
                },
                "required": ["text", "senses"]
            }
        }),
        json!({
            "name": "create_phrase",
            "description": "创建一个英文短语内容并保存到桌面端本地数据库，可附带中文释义与例句，并可加入一个或多个本地集合。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "text": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 100,
                        "description": "英文短语"
                    },
                    "translation": nullable_string_schema(1000, "中文释义"),
                    "examples": examples_schema("短语例句列表"),
                    "collection_ids": collection_ids_schema(),
                    "collection_names": collection_names_schema(),
                    "auto_fill": {
                        "type": "boolean",
                        "default": false,
                        "description": "桌面端本地模式兼容该字段；本地模式不会联网调用模型自动补全缺失字段"
                    }
                },
                "required": ["text"]
            }
        }),
        json!({
            "name": "create_sentence",
            "description": "创建一个英文句子内容并保存到桌面端本地数据库，可附带中文翻译与分块（chunks/units），并可加入一个或多个本地集合。未提供分块时会使用本地分词器自动分块。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "text": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 500,
                        "description": "英文句子"
                    },
                    "translation": nullable_string_schema(1000, "整句中文翻译"),
                    "chunks": {
                        "anyOf": [
                            {
                                "type": "array",
                                "maxItems": 100,
                                "items": {
                                    "type": "string",
                                    "minLength": 1,
                                    "maxLength": 1000
                                }
                            },
                            {
                                "type": "array",
                                "maxItems": 100,
                                "items": {
                                    "type": "object",
                                    "properties": {
                                        "index": {
                                            "type": "integer",
                                            "minimum": 0,
                                            "description": "分块索引"
                                        },
                                        "text": {
                                            "type": "string",
                                            "minLength": 1,
                                            "maxLength": 1000,
                                            "description": "分块文本"
                                        },
                                        "translation": {
                                            "anyOf": [
                                                { "type": "string", "maxLength": 1000 },
                                                { "type": "null" }
                                            ],
                                            "description": "分块中文翻译"
                                        },
                                        "role": {
                                            "type": "string",
                                            "minLength": 1,
                                            "maxLength": 64,
                                            "description": "分块语法角色"
                                        },
                                        "role_label": {
                                            "type": "string",
                                            "minLength": 1,
                                            "maxLength": 64,
                                            "description": "分块语法角色中文标签"
                                        },
                                        "start_char": {
                                            "anyOf": [
                                                { "type": "integer", "minimum": 0 },
                                                { "type": "null" }
                                            ],
                                            "description": "在整句中的起始字符位置"
                                        },
                                        "end_char": {
                                            "anyOf": [
                                                { "type": "integer", "minimum": 0 },
                                                { "type": "null" }
                                            ],
                                            "description": "在整句中的结束字符位置"
                                        }
                                    },
                                    "required": ["text"]
                                }
                            }
                        ],
                        "description": "句子分块。可以是分块文本数组（如 [\"I\", \"have a dream\"]），也可以是包含 text/translation/role 等字段的对象数组。"
                    },
                    "units": {
                        "type": "array",
                        "maxItems": 100,
                        "description": "练习单元列表。通常不传，未提供时按分块自动生成。",
                        "items": {
                            "type": "object",
                            "properties": {
                                "index": {
                                    "type": "integer",
                                    "minimum": 0,
                                    "description": "单元索引"
                                },
                                "text": {
                                    "type": "string",
                                    "minLength": 1,
                                    "maxLength": 1000,
                                    "description": "单元文本"
                                },
                                "kind": {
                                    "type": "string",
                                    "enum": ["chunk", "cumulative", "full"],
                                    "description": "单元类型"
                                },
                                "sentence_index": {
                                    "type": "integer",
                                    "minimum": 0,
                                    "description": "所属句子索引"
                                },
                                "chunk_indexes": {
                                    "type": "array",
                                    "maxItems": 100,
                                    "items": { "type": "integer", "minimum": 0 },
                                    "description": "包含的分块索引"
                                }
                            },
                            "required": ["index", "text", "kind"]
                        }
                    },
                    "collection_ids": collection_ids_schema(),
                    "collection_names": collection_names_schema(),
                    "auto_fill": {
                        "type": "boolean",
                        "default": false,
                        "description": "为 true 时使用本地分词器自动补全分块与练习单元；缺失的中文翻译不会联网补全"
                    }
                },
                "required": ["text"]
            }
        }),
    ]
}
