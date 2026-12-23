import type { AppContentKind } from '@/lib/schemas/app'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@/lib/constant/pagination'

export const RESOURCE_CONTENT_KINDS: AppContentKind[] = ['word', 'phrase', 'sentence']

type QueryValue = string | string[] | null | undefined

const readFirst = (value: QueryValue): string | undefined => {
  if (Array.isArray(value)) {
    return value[0]
  }
  return value ?? undefined
}

export const parsePositiveInt = (value: QueryValue, fallback: number): number => {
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
  const rawPageSize = parsePositiveInt(params.pageSize, DEFAULT_PAGE_SIZE)
  const pageSize = Math.min(rawPageSize, MAX_PAGE_SIZE)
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

export const parseResourceKinds = (value: QueryValue): AppContentKind[] => {
  const raw = readFirst(value)
  if (!raw) {
    return []
  }
  const selected = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item): item is AppContentKind => RESOURCE_CONTENT_KINDS.includes(item as AppContentKind))
  return RESOURCE_CONTENT_KINDS.filter((kind) => selected.includes(kind))
}
