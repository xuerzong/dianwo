use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::config::normalise_whitespace;
use crate::error::ApiError;
use crate::json_fields::{
    field_optional_string_list, field_string, field_string_list, field_upos, json_object,
};
use crate::state::AppState;
use crate::storage::types::*;
use crate::storage::{ContentPatch, NewContent, StorageError};
use crate::util::now_iso;
use crate::validate::{validate_rating, validate_str_len};

use super::ensure_collection;
use super::nlp::request_chunks;
use super::types::{CreateContent, PracticeRequest};

fn parse_kind(value: &str) -> Result<ContentKind, ApiError> {
    ContentKind::parse(value)
        .ok_or_else(|| ApiError::validation("内容类型只能是 word、phrase 或 sentence。"))
}

fn normalize_optional(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn normalize_optional_string(value: Option<String>) -> Option<String> {
    value
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn normalize_upos(values: Vec<String>) -> Result<Option<String>, ApiError> {
    if values.len() > 8 {
        return Err(ApiError::validation("词性数量不能超过 8 个。"));
    }
    for value in &values {
        validate_str_len(value, 0, 32, "词性")?;
    }
    let mut result: Vec<String> = Vec::new();
    for value in values {
        let trimmed = value.trim();
        if !trimmed.is_empty() && !result.iter().any(|existing| existing == trimmed) {
            result.push(trimmed.to_string());
        }
    }
    if result.is_empty() {
        Ok(None)
    } else {
        Ok(Some(result.join(", ")))
    }
}

fn validate_senses(senses: &[WordSense]) -> Result<(), ApiError> {
    if senses.len() > 20 {
        return Err(ApiError::validation("词性释义数量不能超过 20 个。"));
    }
    for sense in senses {
        validate_str_len(&sense.upos, 1, 32, "词性")?;
        validate_str_len(&sense.translation, 1, 1000, "释义")?;
        if sense.phrases.len() > 50 {
            return Err(ApiError::validation("短语数量不能超过 50 个。"));
        }
        for phrase in &sense.phrases {
            validate_str_len(&phrase.phrase, 1, 200, "短语")?;
            validate_str_len(&phrase.translation, 1, 1000, "短语释义")?;
            if phrase.examples.len() > 20 {
                return Err(ApiError::validation("例句数量不能超过 20 个。"));
            }
            for example in &phrase.examples {
                validate_str_len(&example.sentence, 1, 500, "例句")?;
            }
        }
    }
    Ok(())
}

fn apply_chunk_translations(chunks: &mut [Chunk], values: &[Option<String>]) {
    for (chunk, value) in chunks.iter_mut().zip(values.iter()) {
        chunk.translation = value
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);
    }
}

fn parse_typed_list<T: DeserializeOwned>(
    fields: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Option<Vec<T>>, ApiError> {
    if !fields.contains_key(key) {
        return Ok(None);
    }
    if fields.get(key).is_some_and(Value::is_null) {
        return Ok(Some(Vec::new()));
    }
    crate::json_fields::field_typed_list::<T>(fields, key)
}

fn normalize_collection_ids(ids: Vec<i64>) -> Vec<i64> {
    let mut result = Vec::new();
    for id in ids {
        if !result.contains(&id) {
            result.push(id);
        }
    }
    result
}

fn ensure_collections(state: &AppState, collection_ids: &[i64]) -> Result<(), ApiError> {
    for collection_id in collection_ids {
        ensure_collection(state, Some(*collection_id))?;
    }
    Ok(())
}

pub fn list(
    state: &AppState,
    query: Option<String>,
    collection_id: Option<i64>,
    kind: Option<String>,
) -> Result<Vec<Content>, ApiError> {
    let kind = match kind.as_deref() {
        None => None,
        Some(value) => Some(parse_kind(value)?),
    };
    Ok(state
        .storage
        .list_contents(query.as_deref(), collection_id, kind, 500)?)
}

pub fn stats(state: &AppState, kind: Option<String>) -> Result<ContentStats, ApiError> {
    let kind = match kind.as_deref() {
        None => None,
        Some(value) => Some(parse_kind(value)?),
    };
    Ok(state.storage.content_stats(kind)?)
}

pub fn get(state: &AppState, content_id: i64) -> Result<Content, ApiError> {
    state
        .storage
        .get_content(content_id)?
        .ok_or_else(|| ApiError::not_found("内容不存在。"))
}

fn create_lexical(
    state: &AppState,
    kind: ContentKind,
    payload: CreateContent,
) -> Result<Content, ApiError> {
    validate_str_len(&payload.text, 1, 100, "单词")?;
    if let Some(phonetic) = payload.phonetic.as_deref() {
        validate_str_len(phonetic, 0, 100, "音标")?;
    }
    if let Some(translation) = payload.translation.as_deref() {
        validate_str_len(translation, 0, 1000, "释义")?;
    }
    let upos_provided = payload.upos.is_some();
    let upos = match payload.upos {
        Some(value) => normalize_upos(value.values())?,
        None => None,
    };
    let senses_provided = payload.senses.is_some();
    let senses = payload.senses.unwrap_or_default();
    validate_senses(&senses)?;
    let word = payload.text.trim().to_string();
    if word.is_empty() {
        return Err(ApiError::bad_request("单词不能为空。"));
    }
    let collection_ids = normalize_collection_ids(payload.collection_ids.unwrap_or_default());
    ensure_collections(state, &collection_ids)?;
    let mut translation = normalize_optional(payload.translation.as_deref());
    if translation.is_none() && !senses.is_empty() {
        let joined = senses
            .iter()
            .map(|sense| sense.translation.trim())
            .filter(|value| !value.is_empty())
            .collect::<Vec<_>>()
            .join("；");
        translation = normalize_optional(Some(joined.as_str()));
    }
    let has_details = payload.phonetic.is_some()
        || payload.translation.is_some()
        || upos_provided
        || senses_provided
        || payload.language.is_some()
        || payload.inflections.is_some()
        || payload.collocations.is_some()
        || payload.examples.is_some();

    for collection_id in &collection_ids {
        if state
            .storage
            .content_exists_in_collection(kind, &word, *collection_id, None)?
        {
            return Err(StorageError::DuplicateInCollection {
                kind: kind.as_str().to_string(),
                text: word,
            }
            .into());
        }
    }

    let meta = ContentMeta {
        language: Some(
            normalize_optional(payload.language.as_deref()).unwrap_or_else(|| "en".to_string()),
        ),
        phonetic: normalize_optional(payload.phonetic.as_deref()),
        upos,
        senses,
        generated_at: has_details.then(now_iso),
        inflections: payload.inflections.unwrap_or_default(),
        collocations: payload.collocations.unwrap_or_default(),
        examples: payload.examples.unwrap_or_default(),
        ..Default::default()
    };
    Ok(state.storage.create_content(NewContent {
        kind,
        text: &word,
        translation: translation.as_deref(),
        collection_ids: &collection_ids,
        meta: &meta,
    })?)
}

async fn create_sentence(state: &AppState, payload: CreateContent) -> Result<Content, ApiError> {
    validate_str_len(&payload.text, 1, 500, "句子")?;
    if let Some(translation) = payload.translation.as_deref() {
        validate_str_len(translation, 0, 1000, "翻译")?;
    }
    if let Some(chunks) = payload.chunks.as_ref() {
        if chunks.len() > 100 {
            return Err(ApiError::validation("分块数量不能超过 100。"));
        }
    }
    if let Some(values) = payload.chunk_translations.as_ref() {
        if values.len() > 100 {
            return Err(ApiError::validation("分块翻译数量不能超过 100。"));
        }
    }
    let text = normalise_whitespace(&payload.text);
    let collection_ids = normalize_collection_ids(payload.collection_ids.unwrap_or_default());
    ensure_collections(state, &collection_ids)?;
    for collection_id in &collection_ids {
        if state.storage.content_exists_in_collection(
            ContentKind::Sentence,
            &text,
            *collection_id,
            None,
        )? {
            return Err(StorageError::DuplicateInCollection {
                kind: "sentence".to_string(),
                text: text.clone(),
            }
            .into());
        }
    }
    let (mut chunks, units) = request_chunks(state, &text, payload.chunks).await?;
    let translation = normalize_optional(payload.translation.as_deref());
    if !chunks.is_empty() {
        if let Some(values) = payload.chunk_translations.as_deref() {
            if values.len() == chunks.len() {
                apply_chunk_translations(&mut chunks, values);
            }
        }
    }
    let meta = ContentMeta {
        chunks,
        units,
        ..Default::default()
    };
    Ok(state.storage.create_content(NewContent {
        kind: ContentKind::Sentence,
        text: &text,
        translation: translation.as_deref(),
        collection_ids: &collection_ids,
        meta: &meta,
    })?)
}

pub async fn create(state: &AppState, payload: CreateContent) -> Result<Content, ApiError> {
    let kind = parse_kind(&payload.kind)?;
    match kind {
        ContentKind::Sentence => create_sentence(state, payload).await,
        ContentKind::Word | ContentKind::Phrase => create_lexical(state, kind, payload),
    }
}

pub async fn update(
    state: &AppState,
    content_id: i64,
    payload: Value,
) -> Result<Content, ApiError> {
    let fields = json_object(payload)?;
    let current = state
        .storage
        .get_content(content_id)?
        .ok_or_else(|| ApiError::not_found("内容不存在。"))?;
    let raw_text = field_string(&fields, "text")?;
    let text = if let Some(value) = raw_text {
        if current.kind == ContentKind::Sentence {
            validate_str_len(&value, 1, 500, "句子")?;
            Some(normalise_whitespace(&value))
        } else {
            validate_str_len(&value, 1, 100, "单词")?;
            let trimmed = value.trim().to_string();
            if trimmed.is_empty() {
                return Err(ApiError::bad_request("单词不能为空。"));
            }
            Some(trimmed)
        }
    } else {
        None
    };
    let translation_value = field_string(&fields, "translation")?;
    if let Some(value) = translation_value.as_deref() {
        validate_str_len(value, 0, 1000, "翻译/释义")?;
    }
    let collection_ids = if fields.contains_key("collection_ids") {
        let ids = parse_typed_list::<i64>(&fields, "collection_ids")?.unwrap_or_default();
        let ids = normalize_collection_ids(ids);
        ensure_collections(state, &ids)?;
        Some(ids)
    } else {
        None
    };
    let collections_changed = collection_ids.is_some();

    if current.kind == ContentKind::Sentence {
        return update_sentence(
            state,
            current,
            fields,
            text,
            translation_value,
            collection_ids,
            collections_changed,
        )
        .await;
    }

    let translation_changed = fields.contains_key("translation");
    let translation = normalize_optional(translation_value.as_deref());
    let mut meta = current.meta.clone();
    let mut meta_changed = false;
    if fields.contains_key("phonetic") {
        let phonetic = field_string(&fields, "phonetic")?;
        if let Some(value) = phonetic.as_deref() {
            validate_str_len(value, 0, 100, "音标")?;
        }
        meta.phonetic = normalize_optional_string(phonetic);
        meta_changed = true;
    }
    if fields.contains_key("upos") {
        let upos = field_upos(&fields, "upos")?;
        meta.upos = normalize_upos(upos.unwrap_or_default())?;
        meta_changed = true;
    }
    if let Some(senses) = parse_typed_list::<WordSense>(&fields, "senses")? {
        validate_senses(&senses)?;
        meta.senses = senses;
        meta_changed = true;
    }
    if fields.contains_key("language") {
        let language = field_string(&fields, "language")?;
        meta.language = normalize_optional_string(language).or_else(|| Some("en".to_string()));
        meta_changed = true;
    }
    if let Some(inflections) = parse_typed_list::<WordInflection>(&fields, "inflections")? {
        meta.inflections = inflections;
        meta_changed = true;
    }
    if let Some(collocations) = parse_typed_list::<WordCollocation>(&fields, "collocations")? {
        meta.collocations = collocations;
        meta_changed = true;
    }
    if let Some(examples) = parse_typed_list::<WordExample>(&fields, "examples")? {
        meta.examples = examples;
        meta_changed = true;
    }

    state
        .storage
        .update_content(
            content_id,
            ContentPatch {
                text,
                translation,
                translation_changed,
                collection_ids,
                meta: meta_changed.then_some(meta),
            },
        )?
        .ok_or_else(|| ApiError::not_found("内容不存在。"))
}

#[allow(clippy::too_many_arguments)]
async fn update_sentence(
    state: &AppState,
    current: Content,
    fields: serde_json::Map<String, Value>,
    text: Option<String>,
    translation_value: Option<String>,
    collection_ids: Option<Vec<i64>>,
    collections_changed: bool,
) -> Result<Content, ApiError> {
    let manual_chunks = field_string_list(&fields, "chunks")?;
    if let Some(values) = manual_chunks.as_ref() {
        if values.len() > 100 {
            return Err(ApiError::validation("分块数量不能超过 100。"));
        }
    }
    let chunk_translations = field_optional_string_list(&fields, "chunk_translations")?;
    if let Some(values) = chunk_translations.as_ref() {
        if values.len() > 100 {
            return Err(ApiError::validation("分块翻译数量不能超过 100。"));
        }
    }
    let text_changed = text.as_deref().is_some_and(|value| value != current.text);
    let next_text = text.clone().unwrap_or_else(|| current.text.clone());
    let current_collection_ids: Vec<i64> = current
        .collections
        .iter()
        .map(|collection| collection.id)
        .collect();
    let next_collection_ids = collection_ids
        .clone()
        .unwrap_or_else(|| current_collection_ids.clone());
    if text_changed || collections_changed {
        for collection_id in &next_collection_ids {
            if state.storage.content_exists_in_collection(
                ContentKind::Sentence,
                &next_text,
                *collection_id,
                Some(current.id),
            )? {
                return Err(StorageError::DuplicateInCollection {
                    kind: "sentence".to_string(),
                    text: next_text,
                }
                .into());
            }
        }
    }

    let mut chunks_for_patch: Option<Vec<Chunk>> = None;
    let mut units_for_patch: Option<Vec<Unit>> = None;
    let source_text_for_manual = text.clone().unwrap_or_else(|| current.text.clone());
    if let Some(manual) = manual_chunks {
        let (chunks, units) = request_chunks(state, &source_text_for_manual, Some(manual)).await?;
        chunks_for_patch = Some(chunks);
        units_for_patch = Some(units);
    } else if text_changed {
        if let Some(new_text) = text.as_deref() {
            let (chunks, units) = request_chunks(state, new_text, None).await?;
            chunks_for_patch = Some(chunks);
            units_for_patch = Some(units);
        }
    }

    let translation_changed = fields.contains_key("translation");
    let mut translation_for_patch: Option<String> = None;
    let mut translation_changed_flag = translation_changed;
    if translation_changed {
        translation_for_patch = normalize_optional(translation_value.as_deref());
    } else if text_changed {
        translation_changed_flag = true;
    }

    if let Some(values) = chunk_translations.as_deref() {
        let source_chunks = chunks_for_patch
            .clone()
            .unwrap_or_else(|| current.meta.chunks.clone());
        if values.len() == source_chunks.len() {
            let mut updated = source_chunks;
            apply_chunk_translations(&mut updated, values);
            chunks_for_patch = Some(updated);
        }
    }

    let mut meta = current.meta.clone();
    if let Some(chunks) = chunks_for_patch {
        meta.chunks = chunks;
    }
    if let Some(units) = units_for_patch {
        meta.units = units;
    }
    state
        .storage
        .update_content(
            current.id,
            ContentPatch {
                text,
                translation: translation_for_patch,
                translation_changed: translation_changed_flag,
                collection_ids,
                meta: Some(meta),
            },
        )?
        .ok_or_else(|| ApiError::not_found("内容不存在。"))
}

pub fn delete(state: &AppState, content_id: i64) -> Result<(), ApiError> {
    if state.storage.delete_content(content_id)? {
        Ok(())
    } else {
        Err(ApiError::not_found("内容不存在。"))
    }
}

pub fn put_card(state: &AppState, content_id: i64) -> Result<Content, ApiError> {
    state
        .storage
        .put_content_card(content_id)?
        .ok_or_else(|| ApiError::not_found("内容不存在。"))
}

pub fn delete_card(state: &AppState, content_id: i64) -> Result<(), ApiError> {
    let _ = state.storage.delete_content_card(content_id)?;
    Ok(())
}

pub fn create_review(state: &AppState, content_id: i64, rating: i64) -> Result<Content, ApiError> {
    validate_rating(rating)?;
    state
        .storage
        .create_content_review(content_id, rating)?
        .ok_or_else(|| ApiError::not_found("内容不存在。"))
}

pub fn record_practice(
    state: &AppState,
    content_id: i64,
    payload: PracticeRequest,
) -> Result<Content, ApiError> {
    if let Some(accuracy) = payload.accuracy {
        if !accuracy.is_finite() || !(0.0..=1.0).contains(&accuracy) {
            return Err(ApiError::validation("正确率需在 0.0 到 1.0 之间。"));
        }
    }
    if let Some(duration) = payload.duration_seconds {
        if !duration.is_finite() || duration < 0.0 {
            return Err(ApiError::validation("练习时长不能为负数。"));
        }
    }
    state
        .storage
        .record_practice(content_id, payload.accuracy, payload.duration_seconds)?
        .ok_or_else(|| ApiError::not_found("内容不存在。"))
}

#[cfg(test)]
mod tests {
    use crate::services::contents;
    use crate::services::test_support::*;
    use crate::services::types::{CreateContent, PracticeRequest};
    use crate::storage::types::{ContentKind, WordCollocation};
    use serde_json::json;

    fn lexical_payload(word: &str, kind: &str, collection_id: Option<i64>) -> CreateContent {
        CreateContent {
            kind: kind.to_string(),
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
        }
    }

    fn sentence_payload(text: &str, collection_id: Option<i64>) -> CreateContent {
        CreateContent {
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
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn lexical_create_update_cards_and_delete() {
        let ctx = setup().await;
        let state = &ctx.state;
        let collection_id = create_collection(state, "Deck");
        let other_id = create_collection(state, "Other");

        let created = contents::create(
            state,
            CreateContent {
                text: "  apple  ".to_string(),
                phonetic: Some("/ˈæpəl/".to_string()),
                translation: Some(" 苹果 ".to_string()),
                collocations: Some(vec![WordCollocation {
                    phrase: "eat an apple".to_string(),
                    meaning: Some("吃苹果".to_string()),
                    example: Some("I eat an apple.".to_string()),
                    example_translation: Some("我吃一个苹果。".to_string()),
                    examples: vec![],
                }]),
                collection_ids: Some(vec![collection_id, other_id]),
                ..lexical_payload("apple", "word", Some(collection_id))
            },
        )
        .await
        .expect("create");
        assert_eq!(created.kind, ContentKind::Word);
        assert_eq!(created.text, "apple");
        assert_eq!(created.translation.as_deref(), Some("苹果"));
        assert_eq!(created.meta.phonetic.as_deref(), Some("/ˈæpəl/"));
        assert_eq!(created.meta.collocations[0].phrase, "eat an apple");
        assert_eq!(
            created
                .collections
                .iter()
                .map(|collection| collection.id)
                .collect::<Vec<_>>(),
            vec![collection_id, other_id]
        );
        assert_eq!(created.collections[0].name, "Deck");
        assert!(created.meta.generated_at.is_some());
        assert_eq!(created.reviews.as_deref(), Some(&[][..]));
        let word_id = created.id;

        let duplicate = expect_err(
            contents::create(
                state,
                CreateContent {
                    collection_ids: Some(vec![collection_id]),
                    ..lexical_payload("Apple", "word", Some(collection_id))
                },
            )
            .await,
        );
        assert_eq!(duplicate.status, 409);
        assert_eq!(duplicate.code.as_deref(), Some("duplicate_in_collection"));
        assert!(duplicate.detail.contains("单词"));

        let blank = expect_err(contents::create(state, lexical_payload("   ", "word", None)).await);
        assert_eq!(blank.status, 400);

        let bad_kind = expect_err(
            contents::create(
                state,
                CreateContent {
                    kind: "other".to_string(),
                    ..lexical_payload("ok", "word", None)
                },
            )
            .await,
        );
        assert_eq!(bad_kind.status, 422);

        let third_id = create_collection(state, "Third");
        let linked = contents::create(
            state,
            CreateContent {
                collection_ids: Some(vec![third_id]),
                ..lexical_payload("apple", "word", Some(third_id))
            },
        )
        .await
        .expect("same word in another collection");
        assert_ne!(linked.id, word_id);
        assert_eq!(
            linked
                .collections
                .iter()
                .map(|collection| collection.id)
                .collect::<Vec<_>>(),
            vec![third_id]
        );

        let listed = contents::list(state, Some("app".to_string()), None, None).expect("list");
        assert_eq!(listed.len(), 2);
        assert!(listed[0].reviews.is_none());
        let filtered = contents::list(state, None, Some(collection_id), None).expect("list");
        assert_eq!(filtered.len(), 1);

        let moved = contents::update(state, word_id, json!({"collection_ids": [other_id]}))
            .await
            .expect("replace collections");
        assert_eq!(
            moved
                .collections
                .iter()
                .map(|collection| collection.id)
                .collect::<Vec<_>>(),
            vec![other_id]
        );
        let filtered = contents::list(state, None, Some(collection_id), None).expect("list");
        assert!(filtered.is_empty());
        let bad_filter = expect_err(contents::list(state, None, None, Some("bad".to_string())));
        assert_eq!(bad_filter.status, 422);

        let stats = contents::stats(state, None).expect("stats");
        assert_eq!(stats.total, 2);
        assert_eq!(stats.unadded, 2);
        contents::delete(state, linked.id).expect("delete linked");

        let updated = contents::update(state, word_id, json!({"translation": ""}))
            .await
            .expect("update");
        assert_eq!(updated.translation, None);
        assert_eq!(updated.meta.phonetic.as_deref(), Some("/ˈæpəl/"));

        let card = contents::put_card(state, word_id).expect("card");
        assert_eq!(
            card.card.as_ref().map(|card| card.state.as_str()),
            Some("learning")
        );
        let reviewed = contents::create_review(state, word_id, 3).expect("review");
        assert_eq!(reviewed.card.as_ref().map(|card| card.reps), Some(1));
        assert_eq!(reviewed.reviews.as_ref().map(|rows| rows.len()), Some(1));
        assert!(
            state
                .storage
                .review_queue_items(None, 20)
                .expect("queue")
                .is_empty()
        );

        contents::delete_card(state, word_id).expect("remove card");
        contents::delete(state, word_id).expect("delete");
        let missing = expect_err(contents::get(state, word_id));
        assert_eq!(missing.status, 404);
        assert_eq!(missing.detail, "内容不存在。");
        assert_eq!(
            expect_err(contents::create_review(state, word_id, 3)).status,
            404
        );
        assert_eq!(expect_err(contents::put_card(state, word_id)).status, 404);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn sentence_create_update_and_practice() {
        let ctx = setup().await;
        let state = &ctx.state;
        let collection_id = create_collection(state, "Deck");

        let created = contents::create(
            state,
            CreateContent {
                text: "  I like   apples.  ".to_string(),
                translation: Some("  我喜欢苹果。  ".to_string()),
                collection_ids: Some(vec![collection_id]),
                ..sentence_payload("I like apples.", Some(collection_id))
            },
        )
        .await
        .expect("create");
        assert_eq!(created.kind, ContentKind::Sentence);
        assert_eq!(created.text, "I like apples.");
        assert_eq!(created.translation.as_deref(), Some("我喜欢苹果。"));
        assert_eq!(created.meta.chunks.len(), 1);
        assert_eq!(created.meta.chunks[0].text, "I like apples.");
        assert!(created.card.is_none());

        let duplicate = expect_err(
            contents::create(
                state,
                sentence_payload("i like   apples", Some(collection_id)),
            )
            .await,
        );
        assert_eq!(duplicate.status, 409);
        assert_eq!(duplicate.code.as_deref(), Some("duplicate_in_collection"));
        assert!(duplicate.detail.contains("句子"));

        let manual = contents::create(
            state,
            CreateContent {
                text: "I like apples.".to_string(),
                chunks: Some(vec!["I like".to_string(), "apples.".to_string()]),
                chunk_translations: Some(vec![
                    Some("我喜欢".to_string()),
                    Some(" 苹果。 ".to_string()),
                ]),
                ..sentence_payload("I like apples.", None)
            },
        )
        .await
        .expect("manual");
        assert_eq!(manual.meta.chunks[0].translation.as_deref(), Some("我喜欢"));
        assert_eq!(manual.meta.chunks[1].translation.as_deref(), Some("苹果。"));

        let missing =
            expect_err(contents::create(state, sentence_payload("Hello.", Some(9999))).await);
        assert_eq!(missing.status, 404);
        assert_eq!(missing.detail, "集合不存在。");

        let created_id = created.id;
        let patched = contents::update(
            state,
            created_id,
            json!({
                "text": "  I love apples.  ",
                "chunks": ["I love", "apples."],
                "chunk_translations": ["我爱", "苹果。"]
            }),
        )
        .await
        .expect("update");
        assert_eq!(patched.text, "I love apples.");
        assert_eq!(patched.translation, None);
        assert_eq!(patched.meta.chunks[0].translation.as_deref(), Some("我爱"));

        let with_translation = contents::update(
            state,
            created_id,
            json!({"translation": "我爱苹果。", "collection_ids": []}),
        )
        .await
        .expect("update");
        assert_eq!(with_translation.translation.as_deref(), Some("我爱苹果。"));
        assert!(with_translation.collections.is_empty());

        let practised = contents::record_practice(
            state,
            created_id,
            PracticeRequest {
                accuracy: Some(0.8),
                duration_seconds: Some(12.5),
            },
        )
        .expect("practice");
        assert_eq!(practised.practice_count, 1);
        assert_eq!(practised.best_accuracy, Some(0.8));
        let practised = contents::record_practice(
            state,
            created_id,
            PracticeRequest {
                accuracy: Some(0.5),
                duration_seconds: None,
            },
        )
        .expect("practice");
        assert_eq!(practised.practice_count, 2);
        assert_eq!(practised.best_accuracy, Some(0.8));

        let bad_accuracy = expect_err(contents::record_practice(
            state,
            created_id,
            PracticeRequest {
                accuracy: Some(1.5),
                duration_seconds: None,
            },
        ));
        assert_eq!(bad_accuracy.status, 422);

        contents::delete(state, created_id).expect("delete");
        let missing = expect_err(contents::get(state, created_id));
        assert_eq!(missing.status, 404);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn phrase_and_sentence_unique_only_in_same_collection() {
        let ctx = setup().await;
        let state = &ctx.state;
        let deck_a = create_collection(state, "Deck A");
        let deck_b = create_collection(state, "Deck B");

        let phrase_a = contents::create(state, lexical_payload("look up", "phrase", Some(deck_a)))
            .await
            .expect("phrase in A");
        let duplicate_phrase = expect_err(
            contents::create(state, lexical_payload("Look up!", "phrase", Some(deck_a))).await,
        );
        assert_eq!(duplicate_phrase.status, 409);
        assert!(duplicate_phrase.detail.contains("短语"));
        let phrase_b = contents::create(state, lexical_payload("look up", "phrase", Some(deck_b)))
            .await
            .expect("same phrase in B");
        assert_ne!(phrase_a.id, phrase_b.id);

        let sentence_a = contents::create(state, sentence_payload("I look it up.", Some(deck_a)))
            .await
            .expect("sentence in A");
        let duplicate_sentence = expect_err(
            contents::create(state, sentence_payload("I look it up.", Some(deck_a))).await,
        );
        assert_eq!(duplicate_sentence.status, 409);
        assert!(duplicate_sentence.detail.contains("句子"));
        let sentence_b = contents::create(state, sentence_payload("I look it up.", Some(deck_b)))
            .await
            .expect("same sentence in B");
        assert_ne!(sentence_a.id, sentence_b.id);
    }
}
