use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{DateTime, Duration, Utc};
use fsrs::{ItemState, MemoryState, NextStates};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use super::{Storage, StorageError};
use crate::util::{format_iso, now_iso, now_utc};

const DESIRED_RETENTION: f32 = 0.9;
const MAXIMUM_INTERVAL: i64 = 36500;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CardData {
    card_id: i64,
    state: i64,
    step: Option<i64>,
    stability: Option<f64>,
    difficulty: Option<f64>,
    due: String,
    last_review: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub(super) struct ReviewLogData {
    card_id: i64,
    rating: i64,
    pub(super) review_datetime: String,
    review_duration: Option<i64>,
}

impl ReviewLogData {
    pub(super) fn to_json(&self) -> String {
        serde_json::to_string(self).unwrap_or_else(|_| "{}".to_string())
    }
}

impl Storage {
    pub(super) fn insert_card(
        connection: &Connection,
        table: &str,
        column: &str,
        item_id: i64,
        now: &str,
    ) -> Result<(), StorageError> {
        let created = now_utc();
        let card = CardData {
            card_id: created.timestamp_millis(),
            state: 1,
            step: Some(0),
            stability: None,
            difficulty: None,
            due: format_iso(&created),
            last_review: None,
        };
        let card_json = serde_json::to_string(&card)
            .map_err(|error| StorageError::Invalid(format!("卡片序列化失败：{error}")))?;
        connection.execute(
            &format!(
                "INSERT INTO {table} (
                    {column}, card_json, due, state, reps, lapses, last_review,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, 0, 0, NULL, ?, ?)"
            ),
            (item_id, &card_json, &card.due, card.state, now, now),
        )?;
        Ok(())
    }

    fn pick_state(&self, next: &NextStates, rating: i64) -> ItemState {
        match rating {
            1 => next.again.clone(),
            2 => next.hard.clone(),
            3 => next.good.clone(),
            _ => next.easy.clone(),
        }
    }

    fn next_interval_days(&self, state: &ItemState) -> i64 {
        let days = (f64::from(state.interval)).round() as i64;
        days.clamp(1, MAXIMUM_INTERVAL)
    }

    fn fuzz_interval_days(&self, interval_days: i64) -> i64 {
        if interval_days < 3 {
            return interval_days;
        }
        let interval = interval_days as f64;
        let ranges = [
            (2.5_f64, 7.0_f64, 0.15_f64),
            (7.0, 20.0, 0.1),
            (20.0, f64::INFINITY, 0.05),
        ];
        let mut delta = 1.0_f64;
        for (start, end, factor) in ranges {
            let covered = (interval.min(end) - start).max(0.0);
            delta += factor * covered;
        }
        let min_interval = ((interval - delta).round() as i64).max(2);
        let max_interval = ((interval + delta).round() as i64).min(MAXIMUM_INTERVAL);
        let min_interval = min_interval.min(max_interval);
        let span = (max_interval - min_interval + 1) as f64;
        let fuzzed = (random_unit() * span + min_interval as f64).floor() as i64;
        fuzzed.min(MAXIMUM_INTERVAL)
    }

    fn review_data(
        &self,
        card: &CardData,
        rating: i64,
        review_datetime: DateTime<Utc>,
    ) -> Result<(CardData, ReviewLogData), StorageError> {
        let previous_state = card.state;
        let last_review = card
            .last_review
            .as_deref()
            .and_then(|value| DateTime::parse_from_rfc3339(value).ok())
            .map(|value| value.with_timezone(&Utc));
        let days_since_last_review = last_review
            .map(|value| (review_datetime - value).num_days())
            .unwrap_or(0);

        let previous_memory = match (card.stability, card.difficulty) {
            (Some(stability), Some(difficulty)) => Some(MemoryState {
                stability: stability as f32,
                difficulty: difficulty as f32,
            }),
            _ => None,
        };
        let next_states = match previous_memory {
            Some(state) => self
                .scheduler
                .next_states(
                    Some(state),
                    DESIRED_RETENTION,
                    days_since_last_review.max(0) as u32,
                )
                .map_err(|error| StorageError::Invalid(format!("FSRS 计算失败：{error}")))?,
            None => self
                .scheduler
                .next_states(None, DESIRED_RETENTION, 0)
                .map_err(|error| StorageError::Invalid(format!("FSRS 计算失败：{error}")))?,
        };
        let item_state = self.pick_state(&next_states, rating);
        let stability = f64::from(item_state.memory.stability);
        let difficulty = f64::from(item_state.memory.difficulty);

        let learning_steps: [f64; 2] = [1.0, 10.0];
        let relearning_steps: [f64; 1] = [10.0];

        let mut state = previous_state;
        let mut step = card.step;
        let mut next_interval = Duration::zero();

        let handle_steps = |state: &mut i64,
                            step: &mut Option<i64>,
                            steps: &[f64],
                            interval: &mut Duration|
         -> Result<(), StorageError> {
            let current_step = step.unwrap_or(0);
            let enters_review = steps.is_empty()
                || (current_step as usize >= steps.len() && matches!(rating, 2 | 3 | 4));
            if enters_review {
                *state = 2;
                *step = None;
                *interval = Duration::days(self.next_interval_days(&item_state));
                return Ok(());
            }
            match rating {
                1 => {
                    *step = Some(0);
                    *interval = minutes_to_duration(steps[0]);
                }
                2 => {
                    let duration = if current_step == 0 && steps.len() == 1 {
                        minutes_to_duration(steps[0] * 1.5)
                    } else if current_step == 0 && steps.len() >= 2 {
                        minutes_to_duration((steps[0] + steps[1]) / 2.0)
                    } else {
                        let index = (current_step as usize).min(steps.len() - 1);
                        minutes_to_duration(steps[index])
                    };
                    *interval = duration;
                }
                3 => {
                    if current_step as usize + 1 == steps.len() {
                        *state = 2;
                        *step = None;
                        *interval = Duration::days(self.next_interval_days(&item_state));
                    } else {
                        let next_step = current_step + 1;
                        *step = Some(next_step);
                        let index = (next_step as usize).min(steps.len() - 1);
                        *interval = minutes_to_duration(steps[index]);
                    }
                }
                _ => {
                    *state = 2;
                    *step = None;
                    *interval = Duration::days(self.next_interval_days(&item_state));
                }
            }
            Ok(())
        };

        match previous_state {
            1 => {
                handle_steps(&mut state, &mut step, &learning_steps, &mut next_interval)?;
            }
            2 => match rating {
                1 => {
                    if relearning_steps.is_empty() {
                        next_interval = Duration::days(self.next_interval_days(&item_state));
                    } else {
                        state = 3;
                        step = Some(0);
                        next_interval = minutes_to_duration(relearning_steps[0]);
                    }
                }
                _ => {
                    next_interval = Duration::days(self.next_interval_days(&item_state));
                }
            },
            3 => {
                handle_steps(&mut state, &mut step, &relearning_steps, &mut next_interval)?;
            }
            _ => {
                return Err(StorageError::Invalid(format!(
                    "未知卡片状态：{previous_state}"
                )));
            }
        }

        if state == 2 {
            let days = self.fuzz_interval_days(next_interval.num_days());
            next_interval = Duration::days(days);
        }

        let due = review_datetime + next_interval;
        let reviewed = CardData {
            card_id: card.card_id,
            state,
            step,
            stability: Some(stability),
            difficulty: Some(difficulty),
            due: format_iso(&due),
            last_review: Some(format_iso(&review_datetime)),
        };
        let review_log = ReviewLogData {
            card_id: card.card_id,
            rating,
            review_datetime: format_iso(&review_datetime),
            review_duration: None,
        };
        Ok((reviewed, review_log))
    }

    pub(super) fn review_card(
        &self,
        connection: &Connection,
        table: &str,
        column: &str,
        item_id: i64,
        rating: i64,
    ) -> Result<Option<ReviewLogData>, StorageError> {
        let row = connection
            .query_row(
                &format!("SELECT card_json, reps, lapses FROM {table} WHERE {column} = ?"),
                [item_id],
                |row| {
                    Ok((
                        row.get::<_, String>("card_json")?,
                        row.get::<_, i64>("reps")?,
                        row.get::<_, i64>("lapses")?,
                    ))
                },
            )
            .ok();
        let Some((card_json, reps, lapses)) = row else {
            return Ok(None);
        };
        let card: CardData = serde_json::from_str(&card_json)
            .map_err(|error| StorageError::Invalid(format!("卡片解析失败：{error}")))?;
        let previous_state = card.state;
        let review_datetime = now_utc();
        let (reviewed, review_log) = self.review_data(&card, rating, review_datetime)?;
        let next_lapses = lapses
            + if rating == 1 && previous_state == 2 {
                1
            } else {
                0
            };
        let card_json = serde_json::to_string(&reviewed)
            .map_err(|error| StorageError::Invalid(format!("卡片序列化失败：{error}")))?;
        connection.execute(
            &format!(
                "UPDATE {table} SET
                    card_json = ?, due = ?, state = ?, reps = ?, lapses = ?,
                    last_review = ?, updated_at = ?
                 WHERE {column} = ?"
            ),
            (
                &card_json,
                &reviewed.due,
                reviewed.state,
                reps + 1,
                next_lapses,
                &reviewed.last_review,
                now_iso(),
                item_id,
            ),
        )?;
        Ok(Some(review_log))
    }
}

fn minutes_to_duration(minutes: f64) -> Duration {
    Duration::seconds((minutes * 60.0).round() as i64)
}

static RANDOM_STATE: AtomicU64 = AtomicU64::new(0);

fn random_unit() -> f64 {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos() as u64)
        .unwrap_or(0);
    let mut x = nanos ^ RANDOM_STATE.fetch_add(0x9E3779B97F4A7C15, Ordering::Relaxed);
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D049BB133111EB);
    x ^= x >> 31;
    (x >> 11) as f64 / (1u64 << 53) as f64
}
