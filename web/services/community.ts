export type CommunityContentKind = 'word' | 'phrase' | 'sentence'

export interface CommunityCollection {
  id: string
  name: string
  color: string
  owner_id: string
  visibility: 'private' | 'public'
  role: 'owner' | 'member' | 'public'
  editable: boolean
  sentence_count: number
  word_count: number
  created_at: string
  updated_at: string
}

export interface CommunityContentCollection {
  id: string
  name: string
  color: string
}

export interface CommunityContentExample {
  sentence: string
  translation: string | null
}

export interface CommunityContentPhrase {
  phrase: string
  translation: string
  examples: CommunityContentExample[]
}

export interface CommunityContentSense {
  upos: string
  translation: string
  phrases: CommunityContentPhrase[]
}

export interface CommunityContentInflection {
  label: string
  form: string
}

export interface CommunityContentCollocation {
  phrase: string
  meaning: string | null
  example: string | null
  example_translation: string | null
  examples: CommunityContentExample[]
}

export interface CommunityContentChunk {
  index: number
  text: string
  translation: string | null
  role: string
  role_label: string
  start_char: number | null
  end_char: number | null
}

export interface CommunityContentUnit {
  index: number
  text: string
  kind: 'chunk' | 'cumulative' | 'full'
  sentence_index: number
  chunk_indexes: number[]
}

export interface CommunityContentMeta {
  language: string | null
  phonetic: string | null
  upos: string[] | null
  senses: CommunityContentSense[]
  generated_at: string | null
  inflections: CommunityContentInflection[]
  collocations: CommunityContentCollocation[]
  examples: CommunityContentExample[]
  chunks: CommunityContentChunk[]
  units: CommunityContentUnit[]
}

export interface CommunityContent {
  id: string
  owner_id: string | null
  visibility: 'private' | 'public'
  editable: boolean
  kind: CommunityContentKind
  collections: CommunityContentCollection[]
  text: string
  lemma: string | null
  text_hash: string
  translation: string | null
  practice_count: number
  last_practiced_at: string | null
  best_accuracy: number | null
  meta: CommunityContentMeta
  created_at: string
  updated_at: string
}

export interface CommunityPageResult<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

interface BaseResponse<T> {
  code: number
  message: string
  data?: T
}

interface CommunityListParams {
  query?: string
  limit?: number
  offset?: number
}

interface CommunityContentListParams extends CommunityListParams {
  kinds?: CommunityContentKind[]
  collection_id?: string
}

const request = async <T>(path: string, params?: Record<string, string | number | undefined>) => {
  const searchParams = new URLSearchParams()
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === '') {
        return
      }
      searchParams.set(key, String(value))
    })
  }
  const query = searchParams.toString()
  const url = query ? `${path}?${query}` : path
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  })
  let payload: BaseResponse<T> | null = null
  try {
    payload = (await response.json()) as BaseResponse<T>
  } catch {
    payload = null
  }
  if (!response.ok || !payload || payload.code !== 0) {
    throw new Error(payload?.message || `请求失败（${response.status}）`)
  }
  return payload.data as T
}

export const fetchCommunityCollections = async (
  params: CommunityListParams
): Promise<CommunityPageResult<CommunityCollection>> => {
  return request<CommunityPageResult<CommunityCollection>>('/api/v1/community/collections', {
    query: params.query,
    limit: params.limit,
    offset: params.offset,
  })
}

export const fetchCommunityContents = async (
  params: CommunityContentListParams
): Promise<CommunityPageResult<CommunityContent>> => {
  return request<CommunityPageResult<CommunityContent>>('/api/v1/community/contents', {
    query: params.query,
    limit: params.limit,
    offset: params.offset,
    kinds: params.kinds?.join(','),
    collection_id: params.collection_id,
  })
}
