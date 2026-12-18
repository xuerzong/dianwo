use serde::Serialize;
use serde_json::{Map, Value, json};

use crate::config::normalise_whitespace;
use crate::error::ApiError;
use crate::services::types::{CollectionCreate, CreateSentence, CreateWord};
use crate::services::{collections, sentences, words};
use crate::state::AppState;
use crate::storage::types::{Sentence, WordCollocation, WordExample, WordInflection};

#[derive(Debug, Clone, Default)]
pub struct WordImportItem {
    pub word: String,
    pub phonetic: Option<String>,
    pub meaning: Option<String>,
    pub inflections: Option<Vec<WordInflection>>,
    pub collocations: Option<Vec<WordCollocation>>,
    pub examples: Option<Vec<WordExample>>,
    pub kind: Option<String>,
    pub collection: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct SentenceImportItem {
    pub text: String,
    pub translation: Option<String>,
    pub voice: Option<String>,
    pub speed: Option<f64>,
    pub chunks: Option<Vec<String>>,
    pub chunk_translations: Option<Vec<Option<String>>>,
    pub collection: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImportItemResult {
    pub index: usize,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImportReport {
    pub kind: String,
    pub total: usize,
    pub created: usize,
    pub updated: usize,
    pub skipped: usize,
    pub failed: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub collection: Option<String>,
    pub items: Vec<ImportItemResult>,
}

impl ImportReport {
    fn new(kind: &str, total: usize, collection: Option<String>) -> Self {
        Self {
            kind: kind.to_string(),
            total,
            created: 0,
            updated: 0,
            skipped: 0,
            failed: 0,
            collection,
            items: Vec::with_capacity(total),
        }
    }

    fn push(
        &mut self,
        index: usize,
        status: &str,
        id: Option<i64>,
        text: Option<String>,
        message: Option<String>,
    ) {
        match status {
            "created" => self.created += 1,
            "updated" => self.updated += 1,
            "skipped" => self.skipped += 1,
            _ => self.failed += 1,
        }
        self.items.push(ImportItemResult {
            index,
            status: status.to_string(),
            id,
            text,
            message,
        });
    }
}

pub fn find_collection_id(state: &AppState, name: &str) -> Result<Option<i64>, ApiError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let list = state.storage.list_collections()?;
    Ok(list
        .iter()
        .find(|collection| collection.name.eq_ignore_ascii_case(trimmed))
        .map(|collection| collection.id))
}

pub fn resolve_collection_name(
    state: &AppState,
    name: Option<&str>,
) -> Result<Option<i64>, ApiError> {
    let Some(trimmed) = name.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(None);
    };
    if let Some(id) = find_collection_id(state, trimmed)? {
        return Ok(Some(id));
    }
    let created = collections::create(
        state,
        CollectionCreate {
            name: trimmed.to_string(),
            color: None,
        },
    )?;
    Ok(Some(created.id))
}

fn item_error(error: ApiError) -> String {
    error.detail
}

fn status_for_create_error(error: &ApiError) -> &'static str {
    if error.status == 409 && error.code.as_deref() == Some("duplicate_in_collection") {
        "skipped"
    } else {
        "failed"
    }
}

async fn import_single_word(
    state: &AppState,
    item: &WordImportItem,
    default_kind: &str,
    collection_id: Option<i64>,
) -> Result<(&'static str, Option<i64>, Option<String>, Option<String>), String> {
    let text = item.word.trim().to_string();
    if text.is_empty() {
        return Ok((
            "failed",
            None,
            None,
            Some("单词或短语不能为空。".to_string()),
        ));
    }
    let kind = item
        .kind
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(default_kind)
        .to_lowercase();
    if !matches!(kind.as_str(), "word" | "phrase") {
        return Ok((
            "failed",
            None,
            None,
            Some("单词类型只能是 word 或 phrase。".to_string()),
        ));
    }
    let existing = state
        .storage
        .get_word_by_text(&text)
        .map_err(|error| error.to_string())?;
    if let Some(existing) = existing {
        let mut patch = Map::new();
        if let Some(value) = &item.phonetic {
            patch.insert("phonetic".to_string(), Value::String(value.clone()));
        }
        if let Some(value) = &item.meaning {
            patch.insert("meaning".to_string(), Value::String(value.clone()));
        }
        if let Some(value) = &item.inflections {
            patch.insert(
                "inflections".to_string(),
                serde_json::to_value(value).map_err(|error| error.to_string())?,
            );
        }
        if let Some(value) = &item.collocations {
            patch.insert(
                "collocations".to_string(),
                serde_json::to_value(value).map_err(|error| error.to_string())?,
            );
        }
        if let Some(value) = &item.examples {
            patch.insert(
                "examples".to_string(),
                serde_json::to_value(value).map_err(|error| error.to_string())?,
            );
        }
        if let Some(target) = collection_id {
            if existing.collection_id != Some(target) {
                patch.insert("collection_id".to_string(), Value::from(target));
            }
        }
        if patch.is_empty() {
            return Ok((
                "skipped",
                Some(existing.id),
                Some(existing.display),
                Some("已存在相同内容，未提供需要更新的字段。".to_string()),
            ));
        }
        match words::update(state, existing.id, Value::Object(patch)) {
            Ok(record) => Ok(("updated", Some(record.id), Some(record.display), None)),
            Err(error) => {
                let status = status_for_create_error(&error);
                Ok((
                    status,
                    Some(existing.id),
                    Some(existing.display),
                    Some(item_error(error)),
                ))
            }
        }
    } else {
        let payload = CreateWord {
            word: text,
            phonetic: item.phonetic.clone(),
            meaning: item.meaning.clone(),
            inflections: item.inflections.clone(),
            collocations: item.collocations.clone(),
            examples: item.examples.clone(),
            kind: Some(kind),
            collection_id,
        };
        match words::create(state, payload) {
            Ok(record) => Ok(("created", Some(record.id), Some(record.display), None)),
            Err(error) => {
                let status = status_for_create_error(&error);
                Ok((status, None, None, Some(item_error(error))))
            }
        }
    }
}

