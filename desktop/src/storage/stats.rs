use chrono::{Datelike, Duration, NaiveDate};

use super::types::{ActivityDay, DashboardStats};
use super::{Storage, StorageError};
use crate::util::now_iso;

impl Storage {
    pub fn activity_for_year(&self, year: Option<i32>) -> Result<Vec<ActivityDay>, StorageError> {
        self.initialize()?;
        let target_year = year.unwrap_or_else(|| chrono::Local::now().year());
        let start = NaiveDate::from_ymd_opt(target_year, 1, 1)
            .ok_or_else(|| StorageError::Invalid("无效的年份。".to_string()))?;
        let end = NaiveDate::from_ymd_opt(target_year, 12, 31)
            .ok_or_else(|| StorageError::Invalid("无效的年份。".to_string()))?;
        let connection = self.connect()?;
        let mut statement = connection.prepare(
            r#"
            SELECT day, COUNT(*) AS count FROM (
                SELECT date(reviewed_at, 'localtime') AS day FROM word_reviews
                UNION ALL
                SELECT date(reviewed_at, 'localtime') AS day FROM sentence_reviews
            )
            WHERE day >= ? AND day <= ?
            GROUP BY day
            ORDER BY day
            "#,
        )?;
        let rows = statement.query_map((start.to_string(), end.to_string()), |row| {
            Ok(ActivityDay {
                date: row.get("day")?,
                count: row.get("count")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn dashboard_stats(&self, days: i64) -> Result<DashboardStats, StorageError> {
        self.initialize()?;
        let now = now_iso();
        let today = chrono::Local::now().date_naive();
        let span = days.max(1);
        let start = today
            .checked_sub_signed(Duration::days(span - 1))
            .unwrap_or(today);
        let connection = self.connect()?;
        let (words, sentences, collections, due_words, due_sentences, new_words, new_sentences) =
            connection.query_row(
                r#"
                SELECT
                    (SELECT COUNT(*) FROM words) AS words,
                    (SELECT COUNT(*) FROM sentences) AS sentences,
                    (SELECT COUNT(*) FROM collections) AS collections,
                    (SELECT COUNT(*) FROM word_cards WHERE due <= ?) AS due_words,
                    (SELECT COUNT(*) FROM sentence_cards WHERE due <= ?) AS due_sentences,
                    (SELECT COUNT(*) FROM words w LEFT JOIN word_cards c
                        ON c.word_id = w.id WHERE c.word_id IS NULL) AS new_words,
                    (SELECT COUNT(*) FROM sentences s LEFT JOIN sentence_cards sc
                        ON sc.sentence_id = s.id WHERE sc.sentence_id IS NULL) AS new_sentences
                "#,
                (&now, &now),
                |row| {
                    Ok((
                        row.get::<_, i64>("words")?,
                        row.get::<_, i64>("sentences")?,
                        row.get::<_, i64>("collections")?,
                        row.get::<_, i64>("due_words")?,
                        row.get::<_, i64>("due_sentences")?,
                        row.get::<_, i64>("new_words")?,
                        row.get::<_, i64>("new_sentences")?,
                    ))
                },
            )?;

        let mut activity_stmt = connection.prepare(
            r#"
            SELECT day, COUNT(*) AS count FROM (
                SELECT date(reviewed_at, 'localtime') AS day FROM word_reviews
                UNION ALL
                SELECT date(reviewed_at, 'localtime') AS day FROM sentence_reviews
            )
            WHERE day >= ?
            GROUP BY day
            ORDER BY day
            "#,
        )?;
        let activity = activity_stmt
            .query_map([start.to_string()], |row| {
                Ok(ActivityDay {
                    date: row.get("day")?,
                    count: row.get("count")?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let reviews_today: i64 = connection.query_row(
            r#"
            SELECT COUNT(*) AS count FROM (
                SELECT reviewed_at FROM word_reviews
                UNION ALL
                SELECT reviewed_at FROM sentence_reviews
            )
            WHERE date(reviewed_at, 'localtime') = ?
            "#,
            [today.to_string()],
            |row| row.get("count"),
        )?;

        Ok(DashboardStats {
            words,
            sentences,
            collections,
            due_words,
            due_sentences,
            new_words,
            new_sentences,
            reviews_today,
            activity,
        })
    }
}

#[cfg(test)]
mod tests {
    use crate::storage::test_support::*;
    use chrono::Datelike;

    #[test]
    fn dashboard_stats_counts_reviews_and_activity() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let word = create_word(&storage, "apple", Some(collection.id));
        let sentence = create_sentence(&storage, "I eat an apple.", Some(collection.id));
        storage.review_word(word.id, 3).expect("review word");
        storage
            .review_sentence(sentence.id, 3)
            .expect("review sentence");

        let stats = storage.dashboard_stats(365).expect("stats");
        assert_eq!(stats.words, 1);
        assert_eq!(stats.sentences, 1);
        assert_eq!(stats.collections, 1);
        assert_eq!(stats.reviews_today, 2);
        assert_eq!(stats.due_words, 0);
        assert_eq!(stats.due_sentences, 0);
        assert_eq!(stats.new_words, 0);
        assert_eq!(stats.new_sentences, 0);
        assert_eq!(stats.activity.len(), 1);
        assert_eq!(stats.activity[0].count, 2);
    }

    #[test]
    fn activity_for_year() {
        let (_dir, storage) = setup();
        let collection = create_collection(&storage, "Deck");
        let word = create_word(&storage, "apple", Some(collection.id));
        storage.review_word(word.id, 3).expect("review");

        let year = chrono::Local::now().year();
        let rows = storage.activity_for_year(Some(year)).expect("activity");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].count, 1);
        assert!(
            storage
                .activity_for_year(Some(year - 1))
                .expect("activity")
                .is_empty()
        );
    }
}
