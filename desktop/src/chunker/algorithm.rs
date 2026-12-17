//! Pure chunking logic ported from the former Python spaCy sidecar.
//!
//! The parser only provides tokens, POS tags and dependency labels. Everything
//! that turns those annotations into practice chunks lives here so it can be
//! tested deterministically without loading a model.

use std::collections::{BTreeMap, HashMap, HashSet};

use crate::config::normalise_whitespace;
use crate::storage::types::{Chunk, Unit};

use super::ChunkerError;

/// ClearNLP dependency labels produced by `en_core_web_sm` mapped onto the
/// Universal Dependencies labels the chunker's relation sets use.
pub(super) const CLEARNLP_TO_UD: [(&str, &str); 8] = [
    ("relcl", "acl:relcl"),
    ("dobj", "obj"),
    ("pobj", "obj"),
    ("nsubjpass", "nsubj:pass"),
    ("auxpass", "aux:pass"),
    ("poss", "nmod:poss"),
    ("prt", "compound:prt"),
    ("agent", "obl:agent"),
];

/// Relations that are lifted out of their parent clause and practised alone.
pub(super) const SEPARATE_RELATIONS: [&str; 11] = [
    "xcomp",
    "ccomp",
    "advcl",
    "obl",
    "npadvmod",
    "acl",
    "acl:relcl",
    "parataxis",
    "appos",
    "csubj",
    "csubj:pass",
];

pub(super) const EDGE_CHARS: &str = " \t\r\n.,;:!?。，；：！？\"'“”‘’()[]{}<>/\\…-—";

/// A token in the shape the sentence chunker expects.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Word {
    pub(super) id: i64,
    pub(super) text: String,
    pub(super) upos: String,
    pub(super) head: i64,
    pub(super) deprel: String,
    pub(super) start_char: i64,
    pub(super) end_char: i64,
}

#[derive(Debug, Clone)]
struct Draft {
    token_ids: HashSet<i64>,
    role: String,
    mergeable: bool,
}

pub(super) fn base_relation(relation: &str) -> &str {
    relation.split(':').next().unwrap_or("")
}

fn is_edge_char(character: char) -> bool {
    EDGE_CHARS.contains(character)
}

pub(super) fn clean_text(text: &str) -> String {
    text.trim_matches(is_edge_char).to_string()
}

fn char_to_byte(text: &str, char_index: usize) -> Option<usize> {
    if char_index == 0 {
        return Some(0);
    }
    let mut count = 0usize;
    for (byte_index, _) in text.char_indices() {
        if count == char_index {
            return Some(byte_index);
        }
        count += 1;
    }
    if count == char_index {
        Some(text.len())
    } else {
        None
    }
}

pub(super) fn slice_chars(text: &str, start: usize, end: usize) -> &str {
    let start_byte = char_to_byte(text, start).unwrap_or(text.len());
    let end_byte = char_to_byte(text, end).unwrap_or(text.len());
    if start_byte <= end_byte {
        &text[start_byte..end_byte]
    } else {
        ""
    }
}

/// Rewrite ClearNLP `prep`/`pobj` chains as UD `case`/`obl`.
pub(super) fn flip_prepositional_phrases(words: &mut [Word]) {
    for index in 0..words.len() {
        if words[index].deprel != "prep" {
            continue;
        }
        let word_id = words[index].id;
        let word_head = words[index].head;

        // "before going to bed": the preposition introduces a clause, which UD
        // treats as an `advcl` marked by `before` rather than a `prep` head.
        let clauses: Vec<usize> = words
            .iter()
            .enumerate()
            .filter(|(_, item)| item.head == word_id && item.deprel == "pcomp")
            .map(|(position, _)| position)
            .collect();
        if clauses.len() == 1 {
            let clause_index = clauses[0];
            let clause_id = words[clause_index].id;
            words[clause_index].head = word_head;
            words[clause_index].deprel = "advcl".to_string();
            words[index].head = clause_id;
            words[index].deprel = "mark".to_string();
            continue;
        }

        let nouns: Vec<usize> = words
            .iter()
            .enumerate()
            .filter(|(_, item)| item.head == word_id && item.deprel == "pobj")
            .map(|(position, _)| position)
            .collect();
        if nouns.len() != 1 {
            continue;
        }
        let noun_index = nouns[0];
        let noun_id = words[noun_index].id;
        words[noun_index].head = word_head;
        words[noun_index].deprel = "obl".to_string();
        words[index].head = noun_id;
        words[index].deprel = "case".to_string();
    }
}