pub async fn import_words(
    state: &AppState,
    items: Vec<WordImportItem>,
    default_kind: &str,
    default_collection: Option<String>,
) -> Result<ImportReport, String> {
    let default_collection_id =
        resolve_collection_name(state, default_collection.as_deref()).map_err(item_error)?;
    let default_collection_name = default_collection
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    let mut report = ImportReport::new(default_kind, items.len(), default_collection_name);
    for (index, item) in items.iter().enumerate() {
        let collection_id = if let Some(name) = item
            .collection
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            match resolve_collection_name(state, Some(name)) {
                Ok(id) => id,
                Err(error) => {
                    report.push(
                        index,
                        "failed",
                        None,
                        Some(item.word.trim().to_string()).filter(|value| !value.is_empty()),
                        Some(item_error(error)),
                    );
                    continue;
                }
            }
        } else {
            default_collection_id
        };
        match import_single_word(state, item, default_kind, collection_id).await {
            Ok((status, id, text, message)) => report.push(index, status, id, text, message),
            Err(message) => report.push(
                index,
                "failed",
                None,
                Some(item.word.trim().to_string()).filter(|value| !value.is_empty()),
                Some(message),
            ),
        }
    }
    Ok(report)
}

async fn update_sentence_translation(
    state: &AppState,
    existing: &Sentence,
    item: &SentenceImportItem,
) -> Result<(&'static str, Option<i64>, Option<String>, Option<String>), String> {
    let Some(translation) = item.translation.as_deref() else {
        return Ok((
            "skipped",
            Some(existing.id),
            Some(existing.text.clone()),
            Some("已存在相同句子，未提供需要更新的字段。".to_string()),
        ));
    };
    if existing.translation.as_deref() == Some(translation.trim()) {
        return Ok((
            "skipped",
            Some(existing.id),
            Some(existing.text.clone()),
            Some("已存在相同句子和翻译。".to_string()),
        ));
    }
    match sentences::update(state, existing.id, json!({ "translation": translation })).await {
        Ok(record) => Ok(("updated", Some(record.id), Some(record.text), None)),
        Err(error) => Ok((
            "failed",
            Some(existing.id),
            Some(existing.text.clone()),
            Some(item_error(error)),
        )),
    }
}

