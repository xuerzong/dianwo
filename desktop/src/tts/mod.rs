mod chunker;
mod espeak;
mod inference;
mod pauses;
mod pipeline;
mod trim;
mod vocab;
mod voices;
mod wav;

use std::collections::{HashMap, VecDeque};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde_json::{Value, json};

use crate::config::{AppConfig, KOKORO_ALL_MODEL_FILES};

use self::espeak::EspeakPhonemizer;
use self::inference::KokoroModel;
use self::pipeline::SAMPLE_RATE;
use self::voices::{language_for_voice, load_voice};

const MAX_TEXT_CHARS: usize = 2000;
const CACHE_ENTRIES: usize = 256;
const UNKNOWN_PRECISION: &str = "unknown";
const MISSING_MODEL_MESSAGE: &str = "还没有下载 Kokoro 语音模型。请先在“模型设置”里下载。";

#[derive(Debug, Clone)]
pub enum TtsError {
    Unavailable(String),
    Failed(String),
}

#[derive(Clone)]
pub struct TtsService {
    inner: Arc<TtsInner>,
}

struct Loaded {
    model: KokoroModel,
    phonemizer: EspeakPhonemizer,
}

struct TtsInner {
    config: Arc<AppConfig>,
    loaded: Mutex<Option<Loaded>>,
    is_loaded: AtomicBool,
    voice_names: Mutex<Option<Vec<String>>>,
    voice_data: Mutex<HashMap<String, Arc<Vec<f32>>>>,
    cache: Mutex<SynthCache>,
}

type CacheKey = (String, String, i64);

#[derive(Default)]
struct SynthCache {
    order: VecDeque<CacheKey>,
    entries: HashMap<CacheKey, Vec<u8>>,
}

impl SynthCache {
    fn get(&mut self, key: &CacheKey) -> Option<Vec<u8>> {
        let value = self.entries.get(key)?.clone();
        if let Some(position) = self.order.iter().position(|item| item == key) {
            self.order.remove(position);
            self.order.push_back(key.clone());
        }
        Some(value)
    }

    fn put(&mut self, key: CacheKey, value: Vec<u8>) {
        if CACHE_ENTRIES == 0 {
            return;
        }
        if self.entries.remove(&key).is_some() {
            if let Some(position) = self.order.iter().position(|item| item == &key) {
                self.order.remove(position);
            }
        }
        self.entries.insert(key.clone(), value);
        self.order.push_back(key);
        while self.order.len() > CACHE_ENTRIES {
            if let Some(evicted) = self.order.pop_front() {
                self.entries.remove(&evicted);
            }
        }
    }

    fn clear(&mut self) {
        self.order.clear();
        self.entries.clear();
    }
}

fn precision_for_path(path: &Path) -> String {
    let name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default();
    for (precision, filename) in KOKORO_ALL_MODEL_FILES {
        if name == filename {
            return precision.to_string();
        }
    }
    UNKNOWN_PRECISION.to_string()
}

impl TtsService {
    pub fn new(config: Arc<AppConfig>) -> Self {
        Self {
            inner: Arc::new(TtsInner {
                config,
                loaded: Mutex::new(None),
                is_loaded: AtomicBool::new(false),
                voice_names: Mutex::new(None),
                voice_data: Mutex::new(HashMap::new()),
                cache: Mutex::new(SynthCache::default()),
            }),
        }
    }

    pub fn available(&self) -> bool {
        self.inner.config.kokoro_available()
    }

    pub fn loaded(&self) -> bool {
        self.inner.is_loaded.load(Ordering::SeqCst)
    }

    pub fn list_voices(&self) -> Vec<String> {
        let mut guard = self
            .inner
            .voice_names
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(names) = guard.as_ref() {
            return names.clone();
        }
        let (_, voices_path) = self.inner.config.kokoro_paths(None);
        let names = if voices_path.is_file() {
            match voices::list_voices(&voices_path) {
                Ok(values) => values,
                Err(error) => {
                    eprintln!("[tts] Could not read the Kokoro voices file: {error}");
                    Vec::new()
                }
            }
        } else {
            Vec::new()
        };
        *guard = Some(names.clone());
        names
    }

