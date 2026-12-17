use serde::Deserialize;

use crate::storage::types::{WordCollocation, WordExample, WordInflection};

#[derive(Debug, Deserialize)]
pub struct CollectionCreate {
    pub name: String,
    #[serde(default)]
    pub color: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CollectionUpdate {
    pub name: String,
    #[serde(default)]
    pub color: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateSentence {
    pub text: String,
    #[serde(default)]
    pub translation: Option<String>,
    #[serde(default)]
    pub voice: Option<String>,
    #[serde(default)]
    pub speed: Option<f64>,
    #[serde(default)]
    pub collection_id: Option<i64>,
    #[serde(default)]
    pub chunks: Option<Vec<String>>,
    #[serde(default)]
    pub chunk_translations: Option<Vec<Option<String>>>,
}

#[derive(Debug, Deserialize)]
pub struct PracticeRequest {
    #[serde(default)]
    pub accuracy: Option<f64>,
    #[serde(default)]
    pub duration_seconds: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct CreateWord {
    pub word: String,
    #[serde(default)]
    pub phonetic: Option<String>,
    #[serde(default)]
    pub meaning: Option<String>,
    #[serde(default)]
    pub inflections: Option<Vec<WordInflection>>,
    #[serde(default)]
    pub collocations: Option<Vec<WordCollocation>>,
    #[serde(default)]
    pub examples: Option<Vec<WordExample>>,
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub collection_id: Option<i64>,
}
