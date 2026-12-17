use std::fs::File;
use std::io::Read;
use std::path::Path;

pub fn language_for_voice(voice: &str) -> String {
    let prefix = voice.split('_').next().unwrap_or("").to_ascii_lowercase();
    if matches!(prefix.as_str(), "bf" | "bm") {
        "en-gb".to_string()
    } else {
        "en-us".to_string()
    }
}

pub fn list_voices(voices_path: &Path) -> Result<Vec<String>, String> {
    let file = File::open(voices_path).map_err(|error| error.to_string())?;
    let archive = zip::ZipArchive::new(file).map_err(|error| error.to_string())?;
    let mut voices: Vec<String> = archive
        .file_names()
        .filter_map(Result::ok)
        .filter_map(|name| name.strip_suffix(".npy").map(str::to_string))
        .collect();
    voices.sort();
    Ok(voices)
}

pub fn load_voice(voices_path: &Path, voice: &str) -> Result<Vec<f32>, String> {
    let file = File::open(voices_path).map_err(|error| error.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|error| error.to_string())?;
    let member_name = format!("{voice}.npy");
    let mut entry = archive
        .by_name(&member_name)
        .map_err(|error| format!("voice {voice} not found: {error}"))?;
    let mut bytes = Vec::with_capacity(entry.size() as usize);
    entry
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    let (shape, data) = parse_npy_f32(&bytes)?;
    if shape.is_empty() {
        return Err("voice array has no shape".to_string());
    }
    Ok(data)
}

pub fn parse_npy_f32(bytes: &[u8]) -> Result<(Vec<usize>, Vec<f32>), String> {
    if bytes.len() < 10 || &bytes[0..6] != b"\x93NUMPY" {
        return Err("invalid npy header".to_string());
    }
    let major = bytes[6];
    let (header_start, header_len) = if major == 1 {
        (10usize, u16::from_le_bytes([bytes[8], bytes[9]]) as usize)
    } else {
        if bytes.len() < 12 {
            return Err("truncated npy header".to_string());
        }
        (
            12usize,
            u32::from_le_bytes([bytes[8], bytes[9], bytes[10], bytes[11]]) as usize,
        )
    };
    let header_end = header_start
        .checked_add(header_len)
        .ok_or_else(|| "invalid npy header length".to_string())?;
    if header_end > bytes.len() {
        return Err("truncated npy header".to_string());
    }
    let header =
        std::str::from_utf8(&bytes[header_start..header_end]).map_err(|error| error.to_string())?;
    if !header.contains("'<f4'") && !header.contains("\"<f4\"") {
        return Err(format!("unsupported npy dtype: {header}"));
    }
    if header.contains("True") && header.contains("fortran_order") {
        return Err("fortran order is not supported".to_string());
    }
    let shape = parse_shape(header)?;
    let elements: usize = shape.iter().product();
    let data = &bytes[header_end..];
    if data.len() < elements * 4 {
        return Err("truncated npy data".to_string());
    }
    let values: Vec<f32> = data[..elements * 4]
        .chunks_exact(4)
        .map(|chunk| f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
        .collect();
    Ok((shape, values))
}

fn parse_shape(header: &str) -> Result<Vec<usize>, String> {
    let start = header
        .find("shape")
        .and_then(|index| header[index..].find('(').map(|offset| index + offset))
        .ok_or_else(|| "missing npy shape".to_string())?;
    let end = header[start..]
        .find(')')
        .map(|offset| start + offset)
        .ok_or_else(|| "unterminated npy shape".to_string())?;
    let inner = header[start + 1..end].trim();
    if inner.is_empty() {
        return Ok(Vec::new());
    }
    inner
        .split(',')
        .map(|part| {
            part.trim()
                .parse::<usize>()
                .map_err(|error| format!("invalid npy dim: {error}"))
        })
        .collect()
}

pub fn style_row_for(voice: &[f32], width: usize, tokens: usize) -> Result<Vec<f32>, String> {
    if width == 0 || voice.len() < width {
        return Err("voice array is empty".to_string());
    }
    let rows = voice.len() / width;
    let index = tokens.min(rows).saturating_sub(1);
    Ok(voice[index * width..(index + 1) * width].to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fake_npy(values: &[f32], shape: &str) -> Vec<u8> {
        let header = format!("{{'descr': '<f4', 'fortran_order': False, 'shape': {shape}, }}");
        let mut header_bytes = header.into_bytes();
        let total = 10 + header_bytes.len() + 1;
        let padding = (16 - (total % 16)) % 16;
        header_bytes.extend(std::iter::repeat_n(b' ', padding));
        header_bytes.push(b'\n');
        let mut bytes = Vec::new();
        bytes.extend_from_slice(b"\x93NUMPY\x01\x00");
        bytes.extend_from_slice(&(header_bytes.len() as u16).to_le_bytes());
        bytes.extend_from_slice(&header_bytes);
        for value in values {
            bytes.extend_from_slice(&value.to_le_bytes());
        }
        bytes
    }

    #[test]
    fn maps_voices_to_bundled_english_languages() {
        assert_eq!(language_for_voice("af_heart"), "en-us");
        assert_eq!(language_for_voice("bm_george"), "en-gb");
        assert_eq!(language_for_voice("zf_xiaoxiao"), "en-us");
        assert_eq!(language_for_voice("unknown"), "en-us");
    }

    #[test]
    fn parses_npy_and_selects_style_row() {
        let bytes = fake_npy(&[1.0, 2.0, 3.0, 4.0], "(2, 1, 2)");
        let (shape, values) = parse_npy_f32(&bytes).unwrap();
        assert_eq!(shape, vec![2, 1, 2]);
        assert_eq!(values, vec![1.0, 2.0, 3.0, 4.0]);

        assert_eq!(style_row_for(&values, 2, 1).unwrap(), vec![1.0, 2.0]);
        assert_eq!(style_row_for(&values, 2, 2).unwrap(), vec![3.0, 4.0]);
        assert_eq!(style_row_for(&values, 2, 9).unwrap(), vec![3.0, 4.0]);
    }

    #[test]
    fn rejects_invalid_npy() {
        assert!(parse_npy_f32(b"not npy").is_err());
        assert!(style_row_for(&[], 256, 1).is_err());
    }
}
