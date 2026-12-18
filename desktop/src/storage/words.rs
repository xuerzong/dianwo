use rusqlite::types::Value;
use rusqlite::{Connection, Row, params_from_iter};

use super::hash::text_hash;

use super::types::*;
use super::{Storage, StorageError, json_text, parse_json_list, state_from_card_state};
use crate::util::now_iso;

pub(super) const WORD_SELECT: &str = r#"
    SELECT w.*,
        c.state AS card_state,
        c.due AS card_due,
        c.reps AS reps,
        c.lapses AS lapses,
        c.last_review AS last_review,
        coll.name AS collection_name
    FROM words w
    LEFT JOIN word_cards c ON c.word_id = w.id
    LEFT JOIN collections coll ON coll.id = w.collection_id
"#;

pub(super) fn word_from_row(row: &Row<'_>) -> rusqlite::Result<Word> {
    let inflections_json: String = row.get("inflections_json")?;
    let collocations_json: String = row.get("collocations_json")?;
    let examples_json: String = row.get("examples_json")?;
    let card_state: Option<i64> = row.get("card_state")?;
    let kind: Option<String> = row.get("kind")?;
    let kind = kind
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "word".to_string());
    Ok(Word {
        id: row.get("id")?,
        lemma: row.get("lemma")?,
        display: row.get("display")?,
        text_hash: row.get("text_hash")?,
        upos: row.get("upos")?,
        phonetic: row.get("phonetic")?,
        meaning: row.get("meaning")?,
        inflections: parse_json_list(&inflections_json),
        collocations: parse_json_list(&collocations_json),
        examples: parse_json_list(&examples_json),
        generated_at: row.get("generated_at")?,
        kind,
        collection_id: row.get("collection_id")?,
        collection_name: row.get("collection_name")?,
        state: state_from_card_state(card_state),
        due: row.get("card_due")?,
        reps: row.get::<_, Option<i64>>("reps")?.unwrap_or(0),
        lapses: row.get::<_, Option<i64>>("lapses")?.unwrap_or(0),
        last_review: row.get("last_review")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        reviews: None,
    })
}

pub struct NewWord<'a> {
    pub text: &'a str,
    pub phonetic: Option<&'a str>,
    pub meaning: Option<&'a str>,
    pub inflections: Option<&'a [WordInflection]>,
    pub collocations: Option<&'a [WordCollocation]>,
    pub examples: Option<&'a [WordExample]>,
    pub generated_at: Option<&'a str>,
    pub collection_id: Option<i64>,
    pub kind: &'a str,
}

#[derive(Default)]
pub struct WordPatch {
    pub meaning: Option<String>,
    pub phonetic: Option<String>,
    pub inflections: Option<Vec<WordInflection>>,
    pub collocations: Option<Vec<WordCollocation>>,
    pub examples: Option<Vec<WordExample>>,
    pub generated_at: Option<String>,
    pub collection_id: Option<i64>,
    pub collection_changed: bool,
}