pub async fn import_sentences(
    state: &AppState,
    items: Vec<SentenceImportItem>,
    default_collection: Option<String>,
    no_chunk: bool,
) -> Result<ImportReport, String> {
    let default_collection_id =
        resolve_collection_name(state, default_collection.as_deref()).map_err(item_error)?;
    let default_collection_name = default_collection
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    let mut report = ImportReport::new("sentence", items.len(), default_collection_name);
    for (index, item) in items.iter().enumerate() {
        let text = normalise_whitespace(&item.text);
        if text.is_empty() {
            report.push(
                index,
                "failed",
                None,
                None,
                Some("句子不能为空。".to_string()),
            );
            continue;
        }
        let collection_id = if let Some(name) = item
            .collection
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            match resolve_collection_name(state, Some(name)) {
                Ok(id) => id,
                Err(error) => {
                    report.push(index, "failed", None, Some(text), Some(item_error(error)));
                    continue;
                }
            }
        } else {
            default_collection_id
        };
        let existing = match collection_id {
            Some(collection_id) => state
                .storage
                .find_sentence_by_text_in_collection(&text, collection_id),
            None => state.storage.find_sentence_by_text(&text),
        }
        .map_err(|error| error.to_string())?;
        if let Some(existing) = existing {
            match update_sentence_translation(state, &existing, item).await {
                Ok((status, id, sentence_text, message)) => {
                    report.push(index, status, id, sentence_text, message)
                }
                Err(message) => report.push(
                    index,
                    "failed",
                    Some(existing.id),
                    Some(text),
                    Some(message),
                ),
            }
            continue;
        }

        let needs_manual_fallback =
            item.chunks.is_none() && (no_chunk || !state.chunker.available());
        let mut chunks = item.chunks.clone();
        if needs_manual_fallback {
            chunks = Some(vec![text.clone()]);
        }
        let payload = CreateSentence {
            text: text.clone(),
            translation: item.translation.clone(),
            voice: item.voice.clone(),
            speed: item.speed,
            collection_id,
            chunks,
            chunk_translations: item.chunk_translations.clone(),
        };
        let mut result = sentences::create(state, payload).await;
        if let Err(error) = &result {
            if error.code.as_deref() == Some("chunker_unavailable") && item.chunks.is_none() {
                let retry = CreateSentence {
                    text: text.clone(),
                    translation: item.translation.clone(),
                    voice: item.voice.clone(),
                    speed: item.speed,
                    collection_id,
                    chunks: Some(vec![text.clone()]),
                    chunk_translations: item.chunk_translations.clone(),
                };
                result = sentences::create(state, retry).await;
            }
        }
        match result {
            Ok(record) => report.push(index, "created", Some(record.id), Some(record.text), None),
            Err(error) => {
                let status = status_for_create_error(&error);
                report.push(index, status, None, Some(text), Some(error.detail))
            }
        }
    }
    Ok(report)
}

fn value_string(map: &Map<String, Value>, keys: &[&str]) -> Result<Option<String>, String> {
    for key in keys {
        if let Some(value) = map.get(*key) {
            return match value {
                Value::Null => Ok(None),
                Value::String(text) => Ok(Some(text.clone())),
                Value::Number(number) => Ok(Some(number.to_string())),
                _ => Err(format!("字段 {key} 必须是字符串。")),
            };
        }
    }
    Ok(None)
}

fn value_optional_string_list(
    map: &Map<String, Value>,
    keys: &[&str],
) -> Result<Option<Vec<String>>, String> {
    for key in keys {
        if let Some(value) = map.get(*key) {
            return match value {
                Value::Null => Ok(None),
                Value::Array(items) => {
                    let mut result = Vec::with_capacity(items.len());
                    for item in items {
                        match item {
                            Value::String(text) => result.push(text.clone()),
                            _ => return Err(format!("字段 {key} 必须是字符串数组。")),
                        }
                    }
                    Ok(Some(result))
                }
                _ => Err(format!("字段 {key} 必须是字符串数组。")),
            };
        }
    }
    Ok(None)
}

fn value_optional_translation_list(
    map: &Map<String, Value>,
    keys: &[&str],
) -> Result<Option<Vec<Option<String>>>, String> {
    for key in keys {
        if let Some(value) = map.get(*key) {
            return match value {
                Value::Null => Ok(None),
                Value::Array(items) => {
                    let mut result = Vec::with_capacity(items.len());
                    for item in items {
                        match item {
                            Value::String(text) => result.push(Some(text.clone())),
                            Value::Null => result.push(None),
                            _ => return Err(format!("字段 {key} 必须是字符串数组。")),
                        }
                    }
                    Ok(Some(result))
                }
                _ => Err(format!("字段 {key} 必须是字符串数组。")),
            };
        }
    }
    Ok(None)
}

fn parse_typed_list<T: serde::de::DeserializeOwned>(
    map: &Map<String, Value>,
    keys: &[&str],
) -> Result<Option<Vec<T>>, String> {
    for key in keys {
        if let Some(value) = map.get(*key) {
            return match value {
                Value::Null => Ok(None),
                Value::Array(_) => serde_json::from_value::<Vec<T>>(value.clone())
                    .map(Some)
                    .map_err(|error| format!("字段 {key} 格式无效：{error}")),
                _ => Err(format!("字段 {key} 必须是数组。")),
            };
        }
    }
    Ok(None)
}

