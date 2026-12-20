import { z } from 'zod'

export const APP_CONTENT_KINDS = ['word', 'phrase', 'sentence'] as const

export const AppContentKindSchema = z.enum(APP_CONTENT_KINDS)

export type AppContentKind = z.infer<typeof AppContentKindSchema>

export const APP_CARD_STATES = ['learning', 'review', 'relearning'] as const

export const AppCardStateSchema = z.enum(APP_CARD_STATES)

export type AppCardState = z.infer<typeof AppCardStateSchema>

export type AppContentState = AppCardState | 'unadded'

export const APP_CARD_STATE_VALUES: Record<AppCardState, number> = {
  learning: 1,
  review: 2,
  relearning: 3,
}

export const APP_CARD_STATE_LABELS: Record<number, AppCardState> = {
  1: 'learning',
  2: 'review',
  3: 'relearning',
}

export const appCardStateValue = (state: AppCardState): number => {
  return APP_CARD_STATE_VALUES[state]
}

export const appStateFromCardState = (state: number | null | undefined): AppContentState => {
  if (state === null || state === undefined) {
    return 'unadded'
  }
  return APP_CARD_STATE_LABELS[state] ?? 'learning'
}

export const AppDateSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value))

const JsonObjectSchema = z.record(z.string(), z.unknown())

export const AppChunkSchema = z.object({
  index: z.number().int(),
  text: z.string(),
  translation: z.string().nullable().default(null),
  role: z.string(),
  role_label: z.string(),
  start_char: z.number().int().nullable().default(null),
  end_char: z.number().int().nullable().default(null),
})

export type AppChunk = z.infer<typeof AppChunkSchema>

export const AppUnitSchema = z.object({
  index: z.number().int(),
  text: z.string(),
  kind: z.enum(['chunk', 'cumulative', 'full']),
  sentence_index: z.number().int().default(0),
  chunk_indexes: z.array(z.number().int()).default([]),
})

export type AppUnit = z.infer<typeof AppUnitSchema>

export const AppWordInflectionSchema = z.object({
  label: z.string(),
  form: z.string(),
})

export type AppWordInflection = z.infer<typeof AppWordInflectionSchema>

export const AppWordExampleSchema = z.object({
  sentence: z.string(),
  translation: z.string().nullable().default(null),
})

export type AppWordExample = z.infer<typeof AppWordExampleSchema>

export const AppWordCollocationSchema = z.object({
  phrase: z.string(),
  meaning: z.string().nullable().default(null),
  example: z.string().nullable().default(null),
  example_translation: z.string().nullable().default(null),
  examples: z.array(AppWordExampleSchema).default([]),
})

export type AppWordCollocation = z.infer<typeof AppWordCollocationSchema>

export const AppWordPhraseSchema = z.object({
  phrase: z.string().trim().min(1).max(200),
  translation: z.string().trim().min(1).max(1000),
  examples: z.array(AppWordExampleSchema).max(20).optional(),
})

export type AppWordPhrase = z.infer<typeof AppWordPhraseSchema>

export const AppWordSenseSchema = z.object({
  upos: z.string().trim().min(1).max(32),
  translation: z.string().trim().min(1).max(1000),
  phrases: z.array(AppWordPhraseSchema).max(50).optional(),
})

export type AppWordSense = z.infer<typeof AppWordSenseSchema>

export interface AppContentMeta {
  language: string | null
  phonetic: string | null
  upos: string[] | null
  senses: AppWordSense[]
  generated_at: string | null
  inflections: AppWordInflection[]
  collocations: AppWordCollocation[]
  examples: AppWordExample[]
  chunks: AppChunk[]
  units: AppUnit[]
}

const AppUposSchema = z
  .union([z.string().max(32), z.array(z.string().max(32)).max(8)])
  .nullable()
  .optional()

const AppWordSensesSchema = z.array(AppWordSenseSchema).max(20).nullable().optional()

