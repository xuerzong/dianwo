use chrono::{DateTime, FixedOffset};
use rusqlite::{Connection, OptionalExtension, params};
use serde_json::Value;

use super::hash::text_hash;
use super::types::ContentKind;
use super::{Storage, StorageError};
use crate::sync::{SyncCollection, SyncContent, SyncExport, SyncReport, SyncResponse};

fn parse_timestamp(value: &str) -> Option<DateTime<FixedOffset>> {
    DateTime::parse_from_rfc3339(value).ok()
}

pub(super) fn timestamp_newer(left: &str, right: &str) -> bool {
    match (parse_timestamp(left), parse_timestamp(right)) {
        (Some(left), Some(right)) => left > right,
        _ => left > right,
    }
}

pub(super) fn enqueue_outbox(
    connection: &Connection,
    entity_type: &str,
    entity_uid: &str,
    now: &str,
) -> Result<(), StorageError> {
    connection.execute(
        "INSERT INTO outbox (entity_type, entity_uid, created_at) VALUES (?, ?, ?)",
        params![entity_type, entity_uid, now],
    )?;
    Ok(())
}

pub(super) fn save_tombstone(
    connection: &Connection,
    entity_type: &str,
    entity_uid: &str,
    payload: &str,
    deleted_at: &str,
) -> Result<(), StorageError> {
    connection.execute(
        "INSERT INTO sync_tombstones (entity_type, entity_uid, payload, deleted_at) \
         VALUES (?, ?, ?, ?) \
         ON CONFLICT(entity_type, entity_uid) DO UPDATE SET \
           payload = excluded.payload, deleted_at = excluded.deleted_at",
        params![entity_type, entity_uid, payload, deleted_at],
    )?;
    Ok(())
}

pub(super) fn build_collection_record(
    connection: &Connection,
    uid: &str,
) -> Result<Option<SyncCollection>, StorageError> {
    let row = connection
        .query_row(
            "SELECT uid, name, color, created_at, updated_at \
             FROM collections WHERE uid = ?",
            [uid],
            |row| {
                Ok(SyncCollection {
                    uid: row.get(0)?,
                    name: row.get(1)?,
                    color: row.get(2)?,
                    created_at: row.get(3)?,
                    updated_at: row.get(4)?,
                    deleted: false,
                })
            },
        )
        .optional()?;
    Ok(row)
}