pub(super) fn map_clear_nlp_labels(words: &mut [Word]) {
    for word in words {
        if let Some((_, mapped)) = CLEARNLP_TO_UD
            .iter()
            .find(|(label, _)| *label == word.deprel.as_str())
        {
            word.deprel = (*mapped).to_string();
        }
    }
}

fn role_for_relation(relation: &str) -> &'static str {
    let base = base_relation(relation);
    match base {
        "xcomp" | "ccomp" => "complement",
        "advcl" | "obl" | "npadvmod" => "adverbial",
        "acl" | "amod" | "nmod" | "nummod" => "attributive",
        "parataxis" => "clause",
        "csubj" => "subject",
        "conj" => "coordinate",
        "appos" => "appositive",
        _ => "other",
    }
}

pub(super) fn role_label(role: &str) -> &'static str {
    match role {
        "main" => "主干",
        "complement" => "补语",
        "adverbial" => "状语",
        "attributive" => "定语",
        "clause" => "从句",
        "coordinate" => "并列",
        "subject" => "主语",
        "appositive" => "同位语",
        _ => "其他",
    }
}

fn subtree(node_id: i64, children: &HashMap<i64, Vec<i64>>) -> HashSet<i64> {
    let mut result = HashSet::new();
    let mut stack = vec![node_id];
    while let Some(current) = stack.pop() {
        if !result.insert(current) {
            continue;
        }
        if let Some(kids) = children.get(&current) {
            stack.extend(kids.iter().copied());
        }
    }
    result
}

fn runs(ids: &HashSet<i64>) -> Vec<HashSet<i64>> {
    if ids.is_empty() {
        return Vec::new();
    }
    let mut ordered: Vec<i64> = ids.iter().copied().collect();
    ordered.sort_unstable();
    let mut result = Vec::new();
    let mut current = HashSet::new();
    current.insert(ordered[0]);
    let mut previous = ordered[0];
    for token_id in ordered.into_iter().skip(1) {
        if token_id == previous + 1 {
            current.insert(token_id);
        } else {
            result.push(current);
            current = HashSet::new();
            current.insert(token_id);
        }
        previous = token_id;
    }
    result.push(current);
    result
}

fn span_for(
    token_ids: &HashSet<i64>,
    by_id: &BTreeMap<i64, &Word>,
    original: &str,
) -> (String, Option<i64>, Option<i64>) {
    let mut ids: Vec<i64> = token_ids
        .iter()
        .copied()
        .filter(|id| by_id.contains_key(id))
        .collect();
    ids.sort_unstable();
    let words: Vec<&Word> = ids.iter().filter_map(|id| by_id.get(id).copied()).collect();
    if words.is_empty() {
        let joined = ids
            .iter()
            .filter_map(|id| by_id.get(id))
            .map(|word| word.text.as_str())
            .collect::<Vec<_>>()
            .join(" ");
        return (joined, None, None);
    }

    let raw_start = words.iter().map(|word| word.start_char).min().unwrap_or(0);
    let raw_end = words.iter().map(|word| word.end_char).max().unwrap_or(0);
    let raw = slice_chars(original, raw_start.max(0) as usize, raw_end.max(0) as usize);
    let chars: Vec<char> = raw.chars().collect();
    if let Some(first) = chars.iter().position(|character| !is_edge_char(*character)) {
        let last = chars
            .iter()
            .rposition(|character| !is_edge_char(*character))
            .unwrap_or(first);
        let left = first as i64;
        let end_trimmed = (last + 1) as i64;
        let start = raw_start + left;
        let end = raw_start + end_trimmed;
        return (
            slice_chars(original, start.max(0) as usize, end.max(0) as usize).to_string(),
            Some(start),
            Some(end),
        );
    }
    (raw.to_string(), Some(raw_start), Some(raw_end))
}