export const AppContentMetaPatchSchema = z.object({
  language: z.string().trim().max(16).nullable().optional(),
  phonetic: z.string().max(100).nullable().optional(),
  upos: AppUposSchema,
  senses: AppWordSensesSchema,
  generated_at: AppDateSchema.nullable().optional(),
  inflections: z.array(AppWordInflectionSchema).nullable().optional(),
  collocations: z.array(AppWordCollocationSchema).nullable().optional(),
  examples: z.array(AppWordExampleSchema).nullable().optional(),
  chunks: z.array(AppChunkSchema).max(100).nullable().optional(),
  units: z.array(AppUnitSchema).max(100).nullable().optional(),
})

export type AppContentMetaPatch = z.infer<typeof AppContentMetaPatchSchema>

export const APP_COLLECTION_ROLES = ['owner', 'member', 'public'] as const

export const AppCollectionRoleSchema = z.enum(APP_COLLECTION_ROLES)

export type AppCollectionRole = z.infer<typeof AppCollectionRoleSchema>

export const APP_VISIBILITIES = ['private', 'public'] as const

export const AppVisibilitySchema = z.enum(APP_VISIBILITIES)

export type AppVisibility = z.infer<typeof AppVisibilitySchema>

export const APP_SCOPES = ['mine', 'public', 'all'] as const

export const AppScopeSchema = z.enum(APP_SCOPES)

export type AppScope = z.infer<typeof AppScopeSchema>

export const CreateAppCollectionSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, '颜色必须是 #RRGGBB 格式')
    .optional(),
  visibility: AppVisibilitySchema.optional(),
})

export type CreateAppCollectionInput = z.infer<typeof CreateAppCollectionSchema>

export const UpdateAppCollectionSchema = z
  .object({
    name: z.string().trim().min(1).max(50).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, '颜色必须是 #RRGGBB 格式')
      .optional(),
    visibility: AppVisibilitySchema.optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.color !== undefined || value.visibility !== undefined,
    {
      message: '至少需要更新一个字段',
    }
  )

export type UpdateAppCollectionInput = z.infer<typeof UpdateAppCollectionSchema>

export const ShareAppCollectionSchema = z
  .object({
    user_id: z.string().trim().min(1).optional(),
    account: z.string().trim().min(1).optional(),
  })
  .refine(
    (value) => Number(value.user_id !== undefined) + Number(value.account !== undefined) === 1,
    {
      message: 'user_id 与 account 只能传一个',
    }
  )

export type ShareAppCollectionInput = z.infer<typeof ShareAppCollectionSchema>

const AppContentMetaFlatFields = {
  phonetic: z.string().max(100).nullable().optional(),
  upos: AppUposSchema,
  senses: AppWordSensesSchema,
  language: z.string().trim().max(16).nullable().optional(),
  generated_at: AppDateSchema.nullable().optional(),
  inflections: z.array(AppWordInflectionSchema).nullable().optional(),
  collocations: z.array(AppWordCollocationSchema).nullable().optional(),
  examples: z.array(AppWordExampleSchema).nullable().optional(),
  chunks: z.array(AppChunkSchema).max(100).nullable().optional(),
  units: z.array(AppUnitSchema).max(100).nullable().optional(),
}

export const CreateAppContentSchema = z
  .object({
    kind: AppContentKindSchema,
    text: z.string().trim().min(1).max(500),
    translation: z.string().max(1000).nullable().optional(),
    collection_ids: z.array(z.string().min(1)).max(100).nullable().optional(),
    meta: AppContentMetaPatchSchema.optional(),
    visibility: AppVisibilitySchema.optional(),
    ...AppContentMetaFlatFields,
    chunk_translations: z.array(z.string().nullable()).max(100).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind !== 'sentence' && Array.from(value.text).length > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['text'],
        message: '单词/短语长度需在 1 到 100 个字符之间。',
      })
    }
    if (Array.from(value.text).length > 500) {
      ctx.addIssue({
        code: 'custom',
        path: ['text'],
        message: '句子长度需在 1 到 500 个字符之间。',
      })
    }
  })

export type CreateAppContentInput = z.infer<typeof CreateAppContentSchema>

export const UpdateAppContentSchema = z.object({
  text: z.string().trim().min(1).max(500).optional(),
  translation: z.string().max(1000).nullable().optional(),
  collection_ids: z.array(z.string().min(1)).max(100).nullable().optional(),
  meta: AppContentMetaPatchSchema.optional(),
  visibility: AppVisibilitySchema.optional(),
  ...AppContentMetaFlatFields,
  chunk_translations: z.array(z.string().nullable()).max(100).nullable().optional(),
})

