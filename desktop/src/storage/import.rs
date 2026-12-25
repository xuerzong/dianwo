use rusqlite::{Transaction, params};
use uuid::Uuid;

use super::hash::{raw_hash, text_hash};
use super::sync::enqueue_outbox;
use super::types::{Collection, CollectionImport};
use super::{Storage, StorageError, json_text};
use crate::util::now_iso;

pub(super) fn content_fingerprint(
    kind: &str,
    text: &str,
    translation: Option<&str>,
    meta_json: &str,
) -> String {
    raw_hash(&format!(
        "{}\0{}\0{}\0{}",
        kind,
        text,
        translation.unwrap_or_default(),
        meta_json
    ))
}

fn truncate_chars(value: &str, max: usize) -> String {
    value.chars().take(max).collect()
}

fn collection_name_candidate(base: &str, index: usize) -> String {
    if index == 0 {
        return base.to_string();
    }
    let suffix = if index == 1 {
        "（导入）".to_string()
    } else {
        format!("（导入 {index}）")
    };
    let max_prefix = 50usize.saturating_sub(suffix.chars().count());
    format!("{}{}", truncate_chars(base, max_prefix), suffix)
}

fn copy_name_candidate(base: &str, index: usize) -> String {
    if index == 0 {
        return base.to_string();
    }
    let suffix = if index == 1 {
        "（副本）".to_string()
    } else {
        format!("（副本 {index}）")
    };
    let max_prefix = 50usize.saturating_sub(suffix.chars().count());
    format!("{}{}", truncate_chars(base, max_prefix), suffix)
}

fn resolve_unique_name(
    transaction: &Transaction<'_>,
    base: &str,
    candidate: fn(&str, usize) -> String,
) -> Result<String, StorageError> {
    let base = base.trim();
    let mut index = 0usize;
    loop {
        let candidate = candidate(base, index);
        let exists: i64 = transaction.query_row(
            "SELECT COUNT(*) FROM collections WHERE name = ? COLLATE NOCASE",
            [candidate.as_str()],
            |row| row.get(0),
        )?;
        if exists == 0 {
            return Ok(candidate);
        }
        index += 1;
    }
}

impl Storage {
    pub fn import_collection(&self, input: &CollectionImport) -> Result<Collection, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let name = resolve_unique_name(&transaction, &input.name, collection_name_candidate)?;
        let now = now_iso();
        let collection_uid = Uuid::new_v4().to_string();
        transaction.execute(
            "INSERT INTO collections \
             (uid, name, color, source_collection_id, source_revision, fork_mode, created_at, updated_at) \
             VALUES (?, ?, ?, ?, ?, 'reference', ?, ?)",
            params![
                &collection_uid,
                &name,
                &input.color,
                &input.collection_id,
                input.revision,
                &now,
                &now,
            ],
        )?;
        let collection_id = transaction.last_insert_rowid();
        enqueue_outbox(&transaction, "collection", &collection_uid, &now)?;

        for content in &input.contents {
            let display = content.text.trim();
            if display.is_empty() {
                continue;
            }
            let hash = text_hash(display);
            let lemma = content.kind.is_lexical().then(|| display.to_lowercase());
            let meta_json = json_text(&content.meta)?;
            let baseline_hash = content_fingerprint(
                content.kind.as_str(),
                display,
                content.translation.as_deref(),
                &meta_json,
            );
            let local_uid = Uuid::new_v4().to_string();
            transaction.execute(
                r#"
                INSERT INTO contents (
                    uid, kind, text, lemma, text_hash, translation,
                    practice_count, last_practiced_at, best_accuracy, meta, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?)
                "#,
                params![
                    &local_uid,
                    content.kind.as_str(),
                    display,
                    lemma,
                    &hash,
                    content.translation,
                    &meta_json,
                    &now,
                    &now,
                ],
            )?;
            let content_id = transaction.last_insert_rowid();
            transaction.execute(
                "INSERT OR IGNORE INTO collection_contents \
                 (collection_id, content_id, text_hash, is_reference, created_at) \
                 VALUES (?, ?, ?, 0, ?)",
                params![collection_id, content_id, &hash, &now],
            )?;
            transaction.execute(
                "INSERT INTO reference_baselines \
                 (collection_id, local_content_uid, source_content_uid, baseline_hash) \
                 VALUES (?, ?, ?, ?)",
                params![collection_id, &local_uid, &content.uid, &baseline_hash],
            )?;
        }

