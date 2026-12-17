use super::chunker::{CLAUSE_MARKS, SENTENCE_MARKS};

const QUIET_DB: f64 = -40.0;
const FRAME_SECONDS: f64 = 0.01;
const REACH: f64 = 0.15;

#[derive(Debug, Clone, PartialEq)]
pub struct Timing {
    pub phoneme: char,
    pub start: f64,
    pub end: f64,
}

fn wanted_after(phoneme: char, sentence: f64, clause: f64) -> f64 {
    if SENTENCE_MARKS.contains(&phoneme) {
        sentence
    } else if CLAUSE_MARKS.contains(&phoneme) {
        clause
    } else {
        0.0
    }
}

fn quiet_frames(audio: &[f32], frame: usize) -> Vec<bool> {
    let usable = audio.len() / frame * frame;
    if usable == 0 {
        return Vec::new();
    }
    let frames = usable / frame;
    let mut loudness = Vec::with_capacity(frames);
    for index in 0..frames {
        let start = index * frame;
        let mut sum = 0.0f64;
        for sample in &audio[start..start + frame] {
            let value = f64::from(*sample);
            sum += value * value;
        }
        loudness.push((sum / frame as f64).sqrt());
    }
    let max_loudness = loudness
        .iter()
        .copied()
        .fold(0.0f64, |left, right| left.max(right));
    let threshold = max_loudness * 10.0f64.powf(QUIET_DB / 20.0);
    loudness.iter().map(|value| *value <= threshold).collect()
}

fn run_around(quiet: &[bool], at: i64, reach: i64) -> (i64, i64) {
    let mut inside: Option<i64> = None;
    for distance in 0..=reach {
        let candidates = if distance == 0 {
            vec![at]
        } else {
            vec![at - distance, at + distance]
        };
        for index in candidates {
            if index >= 0 && (index as usize) < quiet.len() && quiet[index as usize] {
                inside = Some(index);
                break;
            }
        }
        if inside.is_some() {
            break;
        }
    }
    let Some(inside) = inside else {
        return (at, 0);
    };
    let mut start = inside;
    while start > 0 && quiet[(start - 1) as usize] {
        start -= 1;
    }
    let mut end = inside;
    while (end as usize + 1) < quiet.len() && quiet[end as usize + 1] {
        end += 1;
    }
    (start, end - start + 1)
}

pub fn insert_pauses(
    audio: Vec<f32>,
    timings: Vec<Timing>,
    sample_rate: u32,
    sentence: f64,
    clause: f64,
) -> (Vec<f32>, Vec<Timing>) {
    if timings.is_empty() || (sentence == 0.0 && clause == 0.0) {
        return (audio, timings);
    }
    let frame = ((FRAME_SECONDS * f64::from(sample_rate)) as usize).max(1);
    let quiet = quiet_frames(&audio, frame);
    let reach = (REACH / FRAME_SECONDS) as i64;

    let mut parts: Vec<f32> = Vec::new();
    let mut moved = Vec::with_capacity(timings.len());
    let mut cut = 0usize;
    let mut shift = 0.0f64;
    let mut changed = false;

    for timing in &timings {
        moved.push(Timing {
            phoneme: timing.phoneme,
            start: timing.start + shift,
            end: timing.end + shift,
        });
        let target = wanted_after(timing.phoneme, sentence, clause);
        if target == 0.0 {
            continue;
        }
        let at = (timing.end * f64::from(sample_rate)) as i64 / frame as i64;
        let (start, length) = run_around(&quiet, at, reach);
        let missing = target - length as f64 * FRAME_SECONDS;
        if length == 0 || missing <= 0.0 {
            continue;
        }
        let middle = ((start + length / 2) * frame as i64) as usize;
        if middle >= cut && middle <= audio.len() {
            parts.extend_from_slice(&audio[cut..middle]);
            let silence = (missing * f64::from(sample_rate)) as usize;
            parts.extend(std::iter::repeat_n(0.0f32, silence));
            cut = middle;
            shift += missing;
            changed = true;
        }
    }

    if !changed {
        return (audio, timings);
    }
    parts.extend_from_slice(&audio[cut..]);
    (parts, moved)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn timing(phoneme: char, start: f64, end: f64) -> Timing {
        Timing {
            phoneme,
            start,
            end,
        }
    }

    #[test]
    fn extends_quiet_pause_after_sentence_mark() {
        // 0.5s of speech -> 0.2s quiet -> 0.5s of speech
        let mut audio = vec![0.5f32; 12000];
        audio.extend(std::iter::repeat_n(0.0f32, 4800));
        audio.extend(std::iter::repeat_n(0.5f32, 12000));
        let timings = vec![
            timing('a', 0.0, 0.25),
            timing('.', 0.25, 0.5),
            timing('b', 0.7, 1.2),
        ];
        let (out, moved) = insert_pauses(audio, timings, 24000, 0.25, 0.1);
        // 0.2s existing pause is topped up to 0.25s => +0.05s
        let inserted = ((0.25 - 20.0 * 0.01) * 24000.0) as usize;
        assert_eq!(out.len(), 28800 + inserted);
        assert!(moved[2].start > 0.74);
    }

    #[test]
    fn ignores_short_runs_and_noop_marks() {
        let audio = vec![0.5f32; 24000];
        let timings = vec![timing('a', 0.0, 0.5)];
        let (out, moved) = insert_pauses(audio.clone(), timings.clone(), 24000, 0.25, 0.1);
        assert_eq!(out.len(), audio.len());
        assert_eq!(moved, timings);
    }
}
