pub mod types;

mod collections;
mod contents;
mod error;
mod hash;
mod import;
mod reviews;
mod scheduler;
mod schema;
mod stats;
mod sync;

#[cfg(test)]
mod test_support;

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration as StdDuration;

use fsrs::{DEFAULT_PARAMETERS, FSRS};
use rusqlite::Connection;
use serde::Serialize;
use serde::de::DeserializeOwned;

pub use contents::{ContentPatch, NewContent};
pub use error::StorageError;
#[allow(unused_imports)]
pub use hash::{normalise_text, text_hash};

const CARD_STATES: [(i64, &str); 3] = [(1, "learning"), (2, "review"), (3, "relearning")];

pub(super) fn state_from_card_state(card_state: Option<i64>) -> String {
    match card_state {
        None => "unadded".to_string(),
        Some(value) => CARD_STATES
            .iter()
            .find(|(state, _)| *state == value)
            .map(|(_, label)| (*label).to_string())
            .unwrap_or_else(|| "learning".to_string()),
    }
}

pub(super) fn parse_json_list<T: DeserializeOwned>(value: &str) -> Vec<T> {
    serde_json::from_str::<Vec<T>>(value).unwrap_or_default()
}

pub(super) fn json_text<T: Serialize>(value: &T) -> Result<String, StorageError> {
    serde_json::to_string(value)
        .map_err(|error| StorageError::Invalid(format!("序列化失败：{error}")))
}

pub struct Storage {
    db_path: PathBuf,
    initialized: Mutex<bool>,
    scheduler: FSRS,
}

impl Storage {
    pub fn new(db_path: PathBuf) -> Self {
        let scheduler =
            FSRS::new(&DEFAULT_PARAMETERS).expect("FSRS-6 default parameters should be valid");
        Self {
            db_path,
            initialized: Mutex::new(false),
            scheduler,
        }
    }

    pub(super) fn database_path(&self) -> &std::path::Path {
        &self.db_path
    }

    pub(super) fn connect(&self) -> Result<Connection, StorageError> {
        if let Some(parent) = self.db_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let connection = Connection::open(&self.db_path)?;
        connection.busy_timeout(StdDuration::from_secs(10))?;
        connection.execute_batch("PRAGMA foreign_keys=ON;")?;
        Ok(connection)
    }

    pub fn initialize(&self) -> Result<(), StorageError> {
        let mut initialized = self
            .initialized
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if *initialized {
            return Ok(());
        }
        schema::initialize(self)?;
        *initialized = true;
        Ok(())
    }
}
