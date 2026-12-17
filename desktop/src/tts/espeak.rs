use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use espeak_ng::EspeakNg;

use super::vocab;

const DATA_DIR_NAME: &str = "espeak-ng-data";
const DATA_MARKERS: [&str; 2] = ["phontab", "phondata"];

pub struct EspeakPhonemizer {
    data_dir: PathBuf,
    engines: Mutex<HashMap<String, EspeakNg>>,
}

impl EspeakPhonemizer {
    pub fn new(base_dir: &Path) -> Result<Self, String> {
        let data_dir = base_dir.join(DATA_DIR_NAME);
        ensure_bundled_data(&data_dir)?;
        Ok(Self {
            data_dir,
            engines: Mutex::new(HashMap::new()),
        })
    }

    pub fn phonemize(&self, text: &str, lang: &str) -> Result<String, String> {
        // Only the English dictionary is bundled; other language voices read
        // English text with the default en-us phonemizer.
        let lang = if lang == "en-gb" { "en-gb" } else { "en-us" };
        let mut engines = self
            .engines
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if !engines.contains_key(lang) {
            let engine = EspeakNg::with_data_dir(lang, &self.data_dir)
                .map_err(|error| format!("无法初始化 espeak-ng（{lang}）：{error}"))?;
            engines.insert(lang.to_string(), engine);
        }
        let engine = engines
            .get(lang)
            .ok_or_else(|| format!("无法加载 espeak-ng（{lang}）"))?;
        let raw = engine
            .text_to_phonemes_phonemizer(text.trim())
            .map_err(|error| format!("音素转换失败：{error}"))?;
        Ok(vocab::filter_known(&raw).trim().to_string())
    }
}

fn ensure_bundled_data(data_dir: &Path) -> Result<(), String> {
    fs::create_dir_all(data_dir).map_err(|error| error.to_string())?;
    let installed = DATA_MARKERS
        .iter()
        .all(|marker| data_dir.join(marker).is_file());
    if !installed {
        espeak_ng::install_bundled_language(data_dir, "en").map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn phonemizes_english_like_python_phonemizer() {
        let dir = tempfile::tempdir().unwrap();
        let phonemizer = EspeakPhonemizer::new(dir.path()).unwrap();
        assert_eq!(
            phonemizer
                .phonemize("Hello world! I like apples.", "en-us")
                .unwrap(),
            "həlˈoʊ wˈɜːld! aɪ lˈaɪk ˈæpəlz."
        );
        assert_eq!(
            phonemizer
                .phonemize("Hello world! I like apples.", "en-gb")
                .unwrap(),
            "həlˈəʊ wˈɜːld! aɪ lˈaɪk ˈapəlz."
        );
    }
}
