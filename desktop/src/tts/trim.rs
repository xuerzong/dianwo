const FRAME_LENGTH: usize = 2048;
const HOP_LENGTH: usize = 512;
const TOP_DB: f64 = 60.0;
const AMIN: f64 = 1e-10;

/// Mirrors `librosa.effects.trim(y, top_db=60, ref=np.max)` used by kokoro-onnx.
pub fn trim_audio(samples: &[f32]) -> (Vec<f32>, usize) {
    if samples.is_empty() {
        return (Vec::new(), 0);
    }
    let pad = FRAME_LENGTH / 2;
    let mut padded = Vec::with_capacity(samples.len() + FRAME_LENGTH);
    padded.resize(pad, 0.0);
    padded.extend_from_slice(samples);
    padded.resize(samples.len() + FRAME_LENGTH, 0.0);

    let frame_count = 1 + (padded.len() - FRAME_LENGTH) / HOP_LENGTH;
    let mut rms_values = Vec::with_capacity(frame_count);
    for frame in 0..frame_count {
        let start = frame * HOP_LENGTH;
        let mut sum = 0.0f64;
        for sample in &padded[start..start + FRAME_LENGTH] {
            let value = f64::from(*sample);
            sum += value * value;
        }
        rms_values.push((sum / FRAME_LENGTH as f64).sqrt());
    }

    let max_rms = rms_values
        .iter()
        .copied()
        .fold(0.0f64, |left, right| left.max(right));
    let reference_db = 10.0 * AMIN.max(max_rms * max_rms).log10();
    let threshold = -TOP_DB;
    let mut first: Option<usize> = None;
    let mut last: Option<usize> = None;
    for (index, rms) in rms_values.iter().enumerate() {
        let power = AMIN.max(rms * rms);
        let db = 10.0 * power.log10() - reference_db;
        if db > threshold {
            if first.is_none() {
                first = Some(index);
            }
            last = Some(index);
        }
    }

    let (start, end) = match (first, last) {
        (Some(first), Some(last)) => (
            first * HOP_LENGTH,
            ((last + 1) * HOP_LENGTH).min(samples.len()),
        ),
        _ => (0, 0),
    };
    (samples[start..end].to_vec(), start)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trims_leading_and_trailing_silence() {
        let mut samples = vec![0.0f32; 4000];
        samples.extend(std::iter::repeat_n(0.5f32, 5000));
        samples.extend(std::iter::repeat_n(0.0f32, 4000));
        let (trimmed, head) = trim_audio(&samples);
        assert_eq!(head, 3072);
        assert_eq!(trimmed.len(), 7168);
        assert!(trimmed.iter().any(|sample| *sample > 0.0));
    }

    #[test]
    fn empty_audio_stays_empty_and_silence_is_not_trimmed() {
        assert_eq!(trim_audio(&[]), (Vec::new(), 0));
        let (trimmed, head) = trim_audio(&vec![0.0f32; 4096]);
        assert_eq!(head, 0);
        assert_eq!(trimmed.len(), 4096);
    }
}
