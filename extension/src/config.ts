import { DEFAULT_BASE_URL, type ExtensionConfig } from './shared'

export const CONFIG_STORAGE_KEY = 'dianwo.extension.config.v1'

export const normalizeBaseUrl = (value: string): string => {
  let base = value.trim().replace(/\/+$/, '')
  if (!base) {
    return DEFAULT_BASE_URL
  }
  base = base.replace(/\/(?:v1\/)?mcp$/i, '')
  base = base.replace(/\/v1$/i, '')
  return base.replace(/\/+$/, '') || DEFAULT_BASE_URL
}

export const isValidBaseUrl = (value: string): boolean => {
  try {
    const url = new URL(normalizeBaseUrl(value))
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname)
  } catch {
    return false
  }
}

const createDefaultConfig = (): ExtensionConfig => ({
  baseUrl: DEFAULT_BASE_URL,
  userId: '',
  accessToken: '',
  defaultCollectionId: '',
  enabled: true,
})

const readString = (value: unknown): string => {
  return typeof value === 'string' ? value.trim() : ''
}

const readBoolean = (value: unknown, fallback: boolean): boolean => {
  return typeof value === 'boolean' ? value : fallback
}

export const getConfig = async (): Promise<ExtensionConfig> => {
  const stored = await chrome.storage.local.get(CONFIG_STORAGE_KEY)
  const raw = stored[CONFIG_STORAGE_KEY]
  const data =
    raw && typeof raw === 'object' ? (raw as Partial<Record<keyof ExtensionConfig, unknown>>) : {}
  const defaults = createDefaultConfig()
  return {
    baseUrl: normalizeBaseUrl(readString(data.baseUrl) || defaults.baseUrl),
    userId: readString(data.userId),
    accessToken: readString(data.accessToken),
    defaultCollectionId: readString(data.defaultCollectionId),
    enabled: readBoolean(data.enabled, defaults.enabled),
  }
}

export const saveConfig = async (patch: Partial<ExtensionConfig>): Promise<ExtensionConfig> => {
  const current = await getConfig()
  const next: ExtensionConfig = {
    baseUrl: patch.baseUrl === undefined ? current.baseUrl : normalizeBaseUrl(patch.baseUrl),
    userId: patch.userId === undefined ? current.userId : patch.userId.trim(),
    accessToken: patch.accessToken === undefined ? current.accessToken : patch.accessToken.trim(),
    defaultCollectionId:
      patch.defaultCollectionId === undefined
        ? current.defaultCollectionId
        : patch.defaultCollectionId.trim(),
    enabled: patch.enabled === undefined ? current.enabled : patch.enabled,
  }
  await chrome.storage.local.set({ [CONFIG_STORAGE_KEY]: next })
  return next
}
