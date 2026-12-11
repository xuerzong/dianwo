import { useCallback } from 'react'
import zh from '@/i18n/zh'

export type MessageKey = keyof typeof zh

export type MessageParams = Record<string, string | number>

export const translate = (key: MessageKey, params?: MessageParams): string => {
  let value: string = zh[key] ?? key
  if (!params) return value
  for (const [name, replacement] of Object.entries(params)) {
    value = value.split(`{${name}}`).join(String(replacement))
  }
  return value
}

export const hasMessage = (key: string): key is MessageKey => key in zh

export const useTranslate = () => useCallback(translate, [])

export const voiceLabel = (name: string): string => {
  const key = `models.voice.${name}`
  if (hasMessage(key)) return translate(key)
  return translate('models.voiceOther', { name })
}
