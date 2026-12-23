//! Rust-native sentence chunker using the weights of `en_core_web_sm`.
//!
//! This replaces the Python FastAPI sidecar. Model loading and dependency
//! parsing are handled by `spacy-rs`; the chunking rules are ported verbatim
//! from the former `api/app/chunker.py`.

use super::algorithm;

use std::collections::HashSet;
use std::fmt;
use std::sync::{Arc, Mutex, RwLock};

use crate::config::{AppConfig, normalise_whitespace};
use crate::storage::types::{Chunk, ChunkResponse, Unit};

pub const MAX_TEXT_CHARS: usize = 500;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ChunkerError {
    Unavailable(String),
    Failed(String),
}

impl fmt::Display for ChunkerError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unavailable(message) | Self::Failed(message) => formatter.write_str(message),
        }
    }
}

impl std::error::Error for ChunkerError {}

struct ChunkerInner {
    config: Arc<AppConfig>,
    language: RwLock<Option<Arc<spacy::Language>>>,
    load_lock: Mutex<()>,
    #[cfg(test)]
    stub: bool,
}

#[derive(Clone)]
pub struct ChunkerService {
    inner: Arc<ChunkerInner>,
}

fn ud_words(sentence: &spacy::Span<'_>) -> Vec<algorithm::Word> {
    let start = sentence.start() as i64;
    let mut words = Vec::new();
    for token in sentence.iter() {
        let token_index = token.i() as i64;
        let head_index = token.head().i() as i64;
        let id = token_index - start + 1;
        let head = if head_index == token_index {
            0
        } else {
            head_index - start + 1
        };
        let start_char = token.idx() as i64;
        let end_char = start_char + token.text().chars().count() as i64;
        words.push(algorithm::Word {
            id,
            text: token.text().to_string(),
            upos: token.pos_().to_string(),
            head,
            deprel: token.dep_().to_string(),
            start_char,
            end_char,
        });
    }
    algorithm::flip_prepositional_phrases(&mut words);
    algorithm::map_clear_nlp_labels(&mut words);
    words
}

fn sentence_count(units: &[Unit]) -> i64 {
    let mut seen = HashSet::new();
    for unit in units {
        seen.insert(unit.sentence_index);
    }
    seen.len().max(1) as i64
}

impl ChunkerService {
    pub fn new(config: Arc<AppConfig>) -> Self {
        Self {
            inner: Arc::new(ChunkerInner {
                config,
                language: RwLock::new(None),
                load_lock: Mutex::new(()),
                #[cfg(test)]
                stub: false,
            }),
        }
    }

    #[cfg(test)]
    pub(crate) fn for_tests(config: Arc<AppConfig>) -> Self {
        Self {
            inner: Arc::new(ChunkerInner {
                config,
                language: RwLock::new(None),
                load_lock: Mutex::new(()),
                stub: true,
            }),
        }
    }

    #[cfg(test)]
    fn is_stub(&self) -> bool {
        self.inner.stub
    }

    #[cfg(not(test))]
    fn is_stub(&self) -> bool {
        false
    }

    pub fn loaded(&self) -> bool {
        if self.is_stub() {
            return self.available();
        }
        self.inner
            .language
            .read()
            .unwrap_or_else(|error| error.into_inner())
            .is_some()
    }

    pub fn available(&self) -> bool {
        self.inner.config.spacy_models_present()
    }

    fn get_pipeline(&self) -> Result<Arc<spacy::Language>, ChunkerError> {
        {
            let guard = self
                .inner
                .language
                .read()
                .unwrap_or_else(|error| error.into_inner());
            if let Some(language) = guard.as_ref() {
                return Ok(Arc::clone(language));
            }
        }

        let _load_guard = self
            .inner
            .load_lock
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        {
            let guard = self
                .inner
                .language
                .read()
                .unwrap_or_else(|error| error.into_inner());
            if let Some(language) = guard.as_ref() {
                return Ok(Arc::clone(language));
            }
        }

        let path = self.inner.config.spacy_model_path().ok_or_else(|| {
            ChunkerError::Unavailable("分词模型尚未下载完成，请稍后重试。".to_string())
        })?;
        eprintln!("[chunker] Loading spaCy pipeline from {}", path.display());
        let language = spacy::load_with(&path, &["ner", "lemmatizer"]).map_err(|error| {
            eprintln!("[chunker] Could not load the spaCy pipeline: {error}");
            ChunkerError::Unavailable(format!("分词模型加载失败：{error}"))
        })?;
        let language = Arc::new(language);
        let mut guard = self
            .inner
            .language
            .write()
            .unwrap_or_else(|error| error.into_inner());
        *guard = Some(Arc::clone(&language));
        Ok(language)
    }

