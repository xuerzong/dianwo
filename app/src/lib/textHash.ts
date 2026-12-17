const EDGE_PUNCTUATION = new Set(
  Array.from(' \t\r\n.,!?;:"\'“”‘’()[]{}…—–-')
)
const FNV_OFFSET = 0xcbf29ce484222325n
const FNV_PRIME = 0x100000001b3n
const FNV_MASK = 0xffffffffffffffffn

/**
 * Lowercase, collapse whitespace and trim edge punctuation.
 * Mirrors `normalise_text` in `desktop/src/storage/mod.rs`.
 */
export const normaliseText = (text: string): string => {
  const collapsed = text.trim().replace(/\s+/g, ' ').toLowerCase()
  let start = 0
  let end = collapsed.length
  while (start < end && EDGE_PUNCTUATION.has(collapsed[start])) {
    start += 1
  }
  while (end > start && EDGE_PUNCTUATION.has(collapsed[end - 1])) {
    end -= 1
  }
  return collapsed.slice(start, end)
}

/**
 * 64-bit FNV-1a hash of the normalised text, mirroring `text_hash` in
 * `desktop/src/storage/` so words/sentences can be matched consistently.
 */
export const textHash = (text: string): string => {
  const bytes = new TextEncoder().encode(normaliseText(text))
  let value = FNV_OFFSET
  for (const byte of bytes) {
    value = ((value ^ BigInt(byte)) * FNV_PRIME) & FNV_MASK
  }
  return value.toString(16).padStart(16, '0')
}