fn parse_examples(values: Value) -> Result<Vec<WordExample>, String> {
    let Value::Array(items) = values else {
        return Err("字段 examples 必须是数组。".to_string());
    };
    let mut examples = Vec::with_capacity(items.len());
    for item in items {
        match item {
            Value::String(sentence) => examples.push(WordExample {
                sentence,
                translation: None,
            }),
            Value::Object(map) => {
                let sentence =
                    value_string(&map, &["sentence", "text", "example"])?.unwrap_or_default();
                let translation = value_string(&map, &["translation", "zh", "meaning"])?;
                examples.push(WordExample {
                    sentence,
                    translation,
                });
            }
            _ => return Err("字段 examples 的每一项必须是字符串或对象。".to_string()),
        }
    }
    Ok(examples)
}

fn parse_optional_examples(
    map: &Map<String, Value>,
    keys: &[&str],
) -> Result<Option<Vec<WordExample>>, String> {
    for key in keys {
        if let Some(value) = map.get(*key) {
            return match value {
                Value::Null => Ok(None),
                _ => parse_examples(value.clone()).map(Some),
            };
        }
    }
    Ok(None)
}

fn parse_word_item(value: &Value) -> Result<WordImportItem, String> {
    match value {
        Value::String(text) => Ok(WordImportItem {
            word: text.clone(),
            ..Default::default()
        }),
        Value::Object(map) => Ok(WordImportItem {
            word: value_string(
                map,
                &["word", "text", "phrase", "content", "display", "term"],
            )?
            .unwrap_or_default(),
            phonetic: value_string(map, &["phonetic", "ipa", "音标"])?,
            meaning: value_string(map, &["meaning", "definition", "translation", "释义"])?,
            inflections: parse_typed_list::<WordInflection>(map, &["inflections"])?,
            collocations: parse_typed_list::<WordCollocation>(map, &["collocations"])?,
            examples: parse_optional_examples(map, &["examples"])?,
            kind: value_string(map, &["kind", "type"])?,
            collection: value_string(
                map,
                &["collection", "collection_name", "collectionName", "deck"],
            )?,
        }),
        _ => Err("单词条目必须是字符串或对象。".to_string()),
    }
}

fn parse_sentence_item(value: &Value) -> Result<SentenceImportItem, String> {
    match value {
        Value::String(text) => Ok(SentenceImportItem {
            text: text.clone(),
            ..Default::default()
        }),
        Value::Object(map) => {
            let speed = match map.get("speed") {
                None | Some(Value::Null) => None,
                Some(Value::Number(number)) => Some(
                    number
                        .as_f64()
                        .ok_or_else(|| "字段 speed 必须是数字。".to_string())?,
                ),
                Some(_) => return Err("字段 speed 必须是数字。".to_string()),
            };
            Ok(SentenceImportItem {
                text: value_string(map, &["text", "sentence", "content", "en"])?
                    .unwrap_or_default(),
                translation: value_string(map, &["translation", "zh", "meaning", "中文"])?,
                voice: value_string(map, &["voice"])?,
                speed,
                chunks: value_optional_string_list(map, &["chunks"])?,
                chunk_translations: value_optional_translation_list(
                    map,
                    &["chunk_translations", "chunkTranslations"],
                )?,
                collection: value_string(
                    map,
                    &["collection", "collection_name", "collectionName", "deck"],
                )?,
            })
        }
        _ => Err("句子条目必须是字符串或对象。".to_string()),
    }
}

fn parse_json_items<T>(
    value: &Value,
    parse: fn(&Value) -> Result<T, String>,
    keys: &[&str],
) -> Result<Vec<T>, String> {
    match value {
        Value::Array(items) => items.iter().map(parse).collect(),
        Value::Object(map) => {
            for key in keys {
                if let Some(Value::Array(items)) = map.get(*key) {
                    return items.iter().map(parse).collect();
                }
            }
            Ok(vec![parse(value)?])
        }
        _ => Ok(vec![parse(value)?]),
    }
}

pub fn parse_word_value(value: &Value) -> Result<Vec<WordImportItem>, String> {
    parse_json_items(
        value,
        parse_word_item,
        &["items", "words", "phrases", "data"],
    )
}