    pub fn default_voice(&self) -> String {
        let voices = self.list_voices();
        self.default_voice_from(&voices)
    }

    fn default_voice_from(&self, voices: &[String]) -> String {
        let configured = &self.inner.config.kokoro_default_voice;
        if voices.iter().any(|voice| voice == configured) {
            configured.clone()
        } else {
            voices
                .first()
                .cloned()
                .unwrap_or_else(|| configured.clone())
        }
    }

    pub fn status(&self) -> Value {
        let config = &self.inner.config;
        let (model_path, voices_path) = config.kokoro_paths(None);
        let model_size = model_path
            .metadata()
            .map(|metadata| metadata.len())
            .unwrap_or(0);
        let voices_size = voices_path
            .metadata()
            .map(|metadata| metadata.len())
            .unwrap_or(0);
        let voices = self.list_voices();
        json!({
            "available": self.available(),
            "loaded": self.loaded(),
            "model_path": model_path.display().to_string(),
            "voices_path": voices_path.display().to_string(),
            "model_size": model_size,
            "voices_size": voices_size,
            "precision": precision_for_path(&model_path),
            "voices": voices,
            "default_voice": self.default_voice_from(&voices),
            "default_speed": config.kokoro_default_speed
        })
    }

    pub fn reset(&self) {
        {
            let mut guard = self
                .inner
                .loaded
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            *guard = None;
        }
        self.inner.is_loaded.store(false, Ordering::SeqCst);
        self.inner
            .voice_names
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take();
        self.inner
            .voice_data
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clear();
        self.inner
            .cache
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clear();
    }

    fn cached_voice_data(&self, voices_path: &Path, voice: &str) -> Result<Arc<Vec<f32>>, String> {
        let mut guard = self
            .inner
            .voice_data
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(values) = guard.get(voice) {
            return Ok(values.clone());
        }
        let values = Arc::new(load_voice(voices_path, voice)?);
        guard.insert(voice.to_string(), values.clone());
        Ok(values)
    }

