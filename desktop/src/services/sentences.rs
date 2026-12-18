use serde_json::Value;

use crate::config::normalise_whitespace;
use crate::error::ApiError;
use crate::json_fields::{
    field_f64, field_i64, field_optional_string_list, field_string, field_string_list, json_object,
};
use crate::state::AppState;
use crate::storage::types::{Chunk, Sentence, Unit};
use crate::storage::{NewSentence, SentencePatch, StorageError};
use crate::validate::{validate_rating, validate_speed, validate_str_len};

use super::ensure_collection;
use super::nlp::request_chunks;
use super::types::{CreateSentence, PracticeRequest};

fn apply_chunk_translations(chunks: &mut [Chunk], values: &[Option<String>]) {
    for (chunk, value) in chunks.iter_mut().zip(values.iter()) {
        chunk.translation = value
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);
    }
}

pub fn list(state: &AppState) -> Result<Vec<Sentence>, ApiError> {
    Ok(state.storage.list_sentences()?)
}

pub fn get(state: &AppState, sentence_id: i64) -> Result<Sentence, ApiError> {
    state
        .storage
        .get_sentence(sentence_id)?
        .ok_or_else(|| ApiError::not_found("句子不存在。"))
}

pub async fn create(state: &AppState, payload: CreateSentence) -> Result<Sentence, ApiError> {
    validate_str_len(&payload.text, 1, 500, "句子")?;
    if let Some(translation) = payload.translation.as_deref() {
        validate_str_len(translation, 0, 1000, "翻译")?;
    }
    let speed = payload.speed.unwrap_or(1.0);
    validate_speed(speed)?;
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
    ensure_collection(state, payload.collection_id)?;
    if let Some(collection_id) = payload.collection_id {
        if state
            .storage
            .sentence_exists_in_collection(&text, collection_id, None)?
        {
            return Err(StorageError::DuplicateInCollection {
                kind: "sentence".to_string(),
                text: text.clone(),
            }
            .into());
        }
    }
    let (mut chunks, units) = request_chunks(state, &text, payload.chunks).await?;
    let translation = payload
        .translation
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    if !chunks.is_empty() {
        if let Some(values) = payload.chunk_translations.as_deref() {
            if values.len() == chunks.len() {
                apply_chunk_translations(&mut chunks, values);
            }
        }
    }
    Ok(state.storage.create_sentence(NewSentence {
        text: &text,
        translation: translation.as_deref(),
        voice: payload.voice.as_deref(),
        speed,
        chunks: &chunks,
        units: &units,
        collection_id: payload.collection_id,
    })?)
}

pub async fn update(
    state: &AppState,
    sentence_id: i64,
    payload: Value,
) -> Result<Sentence, ApiError> {
    let fields = json_object(payload)?;
    let raw_text = field_string(&fields, "text")?;
    if let Some(value) = raw_text.as_deref() {
        validate_str_len(value, 1, 500, "句子")?;
    }
    let text = raw_text.map(|value| normalise_whitespace(&value));
    let translation_value = field_string(&fields, "translation")?;
    if let Some(value) = translation_value.as_deref() {
        validate_str_len(value, 0, 1000, "翻译")?;
    }
    let voice = field_string(&fields, "voice")?;
    let speed = field_f64(&fields, "speed")?;
    if let Some(value) = speed {
        validate_speed(value)?;
    }
    let collection_id = field_i64(&fields, "collection_id")?;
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

    let current = state
        .storage
        .get_sentence(sentence_id)?
        .ok_or_else(|| ApiError::not_found("句子不存在。"))?;

    let mut chunks_for_patch: Option<Vec<Chunk>> = None;
    let mut units_for_patch: Option<Vec<Unit>> = None;
    let text_changed = text.as_deref().is_some_and(|value| value != current.text);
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
        translation_for_patch = translation_value
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);
    } else if text_changed {
        translation_changed_flag = true;
    }

    let collection_changed =
        fields.contains_key("collection_id") && collection_id != current.collection_id;
    if collection_changed {
        ensure_collection(state, collection_id)?;
    }
    if text_changed || collection_changed {
        let next_text = text.clone().unwrap_or_else(|| current.text.clone());
        let next_collection = if collection_changed {
            collection_id
        } else {
            current.collection_id
        };
        if let Some(next_collection) = next_collection {
            if state.storage.sentence_exists_in_collection(
                &next_text,
                next_collection,
                Some(sentence_id),
            )? {
                return Err(StorageError::DuplicateInCollection {
                    kind: "sentence".to_string(),
                    text: next_text,
                }
                .into());
            }
        }
    }

    if let Some(values) = chunk_translations.as_deref() {
        let source_chunks = chunks_for_patch
            .clone()
            .unwrap_or_else(|| current.chunks.clone());
        if values.len() == source_chunks.len() {
            let mut updated = source_chunks;
            apply_chunk_translations(&mut updated, values);
            chunks_for_patch = Some(updated);
        }
    }

    let record = state
        .storage
        .update_sentence(
            sentence_id,
            SentencePatch {
                text,
                translation: translation_for_patch,
                voice,
                speed,
                chunks: chunks_for_patch,
                units: units_for_patch,
                translation_changed: translation_changed_flag,
                collection_id,
                collection_changed,
            },
        )?
        .ok_or_else(|| ApiError::not_found("句子不存在。"))?;
    Ok(record)
}

