use rusqlite::params_from_iter;
use rusqlite::types::Value;

use super::sentences::{SENTENCE_SELECT, sentence_from_row};
use super::types::*;
use super::words::{WORD_SELECT, word_from_row};
use super::{Storage, StorageError};
use crate::util::now_iso;

impl Storage {
    pub fn create_word_card(&self, word_id: i64) -> Result<Option<Word>, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let exists: Option<i64> = transaction
            .query_row("SELECT id FROM words WHERE id = ?", [word_id], |row| {
                row.get(0)
            })
            .ok();
        if exists.is_none() {
            return Ok(None);
        }
        let card: Option<i64> = transaction
            .query_row(
                "SELECT word_id FROM word_cards WHERE word_id = ?",
                [word_id],
                |row| row.get(0),
            )
            .ok();
        if card.is_none() {
            Self::insert_card(&transaction, "word_cards", "word_id", word_id, &now_iso())?;
        }
        transaction.commit()?;
        self.get_word(word_id)
    }

    pub fn delete_word_card(&self, word_id: i64) -> Result<bool, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let changed = connection.execute("DELETE FROM word_cards WHERE word_id = ?", [word_id])?;
        Ok(changed > 0)
    }

    pub fn review_word(&self, word_id: i64, rating: i64) -> Result<Option<Word>, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let exists: Option<i64> = transaction
            .query_row("SELECT id FROM words WHERE id = ?", [word_id], |row| {
                row.get(0)
            })
            .ok();
        if exists.is_none() {
            return Ok(None);
        }
        let card: Option<i64> = transaction
            .query_row(
                "SELECT word_id FROM word_cards WHERE word_id = ?",
                [word_id],
                |row| row.get(0),
            )
            .ok();
        if card.is_none() {
            Self::insert_card(&transaction, "word_cards", "word_id", word_id, &now_iso())?;
        }
        let review_log =
            self.review_card(&transaction, "word_cards", "word_id", word_id, rating)?;
        if let Some(log) = review_log {
            transaction.execute(
                "INSERT INTO word_reviews (word_id, rating, review_json, reviewed_at) \
                 VALUES (?, ?, ?, ?)",
                (word_id, rating, log.to_json(), &log.review_datetime),
            )?;
        }
        transaction.commit()?;
        self.get_word(word_id)
    }

    pub fn create_sentence_card(&self, sentence_id: i64) -> Result<Option<Sentence>, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let exists: Option<i64> = transaction
            .query_row(
                "SELECT id FROM sentences WHERE id = ?",
                [sentence_id],
                |row| row.get(0),
            )
            .ok();
        if exists.is_none() {
            return Ok(None);
        }
        let card: Option<i64> = transaction
            .query_row(
                "SELECT sentence_id FROM sentence_cards WHERE sentence_id = ?",
                [sentence_id],
                |row| row.get(0),
            )
            .ok();
        if card.is_none() {
            Self::insert_card(
                &transaction,
                "sentence_cards",
                "sentence_id",
                sentence_id,
                &now_iso(),
            )?;
        }
        transaction.commit()?;
        self.get_sentence(sentence_id)
    }

    pub fn delete_sentence_card(&self, sentence_id: i64) -> Result<bool, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let changed = connection.execute(
            "DELETE FROM sentence_cards WHERE sentence_id = ?",
            [sentence_id],
        )?;
        Ok(changed > 0)
    }

    pub fn review_sentence(
        &self,
        sentence_id: i64,
        rating: i64,
    ) -> Result<Option<Sentence>, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let exists: Option<i64> = transaction
            .query_row(
                "SELECT id FROM sentences WHERE id = ?",
                [sentence_id],
                |row| row.get(0),
            )
            .ok();
        if exists.is_none() {
            return Ok(None);
        }
        let card: Option<i64> = transaction
            .query_row(
                "SELECT sentence_id FROM sentence_cards WHERE sentence_id = ?",
                [sentence_id],
                |row| row.get(0),
            )
            .ok();
        if card.is_none() {
            Self::insert_card(
                &transaction,
                "sentence_cards",
                "sentence_id",
                sentence_id,
                &now_iso(),
            )?;
        }
        let review_log = self.review_card(
            &transaction,
            "sentence_cards",
            "sentence_id",
            sentence_id,
            rating,
        )?;
        if let Some(log) = review_log {
            transaction.execute(
                "INSERT INTO sentence_reviews (sentence_id, rating, review_json, reviewed_at) \
                 VALUES (?, ?, ?, ?)",
                (sentence_id, rating, log.to_json(), &log.review_datetime),
            )?;
        }
        transaction.commit()?;
        self.get_sentence(sentence_id)
    }

    pub fn review_queue_items(
        &self,
        collection_id: Option<i64>,
        limit: i64,
    ) -> Result<Vec<ReviewQueueItem>, StorageError> {
        self.initialize()?;
        let now = now_iso();
        let limit = limit.clamp(1, 100);
        let connection = self.connect()?;

        let word_clause = if collection_id.is_some() {
            " AND w.collection_id = ?"
        } else {
            ""
        };
        let sentence_clause = if collection_id.is_some() {
            " AND s.collection_id = ?"
        } else {
            ""
        };

        let mut word_params: Vec<Value> = Vec::new();
        if let Some(id) = collection_id {
            word_params.push(Value::Integer(id));
        }
        let mut sentence_params: Vec<Value> = Vec::new();
        if let Some(id) = collection_id {
            sentence_params.push(Value::Integer(id));
        }

        let mut due_words_stmt = connection.prepare(&format!(
            "{WORD_SELECT} WHERE c.due <= ?{word_clause} ORDER BY c.due ASC LIMIT ?"
        ))?;
        let mut due_word_values: Vec<Value> = vec![Value::Text(now.clone())];
        due_word_values.extend(word_params.iter().cloned());
        due_word_values.push(Value::Integer(limit));
        let due_words = due_words_stmt
            .query_map(params_from_iter(due_word_values.iter()), word_from_row)?
            .collect::<Result<Vec<_>, _>>()?;

        let mut due_sentences_stmt = connection.prepare(&format!(
            "{SENTENCE_SELECT} WHERE sc.due <= ?{sentence_clause} ORDER BY sc.due ASC LIMIT ?"
        ))?;
        let mut due_sentence_values: Vec<Value> = vec![Value::Text(now.clone())];
        due_sentence_values.extend(sentence_params.iter().cloned());
        due_sentence_values.push(Value::Integer(limit));
        let due_sentences = due_sentences_stmt
            .query_map(
                params_from_iter(due_sentence_values.iter()),
                sentence_from_row,
            )?
            .collect::<Result<Vec<_>, _>>()?;

        let mut due_pairs: Vec<(String, String, ReviewQueueItem)> = Vec::new();
        for word in due_words {
            let due = word.due.clone().unwrap_or_default();
            due_pairs.push((
                due,
                "word".to_string(),
                ReviewQueueItem {
                    kind: "word".to_string(),
                    word: Some(word.without_reviews()),
                    sentence: None,
                },
            ));
        }
        for sentence in due_sentences {
            let due = sentence.due.clone().unwrap_or_default();
            due_pairs.push((
                due,
                "sentence".to_string(),
                ReviewQueueItem {
                    kind: "sentence".to_string(),
                    word: None,
                    sentence: Some(sentence),
                },
            ));
        }
        due_pairs.sort_by(|left, right| left.0.cmp(&right.0));
        let mut items: Vec<ReviewQueueItem> = due_pairs
            .into_iter()
            .take(limit as usize)
            .map(|(_, _, item)| item)
            .collect();

        let remaining = limit - items.len() as i64;
        if remaining > 0 {
            let mut new_words_stmt = connection.prepare(&format!(
                "{WORD_SELECT} WHERE c.word_id IS NULL{word_clause} \
                 ORDER BY w.created_at ASC, w.id ASC LIMIT ?"
            ))?;
            let mut new_word_values = word_params.clone();
            new_word_values.push(Value::Integer(remaining));
            let new_words = new_words_stmt
                .query_map(params_from_iter(new_word_values.iter()), word_from_row)?
                .collect::<Result<Vec<_>, _>>()?;

            let mut new_sentences_stmt = connection.prepare(&format!(
                "{SENTENCE_SELECT} WHERE sc.sentence_id IS NULL{sentence_clause} \
                 ORDER BY s.created_at ASC, s.id ASC LIMIT ?"
            ))?;
            let mut new_sentence_values = sentence_params.clone();
            new_sentence_values.push(Value::Integer(remaining));
            let new_sentences = new_sentences_stmt
                .query_map(
                    params_from_iter(new_sentence_values.iter()),
                    sentence_from_row,
                )?
                .collect::<Result<Vec<_>, _>>()?;

            let mut new_pairs: Vec<(String, ReviewQueueItem)> = Vec::new();
            for word in new_words {
                new_pairs.push((
                    word.created_at.clone(),
                    ReviewQueueItem {
                        kind: "word".to_string(),
                        word: Some(word.without_reviews()),
                        sentence: None,
                    },
                ));
            }
            for sentence in new_sentences {
                new_pairs.push((
                    sentence.created_at.clone(),
                    ReviewQueueItem {
                        kind: "sentence".to_string(),
                        word: None,
                        sentence: Some(sentence),
                    },
                ));
            }
            new_pairs.sort_by(|left, right| left.0.cmp(&right.0));
            items.extend(
                new_pairs
                    .into_iter()
                    .take(remaining as usize)
                    .map(|(_, item)| item),
            );
        }
        Ok(items)
    }
}
