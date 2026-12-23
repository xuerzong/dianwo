import { z } from 'zod'
import {
  createAppContent,
  createPublicAppCollection,
  createPublicAppContent,
} from '@/lib/db/mutations/app'
import {
  queryAppCollection,
  queryAppCollections,
  queryAppContents,
  queryCommunityContents,
  queryPublicAppCollections,
} from '@/lib/db/queries/app'
import {
  AppChunkSchema,
  AppContentKindSchema,
  AppScopeSchema,
  AppUnitSchema,
  CreateAppContentRequestData,
  type AppChunk,
  type AppContentResponseData,
  type AppUnit,
  type AppWordExample,
} from '@/lib/schemas/app'
import { previewAppChunks } from '@/lib/services/app-chunker'
import { generateWordDetails, translateSentence } from '@/lib/services/app-llm'
import { ResponseError, badRequestError } from '@/lib/error/response'
import { logger } from '@/lib/logger'
import type { McpAuthContext } from './auth'

const optionalText = (max: number, description: string) =>
  z.string().trim().max(max).nullable().optional().describe(description)

const collectionIdsSchema = z
  .array(z.string().trim().min(1))
  .max(100)
  .optional()
  .describe('目标集合 ID 列表。可先调用 list_collections 获取。')

const collectionNamesSchema = z
  .array(z.string().trim().min(1))
  .max(100)
  .optional()
  .describe(
    '目标集合名称列表（当前用户必须是集合创建者），会按名称解析为集合 ID，与 collection_ids 合并使用。'
  )

const wordExampleInputSchema = z.object({
  sentence: z.string().trim().min(1).max(300).describe('英文例句'),
  translation: z.string().trim().max(300).nullable().optional().describe('例句中文翻译'),
})

const wordPhraseInputSchema = z.object({
  phrase: z.string().trim().min(1).max(200).describe('英文短语或固定搭配'),
  translation: z.string().trim().min(1).max(1000).describe('短语中文翻译'),
  examples: z
    .array(wordExampleInputSchema)
    .max(20)
    .optional()
    .describe('短语例句列表，每项包含 sentence 与 translation'),
})

const wordSenseInputSchema = z.object({
  upos: z.string().trim().min(1).max(32).describe('词性，例如 noun、verb、adjective、adverb'),
  translation: z.string().trim().min(1).max(1000).describe('该词性对应的中文释义'),
  phrases: z
    .array(wordPhraseInputSchema)
    .max(50)
    .optional()
    .describe('该词性对应的短语，每个短语可带例句'),
})

const wordInflectionInputSchema = z.object({
  label: z.string().trim().min(1).max(40).describe('词形变化类型，例如 复数、过去式、过去分词'),
  form: z.string().trim().min(1).max(100).describe('词形变化后的拼写'),
})

const sentenceChunkObjectInputSchema = z.object({
  index: z.number().int().min(0).optional().describe('分块索引'),
  text: z.string().trim().min(1).max(1000).describe('分块文本'),
  translation: z.string().trim().max(1000).nullable().optional().describe('分块中文翻译'),
  role: z.string().trim().min(1).max(64).optional().describe('分块语法角色'),
  role_label: z.string().trim().min(1).max(64).optional().describe('分块语法角色中文标签'),
  start_char: z.number().int().min(0).nullable().optional().describe('在整句中的起始字符位置'),
  end_char: z.number().int().min(0).nullable().optional().describe('在整句中的结束字符位置'),
})

const sentenceChunksInputSchema = z
  .union([
    z.array(z.string().trim().min(1).max(1000)).max(100),
    z.array(sentenceChunkObjectInputSchema).max(100),
  ])
  .optional()
  .describe(
    '句子分块。可以是分块文本数组（如 ["I", "have a dream"]），也可以是包含 text/translation/role 等字段的对象数组。不传且 auto_fill=true 时会自动分词。'
  )

const unitInputSchema = z.object({
  index: z.number().int().min(0).describe('单元索引'),
  text: z.string().trim().min(1).max(1000).describe('单元文本'),
  kind: z.enum(['chunk', 'cumulative', 'full']).describe('单元类型'),
  sentence_index: z.number().int().min(0).optional().describe('所属句子索引'),
  chunk_indexes: z.array(z.number().int().min(0)).max(100).optional().describe('包含的分块索引'),
})

