use serde::Serialize;

use crate::python::PythonError;
use crate::storage::StorageError;

#[derive(Debug, Clone, Serialize)]
pub struct ApiError {
    pub status: u16,
    pub detail: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
}

impl ApiError {
    pub fn new(status: u16, detail: impl Into<String>, code: Option<&str>) -> Self {
        Self {
            status,
            detail: detail.into(),
            code: code.map(str::to_string),
        }
    }

    pub fn bad_request(detail: impl Into<String>) -> Self {
        Self::new(400, detail, None)
    }

    pub fn not_found(detail: impl Into<String>) -> Self {
        Self::new(404, detail, None)
    }

    pub fn validation(detail: impl Into<String>) -> Self {
        Self::new(422, detail, None)
    }

    pub fn conflict(detail: impl Into<String>, code: Option<&str>) -> Self {
        Self::new(409, detail, code)
    }

    pub fn from_chunk_python(error: PythonError) -> Self {
        match error {
            PythonError::Status {
                status,
                detail,
                code,
            } => Self::new(status, detail, code.as_deref()),
            PythonError::Network(_) => {
                Self::new(503, "分词服务暂不可用。", Some("chunker_unavailable"))
            }
            PythonError::Parse(message) => {
                eprintln!("[chunk] Invalid response from Python backend: {message}");
                Self::new(503, "分词服务返回了无效响应。", Some("chunker_unavailable"))
            }
        }
    }

    pub fn from_tts_python(error: PythonError) -> Self {
        match error {
            PythonError::Status {
                status,
                detail,
                code,
            } => Self::new(status, detail, code.as_deref()),
            PythonError::Network(_) => {
                Self::new(503, "语音服务暂不可用。", Some("tts_unavailable"))
            }
            PythonError::Parse(message) => {
                eprintln!("[tts] Invalid response from Python backend: {message}");
                Self::new(503, "语音服务返回了无效响应。", Some("tts_unavailable"))
            }
        }
    }
}

impl From<StorageError> for ApiError {
    fn from(error: StorageError) -> Self {
        match error {
            StorageError::DuplicateInCollection { kind, text } => {
                let label = match kind.as_str() {
                    "sentence" => "句子",
                    "phrase" => "短语",
                    "word" => "单词",
                    _ => "卡片",
                };
                Self::new(
                    409,
                    format!("当前集合中已存在相同的{label}：「{text}」。"),
                    Some("duplicate_in_collection"),
                )
            }
            StorageError::CollectionNameTaken(name) => {
                Self::new(409, format!("集合「{name}」已存在。"), None)
            }
            StorageError::Invalid(message) => Self::new(500, message, None),
            StorageError::Sqlite(error) => {
                eprintln!("[storage] SQLite error: {error}");
                Self::new(500, "本地数据库操作失败。", None)
            }
            StorageError::Io(error) => {
                eprintln!("[storage] IO error: {error}");
                Self::new(500, "本地文件操作失败。", None)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_error_payload_for_frontend() {
        let error = ApiError::new(
            409,
            "当前集合中已存在相同的句子。",
            Some("duplicate_in_collection"),
        );
        let value = serde_json::to_value(&error).expect("json");
        assert_eq!(value["status"], 409);
        assert_eq!(value["detail"], "当前集合中已存在相同的句子。");
        assert_eq!(value["code"], "duplicate_in_collection");

        let plain = serde_json::to_value(ApiError::not_found("不存在。")).expect("json");
        assert_eq!(plain["status"], 404);
        assert!(plain.get("code").is_none());
    }
}