pub fn parse_sentence_value(value: &Value) -> Result<Vec<SentenceImportItem>, String> {
    parse_json_items(value, parse_sentence_item, &["items", "sentences", "data"])
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum DataFormat {
    Json,
    Ndjson,
    Csv,
    Tsv,
    Text,
}

fn resolve_format(raw: &str, format: Option<&str>) -> Result<DataFormat, String> {
    match format
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.to_ascii_lowercase())
        .as_deref()
    {
        Some("json") => Ok(DataFormat::Json),
        Some("ndjson") | Some("jsonl") => Ok(DataFormat::Ndjson),
        Some("csv") => Ok(DataFormat::Csv),
        Some("tsv") | Some("tab") => Ok(DataFormat::Tsv),
        Some("text") | Some("txt") | Some("lines") => Ok(DataFormat::Text),
        Some("auto") | None => {
            let trimmed = raw.trim_start_matches('\u{feff}').trim_start();
            if trimmed.starts_with('[') {
                Ok(DataFormat::Json)
            } else if trimmed.starts_with('{') {
                if serde_json::from_str::<Value>(trimmed).is_ok() {
                    Ok(DataFormat::Json)
                } else {
                    Ok(DataFormat::Ndjson)
                }
            } else if raw
                .lines()
                .map(str::trim)
                .filter(|line| !line.is_empty() && !line.starts_with('#'))
                .any(|line| line.contains('\t'))
            {
                Ok(DataFormat::Tsv)
            } else {
                Ok(DataFormat::Text)
            }
        }
        Some(other) => Err(format!(
            "不支持的导入格式：{other}（支持 json、ndjson、csv、tsv、text）。"
        )),
    }
}

fn parse_delimited_line(line: &str, delimiter: char) -> Vec<String> {
    let mut cells = Vec::new();
    let mut current = String::new();
    let mut chars = line.chars().peekable();
    let mut in_quotes = false;
    while let Some(character) = chars.next() {
        if in_quotes {
            if character == '"' {
                if chars.peek() == Some(&'"') {
                    current.push('"');
                    chars.next();
                } else {
                    in_quotes = false;
                }
            } else {
                current.push(character);
            }
        } else if character == '"' && current.is_empty() {
            in_quotes = true;
        } else if character == delimiter {
            cells.push(std::mem::take(&mut current));
        } else {
            current.push(character);
        }
    }
    cells.push(current);
    cells
        .into_iter()
        .map(|cell| cell.trim().to_string())
        .collect()
}

fn header_index(cells: &[String], names: &[&str]) -> Option<usize> {
    let headers: Vec<String> = cells
        .iter()
        .map(|cell| cell.trim().to_ascii_lowercase().replace(' ', "_"))
        .collect();
    for name in names {
        if let Some(index) = headers.iter().position(|header| header == name) {
            return Some(index);
        }
    }
    None
}

fn header_looks_like_table(cells: &[String], names: &[&str]) -> bool {
    header_index(cells, names).is_some()
}

fn clean_cell(cells: &[String], index: Option<usize>) -> Option<String> {
    let index = index?;
    let value = cells.get(index)?.trim();
    if value.is_empty() {
        None
    } else {
        Some(value.to_string())
    }
}

fn parse_table_words(
    raw: &str,
    delimiter: char,
    explicit_table: bool,
) -> Result<Vec<WordImportItem>, String> {
    let lines: Vec<&str> = raw
        .trim_start_matches('\u{feff}')
        .lines()
        .map(|line| line.trim_end_matches('\r'))
        .filter(|line| {
            let trimmed = line.trim();
            !trimmed.is_empty() && !trimmed.starts_with('#')
        })
        .collect();
    if lines.is_empty() {
        return Ok(Vec::new());
    }
    let first = parse_delimited_line(lines[0], delimiter);
    let known_headers = [
        "word",
        "text",
        "phrase",
        "content",
        "meaning",
        "definition",
        "translation",
        "phonetic",
        "ipa",
        "kind",
        "type",
        "collection",
        "deck",
        "inflections",
        "collocations",
        "examples",
    ];
    let has_header =
        (explicit_table || first.len() > 1) && header_looks_like_table(&first, &known_headers);
    let (header, rows) = if has_header {
        (Some(first.clone()), &lines[1..])
    } else {
        (None, &lines[..])
    };
    let mut items = Vec::new();
    for line in rows {
        let cells = parse_delimited_line(line, delimiter);
        if header.is_none() && cells.len() == 1 && line.trim().starts_with('{') {
            if let Ok(value) = serde_json::from_str::<Value>(line.trim()) {
                if let Ok(item) = parse_word_item(&value) {
                    items.push(item);
                    continue;
                }
            }
        }
        let item = if let Some(header) = header.as_deref() {
            let word_idx = header_index(
                header,
                &["word", "text", "phrase", "content", "display", "term"],
            )
            .unwrap_or(0);
            let meaning_idx =
                header_index(header, &["meaning", "definition", "translation", "释义"]);
            let phonetic_idx = header_index(header, &["phonetic", "ipa", "音标"]);
            let kind_idx = header_index(header, &["kind", "type"]);
            let collection_idx = header_index(
                header,
                &["collection", "collection_name", "collections", "deck"],
            );
            let inflections_idx = header_index(header, &["inflections"]);
            let collocations_idx = header_index(header, &["collocations"]);
            let examples_idx = header_index(header, &["examples"]);
            let parse_json_cell = |index: Option<usize>, label: &str| -> Result<Value, String> {
                let Some(value) = clean_cell(&cells, index) else {
                    return Ok(Value::Null);
                };
                serde_json::from_str::<Value>(&value)
                    .map_err(|error| format!("{label} 列不是有效的 JSON：{error}"))
            };
            let inflections = match parse_json_cell(inflections_idx, "inflections")? {
                Value::Null => None,
                value => Some(
                    serde_json::from_value::<Vec<WordInflection>>(value)
                        .map_err(|error| format!("inflections 格式无效：{error}"))?,
                ),
            };
            let collocations = match parse_json_cell(collocations_idx, "collocations")? {
                Value::Null => None,
                value => Some(
                    serde_json::from_value::<Vec<WordCollocation>>(value)
                        .map_err(|error| format!("collocations 格式无效：{error}"))?,
                ),
            };
            let examples = match parse_json_cell(examples_idx, "examples")? {
                Value::Null => None,
                value => Some(parse_examples(value)?),
            };
            WordImportItem {
                word: clean_cell(&cells, Some(word_idx)).unwrap_or_default(),
                meaning: clean_cell(&cells, meaning_idx),
                phonetic: clean_cell(&cells, phonetic_idx),
                kind: clean_cell(&cells, kind_idx),
                collection: clean_cell(&cells, collection_idx),
                inflections,
                collocations,
                examples,
            }
        } else {
            WordImportItem {
                word: clean_cell(&cells, Some(0)).unwrap_or_default(),
                meaning: clean_cell(&cells, Some(1)),
                phonetic: clean_cell(&cells, Some(2)),
                kind: clean_cell(&cells, Some(3)),
                collection: clean_cell(&cells, Some(4)),
                ..Default::default()
            }
        };
        if !item.word.trim().is_empty() || has_header {
            items.push(item);
        }
    }
    Ok(items)
}