    pub fn synthesize_stream<F>(
        &self,
        text: &str,
        voice: Option<&str>,
        speed: Option<f64>,
        mut on_wav: F,
    ) -> Result<(), TtsError>
    where
        F: FnMut(Vec<u8>) -> Result<(), String>,
    {
        let cleaned = text.split_whitespace().collect::<Vec<_>>().join(" ");
        if cleaned.is_empty() {
            return Err(TtsError::Failed("要朗读的文本不能为空。".to_string()));
        }
        if cleaned.chars().count() > MAX_TEXT_CHARS {
            return Err(TtsError::Failed(format!(
                "文本太长了（最多 {MAX_TEXT_CHARS} 个字符）。"
            )));
        }

        let voices = self.list_voices();
        let mut resolved_voice = voice.unwrap_or("").trim().to_string();
        if resolved_voice.is_empty() {
            resolved_voice = self.default_voice_from(&voices);
        }
        if !voices.is_empty() && !voices.contains(&resolved_voice) {
            resolved_voice = voices[0].clone();
        }
        let mut resolved_speed = speed.unwrap_or(self.inner.config.kokoro_default_speed);
        resolved_speed = resolved_speed.clamp(0.5, 2.0);
        let key = (
            cleaned.clone(),
            resolved_voice.clone(),
            (resolved_speed * 100.0).round() as i64,
        );
        {
            let mut cache = self
                .inner
                .cache
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            if let Some(bytes) = cache.get(&key) {
                on_wav(bytes).map_err(TtsError::Failed)?;
                return Ok(());
            }
        }

        let (model_path, voices_path) = self.inner.config.kokoro_paths(None);
        if !model_path.is_file() || !voices_path.is_file() {
            return Err(TtsError::Unavailable(MISSING_MODEL_MESSAGE.to_string()));
        }

        let mut loaded_guard = self
            .inner
            .loaded
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if loaded_guard.is_none() {
            let model = KokoroModel::load(&model_path)
                .map_err(|error| TtsError::Unavailable(format!("Kokoro 模型加载失败：{error}")))?;
            let phonemizer = EspeakPhonemizer::new(&self.inner.config.data_dir)
                .map_err(|error| TtsError::Unavailable(format!("Kokoro 模型加载失败：{error}")))?;
            *loaded_guard = Some(Loaded { model, phonemizer });
            self.inner.is_loaded.store(true, Ordering::SeqCst);
        }
        let loaded = loaded_guard
            .as_mut()
            .ok_or_else(|| TtsError::Unavailable(MISSING_MODEL_MESSAGE.to_string()))?;
        let voice_values = self
            .cached_voice_data(&voices_path, &resolved_voice)
            .map_err(|error| TtsError::Unavailable(format!("Kokoro 模型加载失败：{error}")))?;
        let lang = language_for_voice(&resolved_voice);
        let mut all_samples = Vec::new();
        pipeline::synthesize_stream(
            &mut loaded.model,
            &loaded.phonemizer,
            &voice_values,
            &cleaned,
            &lang,
            resolved_speed as f32,
            pipeline::STREAM_MAX_PHONEME_LENGTH,
            |chunk| {
                all_samples.extend_from_slice(&chunk);
                let wav_bytes = wav::encode_wav(&chunk, SAMPLE_RATE);
                on_wav(wav_bytes).map_err(|error| format!("发送音频流失败：{error}"))
            },
        )
        .map_err(|error| TtsError::Failed(format!("语音合成失败：{error}")))?;
        let full_wav = wav::encode_wav(&all_samples, SAMPLE_RATE);
        let mut cache = self
            .inner
            .cache
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        cache.put(key, full_wav);
        Ok(())
    }

