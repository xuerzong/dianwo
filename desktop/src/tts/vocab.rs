use std::collections::HashMap;
use std::sync::LazyLock;

static VOCAB: LazyLock<HashMap<char, i64>> = LazyLock::new(|| {
    let raw: HashMap<String, i64> =
        serde_json::from_str(include_str!("kokoro_vocab.json")).expect("invalid Kokoro vocab");
    raw.into_iter()
        .filter_map(|(key, value)| key.chars().next().map(|character| (character, value)))
        .collect()
});

pub fn filter_known(phonemes: &str) -> String {
    phonemes
        .chars()
        .filter(|character| VOCAB.contains_key(character))
        .collect()
}

pub fn known(phonemes: &str) -> String {
    filter_known(phonemes)
}

pub fn tokenize(phonemes: &str, limit: Option<usize>) -> Result<Vec<i64>, String> {
    if let Some(limit) = limit {
        if phonemes.chars().count() > limit {
            return Err(format!(
                "text is too long, must be less than {limit} phonemes"
            ));
        }
    }
    Ok(phonemes
        .chars()
        .filter_map(|character| VOCAB.get(&character).copied())
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn vocab_matches_kokoro_v1() {
        assert_eq!(VOCAB.len(), 114);
        assert_eq!(VOCAB.get(&'a'), Some(&43));
        assert_eq!(VOCAB.get(&'ˈ'), Some(&156));
        assert_eq!(
            tokenize("həlˈoʊ wˈɜːld!", Some(510)).unwrap(),
            vec![50, 83, 54, 156, 57, 135, 16, 65, 156, 87, 158, 54, 46, 5]
        );
    }

    #[test]
    fn filters_unknown_phonemes_and_enforces_limit() {
        assert_eq!(filter_known("həˈlo\u{0}ʊ"), "həˈloʊ");
        let error = tokenize("abcdef", Some(3)).unwrap_err();
        assert!(error.contains("too long"));
    }
}
