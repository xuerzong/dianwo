pub(super) const SENTENCE_MARKS: [char; 4] = ['.', '!', '?', '…'];
pub(super) const CLAUSE_MARKS: [char; 3] = [',', ';', ':'];

pub const MAX_PHONEME_LENGTH: usize = 510;

pub fn pause_after(phonemes: &str, sentence: f64, clause: f64) -> f64 {
    match phonemes.trim_end().chars().last() {
        Some(mark) if SENTENCE_MARKS.contains(&mark) => sentence,
        Some(mark) if CLAUSE_MARKS.contains(&mark) => clause,
        _ => 0.0,
    }
}

fn split_after_mark(text: &str, marks: &[char]) -> Vec<String> {
    let mut pieces = Vec::new();
    let mut current = String::new();
    let mut chars = text.chars().peekable();
    let mut last_non_space: Option<char> = None;
    while let Some(character) = chars.next() {
        if character.is_whitespace() {
            let after_mark = last_non_space
                .map(|previous| marks.contains(&previous))
                .unwrap_or(false);
            if after_mark {
                while matches!(chars.peek(), Some(next) if next.is_whitespace()) {
                    chars.next();
                }
                pieces.push(std::mem::take(&mut current));
                last_non_space = None;
                continue;
            }
        }
        current.push(character);
        if !character.is_whitespace() {
            last_non_space = Some(character);
        }
    }
    pieces.push(current);
    pieces
}

fn atoms(phonemes: &str, max_length: usize, level: usize, out: &mut Vec<String>) {
    if phonemes.chars().count() <= max_length {
        if !phonemes.is_empty() {
            out.push(phonemes.to_string());
        }
        return;
    }
    let mark_sets: [&[char]; 2] = [&SENTENCE_MARKS, &CLAUSE_MARKS];
    for index in level..3 {
        let pieces = if index < 2 {
            split_after_mark(phonemes, mark_sets[index])
        } else {
            phonemes.split_whitespace().map(str::to_string).collect()
        };
        if pieces.len() > 1 {
            for piece in pieces {
                atoms(piece.trim(), max_length, index + 1, out);
            }
            return;
        }
    }
    let chars: Vec<char> = phonemes.chars().collect();
    for chunk in chars.chunks(max_length.max(1)) {
        out.push(chunk.iter().collect());
    }
}

fn pack(lengths: &[usize], limit: usize) -> Vec<(usize, usize)> {
    let mut batches = Vec::new();
    let mut start = 0usize;
    let mut size = 0usize;
    for (index, length) in lengths.iter().enumerate() {
        let candidate = if index == start {
            *length
        } else {
            size + 1 + *length
        };
        if candidate > limit && index > start {
            batches.push((start, index));
            start = index;
            size = *length;
        } else {
            size = candidate;
        }
    }
    if !lengths.is_empty() {
        batches.push((start, lengths.len()));
    }
    batches
}

pub fn split_phonemes(phonemes: &str, max_length: usize) -> Vec<String> {
    let mut list = Vec::new();
    atoms(phonemes.trim(), max_length, 0, &mut list);
    if list.is_empty() {
        return Vec::new();
    }
    let lengths: Vec<usize> = list.iter().map(|atom| atom.chars().count()).collect();
    let fewest = pack(&lengths, max_length).len();
    let mut low = *lengths.iter().max().unwrap_or(&0);
    let mut high = max_length;
    while low < high {
        let middle = (low + high) / 2;
        if pack(&lengths, middle).len() <= fewest {
            high = middle;
        } else {
            low = middle + 1;
        }
    }
    pack(&lengths, low)
        .into_iter()
        .map(|(start, end)| list[start..end].join(" "))
        .collect()
}

/// Split phonemes into smaller pieces for streaming playback. Sentence
/// boundaries are always kept so the first audio chunk can start early.
pub fn split_stream_chunks(phonemes: &str, max_length: usize) -> Vec<String> {
    let mut chunks = Vec::new();
    for sentence in split_after_mark(phonemes.trim(), &SENTENCE_MARKS) {
        let sentence = sentence.trim();
        if sentence.is_empty() {
            continue;
        }
        chunks.extend(split_phonemes(sentence, max_length));
    }
    chunks
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_at_sentence_and_clause_boundaries() {
        let phonemes = "həlˈoʊ wˈɜːld! aɪ lˈaɪk ˈæpəlz. ənd mˈɔː.";
        let batches = split_phonemes(phonemes, 20);
        assert!(batches.len() > 1);
        assert!(batches.iter().all(|batch| batch.chars().count() <= 20));
        assert!(batches[0].ends_with('!') || batches[0].contains('!'));
        assert_eq!(
            split_phonemes("ˈæpəlz, ənd bˈanænəz", 510),
            vec!["ˈæpəlz, ənd bˈanænəz".to_string()]
        );
    }

    #[test]
    fn balanced_split_keeps_all_content_and_pause_detection() {
        let phonemes = "ˈwʌn ˈtuː ˈθriː ˈfɔːr ˈfaɪv";
        let batches = split_phonemes(phonemes, 10);
        assert_eq!(batches.len(), 4);
        assert_eq!(batches.join(" ").split_whitespace().count(), 5);
        assert_eq!(pause_after("ˈæpəlz.", 0.25, 0.1), 0.25);
        assert_eq!(pause_after("ˈæpəlz,", 0.25, 0.1), 0.1);
        assert_eq!(pause_after("ˈæpəlz", 0.25, 0.1), 0.0);
    }

    #[test]
    fn stream_chunks_split_sentence_boundaries() {
        let phonemes = "həlˈoʊ wˈɜːld! aɪ lˈaɪk ˈæpəlz. ənd bˈanænəz";
        let chunks = split_stream_chunks(phonemes, 64);
        assert_eq!(
            chunks,
            vec![
                "həlˈoʊ wˈɜːld!".to_string(),
                "aɪ lˈaɪk ˈæpəlz.".to_string(),
                "ənd bˈanænəz".to_string(),
            ]
        );
    }

    #[test]
    fn empty_phonemes_produce_no_batches() {
        assert!(split_phonemes("   ", 510).is_empty());
    }
}
