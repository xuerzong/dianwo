import { z } from 'zod'

export const SyncCollectionInputSchema = z.object({
  uid: z.string().trim().min(1).max(64),
  name: z.string().trim().default('').pipe(z.string().max(50)),
  color: z.string().trim().max(32).default('#3d8bff'),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
  deleted: z.boolean().default(false),
})

export const SyncContentInputSchema = z.object({
  uid: z.string().trim().min(1).max(64),
  kind: z.enum(['word', 'phrase', 'sentence']).default('word'),
  text: z.string().default(''),
  translation: z.string().nullable().optional(),
  meta: z.unknown().optional(),
  collection_uids: z.array(z.string().trim().min(1).max(64)).max(100).default([]),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
  deleted: z.boolean().default(false),
})

export const SyncRequestSchema = z.object({
  cursor: z.coerce.number().int().min(0).default(0),
  changes: z
    .object({
      collections: z.array(SyncCollectionInputSchema).max(1000).default([]),
      contents: z.array(SyncContentInputSchema).max(1000).default([]),
    })
    .default({ collections: [], contents: [] }),
})

export type SyncCollectionInput = z.infer<typeof SyncCollectionInputSchema>
export type SyncContentInput = z.infer<typeof SyncContentInputSchema>
export type SyncRequestData = z.infer<typeof SyncRequestSchema>

export interface SyncCollectionOutput {
  uid: string
  name: string
  color: string
  created_at: string
  updated_at: string
  deleted: boolean
}

export interface SyncContentOutput {
  uid: string
  kind: 'word' | 'phrase' | 'sentence'
  text: string
  translation: string | null
  meta: unknown
  collection_uids: string[]
  created_at: string
  updated_at: string
  deleted: boolean
}

export interface SyncResponseData {
  cursor: number
  changes: {
    collections: SyncCollectionOutput[]
    contents: SyncContentOutput[]
  }
}
