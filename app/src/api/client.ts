import { invoke } from '@tauri-apps/api/core'
import { translate } from '@/services/i18n'
import type { MessageKey } from '@/services/i18n'
import type {
  ActivityDay,
  BackendInfo,
  ChunkResponse,
  Collection,
  CreateSentencePayload,
  DashboardStats,
  DeepLinkPayload,
  DownloadStatus,
  HealthResponse,
  ModelStatus,
  PracticePayload,
  ReviewItem,
  Sentence,
  VoicesResponse,
  Word,
  WordDetail,
  WordDetails,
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

  listSentences: () => call<Sentence[]>('list_sentences'),

  listCollections: () => call<Collection[]>('list_collections'),

  getCollection: (id: number) => call<Collection>('get_collection', { collectionId: id }),

  createCollection: (name: string, color?: string) =>
    call<Collection>('create_collection', { payload: { name, color } }),

  updateCollection: (id: number, payload: { name: string; color?: string }) =>
    call<Collection>('update_collection', { collectionId: id, payload }),

  deleteCollection: (id: number) => call<void>('delete_collection', { collectionId: id }),

  getSentence: (id: number) => call<Sentence>('get_sentence', { sentenceId: id }),

  createSentence: (payload: CreateSentencePayload) =>
    call<Sentence>('create_sentence', { payload }),

  updateSentence: (id: number, payload: Partial<CreateSentencePayload>) =>
    call<Sentence>('update_sentence', { sentenceId: id, payload }),

  deleteSentence: (id: number) => call<void>('delete_sentence', { sentenceId: id }),

  addSentenceCard: (id: number) => call<Sentence>('add_sentence_card', { sentenceId: id }),

  removeSentenceCard: (id: number) => call<void>('remove_sentence_card', { sentenceId: id }),

  recordPractice: (id: number, payload: PracticePayload) =>
    call<Sentence>('record_practice', { sentenceId: id, payload }),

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

export const wordsApi = {
  list: (params?: { query?: string; collection_id?: number | null; kind?: WordKind }) =>
    call<Word[]>('list_words', {
      query: params?.query ?? null,
      collectionId: params?.collection_id ?? null,
      kind: params?.kind ?? null,
    }),

  stats: () => call<WordStats>('word_stats'),

  queue: (limit = 20) => call<WordReviewQueueItem[]>('word_review_queue', { limit }),

  get: (id: number) => call<WordDetail>('get_word', { wordId: id }),

  create: (payload: {
    word: string
    phonetic?: string | null
    meaning?: string | null
    inflections?: WordDetails['inflections']
    collocations?: WordDetails['collocations']
    examples?: WordDetails['examples']
    kind?: WordKind
    collection_id?: number | null
  }) => call<WordDetail>('create_word', { payload }),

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
  ) => call<WordDetail>('update_word', { wordId: id, payload }),

  remove: (id: number) => call<void>('delete_word', { wordId: id }),

  addCard: (id: number) => call<Word>('add_word_card', { wordId: id }),

  removeCard: (id: number) => call<void>('remove_word_card', { wordId: id }),

  review: (id: number, rating: 1 | 2 | 3 | 4) =>
    call<Word>('review_word', { wordId: id, rating }),
}

export const deepLinkApi = {
  takePending: () => call<DeepLinkPayload[]>('take_pending_deep_links'),
}

export const reviewApi = {
  queue: (params?: { collection_id?: number | null; limit?: number }) =>
    call<ReviewItem[]>('review_queue', {
      collectionId: params?.collection_id ?? null,
      limit: params?.limit ?? 20,
    }),

  rateWord: (id: number, rating: 1 | 2 | 3 | 4) => wordsApi.review(id, rating),

  rateSentence: (id: number, rating: 1 | 2 | 3 | 4) =>
    call<Sentence>('review_sentence', { sentenceId: id, rating }),
}
