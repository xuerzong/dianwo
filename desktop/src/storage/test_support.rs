use super::*;
use crate::storage::types::*;

pub(super) fn setup() -> (tempfile::TempDir, Storage) {
    let dir = tempfile::tempdir().expect("temp dir");
    let storage = Storage::new(dir.path().join("dianwo.db"));
    storage.initialize().expect("initialise");
    (dir, storage)
}

pub(super) fn chunk() -> Chunk {
    Chunk {
        index: 0,
        text: "I like".to_string(),
        translation: None,
        role: "main".to_string(),
        role_label: "主干".to_string(),
        start_char: Some(0),
        end_char: Some(6),
    }
}

pub(super) fn unit() -> Unit {
    Unit {
        index: 0,
        text: "I like".to_string(),
        kind: "chunk".to_string(),
        sentence_index: 0,
        chunk_indexes: vec![0],
    }
}

fn collection_slice(collection_id: Option<i64>) -> Vec<i64> {
    collection_id.into_iter().collect()
}

pub(super) fn create_sentence(
    storage: &Storage,
    text: &str,
    collection_id: Option<i64>,
) -> Content {
    let meta = ContentMeta {
        chunks: vec![chunk()],
        units: vec![unit()],
        ..Default::default()
    };
    let collection_ids = collection_slice(collection_id);
    storage
        .create_content(NewContent {
            kind: ContentKind::Sentence,
            text,
            translation: None,
            collection_ids: &collection_ids,
            meta: &meta,
        })
        .expect("create sentence")
}

pub(super) fn create_word(storage: &Storage, text: &str, collection_id: Option<i64>) -> Content {
    let collection_ids = collection_slice(collection_id);
    storage
        .create_content(NewContent {
            kind: ContentKind::Word,
            text,
            translation: None,
            collection_ids: &collection_ids,
            meta: &ContentMeta::default(),
        })
        .expect("create word")
}

pub(super) fn create_phrase(storage: &Storage, text: &str, collection_id: Option<i64>) -> Content {
    let collection_ids = collection_slice(collection_id);
    storage
        .create_content(NewContent {
            kind: ContentKind::Phrase,
            text,
            translation: None,
            collection_ids: &collection_ids,
            meta: &ContentMeta::default(),
        })
        .expect("create phrase")
}

pub(super) fn create_collection(storage: &Storage, name: &str) -> Collection {
    storage
        .create_collection(name, "#3d8bff")
        .expect("create collection")
}