const ListCollectionsInputSchema = z
  .object({
    limit: z.number().int().min(1).max(100).default(100).describe('返回数量，默认 100，最大 100'),
  })
  .strict()

const ListPublicCollectionsInputSchema = z
  .object({
    query: z.string().trim().min(1).max(200).optional().describe('按集合名称模糊搜索'),
    limit: z.number().int().min(1).max(100).default(20).describe('返回数量，默认 20，最大 100'),
  })
  .strict()

const ListContentsInputSchema = z.object({
  kind: AppContentKindSchema.optional().describe('内容类型：word / phrase / sentence'),
  query: z.string().trim().min(1).max(200).optional().describe('按文本、lemma 或中文翻译模糊搜索'),
  collection_id: z.string().trim().min(1).optional().describe('只查询指定集合中的内容'),
  scope: AppScopeSchema.default('all').describe('查询范围：mine / public / all，默认 all'),
  limit: z.number().int().min(1).max(100).default(20).describe('返回数量，默认 20，最大 100'),
})

const ListPublicContentsInputSchema = z
  .object({
    collection_id: z
      .string()
      .trim()
      .min(1)
      .describe('集合 ID，可先调用 list_public_collections 获取'),
    query: z.string().trim().min(1).max(200).optional().describe('按文本、lemma 或中文翻译模糊搜索'),
    kind: AppContentKindSchema.optional().describe('内容类型：word / phrase / sentence'),
    limit: z.number().int().min(1).max(100).default(20).describe('返回数量，默认 20，最大 100'),
  })
  .strict()

