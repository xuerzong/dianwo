use serde_json::Value;

use crate::error::ApiError;
use crate::json_fields::{field_i64, field_string, field_typed_list, json_object};
use crate::state::AppState;
use crate::storage::types::{Word, WordCollocation, WordExample, WordInflection, WordStats};
use crate::storage::{NewWord, StorageError, WordPatch};
use crate::util::now_iso;
use crate::validate::{validate_rating, validate_str_len};

use super::ensure_collection;
use super::types::CreateWord;

pub fn list(
    state: &AppState,
    query: Option<String>,
    collection_id: Option<i64>,
    kind: Option<String>,
) -> Result<Vec<Word>, ApiError> {
    let kind = match kind.as_deref() {
        None => None,
        Some(value @ ("word" | "phrase")) => Some(value),
        Some(_) => return Err(ApiError::validation("单词类型只能是 word 或 phrase。")),
    };
    Ok(state
        .storage
        .list_words(query.as_deref(), collection_id, kind, 500)?)
}

pub fn stats(state: &AppState) -> Result<WordStats, ApiError> {
    Ok(state.storage.word_stats()?)
}

pub fn review_queue(state: &AppState, limit: i64) -> Result<Vec<Word>, ApiError> {
    Ok(state.storage.review_queue(limit)?)
}

pub fn get(state: &AppState, word_id: i64) -> Result<Word, ApiError> {
    state
        .storage
        .get_word(word_id)?
        .ok_or_else(|| ApiError::not_found("单词不存在。"))
}

pub fn create(state: &AppState, payload: CreateWord) -> Result<Word, ApiError> {
    validate_str_len(&payload.word, 1, 100, "单词")?;
    if let Some(phonetic) = payload.phonetic.as_deref() {
        validate_str_len(phonetic, 0, 100, "音标")?;
    }
    if let Some(meaning) = payload.meaning.as_deref() {
        validate_str_len(meaning, 0, 1000, "释义")?;
    }
    let kind = payload.kind.clone().unwrap_or_else(|| "word".to_string());
    if !matches!(kind.as_str(), "word" | "phrase") {
        return Err(ApiError::validation("单词类型只能是 word 或 phrase。"));
    }
    let word = payload.word.trim().to_string();
    if word.is_empty() {
        return Err(ApiError::bad_request("单词不能为空。"));
    }
    ensure_collection(state, payload.collection_id)?;
    if let Some(collection_id) = payload.collection_id {
        if let Some(duplicate_kind) =
            state
                .storage
                .word_kind_in_collection(&word, collection_id, None)?
        {
            return Err(StorageError::DuplicateInCollection {
                kind: duplicate_kind,
                text: word,
            }
            .into());
        }
    }
    let has_details = payload.phonetic.is_some()
        || payload.meaning.is_some()
        || payload.inflections.is_some()
        || payload.collocations.is_some()
        || payload.examples.is_some();
    let mut record = state
        .storage
        .create_word(NewWord {
            text: &word,
            phonetic: payload.phonetic.as_deref(),
            meaning: payload.meaning.as_deref(),
            inflections: payload.inflections.as_deref(),
            collocations: payload.collocations.as_deref(),
            examples: payload.examples.as_deref(),
            generated_at: None,
            collection_id: payload.collection_id,
            kind: &kind,
        })?
        .ok_or_else(|| ApiError::bad_request("单词不能为空。"))?;
    if has_details {
        let patch = WordPatch {
            meaning: payload.meaning.clone(),
            phonetic: payload.phonetic.clone(),
            inflections: payload.inflections.clone(),
            collocations: payload.collocations.clone(),
            examples: payload.examples.clone(),
            generated_at: Some(now_iso()),
            ..Default::default()
        };
        record = state
            .storage
            .update_word(record.id, patch)?
            .ok_or_else(|| ApiError::not_found("单词不存在。"))?;
    }
    if payload.collection_id.is_some() && record.collection_id != payload.collection_id {
        let patch = WordPatch {
            collection_id: payload.collection_id,
            collection_changed: true,
            ..Default::default()
        };
        record = state
            .storage
            .update_word(record.id, patch)?
            .ok_or_else(|| ApiError::not_found("单词不存在。"))?;
    }
    Ok(record)
}