    pub fn warm_up(&self) -> Result<(), ChunkerError> {
        if self.is_stub() {
            return Ok(());
        }
        let language = self.get_pipeline()?;
        language
            .call("Warm up the spaCy pipeline.")
            .map_err(|error| ChunkerError::Failed(format!("分词失败：{error}")))?;
        Ok(())
    }

    pub fn warm_up_in_background(&self) {
        if self.is_stub() || !self.available() {
            return;
        }
        let service = self.clone();
        let _ = std::thread::Builder::new()
            .name("chunker-warm-up".to_string())
            .spawn(move || {
                eprintln!("[chunker] Warming up spaCy pipeline");
                match service.warm_up() {
                    Ok(()) => eprintln!("[chunker] spaCy pipeline warmed up"),
                    Err(ChunkerError::Unavailable(message)) if !service.available() => {
                        eprintln!("[chunker] spaCy model is not ready; skipping warm-up: {message}")
                    }
                    Err(error) => eprintln!("[chunker] spaCy pipeline warm-up failed: {error}"),
                }
            });
    }

    pub fn reset(&self) {
        if self.is_stub() {
            return;
        }
        let _load_guard = self
            .inner
            .load_lock
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let mut guard = self
            .inner
            .language
            .write()
            .unwrap_or_else(|error| error.into_inner());
        *guard = None;
    }

    #[cfg(test)]
    fn stub_chunk(&self, text: &str) -> Result<(Vec<Chunk>, Vec<Unit>), ChunkerError> {
        if text == "boom" {
            return Err(ChunkerError::Unavailable(
                "分词模型尚未下载完成，请稍后重试。".to_string(),
            ));
        }
        let chunks = vec![Chunk {
            index: 0,
            text: text.to_string(),
            translation: None,
            role: "main".to_string(),
            role_label: "主干".to_string(),
            start_char: Some(0),
            end_char: Some(text.chars().count() as i64),
        }];
        let units = algorithm::build_units(text, &chunks, 0, 0);
        Ok((chunks, units))
    }

    pub fn chunk(&self, text: &str) -> Result<(Vec<Chunk>, Vec<Unit>), ChunkerError> {
        if text.chars().count() > MAX_TEXT_CHARS {
            return Err(ChunkerError::Failed(format!(
                "句子太长了（最多 {MAX_TEXT_CHARS} 个字符）。"
            )));
        }
        if text.trim().is_empty() {
            return Ok((Vec::new(), Vec::new()));
        }
        if self.is_stub() {
            #[cfg(test)]
            {
                return self.stub_chunk(text);
            }
        }

        let language = self.get_pipeline()?;
        let document = language
            .call(text)
            .map_err(|error| ChunkerError::Failed(format!("分词失败：{error}")))?;

        let mut chunks: Vec<Chunk> = Vec::new();
        let mut units: Vec<Unit> = Vec::new();
        for (sentence_index, sentence) in document.sents().iter().enumerate() {
            let words = ud_words(sentence);
            let mut local_chunks = algorithm::sentence_chunks(&words, text);
            let (sentence_text, _start, _end) = algorithm::sentence_bounds(&words, text);
            let offset = chunks.len() as i64;
            let local_len = local_chunks.len();
            for (local_index, chunk) in local_chunks.iter_mut().enumerate() {
                chunk.index = offset + local_index as i64;
                chunks.push(chunk.clone());
            }
            if local_len == 0 {
                continue;
            }
            units.extend(algorithm::build_units(
                &sentence_text,
                &chunks[offset as usize..],
                sentence_index as i64,
                offset,
            ));
        }

        // Final pass over unit ids so indexes are global and contiguous.
        for (unit_index, unit) in units.iter_mut().enumerate() {
            unit.index = unit_index as i64;
        }

        if chunks.is_empty() {
            let fallback = algorithm::clean_text(text);
            if !fallback.is_empty() {
                chunks = vec![Chunk {
                    index: 0,
                    text: fallback,
                    translation: None,
                    role: "main".to_string(),
                    role_label: algorithm::role_label("main").to_string(),
                    start_char: Some(0),
                    end_char: Some(text.chars().count() as i64),
                }];
                units = vec![Unit {
                    index: 0,
                    text: text.trim().to_string(),
                    kind: "full".to_string(),
                    sentence_index: 0,
                    chunk_indexes: vec![0],
                }];
            }
        }
        Ok((chunks, units))
    }

