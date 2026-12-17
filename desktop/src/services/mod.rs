pub mod collections;
pub mod meta;
pub mod models;
pub mod nlp;
pub mod reviews;
pub mod sentences;
pub mod stats;
pub mod types;
pub mod words;

use crate::error::ApiError;
use crate::state::AppState;

pub(crate) fn ensure_collection(
    state: &AppState,
    collection_id: Option<i64>,
) -> Result<(), ApiError> {
    if let Some(id) = collection_id {
        if state.storage.get_collection(id)?.is_none() {
            return Err(ApiError::not_found("集合不存在。"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod test_support;
