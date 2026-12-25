const EDGE_PUNCTUATION: &str = " \t\r\n.,!?;:\"'“”‘’()[]{}…—–-";

pub fn normalise_text(text: &str) -> String {
    let collapsed = text
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    collapsed
        .trim_matches(|character| EDGE_PUNCTUATION.contains(character))
        .to_string()
}

pub fn text_hash(text: &str) -> String {
    let mut value: u64 = 0xCBF29CE484222325;
    for byte in normalise_text(text).as_bytes() {
        value ^= u64::from(*byte);
        value = value.wrapping_mul(0x100000001B3);
    }
    format!("{value:016x}")
}

pub(super) fn raw_hash(value: &str) -> String {
    let mut hash: u64 = 0xCBF29CE484222325;
    for byte in value.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001B3);
    }
    format!("{hash:016x}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalise_and_hash_match_python_implementation() {
        assert_eq!(normalise_text("  Look   forward to! "), "look forward to");
        assert_eq!(text_hash("Hello, World!"), "17a1a4f267be633d");
        assert_eq!(text_hash("  Look   forward to! "), "d62aa120ea4e015c");
        assert_eq!(text_hash("I like apples."), "ecbf53ea7b0a647c");
    }
}