pub fn update(state: &AppState, word_id: i64, payload: Value) -> Result<Word, ApiError> {
    let fields = json_object(payload)?;
    let meaning = field_string(&fields, "meaning")?;
    if let Some(value) = meaning.as_deref() {
        validate_str_len(value, 0, 1000, "释义")?;
    }
    let phonetic = field_string(&fields, "phonetic")?;
    if let Some(value) = phonetic.as_deref() {
        validate_str_len(value, 0, 100, "音标")?;
    }
    let inflections = field_typed_list::<WordInflection>(&fields, "inflections")?;
    let collocations = field_typed_list::<WordCollocation>(&fields, "collocations")?;
    let examples = field_typed_list::<WordExample>(&fields, "examples")?;
    let mut collection_changed = fields.contains_key("collection_id");
    let collection_id = field_i64(&fields, "collection_id")?;
    if collection_changed {
        ensure_collection(state, collection_id)?;
        if let Some(current) = state.storage.get_word(word_id)? {
            if current.collection_id == collection_id {
                collection_changed = false;
            } else if let Some(collection_id) = collection_id {
                if let Some(kind) = state.storage.word_kind_in_collection(
                    &current.display,
                    collection_id,
                    Some(word_id),
                )? {
                    return Err(StorageError::DuplicateInCollection {
                        kind,
                        text: current.display,
                    }
                    .into());
                }
            }
        }
    }
    let patch = WordPatch {
        meaning,
        phonetic,
        inflections,
        collocations,
        examples,
        generated_at: None,
        collection_id,
        collection_changed,
    };
    state
        .storage
        .update_word(word_id, patch)?
        .ok_or_else(|| ApiError::not_found("单词不存在。"))
}

pub fn delete(state: &AppState, word_id: i64) -> Result<(), ApiError> {
    if state.storage.delete_word(word_id)? {
        Ok(())
    } else {
        Err(ApiError::not_found("单词不存在。"))
    }
}

pub fn add_card(state: &AppState, word_id: i64) -> Result<Word, ApiError> {
    Ok(state
        .storage
        .create_word_card(word_id)?
        .ok_or_else(|| ApiError::not_found("单词不存在。"))?
        .without_reviews())
}

pub fn remove_card(state: &AppState, word_id: i64) -> Result<(), ApiError> {
    let _ = state.storage.delete_word_card(word_id)?;
    Ok(())
}

pub fn review(state: &AppState, word_id: i64, rating: i64) -> Result<Word, ApiError> {
    validate_rating(rating)?;
    Ok(state
        .storage
        .review_word(word_id, rating)?
        .ok_or_else(|| ApiError::not_found("单词不存在。"))?
        .without_reviews())
}

#[cfg(test)]
mod tests {
    use crate::services::test_support::*;
    use serde_json::json;

    use crate::services::types::CreateWord;
    use crate::services::words;

    fn word_payload(word: &str) -> CreateWord {
        CreateWord {
            word: word.to_string(),
            phonetic: None,
            meaning: None,
            inflections: None,
            collocations: None,
            examples: None,
            kind: None,
            collection_id: None,
        }
    }

