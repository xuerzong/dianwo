use crate::error::ApiError;
use crate::state::AppState;
use crate::storage::types::{ActivityDay, DashboardStats};

pub fn activity_for_year(
    state: &AppState,
    year: Option<i32>,
) -> Result<Vec<ActivityDay>, ApiError> {
    Ok(state.storage.activity_for_year(year)?)
}

pub fn dashboard_stats(state: &AppState) -> Result<DashboardStats, ApiError> {
    Ok(state.storage.dashboard_stats(365)?)
}

#[cfg(test)]
mod tests {
    use crate::services::sentences;
    use crate::services::stats;
    use crate::services::test_support::*;
    use crate::services::words;

    #[tokio::test(flavor = "multi_thread")]
    async fn dashboard_and_activity_count_reviews() {
        let ctx = setup().await;
        let state = &ctx.state;
        let collection_id = create_collection(state, "Deck");
        let word = create_word(state, "apple", Some(collection_id));
        let sentence = create_sentence(state, "I eat an apple.", Some(collection_id)).await;
        words::review(state, word.id, 3).expect("review word");
        sentences::review(state, sentence.id, 3).expect("review sentence");

        let dashboard = stats::dashboard_stats(state).expect("stats");
        assert_eq!(dashboard.words, 1);
        assert_eq!(dashboard.sentences, 1);
        assert_eq!(dashboard.collections, 1);
        assert_eq!(dashboard.reviews_today, 2);
        assert_eq!(dashboard.activity.len(), 1);
        assert_eq!(dashboard.activity[0].count, 2);

        let year = chrono::Local::now()
            .format("%Y")
            .to_string()
            .parse::<i32>()
            .unwrap();
        let activity = stats::activity_for_year(state, Some(year)).expect("activity");
        assert_eq!(activity.len(), 1);
        assert_eq!(activity[0].count, 2);
    }
}
