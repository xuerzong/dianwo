import { z } from 'zod'

export const SyncCollectionInputSchema = z.object({
  uid: z.string().trim().min(1).max(64),
  name: z.string().trim().default('').pipe(z.string().max(50)),
  color: z.string().trim().max(32).default('#3d8bff'),
  fork_mode: z.enum(['copy', 'reference', 'snapshot']).default('copy'),
  source_collection_id: z.string().trim().max(64).default(''),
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

export const SyncReferenceInputSchema = z.object({
  collection_id: z.string().trim().min(1).max(64),
  revision: z.coerce.number().int().min(0).default(0),
})

export const SyncReferenceForkOverrideSchema = z.object({
  source_content_uid: z.string().trim().min(1).max(64),
  content: SyncContentInputSchema.nullable().optional(),
})

export const SyncReferenceForkSchema = z.object({
  collection_uid: z.string().trim().min(1).max(64),
  overrides: z.array(SyncReferenceForkOverrideSchema).max(10000).default([]),
})

export const SyncRequestSchema = z.object({
  cursor: z.coerce.number().int().min(0).default(0),
  changes: z
    .object({
      collections: z.array(SyncCollectionInputSchema).max(1000).default([]),
      contents: z.array(SyncContentInputSchema).max(1000).default([]),
    })
    .default({ collections: [], contents: [] }),
  references: z.array(SyncReferenceInputSchema).max(100).optional(),
  reference_forks: z.array(SyncReferenceForkSchema).max(100).optional(),
})

export type SyncCollectionInput = z.infer<typeof SyncCollectionInputSchema>
export type SyncContentInput = z.infer<typeof SyncContentInputSchema>
export type SyncReferenceInput = z.infer<typeof SyncReferenceInputSchema>
export type SyncReferenceForkInput = z.infer<typeof SyncReferenceForkSchema>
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

export interface SyncReferenceOutput {
  collection_id: string
  name: string
  color: string
  revision: number
  contents: SyncContentOutput[]
  active_uids: string[]
}

export interface SyncResponseData {
  cursor: number
  changes: {
    collections: SyncCollectionOutput[]
    contents: SyncContentOutput[]
  }
  references: SyncReferenceOutput[]
}