const CreateCollectionInputSchema = z.object({
  name: z.string().trim().min(1).max(50).describe('集合名称'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .describe('集合颜色，格式为 #RRGGBB'),
})

type CreateCollectionInput = z.infer<typeof CreateCollectionInputSchema>

const CreateWordInputSchema = z.object({
  text: z.string().trim().min(1).max(100).describe('英文单词'),
  phonetic: optionalText(100, 'IPA 音标，需要用斜杠包裹，例如 /ˈæpəl/'),
  language: optionalText(16, '语言代码，默认 en'),
  senses: z
    .array(wordSenseInputSchema)
    .min(1)
    .max(20)
    .describe('按词性拆分的释义列表：每个词性对应一个 translation，并可包含 phrases 短语及例句'),
  inflections: z
    .array(wordInflectionInputSchema)
    .max(20)
    .optional()
    .describe('词形变化列表，例如复数、过去式、过去分词、现在分词等'),
  collection_ids: collectionIdsSchema,
  collection_names: collectionNamesSchema,
  auto_fill: z
    .boolean()
    .default(false)
    .describe('为 true 时调用内置大模型补全缺失的音标与词形变化'),
})

const CreatePhraseInputSchema = z.object({
  text: z.string().trim().min(1).max(100).describe('英文短语'),
  translation: optionalText(1000, '中文释义'),
  examples: z.array(wordExampleInputSchema).max(20).optional().describe('短语例句列表'),
  collection_ids: collectionIdsSchema,
  collection_names: collectionNamesSchema,
  auto_fill: z
    .boolean()
    .default(false)
    .describe('为 true 时调用内置大模型自动补全缺失的中文释义与例句'),
})

const CreateSentenceInputSchema = z.object({
  text: z.string().trim().min(1).max(500).describe('英文句子'),
  translation: optionalText(1000, '整句中文翻译'),
  chunks: sentenceChunksInputSchema,
  units: z
    .array(unitInputSchema)
    .max(100)
    .optional()
    .describe('练习单元列表。通常不传，auto_fill=true 时自动生成。'),
  collection_ids: collectionIdsSchema,
  collection_names: collectionNamesSchema,
  auto_fill: z
    .boolean()
    .default(false)
    .describe(
      '为 true 时调用分词服务与内置大模型自动补全分块（chunks/units）、整句翻译与分块翻译。'
    ),
})

type CreateWordInput = z.infer<typeof CreateWordInputSchema>
type CreatePhraseInput = z.infer<typeof CreatePhraseInputSchema>
type CreateSentenceInput = z.infer<typeof CreateSentenceInputSchema>

const normalizeOptional = (value: string | null | undefined): string | null | undefined => {
  if (value === undefined) {
    return undefined
  }
  if (value === null) {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

const normalizeExamples = (
  examples: z.infer<typeof wordExampleInputSchema>[] | null | undefined
): AppWordExample[] | null | undefined => {
  if (examples === undefined) {
    return undefined
  }
  if (examples === null) {
    return null
  }
  return examples.map((example) => ({
    sentence: example.sentence.trim(),
    translation: normalizeOptional(example.translation) ?? null,
  }))
}

const resolveCollectionIds = async (
  deps: Pick<McpToolDeps, 'queryAppCollections' | 'queryPublicAppCollections'>,
  auth: McpAuthContext,
  collectionIds: string[] | undefined,
  collectionNames: string[] | undefined
): Promise<string[]> => {
  const resolved = new Set<string>()
  if (auth.kind === 'super') {
    const publicCollections = await deps.queryPublicAppCollections()
    const publicIds = new Set(publicCollections.map((collection) => collection.id))
    for (const id of collectionIds ?? []) {
      const trimmed = id.trim()
      if (!publicIds.has(trimmed)) {
        throw new ResponseError(`集合「${trimmed}」不存在或不是公共集合。`, 404)
      }
      resolved.add(trimmed)
    }
    for (const name of collectionNames ?? []) {
      const target = name.trim().toLowerCase()
      const matched = publicCollections.find(
        (collection) =>
          collection.role === 'public' && collection.name.trim().toLowerCase() === target
      )
      if (!matched) {
        const available =
          publicCollections.map((collection) => collection.name).join('、') || '（无）'
        throw new ResponseError(`公共集合「${name}」不存在。可用公共集合：${available}`, 404)
      }
      resolved.add(matched.id)
    }
    return Array.from(resolved)
  }

  const userId = auth.userId
  for (const id of collectionIds ?? []) {
    resolved.add(id.trim())
  }
  if (collectionNames && collectionNames.length > 0) {
    const collections = await deps.queryAppCollections(userId)
    const owned = collections.filter((collection) => collection.role === 'owner')
    for (const name of collectionNames) {
      const target = name.trim().toLowerCase()
      const matched = owned.find((collection) => collection.name.trim().toLowerCase() === target)
      if (!matched) {
        const available = owned.map((collection) => collection.name).join('、') || '（无）'
        throw new ResponseError(
          `集合「${name}」不存在或你不是该集合的创建者。可用集合：${available}`,
          404
        )
      }
      resolved.add(matched.id)
    }
  }
  return Array.from(resolved)
}

const computeChunkBounds = (text: string, chunkTexts: string[]) => {
  const result: { start_char: number | null; end_char: number | null }[] = []
  let cursor = 0
  for (const chunkText of chunkTexts) {
    const index = text.indexOf(chunkText, cursor)
    if (index === -1) {
      result.push({ start_char: null, end_char: null })
      continue
    }
    cursor = index + chunkText.length
    result.push({ start_char: index, end_char: cursor })
  }
  return result
}

const normalizeChunks = (
  text: string,
  chunks: z.infer<typeof sentenceChunksInputSchema>
): AppChunk[] | undefined => {
  if (chunks === undefined) {
    return undefined
  }
  if (chunks.length > 0 && typeof chunks[0] === 'string') {
    const chunkTexts = (chunks as string[]).map((chunk) => chunk.trim())
    const bounds = computeChunkBounds(text, chunkTexts)
    return chunkTexts.map((chunkText, index) =>
      AppChunkSchema.parse({
        index,
        text: chunkText,
        translation: null,
        role: 'other',
        role_label: '其他',
        start_char: bounds[index]?.start_char ?? null,
        end_char: bounds[index]?.end_char ?? null,
      })
    )
  }
  const chunkObjects = chunks as z.infer<typeof sentenceChunkObjectInputSchema>[]
  return chunkObjects.map((chunk, index) =>
    AppChunkSchema.parse({
      index: chunk.index ?? index,
      text: chunk.text.trim(),
      translation: normalizeOptional(chunk.translation) ?? null,
      role: chunk.role?.trim() || 'other',
      role_label: chunk.role_label?.trim() || '其他',
      start_char: chunk.start_char ?? null,
      end_char: chunk.end_char ?? null,
    })
  )
}

const normalizeUnits = (
  units: z.infer<typeof unitInputSchema>[] | undefined
): AppUnit[] | undefined => {
  if (units === undefined) {
    return undefined
  }
  return units.map((unit) =>
    AppUnitSchema.parse({
      index: unit.index,
      text: unit.text,
      kind: unit.kind,
      sentence_index: unit.sentence_index ?? 0,
      chunk_indexes: unit.chunk_indexes ?? [],
    })
  )
}

export interface McpToolDeps {
  createAppContent: typeof createAppContent
  createPublicAppContent: typeof createPublicAppContent
  createPublicAppCollection: typeof createPublicAppCollection
  queryAppCollection: typeof queryAppCollection
  queryAppCollections: typeof queryAppCollections
  queryPublicAppCollections: typeof queryPublicAppCollections
  queryAppContents: typeof queryAppContents
  queryCommunityContents: typeof queryCommunityContents
  generateWordDetails: typeof generateWordDetails
  previewAppChunks: typeof previewAppChunks
  translateSentence: typeof translateSentence
  logger: Pick<typeof logger, 'error'>
}

const defaultDeps: McpToolDeps = {
  createAppContent,
  createPublicAppContent,
  createPublicAppCollection,
  queryAppCollection,
  queryAppCollections,
  queryPublicAppCollections,
  queryAppContents,
  queryCommunityContents,
  generateWordDetails,
  previewAppChunks,
  translateSentence,
  logger,
}

export interface McpToolDefinition {
  name: string
  description: string
  schema: z.ZodTypeAny
  execute: (auth: McpAuthContext, input: any, deps: McpToolDeps) => Promise<unknown>
}

const createContentForAuth = async (
  deps: Pick<McpToolDeps, 'createAppContent' | 'createPublicAppContent'>,
  auth: McpAuthContext,
  payload: CreateAppContentRequestData
): Promise<AppContentResponseData> => {
  if (auth.kind === 'super') {
    return deps.createPublicAppContent(payload)
  }
  return deps.createAppContent(auth.userId, payload)
}

const summarizeContent = (content: AppContentResponseData) => ({
  id: content.id,
  owner_id: content.owner_id,
  visibility: content.visibility,
  editable: content.editable,
  kind: content.kind,
  text: content.text,
  translation: content.translation,
  collections: content.collections,
  card: content.card,
  created_at: content.created_at,
  updated_at: content.updated_at,
})

export const createToolDefinitions = (): McpToolDefinition[] => [
  {
    name: 'list_collections',
    description:
      '列出内容集合（单词本/句库），返回集合 id、名称、角色与内容数量。普通凭证返回当前账号可访问的集合；SUPER_TOKEN 返回全部公共集合。创建内容前可先调用本工具获取 collection_ids 或确认 collection_names。',
    schema: ListCollectionsInputSchema,
    execute: async (auth, input: z.infer<typeof ListCollectionsInputSchema>, deps) => {
      const collections =
        auth.kind === 'super'
          ? await deps.queryPublicAppCollections()
          : await deps.queryAppCollections(auth.userId)
      return {
        ok: true,
        collections: collections.slice(0, input.limit).map((collection) => ({
          id: collection.id,
          name: collection.name,
          color: collection.color,
          role: collection.role,
          sentence_count: collection.sentence_count,
          word_count: collection.word_count,
        })),
      }
    },
  },
  {
    name: 'list_public_collections',
    description:
      '查询公共集合（单词本/句库），支持按名称搜索和 limit 限制数量。返回集合 id、名称、颜色、内容数量与更新时间。',
    schema: ListPublicCollectionsInputSchema,
    execute: async (_auth, input: z.infer<typeof ListPublicCollectionsInputSchema>, deps) => {
      const collections = await deps.queryPublicAppCollections()
      const keyword = input.query?.trim().toLowerCase()
      const matched = keyword
        ? collections.filter((collection) => collection.name.toLowerCase().includes(keyword))
        : collections
      const limited = matched.slice(0, input.limit)
      return {
        ok: true,
        count: limited.length,
        total: matched.length,
        collections: limited.map((collection) => ({
          id: collection.id,
          name: collection.name,
          color: collection.color,
          owner_id: collection.owner_id,
          role: collection.role,
          visibility: collection.visibility,
          add_count: collection.add_count,
          sentence_count: collection.sentence_count,
          word_count: collection.word_count,
          created_at: collection.created_at,
          updated_at: collection.updated_at,
        })),
      }
    },
  },
  {
    name: 'list_public_contents',
    description:
      '查询指定公共集合中的内容列表（单词/短语/句子）。可按 kind、query 过滤，并通过 limit 限制返回数量。',
    schema: ListPublicContentsInputSchema,
    execute: async (_auth, input: z.infer<typeof ListPublicContentsInputSchema>, deps) => {
      const collection = await deps.queryAppCollection(null, input.collection_id)
      if (!collection) {
        throw new ResponseError(`集合「${input.collection_id}」不存在或不是公共集合。`, 404)
      }
      const result = await deps.queryCommunityContents(null, {
        query: input.query,
        kind: input.kind,
        collection_id: collection.id,
        limit: input.limit,
        offset: 0,
      })
      return {
        ok: true,
        collection_id: collection.id,
        count: result.items.length,
        total: result.total,
        contents: result.items.map(summarizeContent),
      }
    },
  },
  {
    name: 'list_contents',
    description:
      '查询已有内容（单词/短语/句子），可按 kind、关键字 query、collection_id 过滤，用于查看或避免重复创建。普通凭证查询当前账号内容；SUPER_TOKEN 查询公共内容。',
    schema: ListContentsInputSchema,
    execute: async (auth, input: z.infer<typeof ListContentsInputSchema>, deps) => {
      let contents: AppContentResponseData[]
      if (auth.kind === 'super') {
        const result = await deps.queryCommunityContents(null, {
          query: input.query,
          kind: input.kind,
          collection_id: input.collection_id,
          limit: input.limit,
          offset: 0,
        })
        contents = result.items
      } else {
        contents = await deps.queryAppContents(auth.userId, {
          kind: input.kind,
          query: input.query,
          collection_id: input.collection_id,
          scope: input.scope,
          limit: input.limit,
          offset: 0,
        })
      }
      return {
        ok: true,
        count: contents.length,
        contents: contents.map(summarizeContent),
      }
    },
  },
  {
    name: 'create_collection',
    description:
      '创建一个公共集合（单词本/句库）。仅 SUPER_TOKEN 可用，使用 SUPER_TOKEN 调用时无需提供用户 ID 和 Access Token。',
    schema: CreateCollectionInputSchema,
    execute: async (auth, input: CreateCollectionInput, deps) => {
      if (auth.kind !== 'super') {
        throw new ResponseError('创建公共集合需要 SUPER_TOKEN。', 403)
      }
      const collection = await deps.createPublicAppCollection(input)
      return { ok: true, collection }
    },
  },
  {
    name: 'create_word',
    description:
      '创建一个英文单词内容。必须按词性提供 senses：每个词性对应一个 translation，并可包含该词性下的 phrases（每个短语包含翻译和例句）。可附带音标、词形变化，并可加入一个或多个集合。普通凭证创建私有内容；SUPER_TOKEN 创建公共内容（需使用公共集合）。',
    schema: CreateWordInputSchema,
    execute: async (auth, input: CreateWordInput, deps) => {
      const collectionIds = await resolveCollectionIds(
        deps,
        auth,
        input.collection_ids,
        input.collection_names
      )
      const text = input.text.trim()
      let phonetic = normalizeOptional(input.phonetic)
      let inflections = input.inflections

      if (input.auto_fill) {
        const needPhonetic = !phonetic
        const needInflections = !inflections || inflections.length === 0
        if (needPhonetic || needInflections) {
          const details = await deps.generateWordDetails(text, 'word', {
            phonetic: needPhonetic,
            meaning: false,
            inflections: needInflections,
            collocations: false,
          })
          if (needPhonetic && details.phonetic) {
            phonetic = details.phonetic
          }
          if (needInflections && details.inflections.length > 0) {
            inflections = details.inflections
          }
        }
      }

      const senses = input.senses.map((sense) => ({
        upos: sense.upos,
        translation: sense.translation,
        phrases: (sense.phrases ?? []).map((phrase) => ({
          phrase: phrase.phrase,
          translation: phrase.translation,
          examples: normalizeExamples(phrase.examples) ?? [],
        })),
      }))
      const translation = senses.map((sense) => sense.translation).join('；')
      const payload = CreateAppContentRequestData.parse({
        kind: 'word',
        text,
        translation,
        collection_ids: collectionIds,
        phonetic,
        senses,
        language: normalizeOptional(input.language),
        inflections: inflections
          ? inflections.map((item) => ({ label: item.label, form: item.form }))
          : undefined,
      })
      const content = await createContentForAuth(deps, auth, payload)
      return { ok: true, content }
    },
  },
  {
    name: 'create_phrase',
    description:
      '创建一个英文短语内容，可附带中文释义与例句，并可加入一个或多个集合。auto_fill=true 时调用内置大模型补全缺失的释义和例句；指定 collection_names 时会按集合名称解析集合。普通凭证创建私有内容；SUPER_TOKEN 创建公共内容。',
    schema: CreatePhraseInputSchema,
    execute: async (auth, input: CreatePhraseInput, deps) => {
      const collectionIds = await resolveCollectionIds(
        deps,
        auth,
        input.collection_ids,
        input.collection_names
      )
      const text = input.text.trim()
      let translation = normalizeOptional(input.translation)
      let examples = input.examples

      if (input.auto_fill) {
        const needMeaning = !translation
        const needExamples = !examples || examples.length === 0
        if (needMeaning || needExamples) {
          const details = await deps.generateWordDetails(text, 'phrase', {
            meaning: needMeaning,
            examples: needExamples,
            example_limit: 5,
          })
          if (needMeaning && details.meaning) {
            translation = details.meaning
          }
          if (needExamples && details.examples.length > 0) {
            examples = details.examples.map((example) => ({
              sentence: example.sentence,
              translation: example.translation,
            }))
          }
        }
      }

      const payload = CreateAppContentRequestData.parse({
        kind: 'phrase',
        text,
        translation,
        collection_ids: collectionIds,
        examples: normalizeExamples(examples),
      })
      const content = await createContentForAuth(deps, auth, payload)
      return { ok: true, content }
    },
  },
  {
    name: 'create_sentence',
    description:
      '创建一个英文句子内容，可附带中文翻译与分块（chunks/units），并可加入一个或多个集合。auto_fill=true 时会调用分词服务自动生成分块与练习单元，并调用内置大模型补全整句翻译和分块翻译。普通凭证创建私有内容；SUPER_TOKEN 创建公共内容。',
    schema: CreateSentenceInputSchema,
    execute: async (auth, input: CreateSentenceInput, deps) => {
      const collectionIds = await resolveCollectionIds(
        deps,
        auth,
        input.collection_ids,
        input.collection_names
      )
      const text = input.text.trim()
      let translation = normalizeOptional(input.translation)
      let chunks = normalizeChunks(text, input.chunks)
      let units = normalizeUnits(input.units)

      if (input.auto_fill) {
        const missingStructure = !chunks || chunks.length === 0 || !units || units.length === 0
        if (missingStructure) {
          const manualParts =
            chunks && chunks.length > 0 ? chunks.map((chunk) => chunk.text) : undefined
          const preview = await deps.previewAppChunks({ text, chunks: manualParts })
          chunks = preview.chunks.map((chunk) => AppChunkSchema.parse(chunk))
          units = preview.units.map((unit) => AppUnitSchema.parse(unit))
        }

        const needTranslation = !translation
        const needChunkTranslation =
          !!chunks &&
          chunks.length > 0 &&
          chunks.some((chunk) => !chunk.translation || !chunk.translation.trim())
        if ((needTranslation || needChunkTranslation) && chunks && chunks.length > 0) {
          const result = await deps.translateSentence(
            text,
            chunks.map((chunk) => chunk.text)
          )
          if (needTranslation) {
            translation = result.translation
          }
          chunks = chunks.map((chunk, index) => {
            const existing = chunk.translation?.trim()
            return {
              ...chunk,
              translation: existing || result.chunk_translations[index] || null,
            }
          })
        } else if (needTranslation) {
          throw badRequestError('无法为空内容自动翻译：分词结果为空。')
        }
      }

      const payload = CreateAppContentRequestData.parse({
        kind: 'sentence',
        text,
        translation,
        collection_ids: collectionIds,
        chunks,
        units,
      })
      const content = await createContentForAuth(deps, auth, payload)
      return { ok: true, content }
    },
  },
]

export type McpRuntimeToolDefinition = Omit<McpToolDefinition, 'execute'> & {
  execute: (auth: McpAuthContext, input: any) => Promise<unknown>
}

export interface McpToolRuntime {
  definitions: McpRuntimeToolDefinition[]
  getTool: (name: string) => McpRuntimeToolDefinition | undefined
}

export const createToolRuntime = (overrides: Partial<McpToolDeps> = {}): McpToolRuntime => {
  const deps: McpToolDeps = { ...defaultDeps, ...overrides }
  const definitions: McpRuntimeToolDefinition[] = createToolDefinitions().map((definition) => ({
    ...definition,
    execute: (auth: McpAuthContext, input: unknown) => definition.execute(auth, input, deps),
  }))
  const byName = new Map(definitions.map((definition) => [definition.name, definition]))
  return {
    definitions,
    getTool: (name) => byName.get(name),
  }
}

export const formatZodError = (error: z.ZodError): string => {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}：` : ''
      return `${path}${issue.message}`
    })
    .join('；')
}

export type ToolRunOutcome =
  | { isError: false; result: unknown; error?: undefined }
  | { isError: true; error: { code: string; message: string }; result?: undefined }

const responseErrorCode = (error: ResponseError): string => {
  if (error.statusCode === 400) {
    return 'BAD_REQUEST'
  }
  if (error.statusCode === 401) {
    return 'UNAUTHORIZED'
  }
  if (error.statusCode === 403) {
    return 'FORBIDDEN'
  }
  if (error.statusCode === 404) {
    if (error.message.startsWith('集合「')) {
      return 'COLLECTION_NOT_FOUND'
    }
    return 'NOT_FOUND'
  }
  if (error.statusCode === 409) {
    return 'CONFLICT'
  }
  return 'INTERNAL_ERROR'
}

export const runToolSafely = async (
  runtime: McpToolRuntime,
  auth: McpAuthContext,
  name: string,
  args: unknown,
  deps: Pick<McpToolDeps, 'logger'> = defaultDeps
): Promise<ToolRunOutcome> => {
  const tool = runtime.getTool(name)
  if (!tool) {
    return {
      isError: true,
      error: { code: 'TOOL_NOT_FOUND', message: `未知工具：${name}` },
    }
  }
  const parsed = tool.schema.safeParse(args ?? {})
  if (!parsed.success) {
    return {
      isError: true,
      error: { code: 'INVALID_ARGUMENTS', message: formatZodError(parsed.error) },
    }
  }
  try {
    const result = await tool.execute(auth, parsed.data)
    return { isError: false, result }
  } catch (error) {
    if (error instanceof ResponseError) {
      return {
        isError: true,
        error: { code: responseErrorCode(error), message: error.message },
      }
    }
    if (error instanceof z.ZodError) {
      return {
        isError: true,
        error: { code: 'INVALID_ARGUMENTS', message: formatZodError(error) },
      }
    }
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: string }).code
      if (code === '23505') {
        return {
          isError: true,
          error: { code: 'CONFLICT', message: '数据已存在，请勿重复创建。' },
        }
      }
    }
    deps.logger.error({ err: error, tool: name }, 'mcp tool failed')
    return {
      isError: true,
      error: {
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '服务器内部错误',
      },
    }
  }
}

export const toolInputJsonSchema = (schema: z.ZodTypeAny) => {
  const jsonSchema = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>
  delete jsonSchema.$schema
  return jsonSchema
}
