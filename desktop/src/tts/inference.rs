use std::path::Path;

use ort::inputs;
use ort::session::Session;
use ort::session::builder::AutoDevicePolicy;
use ort::value::TensorRef;

pub struct KokoroModel {
    session: Session,
}

impl KokoroModel {
    pub fn load(model_path: &Path) -> Result<Self, String> {
        let environment = ort::init().build().map_err(|error| error.to_string())?;
        let session = Session::builder(&environment)
            .map_err(|error| error.to_string())?
            .with_auto_device(AutoDevicePolicy::PreferCPU)
            .unwrap_or_else(|error| error.recover())
            .commit_from_file(model_path)
            .map_err(|error| error.to_string())?;
        Ok(Self { session })
    }

    pub fn infer(
        &mut self,
        tokens: &[i64],
        style: &[f32],
        speed: f32,
    ) -> Result<(Vec<f32>, Vec<i64>), String> {
        let mut input_ids = Vec::with_capacity(tokens.len() + 2);
        input_ids.push(0);
        input_ids.extend_from_slice(tokens);
        input_ids.push(0);
        let ids_len = input_ids.len() as i64;
        let style_len = style.len() as i64;
        let speed_values = [speed];

        let ids_tensor = TensorRef::from_array_view(([1i64, ids_len], input_ids.as_slice()))
            .map_err(|error| error.to_string())?;
        let style_tensor = TensorRef::from_array_view(([1i64, style_len], style))
            .map_err(|error| error.to_string())?;
        let speed_tensor = TensorRef::from_array_view(([1i64], speed_values.as_slice()))
            .map_err(|error| error.to_string())?;

        let outputs = self
            .session
            .run(inputs![
                "input_ids" => ids_tensor,
                "style" => style_tensor,
                "speed" => speed_tensor,
            ])
            .map_err(|error| {
                eprintln!("[tts] kokoro inference failed: {error}");
                error.to_string()
            })?;
        let (_, audio) = outputs["waveform"]
            .try_extract_tensor::<f32>()
            .map_err(|error| error.to_string())?;
        let (_, duration) = outputs["duration"]
            .try_extract_tensor::<i64>()
            .map_err(|error| error.to_string())?;
        Ok((audio.to_vec(), duration.to_vec()))
    }
}

pub fn token_edges(duration: &[i64], samples: usize) -> Vec<i64> {
    let mut frames = Vec::with_capacity(duration.len() + 1);
    frames.push(0i64);
    let mut accumulator = 0i64;
    for value in duration {
        accumulator += *value;
        frames.push(accumulator);
    }
    let Some(&last) = frames.last() else {
        return Vec::new();
    };
    if last <= 0 {
        return vec![0; frames.len()];
    }
    let scale = samples as f64 / last as f64;
    frames
        .iter()
        .map(|frame| (*frame as f64 * scale).round_ties_even() as i64)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_edges_follow_cumulative_frames() {
        let edges = token_edges(&[17, 2, 2, 2], 46);
        assert_eq!(edges, vec![0, 34, 38, 42, 46]);
    }

    #[test]
    fn token_edges_handle_empty_duration() {
        assert_eq!(token_edges(&[], 100), vec![0]);
    }
}
