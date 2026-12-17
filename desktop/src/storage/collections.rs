use rusqlite::Row;

use super::types::*;
use super::{Storage, StorageError};
use crate::util::now_iso;

pub(super) const COLLECTION_SELECT: &str = r#"
    SELECT c.id, c.name, c.color, c.created_at, c.updated_at,
           (SELECT COUNT(*) FROM sentences s WHERE s.collection_id = c.id) AS sentence_count,
           (SELECT COUNT(*) FROM words w WHERE w.collection_id = c.id) AS word_count
    FROM collections c
"#;

fn collection_from_row(row: &Row<'_>) -> rusqlite::Result<Collection> {
    Ok(Collection {
        id: row.get("id")?,
        name: row.get("name")?,
        color: row.get("color")?,
        sentence_count: row.get("sentence_count")?,
        word_count: row.get("word_count")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

impl Storage {
    pub fn list_collections(&self) -> Result<Vec<Collection>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let sql = format!("{COLLECTION_SELECT} ORDER BY c.name COLLATE NOCASE");
        let mut statement = connection.prepare(&sql)?;
        let rows = statement.query_map([], collection_from_row)?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn get_collection(&self, collection_id: i64) -> Result<Option<Collection>, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let sql = format!("{COLLECTION_SELECT} WHERE c.id = ?");
        let mut statement = connection.prepare(&sql)?;
        let mut rows = statement.query_map([collection_id], collection_from_row)?;
        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    }

    pub fn create_collection(&self, name: &str, color: &str) -> Result<Collection, StorageError> {
        self.initialize()?;
        let now = now_iso();
        let connection = self.connect()?;
        let result = connection.execute(
            "INSERT INTO collections (name, color, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (name, color, &now, &now),
        );
        match result {
            Ok(_) => {}
            Err(rusqlite::Error::SqliteFailure(error, _))
                if error.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                return Err(StorageError::CollectionNameTaken(name.to_string()));
            }
            Err(error) => return Err(error.into()),
        }
        let id = connection.last_insert_rowid();
        self.get_collection(id)?
            .ok_or_else(|| StorageError::Invalid("集合创建后无法读取。".to_string()))
    }

    pub fn update_collection(
        &self,
        collection_id: i64,
        name: &str,
        color: Option<&str>,
    ) -> Result<Option<Collection>, StorageError> {
        let current = match self.get_collection(collection_id)? {
            Some(value) => value,
            None => return Ok(None),
        };
        let next_color = color
            .filter(|value| !value.is_empty())
            .unwrap_or(&current.color);
        let now = now_iso();
        let connection = self.connect()?;
        let result = connection.execute(
            "UPDATE collections SET name = ?, color = ?, updated_at = ? WHERE id = ?",
            (name, next_color, &now, collection_id),
        );
        match result {
            Ok(_) => {}
            Err(rusqlite::Error::SqliteFailure(error, _))
                if error.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                return Err(StorageError::CollectionNameTaken(name.to_string()));
            }
            Err(error) => return Err(error.into()),
        }
        self.get_collection(collection_id)
    }

    pub fn delete_collection(&self, collection_id: i64) -> Result<bool, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let now = now_iso();
        transaction.execute(
            "UPDATE sentences SET collection_id = NULL, updated_at = ? WHERE collection_id = ?",
            (&now, collection_id),
        )?;
        let changed =
            transaction.execute("DELETE FROM collections WHERE id = ?", [collection_id])?;
        transaction.commit()?;
        Ok(changed > 0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::test_support::*;
    use crate::storage::{NewSentence, SentencePatch};

    #[test]
    fn collection_crud_and_sentence_assignment() {
        let (_dir, storage) = setup();
        let collection = storage
            .create_collection("Daily English", "#3d8bff")
            .expect("create collection");
        assert_eq!(collection.sentence_count, 0);
        assert_eq!(collection.color, "#3d8bff");

        let duplicate = storage.create_collection("daily english", "#3d8bff");
        assert!(matches!(
            duplicate,
            Err(StorageError::CollectionNameTaken(_))
        ));

        let created = storage
            .create_sentence(NewSentence {
                text: "I like apples.",
                translation: Some("我喜欢苹果。"),
                voice: Some("af_heart"),
                speed: 1.0,
                chunks: &[chunk()],
                units: &[unit()],
                collection_id: Some(collection.id),
            })
            .expect("create sentence");
        assert_eq!(created.collection_id, Some(collection.id));
        assert_eq!(
            storage.list_collections().expect("list")[0].sentence_count,
            1
        );

        let moved = storage
            .update_sentence(
                created.id,
                SentencePatch {
                    collection_id: None,
                    collection_changed: true,
                    ..Default::default()
                },
            )
            .expect("update")
            .expect("record");
        assert_eq!(moved.collection_id, None);
        storage
            .update_sentence(
                created.id,
                SentencePatch {
                    collection_id: Some(collection.id),
                    collection_changed: true,
                    ..Default::default()
                },
            )
            .expect("update");

        let renamed = storage
            .update_collection(collection.id, "口语", Some("#22c55e"))
            .expect("rename")
            .expect("record");
        assert_eq!(renamed.name, "口语");
        assert_eq!(renamed.color, "#22c55e");
        let renamed_again = storage
            .update_collection(collection.id, "口语 2", None)
            .expect("rename")
            .expect("record");
        assert_eq!(renamed_again.color, "#22c55e");

        let second = create_collection(&storage, "Another");
        let conflict = storage.update_collection(second.id, "口语 2", None);
        assert!(matches!(
            conflict,
            Err(StorageError::CollectionNameTaken(_))
        ));
        assert!(storage.delete_collection(collection.id).expect("delete"));
        assert!(
            storage
                .get_collection(collection.id)
                .expect("get")
                .is_none()
        );
        let current = storage
            .get_sentence(created.id)
            .expect("get")
            .expect("record");
        assert_eq!(current.collection_id, None);
    }

    #[test]
    fn duplicate_cards_in_same_collection_are_rejected() {
        let (_dir, storage) = setup();
        let deck = create_collection(&storage, "Deck");
        let other = create_collection(&storage, "Other");

        let sentence = create_sentence(&storage, "I eat an apple.", Some(deck.id));
        let duplicate = storage.create_sentence(NewSentence {
            text: "I eat an apple.",
            translation: None,
            voice: None,
            speed: 1.0,
            chunks: &[chunk()],
            units: &[unit()],
            collection_id: Some(deck.id),
        });
        assert!(matches!(
            duplicate,
            Err(StorageError::DuplicateInCollection { .. })
        ));

        let other_sentence = create_sentence(&storage, "I eat an apple.", Some(other.id));
        let move_duplicate = storage.update_sentence(
            other_sentence.id,
            SentencePatch {
                collection_id: Some(deck.id),
                collection_changed: true,
                ..Default::default()
            },
        );
        assert!(matches!(
            move_duplicate,
            Err(StorageError::DuplicateInCollection { .. })
        ));
        assert_eq!(
            storage
                .get_sentence(other_sentence.id)
                .expect("get")
                .and_then(|record| record.collection_id),
            Some(other.id)
        );

        let word = create_word(&storage, "apple", Some(deck.id));
        assert_eq!(word.collection_id, Some(deck.id));
        let duplicate_word = storage.create_word(new_word("Apple", Some(deck.id), "word"));
        assert!(matches!(
            duplicate_word,
            Err(StorageError::DuplicateInCollection { .. })
        ));

        let phrase = create_phrase(&storage, "look up", Some(deck.id));
        assert_eq!(phrase.kind, "phrase");
        let duplicate_phrase = storage.create_word(new_word("look up", Some(deck.id), "phrase"));
        assert!(matches!(
            duplicate_phrase,
            Err(StorageError::DuplicateInCollection { .. })
        ));

        let updated = storage
            .update_sentence(
                sentence.id,
                SentencePatch {
                    speed: Some(1.2),
                    ..Default::default()
                },
            )
            .expect("update")
            .expect("record");
        assert_eq!(updated.speed, 1.2);
    }
}
