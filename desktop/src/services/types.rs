use serde::Deserialize;

use crate::storage::types::{WordCollocation, WordExample, WordInflection, WordSense};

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
#[serde(untagged)]
pub enum UposInput {
    Single(String),
    Multiple(Vec<String>),
}

impl UposInput {
    pub fn values(self) -> Vec<String> {
        match self {
            Self::Single(value) => vec![value],
            Self::Multiple(values) => values,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateContent {
    pub kind: String,
    pub text: String,
    #[serde(default)]
    pub translation: Option<String>,
    #[serde(default)]
    pub collection_ids: Option<Vec<i64>>,
    #[serde(default)]
    pub chunks: Option<Vec<String>>,
    #[serde(default)]
    pub chunk_translations: Option<Vec<Option<String>>>,
    #[serde(default)]
    pub phonetic: Option<String>,
    #[serde(default)]
    pub upos: Option<UposInput>,
    #[serde(default)]
    pub senses: Option<Vec<WordSense>>,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub inflections: Option<Vec<WordInflection>>,
    #[serde(default)]
    pub collocations: Option<Vec<WordCollocation>>,
    #[serde(default)]
    pub examples: Option<Vec<WordExample>>,
}

#[derive(Debug, Deserialize)]
pub struct PracticeRequest {
    #[serde(default)]
    pub accuracy: Option<f64>,
    #[serde(default)]
    pub duration_seconds: Option<f64>,
}
