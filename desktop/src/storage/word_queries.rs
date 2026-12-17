use rusqlite::params_from_iter;
use rusqlite::types::Value;

use super::hash::text_hash;
use super::types::*;
use super::words::{WORD_SELECT, word_from_row};
use super::{Storage, StorageError};
use crate::util::now_iso;

impl Storage {
    pub fn word_kind_in_collection(
        &self,
        text: &str,
        collection_id: i64,
        exclude_id: Option<i64>,
    ) -> Result<Option<String>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let mut query =
            "SELECT kind FROM words WHERE collection_id = ? AND text_hash = ?".to_string();
        let mut values = vec![Value::Integer(collection_id), Value::Text(text_hash(text))];
        if let Some(exclude_id) = exclude_id {
            query.push_str(" AND id != ?");
            values.push(Value::Integer(exclude_id));
        }
        query.push_str(" LIMIT 1");
        let mut statement = connection.prepare(&query)?;
        let mut rows = statement.query(params_from_iter(values.iter()))?;
        match rows.next()? {
            Some(row) => {
                let kind: Option<String> = row.get(0)?;
                Ok(Some(if kind.as_deref() == Some("phrase") {
                    "phrase".to_string()
                } else {
                    "word".to_string()
                }))
            }
            None => Ok(None),
        }
    }

    pub fn list_words(
        &self,
        query: Option<&str>,
        collection_id: Option<i64>,
        kind: Option<&str>,
        limit: i64,
    ) -> Result<Vec<Word>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let mut clauses: Vec<String> = Vec::new();
        let mut values: Vec<Value> = Vec::new();
        if let Some(query) = query.filter(|value| !value.is_empty()) {
            clauses.push("w.lemma LIKE ?".to_string());
            values.push(Value::Text(format!("%{}%", query.trim().to_lowercase())));
        }
        if let Some(collection_id) = collection_id {
            clauses.push("w.collection_id = ?".to_string());
            values.push(Value::Integer(collection_id));
        }
        if let Some(kind) = kind {
            clauses.push("w.kind = ?".to_string());
            values.push(Value::Text(kind.to_string()));
        }
        let mut sql = WORD_SELECT.to_string();
        if !clauses.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&clauses.join(" AND "));
        }
        sql.push_str(" ORDER BY w.lemma COLLATE NOCASE LIMIT ?");
        values.push(Value::Integer(limit.clamp(1, 1000)));
        let mut statement = connection.prepare(&sql)?;
        let rows = statement.query_map(params_from_iter(values.iter()), word_from_row)?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn word_stats(&self) -> Result<WordStats, StorageError> {
        self.initialize()?;
        let now = now_iso();
        let connection = self.connect()?;
        let stats = connection.query_row(
            r#"
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN c.word_id IS NULL THEN 1 ELSE 0 END), 0) AS unadded,
                COALESCE(SUM(CASE WHEN c.due <= ? THEN 1 ELSE 0 END), 0) AS due,
                COALESCE(SUM(CASE WHEN c.state = 1 THEN 1 ELSE 0 END), 0) AS learning,
                COALESCE(SUM(CASE WHEN c.state IN (2, 3) THEN 1 ELSE 0 END), 0) AS review
            FROM words w
            LEFT JOIN word_cards c ON c.word_id = w.id
            "#,
            (&now,),
            |row| {
                Ok(WordStats {
                    total: row.get("total")?,
                    unadded: row.get("unadded")?,
                    due: row.get("due")?,
                    learning: row.get("learning")?,
                    review: row.get("review")?,
                })
            },
        )?;
        Ok(stats)
    }

    pub fn review_queue(&self, limit: i64) -> Result<Vec<Word>, StorageError> {
        self.initialize()?;
        let now = now_iso();
        let connection = self.connect()?;
        let sql = format!(
            "{WORD_SELECT} WHERE c.due <= ? ORDER BY c.due ASC, w.lemma COLLATE NOCASE LIMIT ?"
        );
        let mut statement = connection.prepare(&sql)?;
        let rows = statement.query_map((&now, limit.clamp(1, 100)), word_from_row)?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::NewWord;
    use crate::storage::test_support::*;

    #[test]
    fn phrase_cards_store_examples() {
        let (_dir, storage) = setup();
        let examples = [WordExample {
            sentence: "I look forward to seeing you.".to_string(),
            translation: Some("我期待见到你。".to_string()),
        }];
        let word = storage
            .create_word(NewWord {
                text: "look forward to",
                phonetic: None,
                meaning: Some("期待"),
                inflections: None,
                collocations: None,
                examples: Some(examples.as_slice()),
                generated_at: None,
                collection_id: None,
                kind: "phrase",
            })
            .expect("create")
            .expect("record");
        assert_eq!(word.kind, "phrase");
        assert!(word.examples[0].sentence.starts_with("I look forward"));

        let phrases = storage
            .list_words(None, None, Some("phrase"), 500)
            .expect("list");
        assert_eq!(phrases.len(), 1);
        assert_eq!(phrases[0].lemma, "look forward to");
        assert!(
            storage
                .list_words(None, None, Some("word"), 500)
                .expect("list")
                .is_empty()
        );
    }

    #[test]
    fn word_stats_and_kind_lookup() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let word = create_word(&storage, "apple", Some(collection.id));
        assert_eq!(
            storage
                .word_kind_in_collection("Apple", collection.id, None)
                .expect("lookup")
                .as_deref(),
            Some("word")
        );
        assert_eq!(
            storage
                .word_kind_in_collection("Apple", collection.id, Some(word.id))
                .expect("lookup"),
            None
        );
        storage.create_word_card(word.id).expect("card");
        let stats = storage.word_stats().expect("stats");
        assert_eq!(stats.total, 1);
        assert_eq!(stats.unadded, 0);
        assert_eq!(stats.learning, 1);
    }
}