impl Storage {
    fn load_word_reviews(
        connection: &Connection,
        word_id: i64,
    ) -> Result<Vec<WordReview>, StorageError> {
        let mut statement = connection.prepare(
            "SELECT rating, reviewed_at FROM word_reviews \
             WHERE word_id = ? ORDER BY reviewed_at DESC LIMIT 20",
        )?;
        let rows = statement.query_map([word_id], |row| {
            Ok(WordReview {
                rating: row.get("rating")?,
                reviewed_at: row.get("reviewed_at")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn get_word(&self, word_id: i64) -> Result<Option<Word>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let sql = format!("{WORD_SELECT} WHERE w.id = ?");
        let mut statement = connection.prepare(&sql)?;
        let mut rows = statement.query_map([word_id], word_from_row)?;
        let mut word = match rows.next() {
            Some(row) => row?,
            None => return Ok(None),
        };
        word.reviews = Some(Self::load_word_reviews(&connection, word_id)?);
        Ok(Some(word))
    }

    pub fn get_word_by_text(&self, text: &str) -> Result<Option<Word>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let identity = text_hash(text);
        let sql = format!("{WORD_SELECT} WHERE w.text_hash = ? AND w.language = 'en' LIMIT 1");
        let mut statement = connection.prepare(&sql)?;
        let mut rows = statement.query_map([identity], word_from_row)?;
        let mut word = match rows.next() {
            Some(row) => row?,
            None => return Ok(None),
        };
        word.reviews = Some(Self::load_word_reviews(&connection, word.id)?);
        Ok(Some(word))
    }

    pub fn create_word(&self, new: NewWord<'_>) -> Result<Option<Word>, StorageError> {
        self.initialize()?;
        let display = new.text.trim();
        let lemma = display.to_lowercase();
        if lemma.is_empty() {
            return Ok(None);
        }
        let identity = text_hash(display);
        let now = now_iso();
        let inflections_json = json_text(&new.inflections.unwrap_or(&[]))?;
        let collocations_json = json_text(&new.collocations.unwrap_or(&[]))?;
        let examples_json = json_text(&new.examples.unwrap_or(&[]))?;
        let meaning = new
            .meaning
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let existing = transaction
            .query_row(
                "SELECT id, collection_id, kind FROM words WHERE text_hash = ? AND language = 'en'",
                (&identity,),
                |row| {
                    Ok((
                        row.get::<_, i64>("id")?,
                        row.get::<_, Option<i64>>("collection_id")?,
                        row.get::<_, Option<String>>("kind")?,
                    ))
                },
            )
            .ok();
        if let Some((existing_id, existing_collection, existing_kind)) = existing {
            transaction.commit()?;
            if let Some(collection_id) = new.collection_id {
                if existing_collection == Some(collection_id) {
                    let kind = existing_kind
                        .filter(|value| !value.is_empty())
                        .unwrap_or_else(|| new.kind.to_string());
                    return Err(StorageError::DuplicateInCollection {
                        kind,
                        text: display.to_string(),
                    });
                }
            }
            return self.get_word(existing_id);
        }
        transaction.execute(
            r#"
            INSERT INTO words (
                lemma, display, text_hash, phonetic, meaning, inflections_json,
                collocations_json, examples_json, generated_at, collection_id,
                kind, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
            (
                &lemma,
                display,
                &identity,
                new.phonetic,
                &meaning,
                &inflections_json,
                &collocations_json,
                &examples_json,
                new.generated_at,
                new.collection_id,
                new.kind,
                &now,
                &now,
            ),
        )?;
        let word_id = transaction.last_insert_rowid();
        transaction.commit()?;
        self.get_word(word_id)
    }

    pub fn update_word(
        &self,
        word_id: i64,
        patch: WordPatch,
    ) -> Result<Option<Word>, StorageError> {
        self.initialize()?;
        let mut assignments: Vec<String> = Vec::new();
        let mut values: Vec<Value> = Vec::new();
        if let Some(phonetic) = patch.phonetic {
            assignments.push("phonetic = ?".to_string());
            let trimmed = phonetic.trim();
            values.push(if trimmed.is_empty() {
                Value::Null
            } else {
                Value::Text(trimmed.to_string())
            });
        }
        if let Some(meaning) = patch.meaning {
            assignments.push("meaning = ?".to_string());
            let trimmed = meaning.trim();
            values.push(if trimmed.is_empty() {
                Value::Null
            } else {
                Value::Text(trimmed.to_string())
            });
        }
        if let Some(inflections) = patch.inflections {
            assignments.push("inflections_json = ?".to_string());
            values.push(Value::Text(json_text(&inflections)?));
        }
        if let Some(collocations) = patch.collocations {
            assignments.push("collocations_json = ?".to_string());
            values.push(Value::Text(json_text(&collocations)?));
        }
        if let Some(examples) = patch.examples {
            assignments.push("examples_json = ?".to_string());
            values.push(Value::Text(json_text(&examples)?));
        }
        if let Some(generated_at) = patch.generated_at {
            assignments.push("generated_at = ?".to_string());
            values.push(Value::Text(generated_at));
        }
        if patch.collection_changed {
            assignments.push("collection_id = ?".to_string());
            values.push(
                patch
                    .collection_id
                    .map(Value::Integer)
                    .unwrap_or(Value::Null),
            );
        }
        assignments.push("updated_at = ?".to_string());
        values.push(Value::Text(now_iso()));

        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let existing = transaction
            .query_row(
                "SELECT id, display, text_hash, kind, collection_id FROM words WHERE id = ?",
                [word_id],
                |row| {
                    Ok((
                        row.get::<_, i64>("id")?,
                        row.get::<_, String>("display")?,
                        row.get::<_, String>("text_hash")?,
                        row.get::<_, Option<String>>("kind")?,
                        row.get::<_, Option<i64>>("collection_id")?,
                    ))
                },
            )
            .ok();
        let Some((existing_id, display, hash, row_kind, current_collection)) = existing else {
            return Ok(None);
        };
        if patch.collection_changed && patch.collection_id != current_collection {
            if let Some(collection_id) = patch.collection_id {
                let duplicate = transaction
                    .query_row(
                        "SELECT kind FROM words \
                         WHERE collection_id = ? AND text_hash = ? AND id != ? LIMIT 1",
                        (collection_id, &hash, word_id),
                        |row| row.get::<_, Option<String>>("kind"),
                    )
                    .ok();
                if let Some(kind) = duplicate {
                    let kind = kind
                        .filter(|value| !value.is_empty())
                        .or_else(|| row_kind.clone())
                        .unwrap_or_else(|| "word".to_string());
                    return Err(StorageError::DuplicateInCollection {
                        kind,
                        text: display,
                    });
                }
            }
        }
        let _ = existing_id;
        let sql = format!("UPDATE words SET {} WHERE id = ?", assignments.join(", "));
        values.push(Value::Integer(word_id));
        transaction.execute(&sql, params_from_iter(values.iter()))?;
        transaction.commit()?;
        self.get_word(word_id)
    }

    pub fn delete_word(&self, word_id: i64) -> Result<bool, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let changed = connection.execute("DELETE FROM words WHERE id = ?", [word_id])?;
        Ok(changed > 0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::test_support::*;

    #[test]
    fn create_word_and_sync_details() {
        let (_dir, storage) = setup();
        let word = storage
            .create_word(NewWord {
                text: "apple",
                phonetic: Some("/ˈæpəl/"),
                meaning: Some("苹果"),
                inflections: Some(&[WordInflection {
                    label: "复数".to_string(),
                    form: "apples".to_string(),
                }]),
                collocations: Some(&[WordCollocation {
                    phrase: "eat an apple".to_string(),
                    meaning: Some("吃苹果".to_string()),
                    example: Some("I eat an apple every day.".to_string()),
                    example_translation: Some("我每天吃一个苹果。".to_string()),
                    examples: vec![],
                }]),
                examples: None,
                generated_at: Some("2026-12-13T00:00:00+00:00"),
                collection_id: None,
                kind: "word",
            })
            .expect("create")
            .expect("record");
        assert_eq!(word.display, "apple");
        assert_eq!(word.inflections[0].form, "apples");
        assert_eq!(word.collocations[0].phrase, "eat an apple");
        assert_eq!(word.state, "unadded");
        assert_eq!(
            word.generated_at.as_deref(),
            Some("2026-12-13T00:00:00+00:00")
        );

        let duplicate = create_word(&storage, "Apple", None);
        assert_eq!(duplicate.id, word.id);
        assert_eq!(storage.word_stats().expect("stats").total, 1);
    }

    #[test]
    fn create_word_dedupes_by_text_hash() {
        let (_dir, storage) = setup();
        let word = create_phrase(&storage, "look forward to", None);
        assert_eq!(word.text_hash, text_hash("look forward to"));
        let duplicate = create_phrase(&storage, "  Look   forward to! ", None);
        assert_eq!(duplicate.id, word.id);
        assert_eq!(storage.word_stats().expect("stats").total, 1);
    }

    #[test]
    fn word_card_and_review() {
        let (_dir, storage) = setup();
        let word = storage
            .create_word(NewWord {
                text: "apple",
                phonetic: None,
                meaning: Some("苹果"),
                inflections: None,
                collocations: None,
                examples: None,
                generated_at: None,
                collection_id: None,
                kind: "word",
            })
            .expect("create")
            .expect("record");
        let added = storage
            .create_word_card(word.id)
            .expect("card")
            .expect("record");
        assert_eq!(added.state, "learning");
        assert!(added.due.is_some());

        let queue = storage.review_queue(20).expect("queue");
        assert_eq!(queue.len(), 1);
        assert_eq!(queue[0].lemma, "apple");

        let reviewed = storage
            .review_word(word.id, 3)
            .expect("review")
            .expect("record");
        assert_eq!(reviewed.reps, 1);
        assert!(matches!(reviewed.state.as_str(), "learning" | "review"));
        let detailed = storage.get_word(word.id).expect("get").expect("record");
        let reviews = detailed.reviews.clone().unwrap_or_default();
        assert_eq!(reviews.len(), 1);
        assert_eq!(reviews[0].rating, 3);

        let updated = storage
            .update_word(
                word.id,
                WordPatch {
                    meaning: Some("苹果（复数 apples）".to_string()),
                    ..Default::default()
                },
            )
            .expect("update")
            .expect("record");
        assert_eq!(updated.meaning.as_deref(), Some("苹果（复数 apples）"));
    }

    #[test]
    fn delete_word_and_card() {
        let (_dir, storage) = setup();
        let word = create_word(&storage, "apple", None);
        storage.create_word_card(word.id).expect("card");
        assert!(storage.delete_word_card(word.id).expect("delete card"));
        let remaining = storage.list_words(None, None, None, 500).expect("list");
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].state, "unadded");
        assert!(storage.delete_word(word.id).expect("delete word"));
        assert!(
            storage
                .list_words(None, None, None, 500)
                .expect("list")
                .is_empty()
        );
    }

    #[test]
    fn update_word_details_and_clear_meaning() {
        let (_dir, storage) = setup();
        let word = create_word(&storage, "apple", None);
        let updated = storage
            .update_word(
                word.id,
                WordPatch {
                    phonetic: Some("/ˈæpəl/".to_string()),
                    meaning: Some("苹果".to_string()),
                    inflections: Some(vec![WordInflection {
                        label: "复数".to_string(),
                        form: "apples".to_string(),
                    }]),
                    collocations: Some(vec![WordCollocation {
                        phrase: "eat an apple".to_string(),
                        meaning: Some("吃苹果".to_string()),
                        example: Some("I eat an apple.".to_string()),
                        example_translation: Some("我吃一个苹果。".to_string()),
                        examples: vec![],
                    }]),
                    ..Default::default()
                },
            )
            .expect("update")
            .expect("record");
        assert_eq!(updated.phonetic.as_deref(), Some("/ˈæpəl/"));
        assert_eq!(updated.meaning.as_deref(), Some("苹果"));
        assert_eq!(updated.inflections[0].label, "复数");
        assert_eq!(updated.collocations[0].phrase, "eat an apple");

        let cleared = storage
            .update_word(
                word.id,
                WordPatch {
                    meaning: Some(String::new()),
                    ..Default::default()
                },
            )
            .expect("clear")
            .expect("record");
        assert_eq!(cleared.meaning, None);
        assert_eq!(cleared.phonetic.as_deref(), Some("/ˈæpəl/"));
    }

    #[test]
    fn words_belong_to_collections() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let word = create_word(&storage, "apple", Some(collection.id));
        assert_eq!(word.collection_id, Some(collection.id));
        assert_eq!(word.collection_name.as_deref(), Some("Deck"));

        let detailed = storage
            .get_collection(collection.id)
            .expect("get")
            .expect("record");
        assert_eq!(detailed.word_count, 1);
        assert_eq!(detailed.sentence_count, 0);
        let listed = storage
            .list_words(None, Some(collection.id), None, 500)
            .expect("list");
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].lemma, "apple");

        let moved = storage
            .update_word(
                word.id,
                WordPatch {
                    collection_id: None,
                    collection_changed: true,
                    ..Default::default()
                },
            )
            .expect("move")
            .expect("record");
        assert_eq!(moved.collection_id, None);
        assert!(
            storage
                .list_words(None, Some(collection.id), None, 500)
                .expect("list")
                .is_empty()
        );
        storage
            .update_word(
                word.id,
                WordPatch {
                    collection_id: Some(collection.id),
                    collection_changed: true,
                    ..Default::default()
                },
            )
            .expect("move back");
        assert!(storage.delete_collection(collection.id).expect("delete"));
        let remaining = storage.get_word(word.id).expect("get").expect("record");
        assert_eq!(remaining.collection_id, None);
    }
}
