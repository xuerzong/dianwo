import type { CommunityContent, CommunityContentKind } from '@/services/community'
import type { AppContentResponseData } from '@/lib/schemas/app'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@/lib/constant/pagination'

export const DEFAULT_RESOURCE_PAGE_SIZE = DEFAULT_PAGE_SIZE
export const MAX_RESOURCE_PAGE_SIZE = MAX_PAGE_SIZE

export const RESOURCE_CONTENT_KINDS: CommunityContentKind[] = ['word', 'phrase', 'sentence']

type QueryValue = string | string[] | undefined

const readFirst = (value: QueryValue): string | undefined => {
  if (Array.isArray(value)) {
    return value[0]
  }
  return value
}

const parsePositiveInt = (value: QueryValue, fallback: number): number => {
  const raw = readFirst(value)
  if (!raw) {
    return fallback
  }
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback
  }
  return parsed
}

export const parseResourcePagination = (params: {
  page?: QueryValue
  pageNo?: QueryValue
  pageSize?: QueryValue
}) => {
  const pageNo = parsePositiveInt(params.page ?? params.pageNo, 1)
  const rawPageSize = parsePositiveInt(params.pageSize, DEFAULT_RESOURCE_PAGE_SIZE)
  const pageSize = Math.min(rawPageSize, MAX_RESOURCE_PAGE_SIZE)
  return {
    pageNo,
    pageSize,
    offset: (pageNo - 1) * pageSize,
  }
}

export const parseResourceQuery = (value: QueryValue): string | undefined => {
  const raw = readFirst(value)?.trim()
  return raw ? raw.slice(0, 200) : undefined
}

export const parseResourceKinds = (value: QueryValue): CommunityContentKind[] => {
  const raw = readFirst(value)
  if (!raw) {
    return []
  }
  const selected = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item): item is CommunityContentKind =>
      RESOURCE_CONTENT_KINDS.includes(item as CommunityContentKind)
    )
  return RESOURCE_CONTENT_KINDS.filter((kind) => selected.includes(kind))
}

export const normalizeResourceContent = (content: AppContentResponseData): CommunityContent => {
  const meta = content.meta
  return {
    ...content,
    meta: {
      ...meta,
      upos: meta.upos ?? null,
      senses: meta.senses.map((sense) => ({
        upos: sense.upos,
        translation: sense.translation,
        phrases: (sense.phrases ?? []).map((phrase) => ({
          phrase: phrase.phrase,
          translation: phrase.translation,
          examples: (phrase.examples ?? []).map((example) => ({
            sentence: example.sentence,
            translation: example.translation ?? null,
          })),
        })),
      })),
      inflections: meta.inflections ?? [],
      collocations: (meta.collocations ?? []).map((collocation) => ({
        phrase: collocation.phrase,
        meaning: collocation.meaning ?? null,
        example: collocation.example ?? null,
        example_translation: collocation.example_translation ?? null,
        examples: (collocation.examples ?? []).map((example) => ({
          sentence: example.sentence,
          translation: example.translation ?? null,
        })),
      })),
      examples: (meta.examples ?? []).map((example) => ({
        sentence: example.sentence,
        translation: example.translation ?? null,
      })),
      chunks: meta.chunks ?? [],
      units: meta.units ?? [],
    },
  }
}
