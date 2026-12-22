import { z } from 'zod'
import dayjs from '@/lib/dayjs'
import { CollectionColor, CollectionName, PaginationRequestData } from './common'

export { PaginationRequestData } from './common'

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
  .transform((value) => dayjs(value).toDate())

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

export const AppContentMetaSchema = z.object({
  language: z.string().nullable(),
  phonetic: z.string().nullable(),
  upos: z.array(z.string()).nullable(),
  senses: z.array(AppWordSenseSchema),
  generated_at: z.string().nullable(),
  inflections: z.array(AppWordInflectionSchema),
  collocations: z.array(AppWordCollocationSchema),
  examples: z.array(AppWordExampleSchema),
  chunks: z.array(AppChunkSchema),
  units: z.array(AppUnitSchema),
})

export type AppContentMeta = z.infer<typeof AppContentMetaSchema>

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

export const CreateCollectionFormData = z.object({
  name: CollectionName,
  color: CollectionColor.optional(),
})

export type CreateCollectionFormData = z.infer<typeof CreateCollectionFormData>

export const CreateAppCollectionRequestData = CreateCollectionFormData.extend({
  visibility: AppVisibilitySchema.optional(),
})

export type CreateAppCollectionRequestData = z.infer<typeof CreateAppCollectionRequestData>

export const UpdateCollectionFormData = CreateCollectionFormData.extend({
  color: CollectionColor,
})

export type UpdateCollectionFormData = z.infer<typeof UpdateCollectionFormData>

export const UpdateAppCollectionRequestData = CreateAppCollectionRequestData.partial().refine(
  (value) =>
    value.name !== undefined || value.color !== undefined || value.visibility !== undefined,
  {
    message: '至少需要更新一个字段',
  }
)

export type UpdateAppCollectionRequestData = z.infer<typeof UpdateAppCollectionRequestData>

export const ShareAppCollectionRequestData = z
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

export type ShareAppCollectionRequestData = z.infer<typeof ShareAppCollectionRequestData>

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

export const CreateAppContentRequestData = z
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

export type CreateAppContentRequestData = z.infer<typeof CreateAppContentRequestData>

export const UpdateAppContentRequestData = z.object({
  text: z.string().trim().min(1).max(500).optional(),
  translation: z.string().max(1000).nullable().optional(),
  collection_ids: z.array(z.string().min(1)).max(100).nullable().optional(),
  meta: AppContentMetaPatchSchema.optional(),
  visibility: AppVisibilitySchema.optional(),
  ...AppContentMetaFlatFields,
  chunk_translations: z.array(z.string().nullable()).max(100).nullable().optional(),
})

export type UpdateAppContentRequestData = z.infer<typeof UpdateAppContentRequestData>

export const RecordAppContentPracticeRequestData = z.object({
  accuracy: z.number().min(0).max(1).nullable().optional(),
  duration_seconds: z.number().min(0).nullable().optional(),
})

export type RecordAppContentPracticeRequestData = z.infer<typeof RecordAppContentPracticeRequestData>

export const AppCardRequestData = z.object({
  card_json: JsonObjectSchema.optional(),
  due: AppDateSchema.optional(),
  state: AppCardStateSchema.default('learning'),
  reps: z.number().int().min(0).default(0),
  lapses: z.number().int().min(0).default(0),
  last_review: AppDateSchema.nullable().optional(),
})

export type AppCardRequestData = z.infer<typeof AppCardRequestData>

export const CreateAppReviewRequestData = z.object({
  rating: z.number().int().min(1).max(4),
  reviewed_at: AppDateSchema.optional(),
  review_json: JsonObjectSchema.optional(),
  card: AppCardRequestData.optional(),
})

export type CreateAppReviewRequestData = z.infer<typeof CreateAppReviewRequestData>

export const ListAppCollectionsRequestData = z.object({
  scope: AppScopeSchema.default('all'),
})

export type ListAppCollectionsRequestData = z.infer<typeof ListAppCollectionsRequestData>

export const ListAppContentsRequestData = PaginationRequestData.extend({
  collection_id: z.string().min(1).optional(),
  query: z.string().trim().min(1).optional(),
  kind: AppContentKindSchema.optional(),
  scope: AppScopeSchema.default('all'),
})

export type ListAppContentsRequestData = z.infer<typeof ListAppContentsRequestData>