pub(super) fn build_content_record_for_uid(
    connection: &Connection,
    uid: &str,
    exclude_collection_id: Option<i64>,
) -> Result<Option<SyncContent>, StorageError> {
    let row = connection
        .query_row(
            "SELECT id, uid, kind, text, translation, meta, created_at, updated_at \
             FROM contents WHERE uid = ?",
            [uid],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, Option<String>>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                    row.get::<_, String>(7)?,
                ))
            },
        )
        .optional()?;
    let Some((id, uid, kind, text, translation, meta_json, created_at, updated_at)) = row else {
        return Ok(None);
    };
    let mut statement = if exclude_collection_id.is_some() {
        connection.prepare(
            "SELECT col.uid FROM collection_contents cc \
             JOIN collections col ON col.id = cc.collection_id \
             WHERE cc.content_id = ? AND col.uid <> '' AND col.id != ? \
             ORDER BY col.created_at ASC, col.id ASC",
        )?
    } else {
        connection.prepare(
            "SELECT col.uid FROM collection_contents cc \
             JOIN collections col ON col.id = cc.collection_id \
             WHERE cc.content_id = ? AND col.uid <> '' \
             ORDER BY col.created_at ASC, col.id ASC",
        )?
    };
    let collection_uids: Vec<String> = if let Some(exclude) = exclude_collection_id {
        statement
            .query_map(params![id, exclude], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?
    } else {
        statement
            .query_map(params![id], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?
    };
    let meta: Value = serde_json::from_str(&meta_json).unwrap_or(Value::Null);
    Ok(Some(SyncContent {
        uid,
        kind,
        text,
        translation,
        meta,
        collection_uids,
        created_at,
        updated_at,
        deleted: false,
    }))
}

pub(super) fn build_content_record_by_id(
    connection: &Connection,
    content_id: i64,
    exclude_collection_id: Option<i64>,
) -> Result<Option<SyncContent>, StorageError> {
    let uid = connection
        .query_row(
            "SELECT uid FROM contents WHERE id = ?",
            [content_id],
            |row| row.get::<_, String>(0),
        )
        .optional()?;
    match uid {
        Some(uid) if !uid.is_empty() => {
            build_content_record_for_uid(connection, &uid, exclude_collection_id)
        }
        _ => Ok(None),
    }
}

fn get_sync_cursor(connection: &Connection) -> Result<i64, StorageError> {
    let value: Option<String> = connection
        .query_row(
            "SELECT value FROM sync_state WHERE key = 'cursor'",
            [],
            |row| row.get(0),
        )
        .optional()?;
    Ok(value
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or(0))
}

fn set_sync_cursor(connection: &Connection, cursor: i64) -> Result<(), StorageError> {
    connection.execute(
        "INSERT INTO sync_state (key, value) VALUES ('cursor', ?) \
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [cursor.to_string()],
    )?;
    Ok(())
}

fn clear_pending(
    connection: &Connection,
    entity_type: &str,
    entity_uid: &str,
) -> Result<(), StorageError> {
    connection.execute(
        "DELETE FROM outbox WHERE entity_type = ? AND entity_uid = ?",
        params![entity_type, entity_uid],
    )?;
    connection.execute(
        "DELETE FROM sync_tombstones WHERE entity_type = ? AND entity_uid = ?",
        params![entity_type, entity_uid],
    )?;
    Ok(())
}

fn tombstone_record(
    connection: &Connection,
    entity_type: &str,
    entity_uid: &str,
) -> Result<Option<String>, StorageError> {
    connection
        .query_row(
            "SELECT payload FROM sync_tombstones WHERE entity_type = ? AND entity_uid = ?",
            params![entity_type, entity_uid],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(StorageError::from)
}

fn resolve_local_collection_ids(
    connection: &Connection,
    collection_uids: &[String],
) -> Result<Vec<i64>, StorageError> {
    let mut ids = Vec::new();
    for uid in collection_uids {
        if uid.is_empty() {
            continue;
        }
        let id: Option<i64> = connection
            .query_row("SELECT id FROM collections WHERE uid = ?", [uid], |row| {
                row.get(0)
            })
            .optional()?;
        if let Some(id) = id {
            if !ids.contains(&id) {
                ids.push(id);
            }
        }
    }
    Ok(ids)
}

fn delete_local_collection(
    connection: &Connection,
    collection_id: i64,
    collection_uid: &str,
) -> Result<(), StorageError> {
    let exclusive_ids: Vec<i64> = {
        let mut statement = connection.prepare(
            "SELECT cc.content_id FROM collection_contents cc \
             WHERE cc.collection_id = ? \
               AND NOT EXISTS (SELECT 1 FROM collection_contents other \
                               WHERE other.content_id = cc.content_id \
                                 AND other.collection_id != ?)",
        )?;
        statement
            .query_map(params![collection_id, collection_id], |row| row.get(0))?
            .collect::<Result<Vec<_>, _>>()?
    };
    for content_id in exclusive_ids {
        let uid: Option<String> = connection
            .query_row(
                "SELECT uid FROM contents WHERE id = ?",
                [content_id],
                |row| row.get(0),
            )
            .optional()?;
        connection.execute("DELETE FROM contents WHERE id = ?", [content_id])?;
        if let Some(uid) = uid {
            if !uid.is_empty() {
                clear_pending(connection, "content", &uid)?;
            }
        }
    }
    connection.execute("DELETE FROM collections WHERE id = ?", [collection_id])?;
    clear_pending(connection, "collection", collection_uid)?;
    Ok(())
}

fn apply_remote_collection(
    connection: &Connection,
    remote: &SyncCollection,
) -> Result<(), StorageError> {
    let local: Option<(i64, String)> = connection
        .query_row(
            "SELECT id, updated_at FROM collections WHERE uid = ?",
            [&remote.uid],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let tombstone = tombstone_record(connection, "collection", &remote.uid)?;
    let local_deleted_at = tombstone
        .as_deref()
        .and_then(|payload| serde_json::from_str::<SyncCollection>(payload).ok())
        .map(|record| record.updated_at);

    if remote.deleted {
        if let Some((collection_id, local_updated_at)) = local {
            if timestamp_newer(&local_updated_at, &remote.updated_at) {
                enqueue_outbox(connection, "collection", &remote.uid, &local_updated_at)?;
            } else {
                delete_local_collection(connection, collection_id, &remote.uid)?;
            }
        } else if let Some(local_deleted_at) = local_deleted_at {
            if !timestamp_newer(&local_deleted_at, &remote.updated_at) {
                clear_pending(connection, "collection", &remote.uid)?;
            }
        } else {
            clear_pending(connection, "collection", &remote.uid)?;
        }
        return Ok(());
    }

    if let Some((collection_id, local_updated_at)) = local {
        if timestamp_newer(&local_updated_at, &remote.updated_at) {
            enqueue_outbox(connection, "collection", &remote.uid, &local_updated_at)?;
            return Ok(());
        }
        connection.execute(
            "UPDATE collections SET name = ?, color = ?, created_at = ?, updated_at = ? \
             WHERE id = ?",
            params![
                remote.name,
                remote.color,
                remote.created_at,
                remote.updated_at,
                collection_id
            ],
        )?;
        clear_pending(connection, "collection", &remote.uid)?;
        return Ok(());
    }

    if let Some(local_deleted_at) = local_deleted_at {
        if timestamp_newer(&local_deleted_at, &remote.updated_at) {
            enqueue_outbox(connection, "collection", &remote.uid, &local_deleted_at)?;
            return Ok(());
        }
    }

    let existing_by_name: Option<(i64, String, String)> = connection
        .query_row(
            "SELECT id, uid, updated_at FROM collections WHERE name = ? COLLATE NOCASE",
            [&remote.name],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .optional()?;
    if let Some((collection_id, old_uid, old_updated_at)) = existing_by_name {
        if timestamp_newer(&old_updated_at, &remote.updated_at) {
            enqueue_outbox(connection, "collection", &old_uid, &old_updated_at)?;
            return Ok(());
        }
        connection.execute(
            "UPDATE collections SET uid = ?, name = ?, color = ?, created_at = ?, updated_at = ? \
             WHERE id = ?",
            params![
                remote.uid,
                remote.name,
                remote.color,
                remote.created_at,
                remote.updated_at,
                collection_id
            ],
        )?;
        connection.execute(
            "UPDATE outbox SET entity_uid = ? WHERE entity_type = 'collection' AND entity_uid = ?",
            params![remote.uid, old_uid],
        )?;
        connection.execute(
            "DELETE FROM sync_tombstones WHERE entity_type = 'collection' AND entity_uid = ?",
            [&old_uid],
        )?;
        clear_pending(connection, "collection", &remote.uid)?;
        return Ok(());
    }

    connection.execute(
        "INSERT INTO collections (uid, name, color, created_at, updated_at) \
         VALUES (?, ?, ?, ?, ?)",
        params![
            remote.uid,
            remote.name,
            remote.color,
            remote.created_at,
            remote.updated_at
        ],
    )?;
    clear_pending(connection, "collection", &remote.uid)?;
    Ok(())
}

fn replace_content_collections(
    connection: &Connection,
    content_id: i64,
    text_hash: &str,
    collection_uids: &[String],
    created_at: &str,
) -> Result<(), StorageError> {
    connection.execute(
        "DELETE FROM collection_contents WHERE content_id = ?",
        [content_id],
    )?;
    for collection_id in resolve_local_collection_ids(connection, collection_uids)? {
        connection.execute(
            "INSERT OR IGNORE INTO collection_contents \
             (collection_id, content_id, text_hash, created_at) VALUES (?, ?, ?, ?)",
            params![collection_id, content_id, text_hash, created_at],
        )?;
    }
    Ok(())
}

fn apply_remote_content(connection: &Connection, remote: &SyncContent) -> Result<(), StorageError> {
    let local: Option<(i64, String)> = connection
        .query_row(
            "SELECT id, updated_at FROM contents WHERE uid = ?",
            [&remote.uid],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let tombstone = tombstone_record(connection, "content", &remote.uid)?;
    let local_deleted_at = tombstone
        .as_deref()
        .and_then(|payload| serde_json::from_str::<SyncContent>(payload).ok())
        .map(|record| record.updated_at);

    if remote.deleted {
        if let Some((content_id, local_updated_at)) = local {
            if timestamp_newer(&local_updated_at, &remote.updated_at) {
                enqueue_outbox(connection, "content", &remote.uid, &local_updated_at)?;
            } else {
                connection.execute("DELETE FROM contents WHERE id = ?", [content_id])?;
                clear_pending(connection, "content", &remote.uid)?;
            }
        } else if let Some(local_deleted_at) = local_deleted_at {
            if !timestamp_newer(&local_deleted_at, &remote.updated_at) {
                clear_pending(connection, "content", &remote.uid)?;
            }
        } else {
            clear_pending(connection, "content", &remote.uid)?;
        }
        return Ok(());
    }

    let kind = ContentKind::parse(&remote.kind).unwrap_or(ContentKind::Word);
    let display = remote.text.trim();
    let hash = text_hash(display);
    let lemma = kind.is_lexical().then(|| display.to_lowercase());
    let meta_json = if remote.meta.is_null() {
        "{}".to_string()
    } else {
        serde_json::to_string(&remote.meta).unwrap_or_else(|_| "{}".to_string())
    };

    if let Some((content_id, local_updated_at)) = local {
        if timestamp_newer(&local_updated_at, &remote.updated_at) {
            enqueue_outbox(connection, "content", &remote.uid, &local_updated_at)?;
            return Ok(());
        }
        connection.execute(
            "UPDATE contents SET kind = ?, text = ?, lemma = ?, text_hash = ?, translation = ?, \
               meta = ?, created_at = ?, updated_at = ? WHERE id = ?",
            params![
                kind.as_str(),
                display,
                lemma,
                &hash,
                remote.translation,
                &meta_json,
                remote.created_at,
                remote.updated_at,
                content_id
            ],
        )?;
        replace_content_collections(
            connection,
            content_id,
            &hash,
            &remote.collection_uids,
            &remote.created_at,
        )?;
        clear_pending(connection, "content", &remote.uid)?;
        return Ok(());
    }

    if let Some(local_deleted_at) = local_deleted_at {
        if timestamp_newer(&local_deleted_at, &remote.updated_at) {
            enqueue_outbox(connection, "content", &remote.uid, &local_deleted_at)?;
            return Ok(());
        }
    }

    connection.execute(
        "INSERT INTO contents \
         (uid, kind, text, lemma, text_hash, translation, practice_count, \
          last_practiced_at, best_accuracy, meta, created_at, updated_at) \
         VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?)",
        params![
            remote.uid,
            kind.as_str(),
            display,
            lemma,
            &hash,
            remote.translation,
            &meta_json,
            remote.created_at,
            remote.updated_at
        ],
    )?;
    let content_id = connection.last_insert_rowid();
    replace_content_collections(
        connection,
        content_id,
        &hash,
        &remote.collection_uids,
        &remote.created_at,
    )?;
    clear_pending(connection, "content", &remote.uid)?;
    Ok(())
}

impl Storage {
    pub fn export_sync(&self) -> Result<SyncExport, StorageError> {
        self.initialize()?;
        let connection = self.connect()?;
        let cursor = get_sync_cursor(&connection)?;
        let max_outbox_id: i64 =
            connection.query_row("SELECT COALESCE(MAX(id), 0) FROM outbox", [], |row| {
                row.get(0)
            })?;
        let entities: Vec<(String, String)> = {
            let mut statement = connection.prepare(
                "SELECT DISTINCT entity_type, entity_uid FROM outbox WHERE id <= ? \
                 ORDER BY entity_type ASC, entity_uid ASC",
            )?;
            statement
                .query_map([max_outbox_id], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })?
                .collect::<Result<Vec<_>, _>>()?
        };
        let mut changes = crate::sync::SyncChanges::default();
        for (entity_type, entity_uid) in entities {
            if let Some(payload) = tombstone_record(&connection, &entity_type, &entity_uid)? {
                match entity_type.as_str() {
                    "collection" => {
                        if let Ok(record) = serde_json::from_str::<SyncCollection>(&payload) {
                            changes.collections.push(record);
                        }
                    }
                    "content" => {
                        if let Ok(record) = serde_json::from_str::<SyncContent>(&payload) {
                            changes.contents.push(record);
                        }
                    }
                    _ => {}
                }
                continue;
            }
            match entity_type.as_str() {
                "collection" => {
                    if let Some(record) = build_collection_record(&connection, &entity_uid)? {
                        changes.collections.push(record);
                    }
                }
                "content" => {
                    if let Some(record) =
                        build_content_record_for_uid(&connection, &entity_uid, None)?
                    {
                        changes.contents.push(record);
                    }
                }
                _ => {}
            }
        }
        Ok(SyncExport {
            cursor,
            max_outbox_id,
            changes,
        })
    }

    pub fn apply_sync_response(
        &self,
        response: SyncResponse,
        max_outbox_id: i64,
    ) -> Result<SyncReport, StorageError> {
        self.initialize()?;
        let mut connection = self.connect()?;
        let transaction = connection.transaction()?;
        let pulled_collections = response.changes.collections.len();
        let pulled_contents = response.changes.contents.len();
        for collection in &response.changes.collections {
            apply_remote_collection(&transaction, collection)?;
        }
        for content in &response.changes.contents {
            apply_remote_content(&transaction, content)?;
        }
        transaction.execute("DELETE FROM outbox WHERE id <= ?", [max_outbox_id])?;
        set_sync_cursor(&transaction, response.cursor)?;
        transaction.commit()?;
        Ok(SyncReport {
            cursor: response.cursor,
            pushed_collections: 0,
            pushed_contents: 0,
            pulled_collections,
            pulled_contents,
        })
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::storage::test_support::*;
    use crate::sync::SyncChanges;

    fn ts(value: &str) -> String {
        value.to_string()
    }

    #[test]
    fn outbox_export_and_remote_apply_use_stable_uids() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let word = create_word(&storage, "apple", Some(collection.id));
        assert!(!collection.uid.is_empty());
        assert!(!word.uid.is_empty());
        assert_ne!(collection.uid, collection.id.to_string());

        let export = storage.export_sync().expect("export");
        assert_eq!(export.cursor, 0);
        assert_eq!(export.changes.collections.len(), 1);
        assert_eq!(export.changes.collections[0].uid, collection.uid);
        assert_eq!(export.changes.contents.len(), 1);
        assert_eq!(export.changes.contents[0].uid, word.uid);
        assert_eq!(
            export.changes.contents[0].collection_uids,
            vec![collection.uid.clone()]
        );

        let response = SyncResponse {
            cursor: 20,
            changes: SyncChanges {
                collections: vec![SyncCollection {
                    uid: "remote-collection".to_string(),
                    name: "Cloud Deck".to_string(),
                    color: "#111111".to_string(),
                    created_at: ts("2026-12-24T00:00:00.000Z"),
                    updated_at: ts("2026-12-24T00:00:00.000Z"),
                    deleted: false,
                }],
                contents: vec![SyncContent {
                    uid: "remote-word".to_string(),
                    kind: "word".to_string(),
                    text: "banana".to_string(),
                    translation: Some("香蕉".to_string()),
                    meta: json!({ "senses": [] }),
                    collection_uids: vec!["remote-collection".to_string()],
                    created_at: ts("2026-12-24T00:00:00.000Z"),
                    updated_at: ts("2026-12-24T00:00:00.000Z"),
                    deleted: false,
                }],
            },
        };
        let report = storage
            .apply_sync_response(response, export.max_outbox_id)
            .expect("apply");
        assert_eq!(report.cursor, 20);
        assert_eq!(report.pulled_collections, 1);
        assert_eq!(report.pulled_contents, 1);

        let remote_collection = storage
            .get_collection_by_uid("remote-collection")
            .expect("collection lookup")
            .expect("remote collection");
        assert_eq!(remote_collection.name, "Cloud Deck");
        let remote_word = storage
            .list_contents(Some("banana"), None, None, 10)
            .expect("list")
            .into_iter()
            .next()
            .expect("remote word");
        assert_eq!(remote_word.uid, "remote-word");
        assert_eq!(remote_word.translation.as_deref(), Some("香蕉"));
        assert_eq!(remote_word.collections[0].uid, "remote-collection");

        let after_apply = storage.export_sync().expect("export after apply");
        assert_eq!(after_apply.cursor, 20);
        assert!(after_apply.changes.collections.is_empty());
        assert!(after_apply.changes.contents.is_empty());
    }

    #[test]
    fn local_delete_creates_tombstone_and_remote_delete_removes_local_rows() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let word = create_word(&storage, "apple", Some(collection.id));
        storage.delete_content(word.id).expect("delete word");

        let export = storage.export_sync().expect("export");
        let deleted = export
            .changes
            .contents
            .iter()
            .find(|item| item.uid == word.uid)
            .expect("word tombstone");
        assert!(deleted.deleted);

        // Remote deletion removes local data after it has been pushed.
        let _ = storage
            .apply_sync_response(
                SyncResponse {
                    cursor: 5,
                    changes: SyncChanges::default(),
                },
                export.max_outbox_id,
            )
            .expect("ack outbox");
        let cleanup = storage.export_sync().expect("export pending");
        let response = SyncResponse {
            cursor: 6,
            changes: SyncChanges {
                collections: vec![SyncCollection {
                    uid: collection.uid.clone(),
                    name: String::new(),
                    color: String::new(),
                    created_at: ts("2030-01-01T00:00:00.000Z"),
                    updated_at: ts("2030-01-01T00:00:00.000Z"),
                    deleted: true,
                }],
                contents: vec![],
            },
        };
        storage
            .apply_sync_response(response, cleanup.max_outbox_id)
            .expect("apply remote delete");
        assert!(
            storage
                .get_collection_by_uid(&collection.uid)
                .expect("lookup")
                .is_none()
        );
    }

    #[test]
    fn conflicts_use_last_write_wins_by_updated_at() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        storage
            .update_collection(collection.id, "Local Newer", None)
            .expect("local update");
        let export = storage.export_sync().expect("export");
        let response = SyncResponse {
            cursor: 10,
            changes: SyncChanges {
                collections: vec![SyncCollection {
                    uid: collection.uid.clone(),
                    name: "Remote Older".to_string(),
                    color: "#000000".to_string(),
                    created_at: ts("2000-01-01T00:00:00.000Z"),
                    updated_at: ts("2000-01-01T00:00:00.000Z"),
                    deleted: false,
                }],
                contents: vec![],
            },
        };
        storage
            .apply_sync_response(response, export.max_outbox_id)
            .expect("apply older remote");
        let kept = storage
            .get_collection_by_uid(&collection.uid)
            .expect("lookup")
            .expect("kept");
        assert_eq!(kept.name, "Local Newer");
        let pending = storage.export_sync().expect("pending local winner");
        assert!(
            pending
                .changes
                .collections
                .iter()
                .any(|item| item.uid == collection.uid && item.name == "Local Newer")
        );

        let ack_export = storage.export_sync().expect("export");
        let response = SyncResponse {
            cursor: 11,
            changes: SyncChanges {
                collections: vec![SyncCollection {
                    uid: collection.uid.clone(),
                    name: "Remote Newer".to_string(),
                    color: "#222222".to_string(),
                    created_at: ts("2026-12-24T00:00:00.000Z"),
                    updated_at: ts("2099-01-01T00:00:00.000Z"),
                    deleted: false,
                }],
                contents: vec![],
            },
        };
        storage
            .apply_sync_response(response, ack_export.max_outbox_id)
            .expect("apply newer remote");
        let updated = storage
            .get_collection_by_uid(&collection.uid)
            .expect("lookup")
            .expect("updated");
        assert_eq!(updated.name, "Remote Newer");
        assert_eq!(updated.color, "#222222");
    }
}