fn parse_table_sentences(
    raw: &str,
    delimiter: char,
    explicit_table: bool,
) -> Result<Vec<SentenceImportItem>, String> {
    let lines: Vec<&str> = raw
        .trim_start_matches('\u{feff}')
        .lines()
        .map(|line| line.trim_end_matches('\r'))
        .filter(|line| {
            let trimmed = line.trim();
            !trimmed.is_empty() && !trimmed.starts_with('#')
        })
        .collect();
    if lines.is_empty() {
        return Ok(Vec::new());
    }
    let first = parse_delimited_line(lines[0], delimiter);
    let known_headers = [
        "text",
        "sentence",
        "content",
        "translation",
        "zh",
        "voice",
        "speed",
        "collection",
        "deck",
        "chunks",
        "chunk_translations",
    ];
    let has_header =
        (explicit_table || first.len() > 1) && header_looks_like_table(&first, &known_headers);
    let (header, rows) = if has_header {
        (Some(first.clone()), &lines[1..])
    } else {
        (None, &lines[..])
    };
    let mut items = Vec::new();
    for line in rows {
        let cells = parse_delimited_line(line, delimiter);
        if header.is_none() && cells.len() == 1 && line.trim().starts_with('{') {
            if let Ok(value) = serde_json::from_str::<Value>(line.trim()) {
                if let Ok(item) = parse_sentence_item(&value) {
                    items.push(item);
                    continue;
                }
            }
        }
        let item = if let Some(header) = header.as_deref() {
            let text_idx =
                header_index(header, &["text", "sentence", "content", "en"]).unwrap_or(0);
            let translation_idx = header_index(header, &["translation", "zh", "meaning", "中文"]);
            let voice_idx = header_index(header, &["voice"]);
            let speed_idx = header_index(header, &["speed"]);
            let collection_idx = header_index(header, &["collection", "collection_name", "deck"]);
            let chunks_idx = header_index(header, &["chunks"]);
            let chunk_translations_idx =
                header_index(header, &["chunk_translations", "chunktranslations"]);
            let speed = match clean_cell(&cells, speed_idx) {
                None => None,
                Some(value) => Some(
                    value
                        .parse::<f64>()
                        .map_err(|_| format!("speed 列不是有效的数字：{value}"))?,
                ),
            };
            let parse_json_list_cell = |index: Option<usize>| -> Result<Option<Value>, String> {
                let Some(value) = clean_cell(&cells, index) else {
                    return Ok(None);
                };
                if value.starts_with('[') {
                    let parsed = serde_json::from_str::<Value>(&value)
                        .map_err(|error| format!("数组列不是有效的 JSON：{error}"))?;
                    Ok(Some(parsed))
                } else {
                    let parts: Vec<Value> = value
                        .split('|')
                        .map(|part| Value::String(part.trim().to_string()))
                        .collect();
                    Ok(Some(Value::Array(parts)))
                }
            };
            let chunks = match parse_json_list_cell(chunks_idx)? {
                None => None,
                Some(value) => Some(
                    serde_json::from_value::<Vec<String>>(value)
                        .map_err(|error| format!("chunks 格式无效：{error}"))?,
                ),
            };
            let chunk_translations = match parse_json_list_cell(chunk_translations_idx)? {
                None => None,
                Some(value) => Some(
                    serde_json::from_value::<Vec<Option<String>>>(value)
                        .map_err(|error| format!("chunk_translations 格式无效：{error}"))?,
                ),
            };
            SentenceImportItem {
                text: clean_cell(&cells, Some(text_idx)).unwrap_or_default(),
                translation: clean_cell(&cells, translation_idx),
                voice: clean_cell(&cells, voice_idx),
                speed,
                chunks,
                chunk_translations,
                collection: clean_cell(&cells, collection_idx),
            }
        } else {
            SentenceImportItem {
                text: clean_cell(&cells, Some(0)).unwrap_or_default(),
                translation: clean_cell(&cells, Some(1)),
                collection: clean_cell(&cells, Some(2)),
                ..Default::default()
            }
        };
        if !item.text.trim().is_empty() || has_header {
            items.push(item);
        }
    }
    Ok(items)
}

