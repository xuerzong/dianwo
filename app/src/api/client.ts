import { invoke } from '@tauri-apps/api/core'
import { translate } from '@/services/i18n'
import type { MessageKey } from '@/services/i18n'
import type {
  ActivityDay,
  BackendInfo,
  ChunkResponse,
  Collection,
  Content,
  ContentKind,
  ContentPayload,
  ContentStats,
  CreateContentPayload,
  DashboardStats,
  DownloadStatus,
  HealthResponse,
  ModelStatus,
  PracticePayload,
  VoicesResponse,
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

interface CommandErrorPayload {
  status?: number
  detail?: string
  code?: string
}

const isCommandError = (error: unknown): error is CommandErrorPayload => {
  return typeof error === 'object' && error !== null && 'detail' in error
}

const mapInvokeError = (error: unknown, networkKey: MessageKey = 'error.network'): ApiError => {
  if (isCommandError(error)) {
    const status = typeof error.status === 'number' ? error.status : 0
    const detail = error.detail || translate('error.http', { status })
    return new ApiError(detail, status, error.code)
  }
  backendUnreachableHandler?.()
  return new ApiError(translate(networkKey), 0, 'network_error')
}

const call = async <T>(name: string, args?: Record<string, unknown>): Promise<T> => {
  try {
    return await invoke<T>(name, args)
  } catch (error) {
    throw mapInvokeError(error)
  }
}

let backendInfoPromise: Promise<BackendInfo | null> | null = null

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

export const api = {
  health: () => call<HealthResponse>('health'),

  modelsStatus: () => call<ModelStatus>('models_status'),

  downloadStatus: () => call<DownloadStatus>('download_status'),

  startDownload: (payload: {
    kind: 'kokoro' | 'spacy' | 'all'
    precision?: 'int8' | 'full' | 'fp16'
  }) =>
    call<DownloadStatus>('start_download', {
      kind: payload.kind,
      precision: payload.precision ?? null,
    }),

  voices: () => call<VoicesResponse>('voices'),

  statsOverview: () => call<DashboardStats>('dashboard_stats'),

  activity: (year?: number) => call<ActivityDay[]>('activity_for_year', { year: year ?? null }),

  previewChunks: (text: string, chunks?: string[] | null) =>
    call<ChunkResponse>('preview_chunks', { text, chunks: chunks ?? null }),

  listCollections: () => call<Collection[]>('list_collections'),

  getCollection: (id: number) => call<Collection>('get_collection', { collectionId: id }),

  createCollection: (name: string, color?: string) =>
    call<Collection>('create_collection', { payload: { name, color } }),

  updateCollection: (id: number, payload: { name: string; color?: string }) =>
    call<Collection>('update_collection', { collectionId: id, payload }),

  deleteCollection: (id: number) => call<void>('delete_collection', { collectionId: id }),

  synthesize: async (payload: {
    text: string
    voice?: string | null
    speed?: number | null
  }): Promise<Blob> => {
    try {
      const bytes = await invoke<ArrayBuffer>('synthesize', { payload })
      return new Blob([bytes], { type: 'audio/wav' })
    } catch (error) {
      throw mapInvokeError(error, 'error.speechNetwork')
    }
  },
}

export const contentsApi = {
  list: (params?: { query?: string; collection_id?: number | null; kind?: ContentKind }) =>
    call<Content[]>('list_contents', {
      query: params?.query ?? null,
      collectionId: params?.collection_id ?? null,
      kind: params?.kind ?? null,
    }),

  stats: (kind?: ContentKind) =>
    call<ContentStats>('content_stats', {
      kind: kind ?? null,
    }),

  queue: (params?: { collection_id?: number | null; limit?: number }) =>
    call<Content[]>('review_queue', {
      collectionId: params?.collection_id ?? null,
      limit: params?.limit ?? 20,
    }),

  get: (id: number) => call<Content>('get_content', { contentId: id }),

  create: (payload: CreateContentPayload) => call<Content>('create_content', { payload }),

  update: (id: number, payload: Partial<ContentPayload>) =>
    call<Content>('update_content', { contentId: id, payload }),

  remove: (id: number) => call<void>('delete_content', { contentId: id }),

  putCard: (id: number) => call<Content>('put_content_card', { contentId: id }),

  deleteCard: (id: number) => call<void>('delete_content_card', { contentId: id }),

  createReview: (id: number, rating: 1 | 2 | 3 | 4) =>
    call<Content>('create_content_review', { contentId: id, rating }),

  recordPractice: (id: number, payload: PracticePayload) =>
    call<Content>('record_content_practice', { contentId: id, payload }),
}
