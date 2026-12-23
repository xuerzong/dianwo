import { createOpenAICompatible } from '@ai-sdk/openai-compatible'

export const DEFAULT_AI_BASE_URL = 'https://api.deepseek.com'
export const DEFAULT_AI_MODEL_ID = 'deepseek-flash'

export const getAiBaseUrl = (): string => {
  return process.env.AI_BASE_URL?.trim() || DEFAULT_AI_BASE_URL
}

export const getAiModelId = (): string => {
  return process.env.AI_MODEL_ID?.trim() || DEFAULT_AI_MODEL_ID
}

export const getAiApiKey = (): string => {
  return (process.env.AI_API_KEY || '').trim()
}

export const getAiModel = () => {
  const apiKey = getAiApiKey()
  const provider = createOpenAICompatible({
    name: 'ai',
    baseURL: getAiBaseUrl(),
    ...(apiKey ? { apiKey } : {}),
  })
  return provider(getAiModelId())
}