fn parse_ndjson<T>(raw: &str, parse: fn(&Value) -> Result<T, String>) -> Result<Vec<T>, String> {
    let mut items = Vec::new();
    for (index, line) in raw.lines().enumerate() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let value: Value = serde_json::from_str(trimmed)
            .map_err(|error| format!("第 {} 行不是有效的 JSON：{error}", index + 1))?;
        items.push(parse(&value)?);
    }
    Ok(items)
}

fn parse_source_words(raw: &str, format: Option<&str>) -> Result<Vec<WordImportItem>, String> {
    match resolve_format(raw, format)? {
        DataFormat::Json => {
            let value: Value = serde_json::from_str(raw.trim_start_matches('\u{feff}'))
                .map_err(|error| format!("JSON 解析失败：{error}"))?;
            parse_word_value(&value)
        }
        DataFormat::Ndjson => parse_ndjson(raw, parse_word_item),
        DataFormat::Csv => parse_table_words(raw, ',', true),
        DataFormat::Tsv => parse_table_words(raw, '\t', true),
        DataFormat::Text => {
            if raw
                .lines()
                .map(str::trim)
                .filter(|line| !line.is_empty() && !line.starts_with('#'))
                .any(|line| line.contains('\t'))
            {
                parse_table_words(raw, '\t', true)
            } else {
                parse_table_words(raw, '\t', false)
            }
        }
    }
}

fn parse_source_sentences(
    raw: &str,
    format: Option<&str>,
) -> Result<Vec<SentenceImportItem>, String> {
    match resolve_format(raw, format)? {
        DataFormat::Json => {
            let value: Value = serde_json::from_str(raw.trim_start_matches('\u{feff}'))
                .map_err(|error| format!("JSON 解析失败：{error}"))?;
            parse_sentence_value(&value)
        }
        DataFormat::Ndjson => parse_ndjson(raw, parse_sentence_item),
        DataFormat::Csv => parse_table_sentences(raw, ',', true),
        DataFormat::Tsv => parse_table_sentences(raw, '\t', true),
        DataFormat::Text => {
            if raw
                .lines()
                .map(str::trim)
                .filter(|line| !line.is_empty() && !line.starts_with('#'))
                .any(|line| line.contains('\t'))
            {
                parse_table_sentences(raw, '\t', true)
            } else {
                parse_table_sentences(raw, '\t', false)
            }
        }
    }
}

pub fn parse_word_source(raw: &str, format: Option<&str>) -> Result<Vec<WordImportItem>, String> {
    parse_source_words(raw, format)
}

