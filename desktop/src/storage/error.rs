#[derive(Debug)]
pub enum StorageError {
    Sqlite(rusqlite::Error),
    CollectionNameTaken(String),
    DuplicateInCollection { kind: String, text: String },
    ReadOnly(String),
    Invalid(String),
    Io(std::io::Error),
}

impl std::fmt::Display for StorageError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Sqlite(error) => write!(formatter, "{error}"),
            Self::CollectionNameTaken(name) => write!(formatter, "集合「{name}」已存在。"),
            Self::DuplicateInCollection { kind, text } => {
                let label = match kind.as_str() {
                    "sentence" => "句子",
                    "phrase" => "短语",
                    "word" => "单词",
                    _ => "卡片",
                };
                write!(formatter, "当前集合中已存在相同的{label}：「{text}」。")
            }
            Self::ReadOnly(message) => write!(formatter, "{message}"),
            Self::Invalid(message) => write!(formatter, "{message}"),
            Self::Io(error) => write!(formatter, "{error}"),
        }
    }
}

impl std::error::Error for StorageError {}

impl From<std::io::Error> for StorageError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error)
    }
}

impl From<rusqlite::Error> for StorageError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Sqlite(error)
    }
}