export const AppContentStatsRequestData = z.object({
  kind: AppContentKindSchema.optional(),
})

export type AppContentStatsRequestData = z.infer<typeof AppContentStatsRequestData>

export const AppReviewQueueRequestData = z.object({
  collection_id: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export type AppReviewQueueRequestData = z.infer<typeof AppReviewQueueRequestData>

export const AppDashboardRequestData = z.object({
  days: z.coerce.number().int().min(1).max(3660).default(365),
})

export type AppDashboardRequestData = z.infer<typeof AppDashboardRequestData>

export const AppActivityRequestData = z.object({
  year: z.coerce.number().int().min(1970).max(3000).optional(),
})

export type AppActivityRequestData = z.infer<typeof AppActivityRequestData>

export const AppCollectionResponseData = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  owner_id: z.string(),
  visibility: AppVisibilitySchema,
  role: AppCollectionRoleSchema,
  editable: z.boolean(),
  sentence_count: z.number(),
  word_count: z.number(),
  add_count: z.number(),
  forked_from_collection_id: z.string().nullable(),
  forked_from_owner_id: z.string().nullable(),
  forked_from_owner_name: z.string().nullable(),
  share_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
})

export type AppCollectionResponseData = z.infer<typeof AppCollectionResponseData>

export const AppCollectionMemberResponseData = z.object({
  user_id: z.string(),
  name: z.string().nullable(),
  role: AppCollectionRoleSchema,
  created_at: z.string(),
})

export type AppCollectionMemberResponseData = z.infer<typeof AppCollectionMemberResponseData>

export const AppContentReviewResponseData = z.object({
  rating: z.number(),
  reviewed_at: z.string(),
})

export type AppContentReviewResponseData = z.infer<typeof AppContentReviewResponseData>

export const AppContentCollectionResponseData = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
})

export type AppContentCollectionResponseData = z.infer<typeof AppContentCollectionResponseData>

export const AppContentCardResponseData = z.object({
  state: AppCardStateSchema,
  due: z.string(),
  reps: z.number(),
  lapses: z.number(),
  last_review: z.string().nullable(),
})

export type AppContentCardResponseData = z.infer<typeof AppContentCardResponseData>

export const AppContentResponseData = z.object({
  id: z.string(),
  owner_id: z.string().nullable(),
  visibility: AppVisibilitySchema,
  editable: z.boolean(),
  kind: AppContentKindSchema,
  collections: z.array(AppContentCollectionResponseData),
  text: z.string(),
  lemma: z.string().nullable(),
  text_hash: z.string(),
  translation: z.string().nullable(),
  practice_count: z.number(),
  last_practiced_at: z.string().nullable(),
  best_accuracy: z.number().nullable(),
  meta: AppContentMetaSchema,
  card: AppContentCardResponseData.nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  reviews: z.array(AppContentReviewResponseData).optional(),
})

export type AppContentResponseData = z.infer<typeof AppContentResponseData>

export const AppContentDetailResponseData = AppContentResponseData.extend({
  reviews: z.array(AppContentReviewResponseData),
})

export type AppContentDetailResponseData = z.infer<typeof AppContentDetailResponseData>

export const AppActivityDayResponseData = z.object({
  date: z.string(),
  count: z.number(),
})

export type AppActivityDayResponseData = z.infer<typeof AppActivityDayResponseData>

export const AppDashboardResponseData = z.object({
  words: z.number(),
  sentences: z.number(),
  collections: z.number(),
  due_words: z.number(),
  due_sentences: z.number(),
  new_words: z.number(),
  new_sentences: z.number(),
  reviews_today: z.number(),
  activity: z.array(AppActivityDayResponseData),
})

export type AppDashboardResponseData = z.infer<typeof AppDashboardResponseData>

export const AppContentStatsResponseData = z.object({
  total: z.number(),
  unadded: z.number(),
  due: z.number(),
  learning: z.number(),
  review: z.number(),
})

export type AppContentStatsResponseData = z.infer<typeof AppContentStatsResponseData>

export const JoinCollectionResponseData = z.object({
  collection_id: z.string(),
  joined: z.boolean(),
  already_joined: z.boolean(),
})

export type JoinCollectionResponseData = z.infer<typeof JoinCollectionResponseData>
