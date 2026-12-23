import { z } from 'zod'
import { PaginationRequestData } from './common'
import { AppContentKindSchema } from './app'

export const ListCommunityRequestData = PaginationRequestData.extend({
  query: z.string().trim().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export type ListCommunityRequestData = z.infer<typeof ListCommunityRequestData>

export const ListCommunityContentsRequestData = ListCommunityRequestData.extend({
  kind: AppContentKindSchema.optional(),
  kinds: z.preprocess((value) => {
    if (typeof value === 'string') {
      return value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    }
    return value
  }, z.array(AppContentKindSchema).max(3).optional()),
  collection_id: z.string().min(1).optional(),
})

export type ListCommunityContentsRequestData = z.infer<typeof ListCommunityContentsRequestData>

export interface PageResponseData<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}
