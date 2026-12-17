use rusqlite::Connection;

use super::hash::text_hash;
use super::{Storage, StorageError};

const SCHEMA_SQL: &str = include_str!("schema.sql");

pub(super) fn initialize(storage: &Storage) -> Result<(), StorageError> {
    let connection = storage.connect()?;
    connection.execute_batch("PRAGMA journal_mode=WAL;")?;
    connection.execute_batch(SCHEMA_SQL)?;

    let collection_columns = table_columns(&connection, "collections")?;
    if !collection_columns.iter().any(|column| column == "color") {
        connection.execute_batch(
            "ALTER TABLE collections ADD COLUMN color TEXT NOT NULL DEFAULT '#3d8bff'",
        )?;
    }

    let sentence_columns = table_columns(&connection, "sentences")?;
    if !sentence_columns
        .iter()
        .any(|column| column == "collection_id")
    {
        connection.execute_batch(
            "ALTER TABLE sentences ADD COLUMN collection_id INTEGER \
                 REFERENCES collections(id) ON DELETE SET NULL",
        )?;
    }
    if !sentence_columns.iter().any(|column| column == "text_hash") {
        connection
            .execute_batch("ALTER TABLE sentences ADD COLUMN text_hash TEXT NOT NULL DEFAULT ''")?;
    }

    let word_columns = table_columns(&connection, "words")?;
    if !word_columns
        .iter()
        .any(|column| column == "inflections_json")
    {
        connection.execute_batch(
            "ALTER TABLE words ADD COLUMN inflections_json TEXT NOT NULL DEFAULT '[]'",
        )?;
    }
    if !word_columns
        .iter()
        .any(|column| column == "collocations_json")
    {
        connection.execute_batch(
            "ALTER TABLE words ADD COLUMN collocations_json TEXT NOT NULL DEFAULT '[]'",
        )?;
    }
    if !word_columns.iter().any(|column| column == "generated_at") {
        connection.execute_batch("ALTER TABLE words ADD COLUMN generated_at TEXT")?;
    }
    if !word_columns.iter().any(|column| column == "examples_json") {
        connection.execute_batch(
            "ALTER TABLE words ADD COLUMN examples_json TEXT NOT NULL DEFAULT '[]'",
        )?;
    }
    if !word_columns.iter().any(|column| column == "kind") {
        connection
            .execute_batch("ALTER TABLE words ADD COLUMN kind TEXT NOT NULL DEFAULT 'word'")?;
    }
    if !word_columns.iter().any(|column| column == "collection_id") {
        connection.execute_batch(
            "ALTER TABLE words ADD COLUMN collection_id INTEGER \
                 REFERENCES collections(id) ON DELETE SET NULL",
        )?;
    }
    if !word_columns.iter().any(|column| column == "text_hash") {
        connection
            .execute_batch("ALTER TABLE words ADD COLUMN text_hash TEXT NOT NULL DEFAULT ''")?;
    }
    connection.execute_batch("DROP TABLE IF EXISTS word_occurrences")?;

    for (table, source) in [("sentences", "text"), ("words", "display")] {
        let rows = {
            let sql = format!("SELECT id, {source} AS value FROM {table} WHERE text_hash = ''");
            let mut statement = connection.prepare(&sql)?;
            let mapped = statement.query_map([], |row| {
                Ok((
                    row.get::<_, i64>("id")?,
                    row.get::<_, Option<String>>("value")?,
                ))
            })?;
            mapped.collect::<Result<Vec<_>, _>>()?
        };
        for (id, value) in rows {
            let digest = text_hash(value.as_deref().unwrap_or(""));
            connection.execute(
                &format!("UPDATE {table} SET text_hash = ? WHERE id = ?"),
                (digest, id),
            )?;
        }
        connection.execute_batch(&format!(
            "CREATE INDEX IF NOT EXISTS idx_{table}_text_hash ON {table}(text_hash)"
        ))?;
    }

    let _ = connection.execute_batch("PRAGMA optimize;");
    Ok(())
}

pub(super) fn table_columns(
    connection: &Connection,
    table: &str,
) -> Result<Vec<String>, StorageError> {
    let mut statement = connection.prepare(&format!("PRAGMA table_info({table})"))?;
    let rows = statement.query_map([], |row| row.get::<_, String>("name"))?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initialise_migrates_old_sentence_table() {
        let dir = tempfile::tempdir().expect("temp dir");
        let database = dir.path().join("dianwo.db");
        {
            let connection = Connection::open(&database).expect("open");
            connection
                .execute_batch(
                    r#"
                    CREATE TABLE collections (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );
                    CREATE TABLE sentences (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        text TEXT NOT NULL,
                        translation TEXT,
                        voice TEXT,
                        speed REAL NOT NULL DEFAULT 1.0,
                        chunks_json TEXT NOT NULL,
                        units_json TEXT NOT NULL,
                        practice_count INTEGER NOT NULL DEFAULT 0,
                        last_practiced_at TEXT,
                        best_accuracy REAL,
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );
                    "#,
                )
                .expect("old schema");
        }
        let storage = Storage::new(database.clone());
        storage.initialize().expect("initialise");
        let connection = Connection::open(&database).expect("open");
        let columns = table_columns(&connection, "sentences").expect("columns");
        let collection_columns = table_columns(&connection, "collections").expect("columns");
        assert!(columns.iter().any(|value| value == "collection_id"));
        assert!(columns.iter().any(|value| value == "text_hash"));
        assert!(collection_columns.iter().any(|value| value == "color"));
    }

    #[test]
    fn text_hash_backfills_existing_rows() {
        let dir = tempfile::tempdir().expect("temp dir");
        let database = dir.path().join("dianwo.db");
        let storage = Storage::new(database.clone());
        storage.initialize().expect("initialise");
        {
            let connection = Connection::open(&database).expect("open");
            connection
                .execute(
                    "INSERT INTO sentences (text, translation, voice, speed, chunks_json, units_json, \
                     created_at, updated_at) VALUES ('Hello there.', NULL, NULL, 1.0, '[]', '[]', \
                     'now', 'now')",
                    [],
                )
                .expect("insert sentence");
            connection
                .execute(
                    "INSERT INTO words (lemma, display, created_at, updated_at) \
                     VALUES ('look forward to', 'look forward to', 'now', 'now')",
                    [],
                )
                .expect("insert word");
            connection
                .execute("UPDATE sentences SET text_hash = ''", [])
                .expect("clear sentence hash");
            connection
                .execute("UPDATE words SET text_hash = ''", [])
                .expect("clear word hash");
        }
        let reinitialised = Storage::new(database.clone());
        reinitialised.initialize().expect("initialise again");
        let connection = Connection::open(&database).expect("open");
        let sentence_hash: String = connection
            .query_row("SELECT text_hash FROM sentences", [], |row| row.get(0))
            .expect("sentence hash");
        let word_hash: String = connection
            .query_row("SELECT text_hash FROM words", [], |row| row.get(0))
            .expect("word hash");
        assert_eq!(sentence_hash, text_hash("Hello there."));
        assert_eq!(word_hash, text_hash("look forward to"));
    }
}
