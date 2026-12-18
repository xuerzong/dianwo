use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Chunk {
    pub index: i64,
    pub text: String,
    #[serde(default)]
    pub translation: Option<String>,
    pub role: String,
    pub role_label: String,
    #[serde(default)]
    pub start_char: Option<i64>,
    #[serde(default)]
    pub end_char: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Unit {
    pub index: i64,
    pub text: String,
    pub kind: String,
    #[serde(default)]
    pub sentence_index: i64,
    #[serde(default)]
    pub chunk_indexes: Vec<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Sentence {
    pub id: i64,
    pub text: String,
    pub text_hash: String,
    pub translation: Option<String>,
    pub voice: Option<String>,
    pub speed: f64,
    pub collection_id: Option<i64>,
    pub chunks: Vec<Chunk>,
    pub units: Vec<Unit>,
    pub practice_count: i64,
    pub last_practiced_at: Option<String>,
    pub best_accuracy: Option<f64>,
    pub state: String,
    pub due: Option<String>,
    pub reps: i64,
    pub lapses: i64,
    pub last_review: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Collection {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub sentence_count: i64,
    pub word_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct WordInflection {
    pub label: String,
    pub form: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct WordExample {
    pub sentence: String,
    #[serde(default)]
    pub translation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct WordCollocation {
    pub phrase: String,
    #[serde(default)]
    pub meaning: Option<String>,
    #[serde(default)]
    pub example: Option<String>,
    #[serde(default, alias = "exampleTranslation")]
    pub example_translation: Option<String>,
    #[serde(default)]
    pub examples: Vec<WordExample>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct WordReview {
    pub rating: i64,
    pub reviewed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Word {
    pub id: i64,
    pub lemma: String,
    pub display: String,
    pub text_hash: String,
    pub upos: Option<String>,
    pub phonetic: Option<String>,
    pub meaning: Option<String>,
    pub inflections: Vec<WordInflection>,
    pub collocations: Vec<WordCollocation>,
    pub examples: Vec<WordExample>,
    pub generated_at: Option<String>,
    pub kind: String,
    pub collection_id: Option<i64>,
    pub collection_name: Option<String>,
    pub state: String,
    pub due: Option<String>,
    pub reps: i64,
    pub lapses: i64,
    pub last_review: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reviews: Option<Vec<WordReview>>,
}

impl Word {
    pub fn without_reviews(mut self) -> Self {
        self.reviews = None;
        self
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityDay {
    pub date: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardStats {
    pub words: i64,
    pub sentences: i64,
    pub collections: i64,
    pub due_words: i64,
    pub due_sentences: i64,
    pub new_words: i64,
    pub new_sentences: i64,
    pub reviews_today: i64,
    pub activity: Vec<ActivityDay>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WordStats {
    pub total: i64,
    pub unadded: i64,
    pub due: i64,
    pub learning: i64,
    pub review: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewQueueItem {
    #[serde(rename = "type")]
    pub kind: String,
    pub word: Option<Word>,
    pub sentence: Option<Sentence>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChunkRequest {
    pub text: String,
    #[serde(default)]
    pub chunks: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChunkResponse {
    pub text: String,
    pub chunks: Vec<Chunk>,
    pub units: Vec<Unit>,
    #[serde(default = "default_sentence_count")]
    pub sentence_count: i64,
}

fn default_sentence_count() -> i64 {
    1
}