export type UpdateAppContentInput = z.infer<typeof UpdateAppContentSchema>

export const RecordAppContentPracticeSchema = z.object({
  accuracy: z.number().min(0).max(1).nullable().optional(),
  duration_seconds: z.number().min(0).nullable().optional(),
})

export type RecordAppContentPracticeInput = z.infer<typeof RecordAppContentPracticeSchema>

export const AppCardInputSchema = z.object({
  card_json: JsonObjectSchema.optional(),
  due: AppDateSchema.optional(),
  state: AppCardStateSchema.default('learning'),
  reps: z.number().int().min(0).default(0),
  lapses: z.number().int().min(0).default(0),
  last_review: AppDateSchema.nullable().optional(),
})

export type AppCardInput = z.infer<typeof AppCardInputSchema>

export const CreateAppReviewSchema = z.object({
  rating: z.number().int().min(1).max(4),
  reviewed_at: AppDateSchema.optional(),
  review_json: JsonObjectSchema.optional(),
  card: AppCardInputSchema.optional(),
})

export type CreateAppReviewInput = z.infer<typeof CreateAppReviewSchema>

export const AppPaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(500),
  offset: z.coerce.number().int().min(0).default(0),
})

export const AppCollectionListQuerySchema = z.object({
  scope: AppScopeSchema.default('all'),
})

export type AppCollectionListQuery = z.infer<typeof AppCollectionListQuerySchema>

export const AppContentListQuerySchema = AppPaginationQuerySchema.extend({
  collection_id: z.string().min(1).optional(),
  query: z.string().trim().min(1).optional(),
  kind: AppContentKindSchema.optional(),
  scope: AppScopeSchema.default('all'),
})

export type AppContentListQuery = z.infer<typeof AppContentListQuerySchema>

export const AppContentStatsQuerySchema = z.object({
  kind: AppContentKindSchema.optional(),
})

export type AppContentStatsQuery = z.infer<typeof AppContentStatsQuerySchema>

export const AppReviewQueueQuerySchema = z.object({
  collection_id: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export type AppReviewQueueQuery = z.infer<typeof AppReviewQueueQuerySchema>

export const AppDashboardQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(3660).default(365),
})

export type AppDashboardQuery = z.infer<typeof AppDashboardQuerySchema>

export const AppActivityQuerySchema = z.object({
  year: z.coerce.number().int().min(1970).max(3000).optional(),
})

export type AppActivityQuery = z.infer<typeof AppActivityQuerySchema>

export interface AppCollectionResource {
  id: string
  name: string
  color: string
  owner_id: string
  visibility: AppVisibility
  role: AppCollectionRole
  editable: boolean
  sentence_count: number
  word_count: number
  created_at: string
  updated_at: string
}

export interface AppCollectionMemberResource {
  user_id: string
  name: string | null
  role: AppCollectionRole
  created_at: string
}

export interface AppContentReviewResource {
  rating: number
  reviewed_at: string
}

export interface AppContentCollectionResource {
  id: string
  name: string
  color: string
}

export interface AppContentCardResource {
  state: AppCardState
  due: string
  reps: number
  lapses: number
  last_review: string | null
}

export interface AppContentResource {
  id: string
  owner_id: string | null
  visibility: AppVisibility
  editable: boolean
  kind: AppContentKind
  collections: AppContentCollectionResource[]
  text: string
  lemma: string | null
  text_hash: string
  translation: string | null
  practice_count: number
  last_practiced_at: string | null
  best_accuracy: number | null
  meta: AppContentMeta
  card: AppContentCardResource | null
  created_at: string
  updated_at: string
  reviews?: AppContentReviewResource[]
}

export interface AppContentDetailResource extends AppContentResource {
  reviews: AppContentReviewResource[]
}

export interface AppActivityDayResource {
  date: string
  count: number
}

export interface AppDashboardStatsResource {
  words: number
  sentences: number
  collections: number
  due_words: number
  due_sentences: number
  new_words: number
  new_sentences: number
  reviews_today: number
  activity: AppActivityDayResource[]
}

export interface AppContentStatsResource {
  total: number
  unadded: number
  due: number
  learning: number
  review: number
}