pub fn delete(state: &AppState, sentence_id: i64) -> Result<(), ApiError> {
    if state.storage.delete_sentence(sentence_id)? {
        Ok(())
    } else {
        Err(ApiError::not_found("句子不存在。"))
    }
}

pub fn add_card(state: &AppState, sentence_id: i64) -> Result<Sentence, ApiError> {
    state
        .storage
        .create_sentence_card(sentence_id)?
        .ok_or_else(|| ApiError::not_found("句子不存在。"))
}

pub fn remove_card(state: &AppState, sentence_id: i64) -> Result<(), ApiError> {
    let _ = state.storage.delete_sentence_card(sentence_id)?;
    Ok(())
}

pub fn review(state: &AppState, sentence_id: i64, rating: i64) -> Result<Sentence, ApiError> {
    validate_rating(rating)?;
    state
        .storage
        .review_sentence(sentence_id, rating)?
        .ok_or_else(|| ApiError::not_found("句子不存在。"))
}

pub fn record_practice(
    state: &AppState,
    sentence_id: i64,
    payload: PracticeRequest,
) -> Result<Sentence, ApiError> {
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
        .record_practice(sentence_id, payload.accuracy, payload.duration_seconds)?
        .ok_or_else(|| ApiError::not_found("句子不存在。"))
}

#[cfg(test)]
mod tests {
    use crate::services::test_support::*;
    use serde_json::json;

    use crate::services::sentences;
    use crate::services::types::{CreateSentence, PracticeRequest};

