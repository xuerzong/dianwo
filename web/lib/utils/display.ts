import dayjs from '@/lib/dayjs'

export const CONTENT_KIND_LABELS = {
  word: '单词',
  phrase: '短语',
  sentence: '句子',
} as const

export const formatDisplayDate = (value: string | Date, fallback = ''): string => {
  const date = dayjs(value)
  if (!date.isValid()) {
    return fallback
  }
  return date.format('YYYY年M月D日')
}

export const formatDisplayDateTime = (value: string | Date | null, fallback = '-'): string => {
  if (!value) {
    return fallback
  }
  const date = dayjs(value)
  if (!date.isValid()) {
    return fallback
  }
  return date.format('YYYY年M月D日 HH:mm')
}

export const formatCount = (value: number): string => {
  if (value >= 10000) {
    return `${(value / 10000).toFixed(1)} 万`
  }
  return String(value)
}

export const formatDisplayUserName = (
  name: string | null | undefined,
  id: string,
  fallbackName?: string | null
): string => {
  return name || fallbackName || `用户${id.slice(-4)}`
}

export const displayEmail = (email: string | null | undefined): string | null => {
  if (!email || email.endsWith('@phone.local')) {
    return null
  }
  return email
}