pub fn parse_sentence_source(
    raw: &str,
    format: Option<&str>,
) -> Result<Vec<SentenceImportItem>, String> {
    parse_source_sentences(raw, format)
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

    fn setup() -> (tempfile::TempDir, AppState) {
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
        (dir, state)
    }

    #[test]
    fn parses_word_formats() {
        let json = r#"[
            {"word": "apple", "meaning": "苹果", "phonetic": "/ˈæpəl/"},
            "banana",
            {"text": "look forward to", "kind": "phrase", "meaning": "期待"}
        ]"#;
        let items = parse_word_source(json, Some("json")).expect("json");
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].meaning.as_deref(), Some("苹果"));
        assert_eq!(items[2].kind.as_deref(), Some("phrase"));

        let csv = "word,meaning,phonetic\napple,苹果,/ˈæpəl/\nbanana,香蕉,\n";
        let items = parse_word_source(csv, Some("csv")).expect("csv");
        assert_eq!(items.len(), 2);
        assert_eq!(items[1].word, "banana");
        assert_eq!(items[1].phonetic, None);

        let text = "apple\t苹果\nbanana\n# comment\n";
        let items = parse_word_source(text, Some("text")).expect("text");
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].meaning.as_deref(), Some("苹果"));
        assert_eq!(items[1].meaning, None);

        let ndjson = "{\"word\":\"one\"}\n{\"phrase\":\"look up\",\"meaning\":\"查阅\"}\n";
        let items = parse_word_source(ndjson, Some("ndjson")).expect("ndjson");
        assert_eq!(items.len(), 2);
        assert_eq!(items[1].word, "look up");
    }

    #[test]
    fn parses_sentence_formats() {
        let json = r#"[
            {"text": "I like apples.", "translation": "我喜欢苹果。", "chunks": ["I like", "apples."]},
            "Hello."
        ]"#;
        let items = parse_sentence_source(json, Some("json")).expect("json");
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].chunks.as_deref().unwrap()[0], "I like");
        assert_eq!(items[1].text, "Hello.");

        let tsv = "text\ttranslation\nI like apples.\t我喜欢苹果。\nHello.\t你好。\n";
        let items = parse_sentence_source(tsv, Some("tsv")).expect("tsv");
        assert_eq!(items.len(), 2);
        assert_eq!(items[1].translation.as_deref(), Some("你好。"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn imports_words_and_phrases_idempotently() {
        let (_dir, state) = setup();
        let items = parse_word_source(
            r#"["apple", {"word": "look forward to", "meaning": "期待"}]"#,
            Some("json"),
        )
        .expect("parse");
        let report = import_words(&state, items, "word", Some("Deck".to_string()))
            .await
            .expect("import");
        assert_eq!(report.created, 2);
        assert_eq!(report.failed, 0);
        let collection_id = find_collection_id(&state, "Deck")
            .expect("find")
            .expect("collection");
        let listed = words::list(&state, None, Some(collection_id), None).expect("list");
        assert_eq!(listed.len(), 2);

        let again = import_words(
            &state,
            vec![WordImportItem {
                word: "Apple".to_string(),
                meaning: Some("苹果".to_string()),
                ..Default::default()
            }],
            "word",
            Some("Deck".to_string()),
        )
        .await
        .expect("again");
        assert_eq!(again.updated, 1);
        assert_eq!(again.created, 0);
        let word = state
            .storage
            .get_word_by_text("apple")
            .expect("lookup")
            .expect("word");
        assert_eq!(word.meaning.as_deref(), Some("苹果"));
        assert_eq!(word.collection_id, Some(collection_id));

        let duplicate = import_words(
            &state,
            vec![WordImportItem {
                word: "apple".to_string(),
                ..Default::default()
            }],
            "word",
            Some("Deck".to_string()),
        )
        .await
        .expect("duplicate");
        assert_eq!(duplicate.skipped, 1);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn imports_sentences_without_model_and_skips_duplicates() {
        let (_dir, state) = setup();
        let items = parse_sentence_source(
            r#"[{"text": "  I like apples.  ", "translation": "我喜欢苹果。"}, "Hello."]"#,
            Some("json"),
        )
        .expect("parse");
        let report = import_sentences(&state, items, Some("Oral".to_string()), false)
            .await
            .expect("import");
        assert_eq!(report.created, 2);
        assert_eq!(report.failed, 0);
        let sentences = sentences::list(&state).expect("list");
        assert_eq!(sentences.len(), 2);
        let apple = sentences
            .iter()
            .find(|sentence| sentence.text == "I like apples.")
            .expect("sentence");
        assert_eq!(apple.chunks.len(), 1);
        assert_eq!(apple.translation.as_deref(), Some("我喜欢苹果。"));

        let again = import_sentences(
            &state,
            vec![SentenceImportItem {
                text: "I like apples.".to_string(),
                translation: Some("我爱苹果。".to_string()),
                ..Default::default()
            }],
            Some("Oral".to_string()),
            false,
        )
        .await
        .expect("again");
        assert_eq!(again.updated, 1);
        let updated = sentences::get(&state, apple.id).expect("get");
        assert_eq!(updated.translation.as_deref(), Some("我爱苹果。"));
    }
}