    fn sentence_payload(text: &str, collection_id: Option<i64>) -> CreateSentence {
        CreateSentence {
            text: text.to_string(),
            translation: None,
            voice: None,
            speed: None,
            collection_id,
            chunks: None,
            chunk_translations: None,
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn sentence_create_chunking_and_validation() {
        let ctx = setup().await;
        let state = &ctx.state;
        let collection_id = create_collection(state, "Deck");

        let created = sentences::create(
            state,
            CreateSentence {
                text: "  I like   apples.  ".to_string(),
                translation: Some("  我喜欢苹果。  ".to_string()),
                voice: Some("af_heart".to_string()),
                speed: Some(1.0),
                collection_id: Some(collection_id),
                chunks: None,
                chunk_translations: None,
            },
        )
        .await
        .expect("create");
        assert_eq!(created.text, "I like apples.");
        assert_eq!(created.translation.as_deref(), Some("我喜欢苹果。"));
        assert_eq!(created.chunks.len(), 1);
        assert_eq!(created.chunks[0].text, "I like apples.");
        assert_eq!(created.state, "unadded");

        let duplicate = expect_err(
            sentences::create(
                state,
                sentence_payload("i like   apples", Some(collection_id)),
            )
            .await,
        );
        assert_eq!(duplicate.status, 409);
        assert_eq!(duplicate.code.as_deref(), Some("duplicate_in_collection"));
        assert!(duplicate.detail.contains("句子"));

        let manual = sentences::create(
            state,
            CreateSentence {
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
        assert_eq!(manual.chunks[0].translation.as_deref(), Some("我喜欢"));
        assert_eq!(manual.chunks[1].translation.as_deref(), Some("苹果。"));

        let missing =
            expect_err(sentences::create(state, sentence_payload("Hello.", Some(9999))).await);
        assert_eq!(missing.status, 404);
        assert_eq!(missing.detail, "集合不存在。");

        let bad_speed = expect_err(
            sentences::create(
                state,
                CreateSentence {
                    speed: Some(9.0),
                    ..sentence_payload("Hello.", None)
                },
            )
            .await,
        );
        assert_eq!(bad_speed.status, 422);

        let too_long =
            expect_err(sentences::create(state, sentence_payload(&"x".repeat(501), None)).await);
        assert_eq!(too_long.status, 422);

        let boom = expect_err(sentences::create(state, sentence_payload("boom", None)).await);
        assert_eq!(boom.status, 503);
        assert_eq!(boom.code.as_deref(), Some("chunker_unavailable"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn sentence_update_is_normalised_and_rechunked() {
        let ctx = setup().await;
        let state = &ctx.state;
        let collection_id = create_collection(state, "Deck");
        let created = sentences::create(
            state,
            CreateSentence {
                translation: Some("我喜欢苹果。".to_string()),
                collection_id: Some(collection_id),
                ..sentence_payload("I like apples.", Some(collection_id))
            },
        )
        .await
        .expect("create");

        let patched = sentences::update(
            state,
            created.id,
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
        assert_eq!(patched.chunks[0].translation.as_deref(), Some("我爱"));

        let with_translation = sentences::update(
            state,
            created.id,
            json!({"translation": "我爱苹果。", "collection_id": null}),
        )
        .await
        .expect("update");
        assert_eq!(with_translation.translation.as_deref(), Some("我爱苹果。"));
        assert_eq!(with_translation.collection_id, None);

        let bad_speed =
            expect_err(sentences::update(state, created.id, json!({"speed": 0.1})).await);
        assert_eq!(bad_speed.status, 422);
        let bad_type = expect_err(sentences::update(state, created.id, json!({"text": 42})).await);
        assert_eq!(bad_type.status, 422);
        let not_object = expect_err(sentences::update(state, created.id, json!([1, 2])).await);
        assert_eq!(not_object.status, 422);

        let duplicate_source = sentences::create(state, sentence_payload("Same text.", None))
            .await
            .expect("create");
        let duplicate_in_collection =
            sentences::create(state, sentence_payload("Same text.", Some(collection_id)))
                .await
                .expect("create duplicate in collection");
        let sentence_in_collection = sentences::create(
            state,
            CreateSentence {
                collection_id: Some(collection_id),
                ..sentence_payload("Unique sentence.", Some(collection_id))
            },
        )
        .await
        .expect("create unique");
        assert_ne!(duplicate_source.id, duplicate_in_collection.id);
        let conflict = expect_err(
            sentences::update(
                state,
                duplicate_in_collection.id,
                json!({"text": sentence_in_collection.text}),
            )
            .await,
        );
        assert_eq!(conflict.status, 409);
        assert_eq!(conflict.code.as_deref(), Some("duplicate_in_collection"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn sentence_practice_cards_and_reviews() {
        let ctx = setup().await;
        let state = &ctx.state;
        let created = sentences::create(state, sentence_payload("I eat an apple.", None))
            .await
            .expect("create");
        let id = created.id;

        let practised = sentences::record_practice(
            state,
            id,
            PracticeRequest {
                accuracy: Some(0.8),
                duration_seconds: Some(12.5),
            },
        )
        .expect("practice");
        assert_eq!(practised.practice_count, 1);
        assert_eq!(practised.best_accuracy, Some(0.8));
        let practised = sentences::record_practice(
            state,
            id,
            PracticeRequest {
                accuracy: Some(0.5),
                duration_seconds: None,
            },
        )
        .expect("practice");
        assert_eq!(practised.practice_count, 2);
        assert_eq!(practised.best_accuracy, Some(0.8));
        let bad_accuracy = expect_err(sentences::record_practice(
            state,
            id,
            PracticeRequest {
                accuracy: Some(1.5),
                duration_seconds: None,
            },
        ));
        assert_eq!(bad_accuracy.status, 422);
        let bad_duration = expect_err(sentences::record_practice(
            state,
            id,
            PracticeRequest {
                accuracy: None,
                duration_seconds: Some(-1.0),
            },
        ));
        assert_eq!(bad_duration.status, 422);

        let card = sentences::add_card(state, id).expect("card");
        assert_eq!(card.state, "learning");
        assert!(card.due.is_some());
        let reviewed = sentences::review(state, id, 3).expect("review");
        assert_eq!(reviewed.reps, 1);
        assert!(matches!(reviewed.state.as_str(), "learning" | "review"));
        let bad_rating = expect_err(sentences::review(state, id, 5));
        assert_eq!(bad_rating.status, 422);

        sentences::remove_card(state, id).expect("remove card");
        assert_eq!(sentences::get(state, id).expect("get").state, "unadded");
        assert_eq!(sentences::list(state).expect("list").len(), 1);

        sentences::delete(state, id).expect("delete");
        let missing = expect_err(sentences::get(state, id));
        assert_eq!(missing.status, 404);
        assert_eq!(missing.detail, "句子不存在。");
        assert_eq!(expect_err(sentences::add_card(state, id)).status, 404);
        assert_eq!(
            expect_err(sentences::record_practice(
                state,
                id,
                PracticeRequest {
                    accuracy: None,
                    duration_seconds: None
                }
            ))
            .status,
            404
        );
    }
}