    pub fn chunk_request(
        &self,
        text: &str,
        chunks: Option<&[String]>,
    ) -> Result<ChunkResponse, ChunkerError> {
        let text = normalise_whitespace(text);
        let (chunks, units) = match chunks {
            Some(parts) => algorithm::manual_chunk(&text, parts)?,
            None => self.chunk(&text)?,
        };
        let sentence_count = sentence_count(&units);
        Ok(ChunkResponse {
            text,
            chunks,
            units,
            sentence_count,
        })
    }
}

#[allow(dead_code)]
pub fn split_words(text: &str) -> Vec<String> {
    text.trim().split_whitespace().map(str::to_string).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_config() -> (tempfile::TempDir, Arc<AppConfig>) {
        let dir = tempfile::tempdir().expect("temp dir");
        let config = Arc::new(AppConfig::for_test(
            dir.path().join("data"),
            dir.path().join("models"),
            String::new(),
        ));
        (dir, config)
    }

    #[test]
    fn missing_models_report_unavailable() {
        let (_dir, config) = test_config();
        let service = ChunkerService::new(config);
        assert!(!service.available());
        assert!(!service.loaded());
        let error = service.chunk("Hello world.").unwrap_err();
        assert_eq!(
            error,
            ChunkerError::Unavailable("分词模型尚未下载完成，请稍后重试。".to_string())
        );
        let warm_error = service.warm_up().unwrap_err();
        assert!(matches!(warm_error, ChunkerError::Unavailable(_)));
        service.warm_up_in_background();
        service.reset();
        assert!(!service.loaded());
    }

    #[test]
    fn validates_text_before_loading_models() {
        let (_dir, config) = test_config();
        let service = ChunkerService::new(config.clone());
        let empty = service.chunk("   ").expect("empty");
        assert!(empty.0.is_empty());
        assert!(empty.1.is_empty());

        let long = "a".repeat(MAX_TEXT_CHARS + 1);
        let error = service.chunk(&long).unwrap_err();
        assert_eq!(
            error,
            ChunkerError::Failed(format!("句子太长了（最多 {MAX_TEXT_CHARS} 个字符）。"))
        );
    }

    #[test]
    fn split_words_splits_whitespace() {
        assert_eq!(
            split_words("  hello   world  "),
            vec!["hello".to_string(), "world".to_string()]
        );
        assert!(split_words("   ").is_empty());
    }

    #[test]
    fn request_normalises_whitespace_and_counts_sentences() {
        let (_dir, config) = test_config();
        let service = ChunkerService::for_tests(config);
        let response = service
            .chunk_request("  I   like apples.  ", None)
            .expect("response");
        assert_eq!(response.text, "I like apples.");
        assert_eq!(response.chunks[0].text, "I like apples.");
        assert_eq!(response.sentence_count, 1);
    }

    #[test]
    #[ignore]
    fn chunks_with_local_en_core_web_sm() {
        let model_root = std::env::var_os("DIANWO_TEST_MODEL_DIR")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|| std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../models"));
        let data_dir = tempfile::tempdir().expect("temp dir");
        let config = Arc::new(AppConfig::for_test(
            data_dir.path().join("data"),
            model_root,
            String::new(),
        ));
        let service = ChunkerService::new(config);
        assert!(service.available());
        let response = service
            .chunk_request("I like to eat apples every morning.", None)
            .expect("chunk");
        let texts: Vec<&str> = response
            .chunks
            .iter()
            .map(|chunk| chunk.text.as_str())
            .collect();
        assert_eq!(texts, vec!["I like", "to eat apples", "every morning"]);
        let roles: Vec<&str> = response
            .chunks
            .iter()
            .map(|chunk| chunk.role.as_str())
            .collect();
        assert_eq!(roles, vec!["main", "complement", "adverbial"]);
        assert_eq!(
            response.units.last().unwrap().text,
            "I like to eat apples every morning."
        );

        let multi = service
            .chunk_request(
                "I like to eat apples every morning. She is very happy!",
                None,
            )
            .expect("multi sentence");
        assert_eq!(multi.sentence_count, 2);
        assert!(multi.chunks.len() >= 2);

        let unicode_text = "I like “apples” every morning.";
        let unicode = service
            .chunk_request(unicode_text, None)
            .expect("unicode text");
        let total = unicode_text.chars().count() as i64;
        for chunk in &unicode.chunks {
            let start = chunk.start_char.expect("start");
            let end = chunk.end_char.expect("end");
            assert!(0 <= start && start <= end && end <= total);
        }
    }
}
