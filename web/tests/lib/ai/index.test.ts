import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_AI_BASE_URL,
  DEFAULT_AI_MODEL_ID,
  getAiApiKey,
  getAiBaseUrl,
  getAiModelId,
} from '@/lib/ai'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('ai config', () => {
  it('falls back to the DeepSeek defaults', () => {
    vi.stubEnv('AI_BASE_URL', '')
    vi.stubEnv('AI_MODEL_ID', '')
    vi.stubEnv('AI_API_KEY', '')
    expect(getAiBaseUrl()).toBe(DEFAULT_AI_BASE_URL)
    expect(getAiModelId()).toBe(DEFAULT_AI_MODEL_ID)
    expect(getAiApiKey()).toBe('')
  })

  it('reads the configured OpenAI-compatible provider', () => {
    vi.stubEnv('AI_BASE_URL', ' https://api.example.com/v1 ')
    vi.stubEnv('AI_MODEL_ID', ' custom-model ')
    vi.stubEnv('AI_API_KEY', ' secret ')
    expect(getAiBaseUrl()).toBe('https://api.example.com/v1')
    expect(getAiModelId()).toBe('custom-model')
    expect(getAiApiKey()).toBe('secret')
  })
})
