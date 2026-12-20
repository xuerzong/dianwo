import { ResponseError } from '@/lib/error/response'
import type {
  AppChunk,
  AppContentMeta,
  AppUnit,
  AppWordCollocation,
  AppWordExample,
  AppWordInflection,
  AppWordPhrase,
  AppWordSense,
} from '@/lib/server/schema/app'

export const appBadRequest = (message: string) => new ResponseError(message)

export const appNotFound = (message: string) => new ResponseError(message, 404)

export const appConflict = (message: string) => new ResponseError(message, 409)

export const appDuplicateInCollection = (kind: string, text: string) => {
  const label = kind === 'sentence' ? '句子' : kind === 'phrase' ? '短语' : '单词'
  return new ResponseError(`当前集合中已存在相同的${label}：「${text}」。`, 409)
}

const EDGE_PUNCTUATION = new Set(Array.from(' \t\r\n.,!?;:"\'“”‘’()[]{}…—–-'))

const isEdgePunctuation = (character: string) => EDGE_PUNCTUATION.has(character)

export const normaliseAppText = (text: string) => {
  const collapsed = text.trim().split(/\s+/).join(' ').toLowerCase()
  const characters = Array.from(collapsed)
  let start = 0
  let end = characters.length
  while (start < end && isEdgePunctuation(characters[start])) {
    start += 1
  }
  while (end > start && isEdgePunctuation(characters[end - 1])) {
    end -= 1
  }
  return characters.slice(start, end).join('')
}

const FNV_OFFSET_BASIS = BigInt('0xcbf29ce484222325')
const FNV_PRIME = BigInt('0x100000001b3')
const UINT64_MASK = BigInt('0xffffffffffffffff')

export const appTextHash = (text: string) => {
  let value = FNV_OFFSET_BASIS
  const bytes = new TextEncoder().encode(normaliseAppText(text))
  for (const byte of bytes) {
    value ^= BigInt(byte)
    value = (value * FNV_PRIME) & UINT64_MASK
  }
  return value.toString(16).padStart(16, '0')
}

export const normalizeOptionalText = (value: string | null | undefined): string | null => {
  if (value === null || value === undefined) {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export const toIso = (value: Date | null | undefined): string | null => {
  return value ? value.toISOString() : null
}

export const normalizeAppWhitespace = (text: string) => {
  return text.trim().split(/\s+/).join(' ')
}

const normalizeMetaText = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

const normalizeMetaArray = <T>(value: unknown): T[] => {
  return Array.isArray(value) ? (value as T[]) : []
}

export const normalizeUpos = (value: unknown): string[] | null => {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  const result: string[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (typeof item !== 'string') {
      continue
    }
    const trimmed = item.trim()
    if (!trimmed || seen.has(trimmed)) {
      continue
    }
    seen.add(trimmed)
    result.push(trimmed)
    if (result.length >= 8) {
      break
    }
  }
  return result.length > 0 ? result : null
}

const normalizeWordExamples = (value: unknown): AppWordExample[] => {
  if (!Array.isArray(value)) {
    return []
  }
  const examples: AppWordExample[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }
    const record = item as Record<string, unknown>
    const sentence = normalizeMetaText(record.sentence) ?? normalizeMetaText(record.text)
    if (!sentence) {
      continue
    }
    examples.push({
      sentence,
      translation: normalizeMetaText(record.translation),
    })
    if (examples.length >= 20) {
      break
    }
  }
  return examples
}

const normalizeWordPhrases = (value: unknown): AppWordPhrase[] => {
  if (!Array.isArray(value)) {
    return []
  }
  const phrases: AppWordPhrase[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }
    const record = item as Record<string, unknown>
    const phrase = normalizeMetaText(record.phrase) ?? normalizeMetaText(record.text)
    if (!phrase) {
      continue
    }
    const translation =
      normalizeMetaText(record.translation) ?? normalizeMetaText(record.meaning) ?? ''
    phrases.push({
      phrase,
      translation,
      examples: normalizeWordExamples(record.examples),
    })
    if (phrases.length >= 50) {
      break
    }
  }
  return phrases
}

export const normalizeWordSenses = (value: unknown): AppWordSense[] => {
  if (!Array.isArray(value)) {
    return []
  }
  const senses: AppWordSense[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue
    }
    const record = item as Record<string, unknown>
    const upos = normalizeMetaText(record.upos) ?? normalizeMetaText(record.type)
    const translation = normalizeMetaText(record.translation)
    if (!upos || !translation) {
      continue
    }
    senses.push({
      upos,
      translation,
      phrases: normalizeWordPhrases(record.phrases),
    })
    if (senses.length >= 20) {
      break
    }
  }
  return senses
}

export const normalizeAppMeta = (value: unknown): AppContentMeta => {
  const meta = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  return {
    language: normalizeMetaText(meta.language),
    phonetic: normalizeMetaText(meta.phonetic),
    upos: normalizeUpos(meta.upos),
    senses: normalizeWordSenses(meta.senses),
    generated_at: normalizeMetaText(meta.generated_at),
    inflections: normalizeMetaArray<AppWordInflection>(meta.inflections),
    collocations: normalizeMetaArray<AppWordCollocation>(meta.collocations),
    examples: normalizeMetaArray<AppWordExample>(meta.examples),
    chunks: normalizeMetaArray<AppChunk>(meta.chunks),
    units: normalizeMetaArray<AppUnit>(meta.units),
  }
}

export const emptyAppMeta = (): AppContentMeta => {
  return {
    language: null,
    phonetic: null,
    upos: null,
    senses: [],
    generated_at: null,
    inflections: [],
    collocations: [],
    examples: [],
    chunks: [],
    units: [],
  }
}