        transaction.commit()?;
        self.get_collection(collection_id)?
            .ok_or_else(|| StorageError::Invalid("集合导入后无法读取。".to_string()))
    }

    pub fn copy_reference_collection(
        &self,
        collection_id: i64,
    ) -> Result<Collection, StorageError> {
        self.initialize()?;
        let source = self
            .get_collection(collection_id)?
            .ok_or_else(|| StorageError::Invalid("集合不存在。".to_string()))?;
        if source.fork_mode != "snapshot" {
            return Err(StorageError::Invalid(
                "只有公共只读集合可以复制为我的集合。".to_string(),
            ));
        }
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let name = resolve_unique_name(&transaction, &source.name, copy_name_candidate)?;
        let now = now_iso();
        let collection_uid = Uuid::new_v4().to_string();
        transaction.execute(
            "INSERT INTO collections \
             (uid, name, color, source_collection_id, source_revision, fork_mode, created_at, updated_at) \
             VALUES (?, ?, ?, ?, ?, 'reference', ?, ?)",
            params![
                &collection_uid,
                &name,
                &source.color,
                &source.source_collection_id,
                source.source_revision,
                &now,
                &now,
            ],
        )?;
        let new_collection_id = transaction.last_insert_rowid();
        enqueue_outbox(&transaction, "collection", &collection_uid, &now)?;

        let rows: Vec<(
            String,
            String,
            String,
            Option<String>,
            String,
            Option<String>,
            i64,
            Option<String>,
            Option<f64>,
            String,
        )> = {
            let mut statement = transaction.prepare(
                "SELECT c.uid, c.kind, c.text, c.lemma, c.text_hash, c.translation, \
                 c.practice_count, c.last_practiced_at, c.best_accuracy, c.meta \
                 FROM collection_contents cc JOIN contents c ON c.id = cc.content_id \
                 WHERE cc.collection_id = ? ORDER BY c.id ASC",
            )?;
            statement
                .query_map([collection_id], |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                        row.get(6)?,
                        row.get(7)?,
                        row.get(8)?,
                        row.get(9)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?
        };
        for (
            source_uid,
            kind,
            text,
            lemma,
            text_hash,
            translation,
            practice_count,
            last_practiced_at,
            best_accuracy,
            meta_json,
        ) in rows
        {
            let local_uid = Uuid::new_v4().to_string();
            let baseline_hash =
                content_fingerprint(&kind, &text, translation.as_deref(), &meta_json);
            transaction.execute(
                r#"
                INSERT INTO contents (
                    uid, kind, text, lemma, text_hash, translation,
                    practice_count, last_practiced_at, best_accuracy, meta, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                "#,
                params![
                    &local_uid,
                    &kind,
                    &text,
                    lemma,
                    &text_hash,
                    translation,
                    practice_count,
                    last_practiced_at,
                    best_accuracy,
                    &meta_json,
                    &now,
                    &now,
                ],
            )?;
            let local_content_id = transaction.last_insert_rowid();
            transaction.execute(
                "INSERT OR IGNORE INTO collection_contents \
                 (collection_id, content_id, text_hash, is_reference, created_at) \
                 VALUES (?, ?, ?, 0, ?)",
                params![new_collection_id, local_content_id, &text_hash, &now],
            )?;
            transaction.execute(
                "INSERT INTO reference_baselines \
                 (collection_id, local_content_uid, source_content_uid, baseline_hash) \
                 VALUES (?, ?, ?, ?)",
                params![new_collection_id, &local_uid, &source_uid, &baseline_hash],
            )?;
        }

        transaction.commit()?;
        self.get_collection(new_collection_id)?
            .ok_or_else(|| StorageError::Invalid("集合复制后无法读取。".to_string()))
    }
}

#[cfg(test)]
mod tests {
    use crate::dpkg::parse;
    use crate::storage::test_support::setup;
    use crate::storage::text_hash;
    use rusqlite::{Connection, params};
    use serde_json::json;

    #[test]
    fn imports_as_owned_reference_collection() {
        let (_dir, storage) = setup();
        let package = parse(
            &json!({
                "format": "dianwo.dpkg",
                "version": 1,
                "collection_id": "dcol_test",
                "revision": 12,
                "collection": { "name": "雅思词汇", "color": "#22c55e" },
                "contents": [
                    { "uid": "ct_apple", "kind": "word", "text": "apple", "translation": "苹果", "meta": { "phonetic": "/ˈæpl/" } },
                    { "uid": "ct_sentence", "kind": "sentence", "text": "I like apples.", "translation": "我喜欢苹果", "meta": {} }
                ]
            })
            .to_string(),
        )
        .expect("parse");

        let first = storage.import_collection(&package).expect("import");
        assert_eq!(first.name, "雅思词汇");
        assert_eq!(first.color, "#22c55e");
        assert_eq!(first.word_count, 1);
        assert_eq!(first.sentence_count, 1);
        assert_eq!(first.fork_mode, "reference");
        assert_eq!(first.source_collection_id, "dcol_test");
        assert_eq!(first.source_revision, 12);

        let second = storage.import_collection(&package).expect("import again");
        assert_eq!(second.name, "雅思词汇（导入）");

        let renamed = storage
            .update_collection(first.id, "我的雅思词汇", None)
            .expect("editable imported collection")
            .expect("updated collection");
        assert_eq!(renamed.name, "我的雅思词汇");

        let export = storage.export_sync().expect("export");
        assert_eq!(export.changes.collections.len(), 2);
        assert!(export
            .changes
            .collections
            .iter()
            .all(|collection| collection.fork_mode == "reference"
                && collection.source_collection_id == "dcol_test"));
        assert!(export.changes.contents.is_empty());
        let references = storage.list_sync_references().expect("references");
        assert_eq!(references.len(), 1);
        assert_eq!(references[0].collection_id, "dcol_test");
        assert_eq!(references[0].revision, 12);
    }

    #[test]
    fn copies_legacy_snapshot_to_reference_fork_and_tracks_overrides_only() {
        let (dir, storage) = setup();
        let snapshot_id = {
            let connection =
                Connection::open(dir.path().join("dianwo.db")).expect("open database");
            let now = "2026-12-26T00:00:00+00:00";
            let hash = text_hash("apple");
            connection
                .execute(
                    "INSERT INTO collections \
                     (uid, name, color, source_collection_id, source_revision, fork_mode, created_at, updated_at) \
                     VALUES (?, ?, ?, ?, ?, 'snapshot', ?, ?)",
                    params![
                        "legacy-snapshot-uid",
                        "公共集合",
                        "#3d8bff",
                        "dcol_public",
                        12,
                        now,
                        now,
                    ],
                )
                .expect("insert snapshot");
            let snapshot_id = connection.last_insert_rowid();
            connection
                .execute(
                    "INSERT INTO contents \
                     (uid, kind, text, lemma, text_hash, translation, practice_count, last_practiced_at, best_accuracy, meta, created_at, updated_at) \
                     VALUES (?, 'word', ?, ?, ?, ?, 0, NULL, NULL, '{}', ?, ?)",
                    params![
                        "ct_source_apple",
                        "apple",
                        "apple",
                        &hash,
                        "苹果",
                        now,
                        now,
                    ],
                )
                .expect("insert snapshot content");
            let content_id = connection.last_insert_rowid();
            connection
                .execute(
                    "INSERT INTO collection_contents \
                     (collection_id, content_id, text_hash, is_reference, created_at) \
                     VALUES (?, ?, ?, 1, ?)",
                    params![snapshot_id, content_id, &hash, now],
                )
                .expect("insert snapshot link");
            snapshot_id
        };

        let readonly = storage
            .update_collection(snapshot_id, "改名", None)
            .expect_err("snapshot readonly");
        assert!(matches!(readonly, crate::storage::StorageError::ReadOnly(_)));

        let fork = storage
            .copy_reference_collection(snapshot_id)
            .expect("copy");
        assert_eq!(fork.fork_mode, "reference");
        assert_eq!(fork.name, "公共集合（副本）");
        assert_eq!(fork.word_count, 1);

        let export = storage.export_sync().expect("export");
        assert_eq!(export.changes.collections.len(), 1);
        assert_eq!(export.changes.collections[0].uid, fork.uid);
        assert_eq!(export.changes.collections[0].fork_mode, "reference");
        assert_eq!(
            export.changes.collections[0].source_collection_id,
            "dcol_public"
        );
        assert!(export.changes.contents.is_empty());

        let forks = storage.list_reference_forks().expect("forks");
        assert_eq!(forks.len(), 1);
        assert!(forks[0].overrides.is_empty());

        let content = storage
            .list_contents(None, Some(fork.id), None, 10)
            .expect("contents")
            .into_iter()
            .next()
            .expect("content");
        storage
            .update_content(
                content.id,
                crate::storage::ContentPatch {
                    text: Some("apple pie".to_string()),
                    translation: Some("苹果派".to_string()),
                    translation_changed: true,
                    ..Default::default()
                },
            )
            .expect("update fork content");

        let export_after_edit = storage.export_sync().expect("export after edit");
        assert!(export_after_edit.changes.contents.is_empty());
        let forks = storage.list_reference_forks().expect("forks");
        assert_eq!(forks[0].overrides.len(), 1);
        assert_eq!(forks[0].overrides[0].source_content_uid, "ct_source_apple");
        let override_content = forks[0].overrides[0]
            .content
            .as_ref()
            .expect("override content");
        assert_eq!(override_content.text, "apple pie");
    }
}
