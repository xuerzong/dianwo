import { invoke } from '@tauri-apps/api/core'
import { translate } from '@/services/i18n'
import type { MessageKey } from '@/services/i18n'
import type {
  ActivityDay,
  BackendInfo,
  Chunk,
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
  Unit,
  VoicesResponse,
} from '@/types'
import { isTauri } from '@/utils'
import { ApiError } from './error'
import { isRemoteMode, remoteRequest } from './remote'

export { ApiError }

type BackendUnreachableHandler = () => void

let backendUnreachableHandler: BackendUnreachableHandler | null = null

export const setBackendUnreachableHandler = (handler: BackendUnreachableHandler | null): void => {
  backendUnreachableHandler = handler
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

const toLocalId = (id: string): number => {
  const value = Number(id)
  if (!Number.isFinite(value)) {
    throw new ApiError(translate('error.invalidResource'), 404, 'NOT_FOUND')
  }
  return value
}

const toLocalPayload = (payload: object): Record<string, unknown> => {
  const source = payload as Record<string, unknown>
  const next: Record<string, unknown> = { ...source }
  if ('collection_ids' in source && Array.isArray(source.collection_ids)) {
    next.collection_ids = source.collection_ids.map((id) => toLocalId(String(id)))
  }
  return next
}

const normalizeLocalCollection = (collection: Collection): Collection => {
  return {
    ...collection,
    id: String(collection.id),
  }
}

const normalizeLocalContent = (content: Content): Content => {
  return {
    ...content,
    id: String(content.id),
    collections: (content.collections ?? []).map((collection) => {
      return {
        ...collection,
        id: String(collection.id),
      }
    }),
  }
}

const mergeChunkTranslations = (
  chunks: Chunk[],
  translations: Array<string | null> | null | undefined
): Chunk[] => {
  if (!translations || translations.length !== chunks.length) {
    return chunks
  }
  return chunks.map((chunk, index) => {
    return {
      ...chunk,
      translation: translations[index] ?? null,
    }
  })
}

const normalizeWhitespace = (text: string): string => {
  return text.trim().split(/\s+/).join(' ')
}

const buildFallbackUnits = (sentenceText: string, chunks: Chunk[]): Unit[] => {
  if (chunks.length === 0) {
    return []
  }
  if (chunks.length === 1) {
    return [
      {
        index: 0,
        text: sentenceText,
        kind: 'full',
        sentence_index: 0,
        chunk_indexes: [0],
      },
    ]
  }
  const units: Unit[] = []
  chunks.forEach((chunk, localIndex) => {
    units.push({
      index: units.length,
      text: chunk.text,
      kind: 'chunk',
      sentence_index: 0,
      chunk_indexes: [localIndex],
    })
    if (localIndex === 0) {
      return
    }
    const isFull = localIndex === chunks.length - 1
    const text = isFull
      ? sentenceText
      : chunks
          .slice(0, localIndex + 1)
          .map((item) => item.text)
          .join(' ')
    units.push({
      index: units.length,
      text,
      kind: isFull ? 'full' : 'cumulative',
      sentence_index: 0,
      chunk_indexes: Array.from({ length: localIndex + 1 }, (_, index) => index),
    })
  })
  const seen = new Set<string>()
  const deduped: Unit[] = []
  units.forEach((unit) => {
    const key = `${unit.text}|${unit.kind}`
    if (seen.has(key)) {
      return
    }
    seen.add(key)
    deduped.push({ ...unit, index: deduped.length })
  })
  return deduped
}

const buildFallbackChunkResponse = (inputText: string, parts?: string[] | null): ChunkResponse => {
  const text = normalizeWhitespace(inputText)
  const isManual = Boolean(parts && parts.length > 0)
  const cleaned = (parts && parts.length > 0 ? parts : [text])
    .map((part) => normalizeWhitespace(part))
    .filter(Boolean)
  if (cleaned.length === 0) {
    throw new ApiError(translate('error.manualChunkEmpty'), 422)
  }
  if (cleaned.length > 100) {
    throw new ApiError(translate('error.manualChunkTooMany'), 422)
  }
  const chunks: Chunk[] = []
  let cursor = 0
  cleaned.forEach((part, index) => {
    const relative = text.indexOf(part, cursor)
    if (relative < 0) {
      throw new ApiError(translate('error.manualChunkInvalid', { part }), 422)
    }
    const startChar = Array.from(text.slice(0, relative)).length
    chunks.push({
      index,
      text: part,
      translation: null,
      role: isManual ? 'manual' : 'main',
      role_label: isManual ? '手动' : '主干',
      start_char: startChar,
      end_char: startChar + Array.from(part).length,
    })
    cursor = relative + part.length
  })
  return {
    text,
    chunks,
    units: buildFallbackUnits(text, chunks),
    sentence_count: 1,
  }
}

const previewChunksInternal = async (
  text: string,
  chunks?: string[] | null
): Promise<ChunkResponse> => {
  if (isRemoteMode()) {
    return remoteRequest<ChunkResponse>('/app/preview-chunks', {
      method: 'POST',
      body: { text, chunks: chunks ?? null },
    })
  }
  if (isTauri()) {
    return call<ChunkResponse>('preview_chunks', { text, chunks: chunks ?? null })
  }
  return buildFallbackChunkResponse(text, chunks)
}

const createRemoteContent = async (payload: CreateContentPayload): Promise<Content> => {
  const body: Record<string, unknown> = {
    kind: payload.kind,
    text: payload.text,
  }
  if (payload.translation !== undefined) {
    body.translation = payload.translation
  }
  if (payload.collection_ids !== undefined) {
    body.collection_ids = payload.collection_ids ?? []
  }

  if (payload.kind === 'sentence') {
    const preview = await previewChunksInternal(payload.text, payload.chunks ?? null)
    const meta: Record<string, unknown> = {
      chunks: mergeChunkTranslations(preview.chunks, payload.chunk_translations),
      units: preview.units,
    }
    if (payload.language !== undefined) {
      meta.language = payload.language
    }
    body.meta = meta
  } else {
    const flatKeys = [
      'phonetic',
      'upos',
      'senses',
      'language',
      'inflections',
      'collocations',
      'examples',
    ] as const
    flatKeys.forEach((key) => {
      if (payload[key] !== undefined) {
        body[key] = payload[key]
      }
    })
  }

  return remoteRequest<Content>('/app/contents', { method: 'POST', body })
}

const updateRemoteContent = async (
  id: string,
  payload: Partial<ContentPayload>
): Promise<Content> => {
  const body: Record<string, unknown> = {}
  if (payload.text !== undefined) {
    body.text = payload.text
  }
  if (payload.translation !== undefined) {
    body.translation = payload.translation
  }
  if (payload.collection_ids !== undefined) {
    body.collection_ids = payload.collection_ids ?? []
  }

  const isSentencePayload = 'chunks' in payload || 'chunk_translations' in payload
  if (isSentencePayload) {
    if (payload.text !== undefined) {
      const manualChunks = payload.chunks && payload.chunks.length > 0 ? payload.chunks : null
      let rebuildChunks = Boolean(manualChunks)
      if (!manualChunks) {
        const existing = await remoteRequest<Content>(`/app/contents/${encodeURIComponent(id)}`)
        rebuildChunks =
          existing.kind !== 'sentence' ||
          normalizeWhitespace(existing.text) !== normalizeWhitespace(payload.text)
      }
      if (rebuildChunks) {
        const preview = await previewChunksInternal(payload.text, manualChunks)
        body.meta = {
          chunks: mergeChunkTranslations(preview.chunks, payload.chunk_translations),
          units: preview.units,
        }
        if (payload.language !== undefined) {
          body.language = payload.language
        }
      } else if (payload.chunk_translations !== undefined) {
        body.chunk_translations = payload.chunk_translations
      }
    } else if (payload.chunk_translations !== undefined) {
      body.chunk_translations = payload.chunk_translations
    }
  } else {
    const flatKeys = [
      'phonetic',
      'upos',
      'senses',
      'language',
      'inflections',
      'collocations',
      'examples',
    ] as const
    flatKeys.forEach((key) => {
      if (payload[key] !== undefined) {
        body[key] = payload[key]
      }
    })
  }

  return remoteRequest<Content>(`/app/contents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
  })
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

  statsOverview: async (): Promise<DashboardStats> => {
    if (!isRemoteMode()) {
      return call<DashboardStats>('dashboard_stats')
    }
    return remoteRequest<DashboardStats>('/app/stats/dashboard', { query: { days: 365 } })
  },

  activity: async (year?: number): Promise<ActivityDay[]> => {
    if (!isRemoteMode()) {
      return call<ActivityDay[]>('activity_for_year', { year: year ?? null })
    }
    return remoteRequest<ActivityDay[]>('/app/stats/activity', { query: { year } })
  },

  previewChunks: (text: string, chunks?: string[] | null) =>
    previewChunksInternal(text, chunks),

  listCollections: async (): Promise<Collection[]> => {
    if (!isRemoteMode()) {
      const collections = await call<Collection[]>('list_collections')
      return collections.map(normalizeLocalCollection)
    }
    return remoteRequest<Collection[]>('/app/collections')
  },

  getCollection: async (id: string): Promise<Collection> => {
    if (!isRemoteMode()) {
      const collection = await call<Collection>('get_collection', {
        collectionId: toLocalId(id),
      })
      return normalizeLocalCollection(collection)
    }
    return remoteRequest<Collection>(`/app/collections/${encodeURIComponent(id)}`)
  },

  createCollection: async (name: string, color?: string): Promise<Collection> => {
    if (!isRemoteMode()) {
      const collection = await call<Collection>('create_collection', {
        payload: { name, color },
      })
      return normalizeLocalCollection(collection)
    }
    return remoteRequest<Collection>('/app/collections', {
      method: 'POST',
      body: { name, ...(color ? { color } : {}) },
    })
  },

  updateCollection: async (
    id: string,
    payload: { name: string; color?: string }
  ): Promise<Collection> => {
    if (!isRemoteMode()) {
      const collection = await call<Collection>('update_collection', {
        collectionId: toLocalId(id),
        payload,
      })
      return normalizeLocalCollection(collection)
    }
    return remoteRequest<Collection>(`/app/collections/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    })
  },

  deleteCollection: async (id: string): Promise<void> => {
    if (!isRemoteMode()) {
      await call<void>('delete_collection', { collectionId: toLocalId(id) })
      return
    }
    await remoteRequest<void>(`/app/collections/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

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
  list: async (params?: {
    query?: string
    collection_id?: string | null
    kind?: ContentKind
  }): Promise<Content[]> => {
    if (!isRemoteMode()) {
      const contents = await call<Content[]>('list_contents', {
        query: params?.query ?? null,
        collectionId: params?.collection_id ? toLocalId(params.collection_id) : null,
        kind: params?.kind ?? null,
      })
      return contents.map(normalizeLocalContent)
    }
    return remoteRequest<Content[]>('/app/contents', {
      query: {
        query: params?.query,
        collection_id: params?.collection_id,
        kind: params?.kind,
      },
    })
  },

  stats: async (kind?: ContentKind): Promise<ContentStats> => {
    if (!isRemoteMode()) {
      return call<ContentStats>('content_stats', {
        kind: kind ?? null,
      })
    }
    return remoteRequest<ContentStats>('/app/contents/stats', {
      query: { kind },
    })
  },

  queue: async (params?: {
    collection_id?: string | null
    limit?: number
  }): Promise<Content[]> => {
    if (!isRemoteMode()) {
      const contents = await call<Content[]>('review_queue', {
        collectionId: params?.collection_id ? toLocalId(params.collection_id) : null,
        limit: params?.limit ?? 20,
      })
      return contents.map(normalizeLocalContent)
    }
    return remoteRequest<Content[]>('/app/reviews/queue', {
      query: {
        collection_id: params?.collection_id,
        limit: params?.limit ?? 20,
      },
    })
  },

  get: async (id: string): Promise<Content> => {
    if (!isRemoteMode()) {
      const content = await call<Content>('get_content', { contentId: toLocalId(id) })
      return normalizeLocalContent(content)
    }
    return remoteRequest<Content>(`/app/contents/${encodeURIComponent(id)}`)
  },

  create: async (payload: CreateContentPayload): Promise<Content> => {
    if (!isRemoteMode()) {
      const content = await call<Content>('create_content', {
        payload: toLocalPayload(payload),
      })
      return normalizeLocalContent(content)
    }
    return createRemoteContent(payload)
  },

  update: async (id: string, payload: Partial<ContentPayload>): Promise<Content> => {
    if (!isRemoteMode()) {
      const content = await call<Content>('update_content', {
        contentId: toLocalId(id),
        payload: toLocalPayload(payload),
      })
      return normalizeLocalContent(content)
    }
    return updateRemoteContent(id, payload)
  },

  remove: async (id: string): Promise<void> => {
    if (!isRemoteMode()) {
      await call<void>('delete_content', { contentId: toLocalId(id) })
      return
    }
    await remoteRequest<void>(`/app/contents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  putCard: async (id: string): Promise<Content> => {
    if (!isRemoteMode()) {
      const content = await call<Content>('put_content_card', { contentId: toLocalId(id) })
      return normalizeLocalContent(content)
    }
    return remoteRequest<Content>(`/app/contents/${encodeURIComponent(id)}/card`, {
      method: 'POST',
    })
  },

  deleteCard: async (id: string): Promise<void> => {
    if (!isRemoteMode()) {
      await call<void>('delete_content_card', { contentId: toLocalId(id) })
      return
    }
    await remoteRequest<void>(`/app/contents/${encodeURIComponent(id)}/card`, {
      method: 'DELETE',
    })
  },

  createReview: async (id: string, rating: 1 | 2 | 3 | 4): Promise<Content> => {
    if (!isRemoteMode()) {
      const content = await call<Content>('create_content_review', {
        contentId: toLocalId(id),
        rating,
      })
      return normalizeLocalContent(content)
    }
    return remoteRequest<Content>(`/app/contents/${encodeURIComponent(id)}/reviews`, {
      method: 'POST',
      body: { rating },
    })
  },

  recordPractice: async (id: string, payload: PracticePayload): Promise<Content> => {
    if (!isRemoteMode()) {
      const content = await call<Content>('record_content_practice', {
        contentId: toLocalId(id),
        payload,
      })
      return normalizeLocalContent(content)
    }
    return remoteRequest<Content>(`/app/contents/${encodeURIComponent(id)}/practice`, {
      method: 'POST',
      body: payload,
    })
  },
}
