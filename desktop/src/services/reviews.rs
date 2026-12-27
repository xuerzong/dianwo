use crate::error::ApiError;
use crate::state::AppState;
use crate::storage::types::Content;

use super::ensure_collection;

pub fn review_queue(
    state: &AppState,
    collection_id: Option<i64>,
    limit: i64,
) -> Result<Vec<Content>, ApiError> {
    ensure_collection(state, collection_id)?;
    Ok(state.storage.review_queue_items(collection_id, limit)?)
}

pub fn review_queue_count(state: &AppState, collection_id: Option<i64>) -> Result<i64, ApiError> {
    ensure_collection(state, collection_id)?;
    Ok(state.storage.review_queue_count(collection_id)?)
}

#[cfg(test)]
mod tests {
    use crate::services::reviews;
    use crate::services::test_support::*;

    #[tokio::test(flavor = "multi_thread")]
    async fn review_queue_filters_by_collection() {
        let ctx = setup().await;
        let state = &ctx.state;
        let collection_id = create_collection(state, "Deck");
        let word = create_word(state, "apple", Some(collection_id)).await;
        let sentence = create_sentence(state, "I eat an apple.", Some(collection_id)).await;

        let queue = reviews::review_queue(state, Some(collection_id), 10).expect("queue");
        assert_eq!(queue.len(), 2);
        let kinds: Vec<&str> = queue.iter().map(|item| item.kind.as_str()).collect();
        assert!(kinds.contains(&"word"));
        assert!(kinds.contains(&"sentence"));
        let _ = (word.id, sentence.id);

        let missing = expect_err(reviews::review_queue(state, Some(9999), 10));
        assert_eq!(missing.status, 404);
        assert_eq!(missing.detail, "集合不存在。");
    }
}