fn dedup_preserving<T: Eq + std::hash::Hash + Clone>(items: &[T]) -> Vec<T> {
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for item in items {
        if seen.insert(item.clone()) {
            result.push(item.clone());
        }
    }
    result
}

/// Turn one sentence's dependency tree into contiguous practice chunks.
pub(super) fn sentence_chunks(words: &[Word], original: &str) -> Vec<Chunk> {
    let content: Vec<&Word> = words.iter().filter(|word| word.upos != "PUNCT").collect();
    if content.is_empty() {
        return Vec::new();
    }

    let by_id: BTreeMap<i64, &Word> = content.iter().map(|word| (word.id, *word)).collect();
    let mut children: HashMap<i64, Vec<i64>> = HashMap::new();
    for word in &content {
        if by_id.contains_key(&word.head) {
            children.entry(word.head).or_default().push(word.id);
        }
    }

    let mut main_roots: Vec<i64> = content
        .iter()
        .filter(|word| word.head == 0 || !by_id.contains_key(&word.head))
        .map(|word| word.id)
        .collect();
    if main_roots.is_empty() {
        main_roots = vec![content[0].id];
    }
    let main_root_set: HashSet<i64> = main_roots.iter().copied().collect();

    let mut separated: Vec<i64> = Vec::new();
    fn collect(
        node_id: i64,
        by_id: &BTreeMap<i64, &Word>,
        children: &HashMap<i64, Vec<i64>>,
        separated: &mut Vec<i64>,
    ) {
        let Some(child_ids) = children.get(&node_id) else {
            return;
        };
        let mut sorted = child_ids.clone();
        sorted.sort_unstable();
        for child_id in sorted {
            let relation = by_id
                .get(&child_id)
                .map(|word| word.deprel.as_str())
                .unwrap_or("");
            if SEPARATE_RELATIONS.contains(&relation)
                || SEPARATE_RELATIONS.contains(&base_relation(relation))
            {
                separated.push(child_id);
                collect(child_id, by_id, children, separated);
            }
        }
    }
    for root_id in &main_roots {
        collect(*root_id, &by_id, &children, &mut separated);
    }

    let separated = dedup_preserving(&separated);
    let mut all_roots = main_roots.clone();
    all_roots.extend(separated.iter().copied());
    let all_roots = dedup_preserving(&all_roots);
    let separated_set: HashSet<i64> = separated.into_iter().collect();

    let mut drafts: Vec<Draft> = Vec::new();
    for root_id in all_roots {
        let mut residual = subtree(root_id, &children);
        if let Some(child_ids) = children.get(&root_id) {
            for child_id in child_ids {
                if separated_set.contains(child_id) {
                    let removed = subtree(*child_id, &children);
                    residual = residual.difference(&removed).copied().collect();
                }
            }
        }
        residual.retain(|token_id| by_id.contains_key(token_id));
        let runs = runs(&residual);
        let role = if main_root_set.contains(&root_id) {
            "main"
        } else {
            by_id
                .get(&root_id)
                .map(|word| role_for_relation(&word.deprel))
                .unwrap_or("other")
        };
        let mergeable = runs.len() > 1;
        for run in runs {
            drafts.push(Draft {
                token_ids: run,
                role: role.to_string(),
                mergeable,
            });
        }
    }

    // Defensive: make sure no content token disappeared because of an odd
    // dependency tree. Missing tokens are appended as their own chunks.
    let covered: HashSet<i64> = drafts
        .iter()
        .flat_map(|draft| draft.token_ids.iter().copied())
        .collect();
    let missing: HashSet<i64> = by_id
        .keys()
        .copied()
        .filter(|token_id| !covered.contains(token_id))
        .collect();
    for run in runs(&missing) {
        drafts.push(Draft {
            token_ids: run,
            role: "main".to_string(),
            mergeable: true,
        });
    }

    let min_token =
        |draft: &Draft| -> i64 { draft.token_ids.iter().copied().min().unwrap_or(i64::MAX) };
    let max_token =
        |draft: &Draft| -> i64 { draft.token_ids.iter().copied().max().unwrap_or(i64::MIN) };

    drafts.sort_by_key(min_token);

    // A single stray token next to an extracted chunk (e.g. the "o'clock" in
    // "at seven | o'clock") reads better when merged into its neighbour.
    let mut index = 0usize;
    while index < drafts.len() {
        let mergeable = drafts[index].mergeable;
        let single = drafts[index].token_ids.len() == 1;
        if mergeable && single {
            let current_min = min_token(&drafts[index]);
            let current_max = max_token(&drafts[index]);
            if index > 0 && max_token(&drafts[index - 1]) + 1 == current_min {
                let moved = drafts[index].token_ids.clone();
                drafts[index - 1].token_ids.extend(moved);
                drafts[index - 1].mergeable = false;
                drafts.remove(index);
                continue;
            }
            if index + 1 < drafts.len() && current_max + 1 == min_token(&drafts[index + 1]) {
                let moved = drafts[index].token_ids.clone();
                drafts[index + 1].token_ids.extend(moved);
                drafts[index + 1].mergeable = false;
                drafts.remove(index);
                continue;
            }
        }
        index += 1;
    }

    drafts.sort_by_key(min_token);
    let mut chunks = Vec::new();
    for draft in drafts {
        let (text, start_char, end_char) = span_for(&draft.token_ids, &by_id, original);
        let cleaned = clean_text(&text);
        if cleaned.is_empty() {
            continue;
        }
        chunks.push(Chunk {
            index: 0,
            text: cleaned,
            translation: None,
            role_label: role_label(&draft.role).to_string(),
            role: draft.role,
            start_char,
            end_char,
        });
    }
    chunks
}

