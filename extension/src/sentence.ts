import { MAX_SENTENCE_LENGTH } from './shared'

const CJK_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/
const WORD_PATTERN = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g

export const normalizeSentence = (value: string): string => {
  return value.replace(/\s+/g, ' ').trim()
}

export const isValidEnglishSentence = (value: string): boolean => {
  const text = normalizeSentence(value)
  if (text.length < 2 || text.length > MAX_SENTENCE_LENGTH) {
    return false
  }
  if (CJK_PATTERN.test(text)) {
    return false
  }
  const words = text.match(WORD_PATTERN) ?? []
  if (words.length === 0) {
    return false
  }
  if (words.length === 1 && !/[.!?。！？]$/.test(text)) {
    return false
  }
  return true
}