    pub fn synthesize(
        &self,
        text: &str,
        voice: Option<&str>,
        speed: Option<f64>,
    ) -> Result<Vec<u8>, TtsError> {
        let cleaned = text.split_whitespace().collect::<Vec<_>>().join(" ");
        if cleaned.is_empty() {
            return Err(TtsError::Failed("要朗读的文本不能为空。".to_string()));
        }
        if cleaned.chars().count() > MAX_TEXT_CHARS {
            return Err(TtsError::Failed(format!(
                "文本太长了（最多 {MAX_TEXT_CHARS} 个字符）。"
            )));
        }

        let voices = self.list_voices();
        let mut resolved_voice = voice.unwrap_or("").trim().to_string();
        if resolved_voice.is_empty() {
            resolved_voice = self.default_voice_from(&voices);
        }
        if !voices.is_empty() && !voices.contains(&resolved_voice) {
            resolved_voice = voices[0].clone();
        }
        let mut resolved_speed = speed.unwrap_or(self.inner.config.kokoro_default_speed);
        resolved_speed = resolved_speed.clamp(0.5, 2.0);
        let key = (
            cleaned.clone(),
            resolved_voice.clone(),
            (resolved_speed * 100.0).round() as i64,
        );
        {
            let mut cache = self
                .inner
                .cache
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            if let Some(bytes) = cache.get(&key) {
                return Ok(bytes);
            }
        }

        let (model_path, voices_path) = self.inner.config.kokoro_paths(None);
        if !model_path.is_file() || !voices_path.is_file() {
            return Err(TtsError::Unavailable(MISSING_MODEL_MESSAGE.to_string()));
        }

        let mut loaded_guard = self
            .inner
            .loaded
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if loaded_guard.is_none() {
            let model = KokoroModel::load(&model_path)
                .map_err(|error| TtsError::Unavailable(format!("Kokoro 模型加载失败：{error}")))?;
            let phonemizer = EspeakPhonemizer::new(&self.inner.config.data_dir)
                .map_err(|error| TtsError::Unavailable(format!("Kokoro 模型加载失败：{error}")))?;
            *loaded_guard = Some(Loaded { model, phonemizer });
            self.inner.is_loaded.store(true, Ordering::SeqCst);
        }
        let loaded = loaded_guard
            .as_mut()
            .ok_or_else(|| TtsError::Unavailable(MISSING_MODEL_MESSAGE.to_string()))?;
        let voice_values = self
            .cached_voice_data(&voices_path, &resolved_voice)
            .map_err(|error| TtsError::Unavailable(format!("Kokoro 模型加载失败：{error}")))?;
        let lang = language_for_voice(&resolved_voice);
        let samples = pipeline::synthesize_audio(
            &mut loaded.model,
            &loaded.phonemizer,
            &voice_values,
            &cleaned,
            &lang,
            resolved_speed as f32,
        )
        .map_err(|error| TtsError::Failed(format!("语音合成失败：{error}")))?;
        let bytes = wav::encode_wav(&samples, SAMPLE_RATE);
        {
            let mut cache = self
                .inner
                .cache
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            cache.put(key, bytes.clone());
        }
        Ok(bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_reports_missing_models() {
        let dir = tempfile::tempdir().unwrap();
        let config = Arc::new(AppConfig::for_test(
            dir.path().join("data"),
            dir.path().join("models"),
            String::new(),
        ));
        let service = TtsService::new(config);
        assert!(!service.available());
        assert!(!service.loaded());
        assert!(service.list_voices().is_empty());
        assert_eq!(service.default_voice(), "af_heart");
        let status = service.status();
        assert_eq!(status["available"], false);
        assert_eq!(status["precision"], "fp16");
        assert_eq!(status["default_speed"], 1.0);
        let error = service.synthesize("hello", None, None).unwrap_err();
        assert!(matches!(error, TtsError::Unavailable(_)));
    }

    #[test]
    fn validates_text_before_looking_up_models() {
        let dir = tempfile::tempdir().unwrap();
        let config = Arc::new(AppConfig::for_test(
            dir.path().join("data"),
            dir.path().join("models"),
            String::new(),
        ));
        let service = TtsService::new(config);
        assert!(matches!(
            service.synthesize("   ", None, None).unwrap_err(),
            TtsError::Failed(message) if message.contains("不能为空")
        ));
        let long = "a".repeat(MAX_TEXT_CHARS + 1);
        assert!(matches!(
            service.synthesize(&long, None, None).unwrap_err(),
            TtsError::Failed(message) if message.contains("太长")
        ));
    }

    #[test]
    fn cache_is_lru_bounded() {
        let mut cache = SynthCache::default();
        for index in 0..=CACHE_ENTRIES {
            cache.put((index.to_string(), "v".to_string(), 100), vec![index as u8]);
        }
        assert_eq!(cache.entries.len(), CACHE_ENTRIES);
        assert!(
            cache
                .get(&("0".to_string(), "v".to_string(), 100))
                .is_none()
        );
        assert!(
            cache
                .get(&("1".to_string(), "v".to_string(), 100))
                .is_some()
        );
    }

    #[test]
    #[ignore]
    fn synthesizes_reference_text_with_local_models() {
        let root = std::env::var_os("DIANWO_MODEL_DIR")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|| Path::new(env!("CARGO_MANIFEST_DIR")).join("../models"));
        let config = Arc::new(AppConfig::for_test(
            std::env::temp_dir().join("dianwo-tts-integration-data"),
            root,
            String::new(),
        ));
        let service = TtsService::new(config);
        let bytes = service
            .synthesize("Hello world! I like apples.", Some("af_heart"), Some(1.0))
            .expect("synthesize");
        assert!(bytes.len() > 100_000);
        assert_eq!(&bytes[0..4], b"RIFF");
    }
}