/// Sentence text and character offsets derived from the annotated words.
pub(super) fn sentence_bounds(
    words: &[Word],
    original: &str,
) -> (String, Option<i64>, Option<i64>) {
    if words.is_empty() {
        return (original.trim().to_string(), None, None);
    }
    let start = words.iter().map(|word| word.start_char).min().unwrap_or(0);
    let end = words.iter().map(|word| word.end_char).max().unwrap_or(0);
    let text = slice_chars(original, start.max(0) as usize, end.max(0) as usize)
        .trim()
        .to_string();
    (text, Some(start), Some(end))
}

/// Create the progressive practice sequence for one sentence.
///
/// For chunks `c1 c2 c3` the sequence is:
///
/// `c1 | c2 | c1 c2 | c3 | c1 c2 c3`
pub(super) fn build_units(
    sentence_text: &str,
    chunks: &[Chunk],
    sentence_index: i64,
    chunk_offset: i64,
) -> Vec<Unit> {
    if chunks.is_empty() {
        return Vec::new();
    }
    if chunks.len() == 1 {
        return vec![Unit {
            index: 0,
            text: sentence_text.to_string(),
            kind: "full".to_string(),
            sentence_index,
            chunk_indexes: vec![chunk_offset],
        }];
    }

    let mut units: Vec<Unit> = Vec::new();
    for (local_index, chunk) in chunks.iter().enumerate() {
        let global_index = chunk_offset + local_index as i64;
        units.push(Unit {
            index: units.len() as i64,
            text: chunk.text.clone(),
            kind: "chunk".to_string(),
            sentence_index,
            chunk_indexes: vec![global_index],
        });
        if local_index == 0 {
            continue;
        }
        let is_full = local_index == chunks.len() - 1;
        let text = if is_full {
            sentence_text.to_string()
        } else {
            chunks[..=local_index]
                .iter()
                .map(|item| item.text.as_str())
                .collect::<Vec<_>>()
                .join(" ")
        };
        units.push(Unit {
            index: units.len() as i64,
            text,
            kind: if is_full { "full" } else { "cumulative" }.to_string(),
            sentence_index,
            chunk_indexes: (chunk_offset..=global_index).collect(),
        });
    }

    // Collapse accidental duplicates while keeping the order.
    let mut seen: HashSet<(String, String)> = HashSet::new();
    let mut deduped: Vec<Unit> = Vec::new();
    for mut unit in units {
        let key = (unit.text.clone(), unit.kind.clone());
        if !seen.insert(key) {
            continue;
        }
        unit.index = deduped.len() as i64;
        deduped.push(unit);
    }
    deduped
}

