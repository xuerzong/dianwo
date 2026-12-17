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

pub(super) fn create_sentence(
    storage: &Storage,
    text: &str,
    collection_id: Option<i64>,
) -> Sentence {
    storage
        .create_sentence(NewSentence {
            text,
            translation: None,
            voice: None,
            speed: 1.0,
            chunks: &[chunk()],
            units: &[unit()],
            collection_id,
        })
        .expect("create sentence")
}

pub(super) fn new_word<'a>(
    text: &'a str,
    collection_id: Option<i64>,
    kind: &'a str,
) -> NewWord<'a> {
    NewWord {
        text,
        phonetic: None,
        meaning: None,
        inflections: None,
        collocations: None,
        examples: None,
        generated_at: None,
        collection_id,
        kind,
    }
}

pub(super) fn create_word(storage: &Storage, text: &str, collection_id: Option<i64>) -> Word {
    storage
        .create_word(new_word(text, collection_id, "word"))
        .expect("create word")
        .expect("record")
}

pub(super) fn create_phrase(storage: &Storage, text: &str, collection_id: Option<i64>) -> Word {
    storage
        .create_word(new_word(text, collection_id, "phrase"))
        .expect("create phrase")
        .expect("record")
}

pub(super) fn create_collection(storage: &Storage, name: &str) -> Collection {
    storage
        .create_collection(name, "#3d8bff")
        .expect("create collection")
}
