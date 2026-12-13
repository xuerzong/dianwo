import { invoke } from '@tauri-apps/api/core'
import { translate } from '@/services/i18n'
import type {
  BackendInfo,
  ChunkResponse,
  Collection,
  CreateSentencePayload,
  DownloadStatus,
  HealthResponse,
  ModelStatus,
  PracticePayload,
  Sentence,
  VoicesResponse,
} from '@/types'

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
    throw new ApiError(translate('error.network', { base }), 0, 'network_error')
  }
  if (!response.ok) throw await errorFrom(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  health: () => request<HealthResponse>('/health'),

  modelsStatus: () => request<ModelStatus>('/models/status'),

  deleteModel: (kind: 'stanza' | 'kokoro') =>
    request<void>(`/models/${kind}`, { method: 'DELETE' }),

  voices: () => request<VoicesResponse>('/voices'),

  downloadStatus: () => request<DownloadStatus>('/models/download/status'),

  startDownload: (payload: {
    kind: 'kokoro' | 'stanza'
    precision?: 'int8' | 'full' | 'fp16'
    mirror?: boolean
  }) =>
    request<DownloadStatus>('/models/download', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  previewChunks: (text: string, chunks?: string[] | null) =>
    request<ChunkResponse>('/chunk', {
      method: 'POST',
      body: JSON.stringify({ text, chunks: chunks ?? null }),
    }),

  listSentences: () => request<Sentence[]>('/sentences'),

  listCollections: () => request<Collection[]>('/collections'),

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
      throw new ApiError(translate('error.speechNetwork'), 0, 'network_error')
    }
    if (!response.ok) throw await errorFrom(response)
    return response.blob()
  },
}