/// Build chunks and practice units from user-defined segment boundaries.
pub(super) fn manual_chunk(
    text: &str,
    parts: &[String],
) -> Result<(Vec<Chunk>, Vec<Unit>), ChunkerError> {
    let mut cleaned: Vec<String> = Vec::new();
    for part in parts {
        let normalised = normalise_whitespace(part);
        if !normalised.is_empty() {
            cleaned.push(normalised);
        }
    }

    if cleaned.is_empty() {
        return Err(ChunkerError::Failed(
            "手动分词至少需要一个片段。".to_string(),
        ));
    }
    if cleaned.len() > 100 {
        return Err(ChunkerError::Failed(
            "手动分词的片段太多了（最多 100 个）。".to_string(),
        ));
    }

    let mut chunks: Vec<Chunk> = Vec::new();
    let mut cursor_byte = 0usize;
    for (index, part) in cleaned.iter().enumerate() {
        if cursor_byte > text.len() {
            return Err(ChunkerError::Failed(format!(
                "片段「{part}」不在原句中，或顺序不正确。"
            )));
        }
        let Some(relative) = text[cursor_byte..].find(part.as_str()) else {
            return Err(ChunkerError::Failed(format!(
                "片段「{part}」不在原句中，或顺序不正确。"
            )));
        };
        let start_byte = cursor_byte + relative;
        let start = text[..start_byte].chars().count();
        let end = start + part.chars().count();
        chunks.push(Chunk {
            index: index as i64,
            text: part.clone(),
            translation: None,
            role: "manual".to_string(),
            role_label: "手动".to_string(),
            start_char: Some(start as i64),
            end_char: Some(end as i64),
        });
        cursor_byte = start_byte + part.len();
    }

    let units = build_units(text, &chunks, 0, 0);
    Ok((chunks, units))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn word(
        id: i64,
        text: &str,
        upos: &str,
        head: i64,
        deprel: &str,
        start_char: i64,
        end_char: i64,
    ) -> Word {
        Word {
            id,
            text: text.to_string(),
            upos: upos.to_string(),
            head,
            deprel: deprel.to_string(),
            start_char,
            end_char,
        }
    }

    #[test]
    fn prepositional_phrase_is_flipped_to_oblique() {
        let mut words = vec![
            word(1, "We", "PRON", 2, "nsubj", 0, 2),
            word(2, "walked", "VERB", 0, "ROOT", 3, 9),
            word(3, "along", "ADP", 2, "prep", 10, 15),
            word(4, "river", "NOUN", 3, "pobj", 16, 21),
        ];

        flip_prepositional_phrases(&mut words);

        let result: Vec<(i64, &str)> = words
            .iter()
            .map(|item| (item.head, item.deprel.as_str()))
            .collect();
        assert_eq!(
            result,
            vec![(2, "nsubj"), (0, "ROOT"), (4, "case"), (2, "obl")]
        );
    }

    #[test]
    fn clausal_prepositional_phrase_becomes_advcl() {
        let mut words = vec![
            word(1, "Before", "ADP", 2, "prep", 0, 6),
            word(2, "reads", "VERB", 0, "ROOT", 7, 12),
            word(3, "going", "VERB", 1, "pcomp", 13, 18),
        ];

        flip_prepositional_phrases(&mut words);

        let result: Vec<(i64, &str)> = words
            .iter()
            .map(|item| (item.head, item.deprel.as_str()))
            .collect();
        assert_eq!(result, vec![(3, "mark"), (0, "ROOT"), (2, "advcl")]);
    }

    #[test]
    fn chunk_sentence_matches_progressive_example() {
        let text = "I like to eat apples every morning.";
        let words = vec![
            word(1, "I", "PRON", 2, "nsubj", 0, 1),
            word(2, "like", "VERB", 0, "root", 2, 6),
            word(3, "to", "PART", 4, "mark", 7, 9),
            word(4, "eat", "VERB", 2, "xcomp", 10, 13),
            word(5, "apples", "NOUN", 4, "obj", 14, 20),
            word(6, "every", "DET", 7, "det", 21, 26),
            word(7, "morning", "NOUN", 4, "obl:unmarked", 27, 34),
            word(8, ".", "PUNCT", 2, "punct", 34, 35),
        ];

        let chunks = sentence_chunks(&words, text);

        let texts: Vec<&str> = chunks.iter().map(|chunk| chunk.text.as_str()).collect();
        assert_eq!(texts, vec!["I like", "to eat apples", "every morning"]);
        let roles: Vec<&str> = chunks.iter().map(|chunk| chunk.role.as_str()).collect();
        assert_eq!(roles, vec!["main", "complement", "adverbial"]);
    }

    fn chunk(index: i64, text: &str, role: &str, label: &str, start: i64, end: i64) -> Chunk {
        Chunk {
            index,
            text: text.to_string(),
            translation: None,
            role: role.to_string(),
            role_label: label.to_string(),
            start_char: Some(start),
            end_char: Some(end),
        }
    }

    #[test]
    fn build_units_walks_chunks_then_cumulative_phrases() {
        let chunks = vec![
            chunk(0, "I like", "main", "主干", 0, 6),
            chunk(1, "to eat apples", "complement", "补语", 7, 20),
            chunk(2, "every morning", "adverbial", "状语", 21, 34),
        ];

        let units = build_units("I like to eat apples every morning.", &chunks, 0, 0);

        let texts: Vec<&str> = units.iter().map(|unit| unit.text.as_str()).collect();
        assert_eq!(
            texts,
            vec![
                "I like",
                "to eat apples",
                "I like to eat apples",
                "every morning",
                "I like to eat apples every morning.",
            ]
        );
        let kinds: Vec<&str> = units.iter().map(|unit| unit.kind.as_str()).collect();
        assert_eq!(kinds, vec!["chunk", "chunk", "cumulative", "chunk", "full"]);
    }

    #[test]
    fn single_chunk_is_practised_as_full_sentence() {
        let chunks = vec![chunk(0, "She is very happy", "main", "主干", 0, 17)];
        let units = build_units("She is very happy.", &chunks, 0, 0);
        assert_eq!(units.len(), 1);
        assert_eq!(units[0].kind, "full");
        assert_eq!(units[0].text, "She is very happy.");
    }

    #[test]
    fn manual_chunk_builds_progressive_units() {
        let text = "I like to eat apples every morning";
        let parts = vec![
            "I like".to_string(),
            "to eat apples".to_string(),
            "every morning".to_string(),
        ];
        let (chunks, units) = manual_chunk(text, &parts).expect("manual chunk");

        let texts: Vec<&str> = chunks.iter().map(|chunk| chunk.text.as_str()).collect();
        assert_eq!(texts, vec!["I like", "to eat apples", "every morning"]);
        assert!(chunks.iter().all(|chunk| chunk.role == "manual"));
        assert_eq!(
            chunks[1].start_char,
            Some(text.find("to eat apples").unwrap() as i64)
        );
        let kinds: Vec<&str> = units.iter().map(|unit| unit.kind.as_str()).collect();
        assert_eq!(kinds, vec!["chunk", "chunk", "cumulative", "chunk", "full"]);
        assert_eq!(units.last().unwrap().text, text);
    }

    #[test]
    fn manual_chunk_rejects_text_outside_sentence() {
        let result = manual_chunk(
            "I like apples",
            &["I like".to_string(), "bananas".to_string()],
        );
        assert!(result.is_err());
    }

    #[test]
    fn manual_chunk_uses_character_offsets_for_unicode() {
        let text = "前面 I like apples";
        let parts = vec!["I like".to_string(), "apples".to_string()];
        let (chunks, _) = manual_chunk(text, &parts).expect("manual chunk");
        let start = text.find("I like").unwrap();
        let start_char = text[..start].chars().count();
        assert_eq!(chunks[0].start_char, Some(start_char as i64));
        assert_eq!(
            chunks[0].end_char,
            Some((start_char + "I like".chars().count()) as i64)
        );
    }
}
