use rusqlite::params_from_iter;
use rusqlite::types::Value;

use super::contents::{CONTENT_SELECT, content_from_row};
use super::types::*;
use super::{Storage, StorageError};
use crate::util::now_iso;

impl Storage {
    pub fn create_content_card(&self, content_id: i64) -> Result<Option<Content>, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let due: Option<Option<String>> = transaction
            .query_row(
                "SELECT due FROM contents WHERE id = ?",
                [content_id],
                |row| row.get(0),
            )
            .ok();
        let Some(due) = due else {
            return Ok(None);
        };
        if due.is_none() {
            Self::insert_card(&transaction, content_id, &now_iso())?;
        }
        transaction.commit()?;
        self.get_content(content_id)
    }

    pub fn delete_content_card(&self, content_id: i64) -> Result<bool, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let changed = connection.execute(
            "UPDATE contents SET
                card_json = NULL, due = NULL, state = NULL, reps = 0, lapses = 0,
                last_review = NULL, updated_at = ?
             WHERE id = ? AND due IS NOT NULL",
            (now_iso(), content_id),
        )?;
        Ok(changed > 0)
    }

    pub fn review_content(
        &self,
        content_id: i64,
        rating: i64,
    ) -> Result<Option<Content>, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let due: Option<Option<String>> = transaction
            .query_row(
                "SELECT due FROM contents WHERE id = ?",
                [content_id],
                |row| row.get(0),
            )
            .ok();
        let Some(due) = due else {
            return Ok(None);
        };
        if due.is_none() {
            Self::insert_card(&transaction, content_id, &now_iso())?;
        }
        let review_log = self.review_card(&transaction, content_id, rating)?;
        if let Some(log) = review_log {
            transaction.execute(
                "INSERT INTO reviews (content_id, rating, review_json, reviewed_at) \
                 VALUES (?, ?, ?, ?)",
                (content_id, rating, log.to_json(), &log.review_datetime),
            )?;
        }
        transaction.commit()?;
        self.get_content(content_id)
    }

    pub fn review_queue_items(
        &self,
        collection_id: Option<i64>,
        limit: i64,
    ) -> Result<Vec<Content>, StorageError> {
        self.initialize()?;
        let now = now_iso();
        let limit = limit.clamp(1, 100);
        let connection = self.connect()?;
        let collection_clause = if collection_id.is_some() {
            " AND c.collection_id = ?"
        } else {
            ""
        };

        let mut due_values: Vec<Value> = vec![Value::Text(now)];
        if let Some(id) = collection_id {
            due_values.push(Value::Integer(id));
        }
        due_values.push(Value::Integer(limit));
        let due_sql = format!(
            "{CONTENT_SELECT} WHERE c.due IS NOT NULL AND c.due <= ?{collection_clause} \
             ORDER BY c.due ASC, c.id ASC LIMIT ?"
        );
        let mut due_statement = connection.prepare(&due_sql)?;
        let items = due_statement
            .query_map(params_from_iter(due_values.iter()), content_from_row)?
            .collect::<Result<Vec<_>, _>>()?;

        let remaining = limit - items.len() as i64;
        if remaining <= 0 {
            return Ok(items);
        }

        let mut new_values: Vec<Value> = Vec::new();
        if let Some(id) = collection_id {
            new_values.push(Value::Integer(id));
        }
        new_values.push(Value::Integer(remaining));
        let new_sql = format!(
            "{CONTENT_SELECT} WHERE c.due IS NULL{collection_clause} \
             ORDER BY c.created_at ASC, c.id ASC LIMIT ?"
        );
        let mut new_statement = connection.prepare(&new_sql)?;
        let mut items = items;
        items.extend(
            new_statement
                .query_map(params_from_iter(new_values.iter()), content_from_row)?
                .collect::<Result<Vec<_>, _>>()?,
        );
        Ok(items)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::test_support::*;
    use rusqlite::Connection;

    #[test]
    fn cards_reviews_queue_and_delete() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let word = create_word(&storage, "apple", Some(collection.id));
        let sentence = create_sentence(&storage, "I eat an apple.", Some(collection.id));

        let queue = storage
            .review_queue_items(Some(collection.id), 10)
            .expect("queue");
        assert_eq!(queue.len(), 2);
        assert!(queue.iter().any(|item| item.kind == ContentKind::Word));
        assert!(queue.iter().any(|item| item.kind == ContentKind::Sentence));

        let reviewed_sentence = storage
            .review_content(sentence.id, 3)
            .expect("review")
            .expect("record");
        assert_eq!(reviewed_sentence.reps, 1);
        assert!(reviewed_sentence.due.is_some());
        assert!(matches!(
            reviewed_sentence.state.as_str(),
            "learning" | "review"
        ));
        assert_eq!(
            reviewed_sentence.reviews.as_deref().map(|rows| rows.len()),
            Some(1)
        );

        let card = storage
            .create_content_card(word.id)
            .expect("card")
            .expect("record");
        assert_eq!(card.state, "learning");
        let easy = storage
            .review_content(word.id, 4)
            .expect("review")
            .expect("record");
        assert_eq!(easy.state, "review");
        assert_eq!(easy.lapses, 0);
        let again = storage
            .review_content(word.id, 1)
            .expect("review")
            .expect("record");
        assert_eq!(again.state, "relearning");
        assert_eq!(again.lapses, 1);
        assert!(
            storage
                .review_queue_items(None, 10)
                .expect("queue")
                .is_empty()
        );

        assert!(
            storage
                .delete_content_card(sentence.id)
                .expect("delete card")
        );
        assert_eq!(
            storage
                .get_content(sentence.id)
                .expect("get")
                .map(|record| record.state),
            Some("unadded".to_string())
        );
        assert!(storage.delete_content(word.id).expect("delete"));
        assert!(storage.get_content(word.id).expect("get").is_none());
    }

    #[test]
    fn reviews_existing_python_card_json() {
        let (dir, storage) = setup();
        let word = create_word(&storage, "apple", None);
        {
            let connection = Connection::open(dir.path().join("dianwo.db")).expect("open");
            connection
                .execute(
                    "UPDATE contents SET card_json = ?, due = ?, state = 2, reps = 3, lapses = 1, \
                     last_review = ? WHERE id = ?",
                    rusqlite::params![
                        r#"{"card_id": 1234567890123, "state": 2, "step": null, "stability": 5.5, "difficulty": 4.2, "due": "2020-01-01T00:00:00+00:00", "last_review": "2019-12-01T00:00:00+00:00"}"#,
                        "2020-01-01T00:00:00+00:00",
                        "2019-12-01T00:00:00+00:00",
                        word.id,
                    ],
                )
                .expect("insert card");
        }
        let reviewed = storage
            .review_content(word.id, 3)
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
                "SELECT card_json FROM contents WHERE id = ?",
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
