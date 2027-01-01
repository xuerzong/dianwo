export const DEFAULT_BASE_URL = __DIANWO_DEFAULT_BASE_URL__.replace(/\/+$/, '')
export const MAX_SENTENCE_LENGTH = 500

export interface ExtensionConfig {
  baseUrl: string
  userId: string
  accessToken: string
  defaultCollectionId: string
  enabled: boolean
}

export interface Collection {
  id: string
  name: string
  color: string
  role: string
  sentence_count: number
  word_count: number
}

export interface CollectionsPayload {
  collections: Collection[]
  defaultCollectionId: string
}

export interface RectSnapshot {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface CreateSentencePayload {
  text: string
  translation?: string
  collectionId?: string
}

export interface ApiErrorPayload {
  code: string
  message: string
}

export type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: ApiErrorPayload }

export type BackgroundRequest =
  | { type: 'get-config' }
  | { type: 'save-config'; config: Partial<ExtensionConfig> }
  | { type: 'list-collections' }
  | { type: 'create-sentence'; payload: CreateSentencePayload }
  | { type: 'open-options' }
  | { type: 'show-panel'; text: string }
