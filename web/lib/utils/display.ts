export const CONTENT_KIND_LABELS = {
  word: '单词',
  phrase: '短语',
  sentence: '句子',
} as const

export const formatDisplayDate = (value: string, fallback = ''): string => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return fallback
  }
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export const formatDisplayDateTime = (value: string | null, fallback = '-'): string => {
  if (!value) {
    return fallback
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return fallback
  }
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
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
