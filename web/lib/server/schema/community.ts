import { z } from 'zod'
import { AppContentKindSchema } from './app'

export const CommunityListQuerySchema = z.object({
  query: z.string().trim().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
})

export type CommunityListQuery = z.infer<typeof CommunityListQuerySchema>

export const CommunityContentListQuerySchema = CommunityListQuerySchema.extend({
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

export type CommunityContentListQuery = z.infer<typeof CommunityContentListQuerySchema>

export interface AppPageResult<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}
