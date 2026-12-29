use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const SPACY_MODEL_NAME: &str = "en_core_web_sm";
pub const SPACY_WHEEL_FILE: &str = "en_core_web_sm-3.8.0-py3-none-any.whl";
pub const SPACY_RELEASE_URL: &str =
    "https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0";

pub const KOKORO_RELEASE_URL: &str =
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1";
pub const KOKORO_VOICES_FILE: &str = "voices-v1.0.bin";

pub const KOKORO_MODEL_FILES: [(&str, &str); 3] = [
    ("int8", "kokoro-v1.0.int8.onnx"),
    ("full", "kokoro-v1.0.onnx"),
    ("fp16", "kokoro-v1.0.fp16.onnx"),
];

pub const KOKORO_ALL_MODEL_FILES: [(&str, &str); 4] = [
    ("qdq", "kokoro-v1.0.qdq.onnx"),
    ("int8", "kokoro-v1.0.int8.onnx"),
    ("full", "kokoro-v1.0.onnx"),
    ("fp16", "kokoro-v1.0.fp16.onnx"),
];

pub const KOKORO_DEFAULT_PRECISION: &str = "fp16";
pub const KOKORO_DEFAULT_VOICE: &str = "af_heart";
pub const KOKORO_DEFAULT_SPEED: f64 = 1.0;

pub fn default_kokoro_precision() -> &'static str {
    if cfg!(target_os = "android") {
        "int8"
    } else {
        KOKORO_DEFAULT_PRECISION
    }
}

pub fn model_filename(precision: &str) -> Option<&'static str> {
    KOKORO_MODEL_FILES
        .iter()
        .find(|(key, _)| *key == precision)
        .map(|(_, file)| *file)
}

pub fn all_model_filename(precision: &str) -> Option<&'static str> {
    KOKORO_ALL_MODEL_FILES
        .iter()
        .find(|(key, _)| *key == precision)
        .map(|(_, file)| *file)
}

fn env_path(name: &str, default: PathBuf) -> PathBuf {
    match env::var(name) {
        Ok(raw) if !raw.trim().is_empty() => expand_tilde(raw.trim()),
        _ => default,
    }
}

fn expand_tilde(raw: &str) -> PathBuf {
    if let Some(rest) = raw.strip_prefix("~/") {
        if let Ok(home) = env::var("HOME") {
            return PathBuf::from(home).join(rest);
        }
    }
    if raw == "~" {
        if let Ok(home) = env::var("HOME") {
            return PathBuf::from(home);
        }
    }
    PathBuf::from(raw)
}

fn env_float(name: &str, default: f64) -> f64 {
    env::var(name)
        .ok()
        .and_then(|value| value.trim().parse::<f64>().ok())
        .filter(|value| value.is_finite())
        .unwrap_or(default)
}

