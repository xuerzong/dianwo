import { invoke } from '@tauri-apps/api/core'
import { translate } from '@/services/i18n'
import type {
  ActivityDay,
  BackendInfo,
  ChunkResponse,
  Collection,
  CreateSentencePayload,
  DashboardStats,
  DownloadStatus,
  HealthResponse,
  ModelStatus,
  PracticePayload,
  ReviewItem,
  Sentence,
  SentenceLLMConfig,
  SentenceTranslation,
  VoicesResponse,
  Word,
  WordDetail,
  WordDetails,
  WordGenerateOptions,
  WordKind,
  WordReviewQueueItem,
  WordStats,
} from '@/types'

type BackendUnreachableHandler = () => void

let backendUnreachableHandler: BackendUnreachableHandler | null = null

export const setBackendUnreachableHandler = (handler: BackendUnreachableHandler | null): void => {
  backendUnreachableHandler = handler
}

export class ApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status = 0, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const DEFAULT_BACKEND_URL = 'http://127.0.0.1:43123'

let backendInfoPromise: Promise<BackendInfo | null> | null = null
let resolvedUrl: string | null = null

export const resetBackendResolution = (): void => {
  backendInfoPromise = null
  resolvedUrl = null
}

export const getBackendInfo = async (): Promise<BackendInfo | null> => {
  if (!backendInfoPromise) {
    backendInfoPromise = (async () => {
      try {
        return await invoke<BackendInfo>('backend_info')
      } catch {
        // Running in a plain browser (`npm run dev`), not inside Tauri.
        return null
      }
    })()
  }
  return backendInfoPromise
}

export const resolveBackendUrl = async (): Promise<string> => {
  if (resolvedUrl) return resolvedUrl

  const envUrl = import.meta.env.VITE_BACKEND_URL as string | undefined
  if (envUrl) {
    resolvedUrl = envUrl.replace(/\/+$/, '')
    return resolvedUrl
  }

  const info = await getBackendInfo()
  if (info?.error) {
    throw new ApiError(info.error, 0, 'backend_spawn_failed')
  }
  resolvedUrl = (info?.url || DEFAULT_BACKEND_URL).replace(/\/+$/, '')
  return resolvedUrl
}

