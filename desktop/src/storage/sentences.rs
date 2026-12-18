use rusqlite::types::Value;
use rusqlite::{Row, params_from_iter};

use super::hash::text_hash;

use super::types::*;
use super::{Storage, StorageError, json_text, state_from_card_state};
use crate::util::now_iso;

pub(super) const SENTENCE_SELECT: &str = r#"
    SELECT s.*,
        sc.state AS card_state,
        sc.due AS card_due,
        sc.reps AS card_reps,
        sc.lapses AS card_lapses,
        sc.last_review AS card_last_review
    FROM sentences s
    LEFT JOIN sentence_cards sc ON sc.sentence_id = s.id
"#;

pub(super) fn sentence_from_row(row: &Row<'_>) -> rusqlite::Result<Sentence> {
    let chunks_json: String = row.get("chunks_json")?;
    let units_json: String = row.get("units_json")?;
    let chunks = serde_json::from_str::<Vec<Chunk>>(&chunks_json).unwrap_or_default();
    let units = serde_json::from_str::<Vec<Unit>>(&units_json).unwrap_or_default();
    let card_state: Option<i64> = row.get("card_state")?;
    Ok(Sentence {
        id: row.get("id")?,
        text: row.get("text")?,
        text_hash: row.get("text_hash")?,
        translation: row.get("translation")?,
        voice: row.get("voice")?,
        speed: row.get("speed")?,
        collection_id: row.get("collection_id")?,
        chunks,
        units,
        practice_count: row.get("practice_count")?,
        last_practiced_at: row.get("last_practiced_at")?,
        best_accuracy: row.get("best_accuracy")?,
        state: state_from_card_state(card_state),
        due: row.get("card_due")?,
        reps: row.get::<_, Option<i64>>("card_reps")?.unwrap_or(0),
        lapses: row.get::<_, Option<i64>>("card_lapses")?.unwrap_or(0),
        last_review: row.get("card_last_review")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

pub struct NewSentence<'a> {
    pub text: &'a str,
    pub translation: Option<&'a str>,
    pub voice: Option<&'a str>,
    pub speed: f64,
    pub chunks: &'a [Chunk],
    pub units: &'a [Unit],
    pub collection_id: Option<i64>,
}

#[derive(Default)]
pub struct SentencePatch {
    pub text: Option<String>,
    pub translation: Option<String>,
    pub voice: Option<String>,
    pub speed: Option<f64>,
    pub chunks: Option<Vec<Chunk>>,
    pub units: Option<Vec<Unit>>,
    pub translation_changed: bool,
    pub collection_id: Option<i64>,
    pub collection_changed: bool,
}

impl Storage {
    pub fn list_sentences(&self) -> Result<Vec<Sentence>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let sql = format!("{SENTENCE_SELECT} ORDER BY s.id DESC");
        let mut statement = connection.prepare(&sql)?;
        let rows = statement.query_map([], sentence_from_row)?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn get_sentence(&self, sentence_id: i64) -> Result<Option<Sentence>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let sql = format!("{SENTENCE_SELECT} WHERE s.id = ?");
        let mut statement = connection.prepare(&sql)?;
        let mut rows = statement.query_map([sentence_id], sentence_from_row)?;
        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    }

    pub fn find_sentence_by_text(&self, text: &str) -> Result<Option<Sentence>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let sql = format!("{SENTENCE_SELECT} WHERE s.text_hash = ? ORDER BY s.id ASC LIMIT 1");
        let mut statement = connection.prepare(&sql)?;
        let mut rows = statement.query_map([text_hash(text)], sentence_from_row)?;
        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    }

    pub fn find_sentence_by_text_in_collection(
        &self,
        text: &str,
        collection_id: i64,
    ) -> Result<Option<Sentence>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let sql = format!(
            "{SENTENCE_SELECT} WHERE s.text_hash = ? AND s.collection_id = ? ORDER BY s.id ASC LIMIT 1"
        );
        let mut statement = connection.prepare(&sql)?;
        let mut rows = statement.query_map((text_hash(text), collection_id), sentence_from_row)?;
        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    }

    pub fn sentence_exists_in_collection(
        &self,
        text: &str,
        collection_id: i64,
        exclude_id: Option<i64>,
    ) -> Result<bool, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let mut query =
            "SELECT id FROM sentences WHERE collection_id = ? AND text_hash = ?".to_string();
        let mut values = vec![Value::Integer(collection_id), Value::Text(text_hash(text))];
        if let Some(exclude_id) = exclude_id {
            query.push_str(" AND id != ?");
            values.push(Value::Integer(exclude_id));
        }
        query.push_str(" LIMIT 1");
        let mut statement = connection.prepare(&query)?;
        let mut rows = statement.query(params_from_iter(values.iter()))?;
        Ok(rows.next()?.is_some())
    }

    pub fn create_sentence(&self, new: NewSentence<'_>) -> Result<Sentence, StorageError> {
        self.initialize()?;
        let now = now_iso();
        let chunks_json = json_text(&new.chunks)?;
        let units_json = json_text(&new.units)?;
        let hash = text_hash(new.text);
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        if let Some(collection_id) = new.collection_id {
            let exists: Option<i64> = transaction
                .query_row(
                    "SELECT id FROM sentences WHERE collection_id = ? AND text_hash = ? LIMIT 1",
                    (collection_id, &hash),
                    |row| row.get(0),
                )
                .ok();
            if exists.is_some() {
                return Err(StorageError::DuplicateInCollection {
                    kind: "sentence".to_string(),
                    text: new.text.to_string(),
                });
            }
        }
        transaction.execute(
            r#"
            INSERT INTO sentences (
                text, text_hash, translation, voice, speed, collection_id,
                chunks_json, units_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
            (
                new.text,
                &hash,
                new.translation,
                new.voice,
                new.speed,
                new.collection_id,
                &chunks_json,
                &units_json,
                &now,
                &now,
            ),
        )?;
        let sentence_id = transaction.last_insert_rowid();
        transaction.commit()?;
        self.get_sentence(sentence_id)?
            .ok_or_else(|| StorageError::Invalid("句子创建后无法读取。".to_string()))
    }

    pub fn update_sentence(
        &self,
        sentence_id: i64,
        patch: SentencePatch,
    ) -> Result<Option<Sentence>, StorageError> {
        let current = match self.get_sentence(sentence_id)? {
            Some(value) => value,
            None => return Ok(None),
        };
        let text_changed = patch
            .text
            .as_deref()
            .is_some_and(|text| text != current.text);
        let collection_changed =
            patch.collection_changed && patch.collection_id != current.collection_id;
        let next_text = patch.text.unwrap_or_else(|| current.text.clone());
        let next_translation = if patch.translation_changed {
            patch.translation
        } else {
            current.translation.clone()
        };
        let next_voice = patch.voice.or_else(|| current.voice.clone());
        let next_speed = patch.speed.unwrap_or(current.speed);
        let next_chunks = patch.chunks.unwrap_or_else(|| current.chunks.clone());
        let next_units = patch.units.unwrap_or_else(|| current.units.clone());
        let next_collection = if collection_changed {
            patch.collection_id
        } else {
            current.collection_id
        };
        let hash = text_hash(&next_text);
        let chunks_json = json_text(&next_chunks)?;
        let units_json = json_text(&next_units)?;
        let now = now_iso();

        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        if text_changed || collection_changed {
            if let Some(collection_id) = next_collection {
                let duplicate: Option<i64> = transaction
                    .query_row(
                        "SELECT id FROM sentences \
                         WHERE collection_id = ? AND text_hash = ? AND id != ? LIMIT 1",
                        (collection_id, &hash, sentence_id),
                        |row| row.get(0),
                    )
                    .ok();
                if duplicate.is_some() {
                    return Err(StorageError::DuplicateInCollection {
                        kind: "sentence".to_string(),
                        text: next_text,
                    });
                }
            }
        }
        transaction.execute(
            r#"
            UPDATE sentences SET
                text = ?, text_hash = ?, translation = ?, voice = ?, speed = ?,
                collection_id = ?, chunks_json = ?, units_json = ?, updated_at = ?
            WHERE id = ?
            "#,
            (
                &next_text,
                &hash,
                &next_translation,
                &next_voice,
                next_speed,
                next_collection,
                &chunks_json,
                &units_json,
                &now,
                sentence_id,
            ),
        )?;
        transaction.commit()?;
        self.get_sentence(sentence_id)
    }

    pub fn delete_sentence(&self, sentence_id: i64) -> Result<bool, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let changed = connection.execute("DELETE FROM sentences WHERE id = ?", [sentence_id])?;
        Ok(changed > 0)
    }

    pub fn record_practice(
        &self,
        sentence_id: i64,
        accuracy: Option<f64>,
        _duration_seconds: Option<f64>,
    ) -> Result<Option<Sentence>, StorageError> {
        let current = match self.get_sentence(sentence_id)? {
            Some(value) => value,
            None => return Ok(None),
        };
        let mut best = current.best_accuracy;
        if let Some(value) = accuracy {
            let clamped = value.clamp(0.0, 1.0);
            best = Some(match best {
                Some(existing) => existing.max(clamped),
                None => clamped,
            });
        }
        let connection = self.connect()?;
        let now = now_iso();
        connection.execute(
            r#"
            UPDATE sentences SET
                practice_count = practice_count + 1,
                last_practiced_at = ?,
                best_accuracy = ?,
                updated_at = ?
            WHERE id = ?
            "#,
            (&now, best, &now, sentence_id),
        )?;
        self.get_sentence(sentence_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::test_support::*;
    use rusqlite::Connection;

    #[test]
    fn sentence_crud_and_practice_stats() {
        let (_dir, storage) = setup();
        let created = storage
            .create_sentence(NewSentence {
                text: "I like apples.",
                translation: Some("我喜欢苹果。"),
                voice: Some("af_heart"),
                speed: 1.0,
                chunks: &[chunk()],
                units: &[unit()],
                collection_id: None,
            })
            .expect("create");
        assert!(created.id > 0);
        assert_eq!(created.chunks[0].text, "I like");
        assert_eq!(created.state, "unadded");

        let updated = storage
            .update_sentence(
                created.id,
                SentencePatch {
                    speed: Some(1.25),
                    ..Default::default()
                },
            )
            .expect("update")
            .expect("record");
        assert_eq!(updated.speed, 1.25);

        let practised = storage
            .record_practice(created.id, Some(0.75), None)
            .expect("practice")
            .expect("record");
        assert_eq!(practised.practice_count, 1);
        assert_eq!(practised.best_accuracy, Some(0.75));
        storage
            .record_practice(created.id, Some(0.5), None)
            .expect("practice");
        let current = storage
            .get_sentence(created.id)
            .expect("get")
            .expect("record");
        assert_eq!(current.practice_count, 2);
        assert_eq!(current.best_accuracy, Some(0.75));

        assert_eq!(storage.list_sentences().expect("list")[0].id, created.id);
        assert!(storage.delete_sentence(created.id).expect("delete"));
        assert!(storage.get_sentence(created.id).expect("get").is_none());
    }

    #[test]
    fn update_sentence_can_clear_translation_and_replace_chunks() {
        let (_dir, storage) = setup();
        let created = storage
            .create_sentence(NewSentence {
                text: "I like apples.",
                translation: Some("我喜欢苹果。"),
                voice: Some("af_heart"),
                speed: 1.0,
                chunks: &[chunk()],
                units: &[unit()],
                collection_id: None,
            })
            .expect("create");
        let replacement = vec![Chunk {
            index: 0,
            text: "I like apples".to_string(),
            translation: Some("我喜欢苹果".to_string()),
            role: "main".to_string(),
            role_label: "主干".to_string(),
            start_char: Some(0),
            end_char: Some(13),
        }];
        let updated_units = vec![Unit {
            index: 0,
            text: "I like apples".to_string(),
            kind: "full".to_string(),
            sentence_index: 0,
            chunk_indexes: vec![0],
        }];
        let updated = storage
            .update_sentence(
                created.id,
                SentencePatch {
                    text: Some("I love apples.".to_string()),
                    translation: None,
                    translation_changed: true,
                    chunks: Some(replacement),
                    units: Some(updated_units),
                    ..Default::default()
                },
            )
            .expect("update")
            .expect("record");
        assert_eq!(updated.text, "I love apples.");
        assert_eq!(updated.translation, None);
        assert_eq!(updated.chunks[0].translation.as_deref(), Some("我喜欢苹果"));
        assert_eq!(updated.units[0].kind, "full");
        assert_eq!(updated.voice.as_deref(), Some("af_heart"));
    }

    #[test]
    fn sentence_review_and_mixed_queue() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let sentence = create_sentence(&storage, "I eat an apple.", Some(collection.id));
        let other_sentence = create_sentence(&storage, "Another sentence.", None);
        let word = create_word(&storage, "apple", Some(collection.id));

        let queue = storage
            .review_queue_items(Some(collection.id), 10)
            .expect("queue");
        let keys: Vec<(String, i64)> = queue
            .iter()
            .map(|item| {
                let id = if item.kind == "word" {
                    item.word.as_ref().map(|value| value.id).unwrap_or(0)
                } else {
                    item.sentence.as_ref().map(|value| value.id).unwrap_or(0)
                };
                (item.kind.clone(), id)
            })
            .collect();
        assert!(keys.contains(&("sentence".to_string(), sentence.id)));
        assert!(keys.contains(&("word".to_string(), word.id)));
        assert!(!keys.contains(&("sentence".to_string(), other_sentence.id)));

        let reviewed = storage
            .review_sentence(sentence.id, 3)
            .expect("review")
            .expect("record");
        assert_eq!(reviewed.reps, 1);
        assert!(reviewed.due.is_some());
        assert!(matches!(reviewed.state.as_str(), "learning" | "review"));
        let reviewed_word = storage
            .review_word(word.id, 3)
            .expect("review")
            .expect("record");
        assert_eq!(reviewed_word.reps, 1);
        assert!(
            storage
                .review_queue_items(Some(collection.id), 10)
                .expect("queue")
                .is_empty()
        );
        assert!(
            storage
                .create_sentence_card(sentence.id)
                .expect("card")
                .is_some()
        );
        assert!(storage.delete_sentence_card(sentence.id).expect("delete"));
        assert_eq!(
            storage
                .get_sentence(sentence.id)
                .expect("get")
                .map(|record| record.state),
            Some("unadded".to_string())
        );
    }

    #[test]
    fn review_again_from_review_increments_lapses() {
        let (_dir, storage) = setup();
        let word = create_word(&storage, "apple", None);
        storage.create_word_card(word.id).expect("card");
        let easy = storage
            .review_word(word.id, 4)
            .expect("review")
            .expect("record");
        assert_eq!(easy.state, "review");
        assert_eq!(easy.lapses, 0);
        let again = storage
            .review_word(word.id, 1)
            .expect("review")
            .expect("record");
        assert_eq!(again.state, "relearning");
        assert_eq!(again.lapses, 1);
    }

    #[test]
    fn reviews_existing_python_card_json() {
        let (dir, storage) = setup();
        let word = create_word(&storage, "apple", None);
        {
            let connection = Connection::open(dir.path().join("dianwo.db")).expect("open");
            connection
                .execute(
                    "INSERT INTO word_cards (word_id, card_json, due, state, reps, lapses, \
                     last_review, created_at, updated_at) VALUES (?, ?, ?, 2, 3, 1, ?, 'now', 'now')",
                    rusqlite::params![
                        word.id,
                        r#"{"card_id": 1234567890123, "state": 2, "step": null, "stability": 5.5, "difficulty": 4.2, "due": "2020-01-01T00:00:00+00:00", "last_review": "2019-12-01T00:00:00+00:00"}"#,
                        "2020-01-01T00:00:00+00:00",
                        "2019-12-01T00:00:00+00:00",
                    ],
                )
                .expect("insert card");
        }
        let reviewed = storage
            .review_word(word.id, 3)
            .expect("review")
            .expect("record");
        assert_eq!(reviewed.reps, 4);
        assert_eq!(reviewed.lapses, 1);
        assert_eq!(reviewed.state, "review");
        assert!(reviewed.due.is_some());
        assert_eq!(reviewed.reviews.unwrap_or_default().len(), 1);

        let connection = Connection::open(dir.path().join("dianwo.db")).expect("open");
        let card_json: String = connection
            .query_row(
                "SELECT card_json FROM word_cards WHERE word_id = ?",
                [word.id],
                |row| row.get(0),
            )
            .expect("card json");
        let parsed: serde_json::Value = serde_json::from_str(&card_json).expect("json");
        assert_eq!(parsed["card_id"], 1234567890123_i64);
        assert_eq!(parsed["state"], 2);
        assert!(parsed["stability"].is_number());
        assert!(parsed["difficulty"].is_number());
        assert!(parsed["last_review"].is_string());
    }
}
