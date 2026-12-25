use super::chunker::{self, MAX_PHONEME_LENGTH};
use super::espeak::EspeakPhonemizer;
use super::inference::{self, KokoroModel};
use super::pauses::{self, Timing};
use super::trim;
use super::vocab;
use super::voices;

pub const STREAM_MAX_PHONEME_LENGTH: usize = 64;
pub const SAMPLE_RATE: u32 = 24_000;
pub const SENTENCE_PAUSE: f64 = 0.25;
pub const CLAUSE_PAUSE: f64 = 0.1;

fn push_timings(
    spoken: &mut Vec<Timing>,
    phonemes: &str,
    edges: &[i64],
    offset: usize,
    sample_rate: u32,
) {
    for (index, phoneme) in phonemes.chars().enumerate() {
        if index + 1 >= edges.len() {
            break;
        }
        let start = (edges[index] + offset as i64) as f64 / f64::from(sample_rate);
        let end = (edges[index + 1] + offset as i64) as f64 / f64::from(sample_rate);
        spoken.push(Timing {
            phoneme,
            start,
            end,
        });
    }
}

pub fn synthesize_stream<F>(
    model: &mut KokoroModel,
    phonemizer: &EspeakPhonemizer,
    voice: &[f32],
    text: &str,
    lang: &str,
    speed: f32,
    max_phoneme_length: usize,
    mut emit: F,
) -> Result<(), String>
where
    F: FnMut(Vec<f32>) -> Result<(), String>,
{
    let raw_phonemes = phonemizer.phonemize(text, lang)?;
    let phonemes = raw_phonemes
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let batches = chunker::split_stream_chunks(&phonemes, max_phoneme_length);
    if batches.is_empty() {
        return Err(format!(
            "Nothing to synthesize, {:?} produced no phonemes",
            text
        ));
    }
    let batch_count = batches.len();
    for (batch_index, batch) in batches.iter().enumerate() {
        let pause = if batch_index + 1 == batch_count {
            0.0
        } else {
            chunker::pause_after(batch, SENTENCE_PAUSE, CLAUSE_PAUSE)
        };
        let tokens = vocab::tokenize(batch, Some(MAX_PHONEME_LENGTH))?;
        if tokens.is_empty() {
            return Err(format!(
                "No phonemes of {:?} are in the model vocabulary",
                batch
            ));
        }
        let style = voices::style_row_for(voice, 256, tokens.len())?;
        let (audio, duration) = model.infer(&tokens, &style, speed)?;
        let edges = inference::token_edges(&duration, audio.len());
        let mut batch_edges: Vec<i64> = edges.into_iter().skip(1).collect();
        let (mut trimmed, head) = trim::trim_audio(&audio);
        let max_edge = trimmed.len() as i64;
        batch_edges = batch_edges
            .iter()
            .map(|edge| (*edge - head as i64).clamp(0, max_edge))
            .collect();
        if pause > 0.0 {
            let silence = (pause * f64::from(SAMPLE_RATE)) as usize;
            trimmed.extend(std::iter::repeat_n(0.0f32, silence));
        }
        let known = vocab::known(batch);
        let mut chunk_timings = Vec::new();
        push_timings(&mut chunk_timings, &known, &batch_edges, 0, SAMPLE_RATE);
        let (chunk_audio, _) = pauses::insert_pauses(
            trimmed,
            chunk_timings,
            SAMPLE_RATE,
            SENTENCE_PAUSE,
            CLAUSE_PAUSE,
        );
        emit(chunk_audio)?;
    }
    Ok(())
}

pub fn synthesize_audio(
    model: &mut KokoroModel,
    phonemizer: &EspeakPhonemizer,
    voice: &[f32],
    text: &str,
    lang: &str,
    speed: f32,
) -> Result<Vec<f32>, String> {
    let raw_phonemes = phonemizer.phonemize(text, lang)?;
    let phonemes = raw_phonemes
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let batches = chunker::split_phonemes(&phonemes, MAX_PHONEME_LENGTH);
    if batches.is_empty() {
        return Err(format!(
            "Nothing to synthesize, {:?} produced no phonemes",
            text
        ));
    }

    let mut parts: Vec<Vec<f32>> = Vec::with_capacity(batches.len());
    let mut spoken: Vec<Timing> = Vec::new();
    let mut offset = 0usize;

    let batch_count = batches.len();
    for (batch_index, batch) in batches.iter().enumerate() {
        let pause = if batch_index + 1 == batch_count {
            0.0
        } else {
            chunker::pause_after(batch, SENTENCE_PAUSE, CLAUSE_PAUSE)
        };
        let tokens = vocab::tokenize(batch, Some(MAX_PHONEME_LENGTH))?;
        if tokens.is_empty() {
            return Err(format!(
                "No phonemes of {:?} are in the model vocabulary",
                batch
            ));
        }
        let style = voices::style_row_for(voice, 256, tokens.len())?;
        let (audio, duration) = model.infer(&tokens, &style, speed)?;
        let edges = inference::token_edges(&duration, audio.len());
        let mut batch_edges: Vec<i64> = edges.into_iter().skip(1).collect();

        let (mut trimmed, head) = trim::trim_audio(&audio);
        let max_edge = trimmed.len() as i64;
        batch_edges = batch_edges
            .iter()
            .map(|edge| (*edge - head as i64).clamp(0, max_edge))
            .collect();

        if pause > 0.0 {
            let silence = (pause * f64::from(SAMPLE_RATE)) as usize;
            trimmed.extend(std::iter::repeat_n(0.0f32, silence));
        }

        let known = vocab::known(batch);
        push_timings(&mut spoken, &known, &batch_edges, offset, SAMPLE_RATE);
        offset += trimmed.len();
        parts.push(trimmed);
    }

    let mut audio = Vec::new();
    for part in parts {
        audio.extend_from_slice(&part);
    }
    let (audio, _) =
        pauses::insert_pauses(audio, spoken, SAMPLE_RATE, SENTENCE_PAUSE, CLAUSE_PAUSE);
    Ok(audio)
}