/// Mirrors Tauri's `app_data_dir()` for the app identifier so CLI/stdio MCP
/// runs against the same local database as the desktop app.
pub fn default_app_data_root() -> PathBuf {
    if let Some(raw) = env::var_os("DIANWO_APP_DATA_DIR") {
        let text = raw.to_string_lossy();
        if !text.trim().is_empty() {
            return expand_tilde(text.trim());
        }
    }
    let identifier = "me.xuco.dianwo";
    #[cfg(target_os = "windows")]
    {
        let base = env::var_os("APPDATA")
            .map(PathBuf::from)
            .or_else(|| {
                env::var_os("USERPROFILE").map(|home| PathBuf::from(home).join("AppData/Roaming"))
            })
            .unwrap_or_else(|| PathBuf::from("."));
        return base.join(identifier);
    }
    #[cfg(target_os = "macos")]
    {
        if let Some(home) = env::var_os("HOME") {
            return PathBuf::from(home)
                .join("Library/Application Support")
                .join(identifier);
        }
        return PathBuf::from(".").join(identifier);
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let base = env::var_os("XDG_DATA_HOME")
            .filter(|value| !value.is_empty())
            .map(PathBuf::from)
            .or_else(|| env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")))
            .unwrap_or_else(|| PathBuf::from("."));
        base.join(identifier)
    }
}

pub struct AppConfig {
    pub data_dir: PathBuf,
    pub model_dir: PathBuf,
    pub spacy_dir: PathBuf,
    pub kokoro_dir: PathBuf,
    pub database_path: PathBuf,
    pub model_mirror_url: String,
    pub kokoro_default_precision: String,
    pub kokoro_default_voice: String,
    pub kokoro_default_speed: f64,
    precision_override: Mutex<Option<String>>,
}

impl AppConfig {
    pub fn from_env(default_data_dir: PathBuf, default_model_dir: PathBuf) -> Self {
        let data_dir = env_path("DIANWO_DATA_DIR", default_data_dir);
        let model_dir = env_path("DIANWO_MODEL_DIR", default_model_dir);
        let spacy_dir = env_path("DIANWO_SPACY_DIR", model_dir.join("spacy"));
        let kokoro_dir = env_path("DIANWO_KOKORO_DIR", model_dir.join("kokoro"));
        let database_path = env_path("DIANWO_DATABASE", data_dir.join("dianwo.db"));

        for directory in [&data_dir, &model_dir, &spacy_dir, &kokoro_dir] {
            let _ = fs::create_dir_all(directory);
        }

        let mirror = env::var("DIANWO_MODEL_MIRROR_URL")
            .unwrap_or_else(|_| "https://cdn.xuerzong.com/dianwo/models".to_string());
        let model_mirror_url = mirror.trim_end_matches('/').to_string();

        let precision = env::var("DIANWO_KOKORO_PRECISION").ok();
        let default_precision = precision
            .clone()
            .filter(|value| all_model_filename(value).is_some())
            .unwrap_or_else(|| default_kokoro_precision().to_string());

        Self {
            data_dir,
            model_dir,
            spacy_dir,
            kokoro_dir,
            database_path,
            model_mirror_url,
            kokoro_default_precision: default_precision,
            kokoro_default_voice: env::var("DIANWO_KOKORO_VOICE")
                .ok()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| KOKORO_DEFAULT_VOICE.to_string()),
            kokoro_default_speed: env_float("DIANWO_KOKORO_SPEED", KOKORO_DEFAULT_SPEED),
            precision_override: Mutex::new(precision),
        }
    }

    /// Test helper with isolated directories and no environment overrides.
    #[cfg(test)]
    pub fn for_test(data_dir: PathBuf, model_dir: PathBuf, mirror_url: String) -> Self {
        let spacy_dir = model_dir.join("spacy");
        let kokoro_dir = model_dir.join("kokoro");
        let database_path = data_dir.join("dianwo.db");
        for directory in [&data_dir, &model_dir, &spacy_dir, &kokoro_dir] {
            let _ = fs::create_dir_all(directory);
        }
        Self {
            data_dir,
            model_dir,
            spacy_dir,
            kokoro_dir,
            database_path,
            model_mirror_url: mirror_url.trim_end_matches('/').to_string(),
            kokoro_default_precision: default_kokoro_precision().to_string(),
            kokoro_default_voice: KOKORO_DEFAULT_VOICE.to_string(),
            kokoro_default_speed: KOKORO_DEFAULT_SPEED,
            precision_override: Mutex::new(None),
        }
    }

    pub fn set_kokoro_precision(&self, precision: &str) {
        if all_model_filename(precision).is_some() {
            let mut guard = self
                .precision_override
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            *guard = Some(precision.to_string());
        }
    }

    pub fn kokoro_precision_override(&self) -> Option<String> {
        self.precision_override
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    pub fn database_path_for_account(&self, account_id: Option<&str>) -> PathBuf {
        let Some(raw) = account_id.map(str::trim).filter(|value| !value.is_empty()) else {
            return self.database_path.clone();
        };
        let safe_id: String = raw
            .chars()
            .map(|character| {
                if character.is_ascii_alphanumeric() || matches!(character, '_' | '-') {
                    character
                } else {
                    '_'
                }
            })
            .collect();
        let safe_id = if safe_id.is_empty() {
            "account".to_string()
        } else {
            safe_id
        };
        self.data_dir
            .join("accounts")
            .join(format!("{safe_id}.db"))
    }

    /// Mirrors `app.config.kokoro_paths` in the Python backend.
    pub fn kokoro_paths(&self, precision: Option<&str>) -> (PathBuf, PathBuf) {
        let resolved = match precision {
            Some(value) if all_model_filename(value).is_some() => value.to_string(),
            Some(_) => default_kokoro_precision().to_string(),
            None => {
                let override_precision = self.kokoro_precision_override();
                if let Some(value) = override_precision
                    .as_deref()
                    .filter(|value| all_model_filename(value).is_some())
                {
                    value.to_string()
                } else {
                    let candidates: &[&str] = if cfg!(target_os = "android") {
                        &["int8", "fp16", "full", "qdq"]
                    } else {
                        &["fp16", "full", "qdq", "int8"]
                    };
                    let candidate = candidates.iter().copied().find(|candidate| {
                        all_model_filename(candidate)
                            .map(|file| self.kokoro_dir.join(file).is_file())
                            .unwrap_or(false)
                    });
                    candidate
                        .unwrap_or_else(default_kokoro_precision)
                        .to_string()
                }
            }
        };
        let file = all_model_filename(&resolved).unwrap_or("kokoro-v1.0.fp16.onnx");
        (
            self.kokoro_dir.join(file),
            self.kokoro_dir.join(KOKORO_VOICES_FILE),
        )
    }

    pub fn kokoro_available(&self) -> bool {
        let (model, voices) = self.kokoro_paths(None);
        model.is_file() && voices.is_file()
    }

    pub fn model_sources(&self, filename: &str, upstream_url: &str) -> Vec<String> {
        let mut sources = Vec::new();
        if !self.model_mirror_url.is_empty() {
            sources.push(format!("{}/{}", self.model_mirror_url, filename));
        }
        sources.push(upstream_url.to_string());
        sources
    }

    /// Mirrors `chunker.spacy_model_path` from the former Python backend.
    pub fn spacy_model_path(&self) -> Option<PathBuf> {
        find_pipeline_dir(&self.spacy_dir)
    }

    pub fn spacy_models_present(&self) -> bool {
        self.spacy_model_path().is_some()
    }
}

fn find_pipeline_dir(root: &Path) -> Option<PathBuf> {
    if !root.is_dir() {
        return None;
    }
    let mut configs = Vec::new();
    collect_configs(root, root, &mut configs);
    configs.sort();
    configs
        .into_iter()
        .next()
        .and_then(|path| path.parent().map(Path::to_path_buf))
}

fn collect_configs(root: &Path, directory: &Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(directory) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            collect_configs(root, &path, out);
        } else if name == "config.cfg" {
            let relative = path.strip_prefix(root).unwrap_or(&path);
            if !relative
                .components()
                .any(|component| component.as_os_str().to_string_lossy().starts_with('.'))
            {
                out.push(path);
            }
        }
    }
}

/// Mirrors `app.main._normalise_text`: collapse all whitespace to single spaces.
pub fn normalise_whitespace(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}