    #[test]
    fn word_create_details_and_collection_moves() {
        let (_dir, state) = setup_without_models();
        let collection_id = create_collection(&state, "Deck");
        let other_id = create_collection(&state, "Other");

        let created = words::create(
            &state,
            CreateWord {
                word: "  apple  ".to_string(),
                phonetic: Some("/ˈæpəl/".to_string()),
                meaning: Some(" 苹果 ".to_string()),
                inflections: Some(vec![crate::storage::types::WordInflection {
                    label: "复数".to_string(),
                    form: "apples".to_string(),
                }]),
                collocations: Some(vec![crate::storage::types::WordCollocation {
                    phrase: "eat an apple".to_string(),
                    meaning: Some("吃苹果".to_string()),
                    example: Some("I eat an apple.".to_string()),
                    example_translation: Some("我吃一个苹果。".to_string()),
                    examples: vec![],
                }]),
                examples: None,
                kind: None,
                collection_id: Some(collection_id),
            },
        )
        .expect("create");
        assert_eq!(created.display, "apple");
        assert_eq!(created.meaning.as_deref(), Some("苹果"));
        assert_eq!(created.inflections[0].form, "apples");
        assert_eq!(created.collocations[0].phrase, "eat an apple");
        assert_eq!(created.collection_id, Some(collection_id));
        assert_eq!(created.collection_name.as_deref(), Some("Deck"));
        assert!(created.generated_at.is_some());
        assert_eq!(created.reviews.as_deref(), Some(&[][..]));
        let word_id = created.id;

        let duplicate = expect_err(words::create(
            &state,
            CreateWord {
                collection_id: Some(collection_id),
                ..word_payload("Apple")
            },
        ));
        assert_eq!(duplicate.status, 409);
        assert_eq!(duplicate.code.as_deref(), Some("duplicate_in_collection"));
        assert!(duplicate.detail.contains("单词"));

        let blank = expect_err(words::create(&state, word_payload("   ")));
        assert_eq!(blank.status, 400);
        assert_eq!(blank.detail, "单词不能为空。");

        let bad_kind = expect_err(words::create(
            &state,
            CreateWord {
                kind: Some("other".to_string()),
                ..word_payload("ok")
            },
        ));
        assert_eq!(bad_kind.status, 422);

        let moved = words::create(
            &state,
            CreateWord {
                collection_id: Some(other_id),
                ..word_payload("apple")
            },
        )
        .expect("move existing");
        assert_eq!(moved.id, word_id);
        assert_eq!(moved.collection_id, Some(other_id));
        assert_eq!(moved.collection_name.as_deref(), Some("Other"));

        let listed = words::list(&state, Some("app".to_string()), None, None).expect("list");
        assert_eq!(listed.len(), 1);
        assert!(listed[0].reviews.is_none());
        let filtered = words::list(&state, None, Some(collection_id), None).expect("list");
        assert!(filtered.is_empty());
        let bad_filter = expect_err(words::list(&state, None, None, Some("bad".to_string())));
        assert_eq!(bad_filter.status, 422);

        let stats = words::stats(&state).expect("stats");
        assert_eq!(stats.total, 1);
        assert_eq!(stats.unadded, 1);

        let updated = words::update(&state, word_id, json!({"meaning": ""})).expect("update");
        assert_eq!(updated.meaning, None);
        assert_eq!(updated.phonetic.as_deref(), Some("/ˈæpəl/"));
    }

    #[test]
    fn word_cards_reviews_and_deletes() {
        let (_dir, state) = setup_without_models();
        let collection_id = create_collection(&state, "Deck");
        let word = words::create(
            &state,
            CreateWord {
                collection_id: Some(collection_id),
                ..word_payload("apple")
            },
        )
        .expect("create");
        let word_id = word.id;

        let detail = words::get(&state, word_id).expect("get");
        assert_eq!(detail.reviews.as_deref(), Some(&[][..]));

        let card = words::add_card(&state, word_id).expect("card");
        assert_eq!(card.state, "learning");
        assert!(card.reviews.is_none());

        let reviewed = words::review(&state, word_id, 3).expect("review");
        assert_eq!(reviewed.reps, 1);
        assert!(reviewed.reviews.is_none());
        let detail = words::get(&state, word_id).expect("get");
        assert_eq!(detail.reviews.as_deref().map(|items| items.len()), Some(1));
        assert_eq!(
            detail.reviews.as_ref().map(|items| items[0].rating),
            Some(3)
        );
        assert!(words::review_queue(&state, 20).expect("queue").is_empty());

        words::remove_card(&state, word_id).expect("remove card");
        words::delete(&state, word_id).expect("delete word");
        let missing = expect_err(words::get(&state, word_id));
        assert_eq!(missing.status, 404);
        assert_eq!(missing.detail, "单词不存在。");
        assert_eq!(expect_err(words::review(&state, word_id, 3)).status, 404);
        assert_eq!(expect_err(words::add_card(&state, word_id)).status, 404);
    }
}