const errorFrom = async (response: Response): Promise<ApiError> => {
  let detail = translate('error.http', { status: response.status })
  let code: string | undefined
  try {
    const body = (await response.json()) as { detail?: unknown; code?: unknown }
    if (typeof body.detail === 'string') detail = body.detail
    if (typeof body.code === 'string') code = body.code
  } catch {
    // Keep the generic message.
  }
  return new ApiError(detail, response.status, code)
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const base = await resolveBackendUrl()
  let response: Response
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } catch {
    backendUnreachableHandler?.()
    throw new ApiError(translate('error.network', { base }), 0, 'network_error')
  }
  if (!response.ok) throw await errorFrom(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  health: () => request<HealthResponse>('/health'),

  modelsStatus: () => request<ModelStatus>('/models/status'),

  downloadStatus: () => request<DownloadStatus>('/models/download/status'),

  startDownload: (payload: {
    kind: 'kokoro' | 'spacy' | 'all'
    precision?: 'int8' | 'full' | 'fp16'
  }) =>
    request<DownloadStatus>('/models/download', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  voices: () => request<VoicesResponse>('/voices'),

  statsOverview: () => request<DashboardStats>('/stats/overview'),

  activity: (year?: number) => request<ActivityDay[]>(`/stats/activity${query({ year })}`),

  previewChunks: (text: string, chunks?: string[] | null) =>
    request<ChunkResponse>('/chunk', {
      method: 'POST',
      body: JSON.stringify({ text, chunks: chunks ?? null }),
    }),

  translateSentence: (payload: {
    text: string
    chunks?: string[] | null
    llm: SentenceLLMConfig
  }) =>
    request<SentenceTranslation>('/sentences/translate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listSentences: () => request<Sentence[]>('/sentences'),

  listCollections: () => request<Collection[]>('/collections'),

  getCollection: (id: number) => request<Collection>(`/collections/${id}`),

  createCollection: (name: string, color?: string) =>
    request<Collection>('/collections', {
      method: 'POST',
      body: JSON.stringify({ name, color }),
    }),

  updateCollection: (id: number, payload: { name: string; color?: string }) =>
    request<Collection>(`/collections/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteCollection: (id: number) => request<void>(`/collections/${id}`, { method: 'DELETE' }),

  getSentence: (id: number) => request<Sentence>(`/sentences/${id}`),

  createSentence: (payload: CreateSentencePayload) =>
    request<Sentence>('/sentences', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSentence: (id: number, payload: Partial<CreateSentencePayload>) =>
    request<Sentence>(`/sentences/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteSentence: (id: number) => request<void>(`/sentences/${id}`, { method: 'DELETE' }),

  addSentenceCard: (id: number) => request<Sentence>(`/sentences/${id}/card`, { method: 'POST' }),

  removeSentenceCard: (id: number) => request<void>(`/sentences/${id}/card`, { method: 'DELETE' }),

  recordPractice: (id: number, payload: PracticePayload) =>
    request<Sentence>(`/sentences/${id}/practice`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  synthesize: async (payload: {
    text: string
    voice?: string | null
    speed?: number | null
  }): Promise<Blob> => {
    const base = await resolveBackendUrl()
    let response: Response
    try {
      response = await fetch(`${base}/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    } catch {
      backendUnreachableHandler?.()
      throw new ApiError(translate('error.speechNetwork'), 0, 'network_error')
    }
    if (!response.ok) throw await errorFrom(response)
    return response.blob()
  },
}

const query = (params: Record<string, string | number | undefined | null>): string => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const value = search.toString()
  return value ? `?${value}` : ''
}

export const wordsApi = {
  list: (params?: { query?: string; collection_id?: number | null; kind?: WordKind }) =>
    request<Word[]>(
      `/words${query({
        query: params?.query,
        collection_id: params?.collection_id,
        kind: params?.kind,
      })}`
    ),

  stats: () => request<WordStats>('/words/stats'),

  queue: (limit = 20) => request<WordReviewQueueItem[]>(`/words/review/queue?limit=${limit}`),

  get: (id: number) => request<WordDetail>(`/words/${id}`),

  preview: (payload: {
    word: string
    llm: SentenceLLMConfig
    kind?: WordKind
    options?: WordGenerateOptions
  }) =>
    request<WordDetails>('/words/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  create: (payload: {
    word: string
    llm?: SentenceLLMConfig | null
    phonetic?: string | null
    meaning?: string | null
    inflections?: WordDetails['inflections']
    collocations?: WordDetails['collocations']
    examples?: WordDetails['examples']
    kind?: WordKind
    collection_id?: number | null
  }) =>
    request<WordDetail>('/words', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generate: (id: number, llm: SentenceLLMConfig) =>
    request<WordDetail>(`/words/${id}/generate`, {
      method: 'POST',
      body: JSON.stringify({ llm }),
    }),

  update: (
    id: number,
    payload: {
      meaning?: string | null
      phonetic?: string | null
      inflections?: WordDetails['inflections']
      collocations?: WordDetails['collocations']
      examples?: WordDetails['examples']
      collection_id?: number | null
    }
  ) =>
    request<WordDetail>(`/words/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  remove: (id: number) => request<void>(`/words/${id}`, { method: 'DELETE' }),

  addCard: (id: number) => request<Word>(`/words/${id}/card`, { method: 'POST' }),

  removeCard: (id: number) => request<void>(`/words/${id}/card`, { method: 'DELETE' }),

  review: (id: number, rating: 1 | 2 | 3 | 4) =>
    request<Word>(`/words/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating }),
    }),
}

export const reviewApi = {
  queue: (params?: { collection_id?: number | null; limit?: number }) =>
    request<ReviewItem[]>(
      `/review/queue${query({
        collection_id: params?.collection_id,
        limit: params?.limit,
      })}`
    ),

  rateWord: (id: number, rating: 1 | 2 | 3 | 4) => wordsApi.review(id, rating),

  rateSentence: (id: number, rating: 1 | 2 | 3 | 4) =>
    request<Sentence>(`/sentences/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating }),
    }),
}
