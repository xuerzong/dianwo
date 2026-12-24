import { and, asc, eq, inArray, ne, notExists, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import type {
  CreateAppContentRequestData,
  AppContentKind,
  AppContentMeta,
  AppContentMetaPatch,
  AppContentResponseData,
  AppWordCollocation,
  AppWordExample,
  AppWordInflection,
  RecordAppContentPracticeRequestData,
  UpdateAppContentRequestData,
} from '@/lib/schemas/app'
import { duplicateInCollectionError, badRequestError, notFoundError } from '@/lib/error/response'
import {
  appTextHash,
  emptyAppMeta,
  normalizeAppMeta,
  normalizeUpos,
  normalizeWordSenses,
  normalizeAppWhitespace,
  normalizeOptionalText,
} from '@/lib/utils/app'
import { nowDate, toIsoString } from '@/lib/utils/date'
import { createId } from '@/lib/id'
import { contentIdsInCollection, queryAppContent } from '../queries/contents'
import { findOwnedCollection } from './collections'
import { recordSyncTombstone } from './sync'

type ContentRow = typeof dbSchema.appContents.$inferSelect

export const normalizeCollectionIds = (ids: (string | null | undefined)[] | null | undefined) => {
  const result: string[] = []
  for (const id of ids ?? []) {
    if (id && !result.includes(id)) {
      result.push(id)
    }
  }
  return result
}

export const ensureCollectionsOwned = async (userId: string, collectionIds: string[]) => {
  for (const collectionId of collectionIds) {
    const collection = await findOwnedCollection(userId, collectionId)
    if (!collection) {
      throw notFoundError('集合不存在。')
    }
  }
}

const ensureContentCollections = async (ownerId: string | null, collectionIds: string[]) => {
  if (ownerId) {
    await ensureCollectionsOwned(ownerId, collectionIds)
    return
  }
  await ensurePublicCollections(collectionIds)
}

const assertNoDuplicateInCollections = async (
  kind: AppContentKind,
  collectionIds: string[],
  textHash: string,
  text: string,
  excludeId?: string
) => {
  for (const collectionId of collectionIds) {
    const duplicate = await findContentInCollection(kind, collectionId, textHash, excludeId)
    if (duplicate) {
      throw duplicateInCollectionError(kind, text)
    }
  }
}

export const ensurePublicCollections = async (collectionIds: string[]) => {
  if (collectionIds.length === 0) {
    return
  }
  const rows = await db
    .select({ id: dbSchema.appCollections.id })
    .from(dbSchema.appCollections)
    .where(
      and(
        inArray(dbSchema.appCollections.id, collectionIds),
        eq(dbSchema.appCollections.visibility, 'public')
      )
    )
  if (rows.length !== collectionIds.length) {
    throw notFoundError('集合不存在或不是公共集合。')
  }
}

const loadContentCollectionIds = async (contentId: string): Promise<string[]> => {
  const rows = await db
    .select({ collectionId: dbSchema.appCollectionContents.collectionId })
    .from(dbSchema.appCollectionContents)
    .where(eq(dbSchema.appCollectionContents.contentId, contentId))
    .orderBy(
      asc(dbSchema.appCollectionContents.createdAt),
      asc(dbSchema.appCollectionContents.collectionId)
    )
  return rows.map((row) => row.collectionId)
}

const findContentRow = async (userId: string, contentId: string): Promise<ContentRow | null> => {
  const [row] = await db
    .select()
    .from(dbSchema.appContents)
    .where(and(eq(dbSchema.appContents.ownerId, userId), eq(dbSchema.appContents.id, contentId)))
    .limit(1)
  return row ?? null
}

const findContentRowById = async (contentId: string): Promise<ContentRow | null> => {
  const [row] = await db
    .select()
    .from(dbSchema.appContents)
    .where(eq(dbSchema.appContents.id, contentId))
    .limit(1)
  return row ?? null
}

const findOwnedReferenceCollectionIdsForSource = async (
  userId: string,
  sourceContentId: string,
  restrictTo?: string[]
): Promise<string[]> => {
  if (restrictTo && restrictTo.length === 0) {
    return []
  }
  const rows = await db
    .select({ id: dbSchema.appCollections.id })
    .from(dbSchema.appCollections)
    .innerJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.userId, userId),
        eq(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
    .innerJoin(
      dbSchema.appCollectionContents,
      and(
        eq(
          dbSchema.appCollectionContents.collectionId,
          dbSchema.appCollections.forkedFromCollectionId
        ),
        eq(dbSchema.appCollectionContents.contentId, sourceContentId)
      )
    )
    .where(
      and(
        eq(dbSchema.appCollections.forkMode, 'reference'),
        restrictTo ? inArray(dbSchema.appCollections.id, restrictTo) : undefined,
        notExists(
          db
            .select({ one: sql`1` })
            .from(dbSchema.appCollectionContentOverrides)
            .where(
              and(
                eq(dbSchema.appCollectionContentOverrides.collectionId, dbSchema.appCollections.id),
                eq(dbSchema.appCollectionContentOverrides.sourceContentId, sourceContentId)
              )
            )
        )
      )
    )
  return rows.map((row) => row.id)
}

const loadOwnedCollectionIds = async (
  userId: string,
  collectionIds: string[]
): Promise<string[]> => {
  if (collectionIds.length === 0) {
    return []
  }
  const rows = await db
    .select({ collectionId: dbSchema.appCollectionsToUsers.collectionId })
    .from(dbSchema.appCollectionsToUsers)
    .where(
      and(
        eq(dbSchema.appCollectionsToUsers.userId, userId),
        eq(dbSchema.appCollectionsToUsers.role, 'owner'),
        inArray(dbSchema.appCollectionsToUsers.collectionId, collectionIds)
      )
    )
  const owned = new Set(rows.map((row) => row.collectionId))
  return collectionIds.filter((collectionId) => owned.has(collectionId))
}

const findUserContentRow = async (userId: string, contentId: string) => {
  const [row] = await db
    .select()
    .from(dbSchema.appUserContents)
    .where(
      and(
        eq(dbSchema.appUserContents.userId, userId),
        eq(dbSchema.appUserContents.contentId, contentId)
      )
    )
    .limit(1)
  return row ?? null
}

const normalizeKind = (kind: string): AppContentKind => {
  if (kind === 'sentence' || kind === 'phrase') {
    return kind
  }
  return 'word'
}

const findContentInCollection = async (
  kind: AppContentKind,
  collectionId: string,
  textHash: string,
  excludeId?: string
): Promise<{ contentId: string } | null> => {
  const [row] = await db
    .select({ contentId: dbSchema.appContents.id })
    .from(dbSchema.appContents)
    .where(
      and(
        inArray(dbSchema.appContents.id, contentIdsInCollection(collectionId)),
        eq(dbSchema.appContents.kind, kind),
        eq(dbSchema.appContents.textHash, textHash),
        excludeId ? ne(dbSchema.appContents.id, excludeId) : undefined
      )
    )
    .limit(1)
  return row ?? null
}

type AppMetaInput = {
  meta?: AppContentMetaPatch
  phonetic?: string | null
  upos?: string | string[] | null
  senses?: AppContentMetaPatch['senses']
  language?: string | null
  generated_at?: Date | null
  inflections?: AppWordInflection[] | null
  collocations?: AppWordCollocation[] | null
  examples?: AppWordExample[] | null
  chunks?: AppContentMeta['chunks'] | null
  units?: AppContentMeta['units'] | null
}

const META_PATCH_KEYS = [
  'phonetic',
  'upos',
  'senses',
  'language',
  'generated_at',
  'inflections',
  'collocations',
  'examples',
  'chunks',
  'units',
] as const

const getMetaPatch = (data: AppMetaInput): AppContentMetaPatch => {
  const patch: AppContentMetaPatch = { ...(data.meta ?? {}) }
  for (const key of META_PATCH_KEYS) {
    if (data[key] !== undefined) {
      patch[key] = data[key] as never
    }
  }
  return patch
}

const cloneChunks = (chunks: AppContentMeta['chunks']) => {
  return chunks.map((chunk) => ({ ...chunk }))
}

const requireContent = async (userId: string | null, contentId: string, missingMessage: string) => {
  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw notFoundError(missingMessage)
  }
  return content
}

const insertCreatedContent = async (input: {
  ownerId: string | null
  visibility: 'private' | 'public'
  kind: AppContentKind
  text: string
  lemma: string | null
  textHash: string
  translation: string | null
  meta: AppContentMeta
  collectionIds: string[]
  now: Date
}) => {
  const [inserted] = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(dbSchema.appContents)
      .values({
        ownerId: input.ownerId,
        visibility: input.visibility,
        kind: input.kind,
        text: input.text,
        lemma: input.lemma,
        textHash: input.textHash,
        translation: input.translation,
        meta: input.meta,
      })
      .returning({ id: dbSchema.appContents.id })
    if (input.ownerId) {
      await tx.insert(dbSchema.appUserContents).values({
        userId: input.ownerId,
        contentId: created.id,
        createdAt: input.now,
        updatedAt: input.now,
      })
    }
    if (input.collectionIds.length > 0) {
      await tx.insert(dbSchema.appCollectionContents).values(
        input.collectionIds.map((collectionId) => ({
          collectionId,
          contentId: created.id,
          textHash: input.textHash,
          createdAt: input.now,
        }))
      )
    }
    return [created]
  })
  return requireContent(input.ownerId, inserted.id, '内容创建失败。')
}

const persistUpdatedContent = async (input: {
  userId: string
  contentId: string
  text: string
  lemma: string | null
  textHash: string
  translation: string | null
  meta: AppContentMeta
  visibility: 'private' | 'public'
  textChanged: boolean
  nextCollectionIds: string[] | null
  now: Date
}) => {
  await db.transaction(async (tx) => {
    await tx
      .update(dbSchema.appContents)
      .set({
        text: input.text,
        lemma: input.lemma,
        textHash: input.textHash,
        translation: input.translation,
        meta: input.meta,
        visibility: input.visibility,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(dbSchema.appContents.ownerId, input.userId),
          eq(dbSchema.appContents.id, input.contentId)
        )
      )
    if (input.textChanged) {
      await tx
        .update(dbSchema.appCollectionContents)
        .set({ textHash: input.textHash })
        .where(eq(dbSchema.appCollectionContents.contentId, input.contentId))
    }
    if (input.nextCollectionIds !== null) {
      await tx
        .delete(dbSchema.appCollectionContents)
        .where(eq(dbSchema.appCollectionContents.contentId, input.contentId))
      if (input.nextCollectionIds.length > 0) {
        await tx.insert(dbSchema.appCollectionContents).values(
          input.nextCollectionIds.map((collectionId) => ({
            collectionId,
            contentId: input.contentId,
            textHash: input.textHash,
            createdAt: input.now,
          }))
        )
      }
      const keptCollectionIds = new Set(input.nextCollectionIds)
      const overrideRows = await tx
        .select({
          collectionId: dbSchema.appCollectionContentOverrides.collectionId,
        })
        .from(dbSchema.appCollectionContentOverrides)
        .where(eq(dbSchema.appCollectionContentOverrides.contentId, input.contentId))
      const removedCollectionIds = overrideRows
        .map((row) => row.collectionId)
        .filter((collectionId) => !keptCollectionIds.has(collectionId))
      if (removedCollectionIds.length > 0) {
        await tx
          .update(dbSchema.appCollectionContentOverrides)
          .set({
            contentId: null,
            updatedAt: input.now,
          })
          .where(
            and(
              inArray(dbSchema.appCollectionContentOverrides.collectionId, removedCollectionIds),
              eq(dbSchema.appCollectionContentOverrides.contentId, input.contentId)
            )
          )
      }
    }
  })
  return requireContent(input.userId, input.contentId, '内容不存在。')
}

const applyMetaPatch = (current: AppContentMeta, patch: AppContentMetaPatch): AppContentMeta => {
  const next: AppContentMeta = {
    ...current,
    inflections: [...current.inflections],
    collocations: [...current.collocations],
    examples: [...current.examples],
    chunks: cloneChunks(current.chunks),
    units: [...current.units],
  }
  if (patch.language !== undefined) {
    next.language = normalizeOptionalText(patch.language) ?? 'en'
  }
  if (patch.phonetic !== undefined) {
    next.phonetic = normalizeOptionalText(patch.phonetic)
  }
  if (patch.upos !== undefined) {
    next.upos = normalizeUpos(patch.upos)
  }
  if (patch.senses !== undefined) {
    next.senses = normalizeWordSenses(patch.senses ?? [])
  }
  if (patch.generated_at !== undefined) {
    next.generated_at = patch.generated_at ? toIsoString(patch.generated_at) : null
  }
  if (patch.inflections !== undefined) {
    next.inflections = [...(patch.inflections ?? [])]
  }
  if (patch.collocations !== undefined) {
    next.collocations = [...(patch.collocations ?? [])]
  }
  if (patch.examples !== undefined) {
    next.examples = [...(patch.examples ?? [])]
  }
  if (patch.chunks !== undefined) {
    next.chunks = cloneChunks(patch.chunks ?? [])
  }
  if (patch.units !== undefined) {
    next.units = [...(patch.units ?? [])]
  }
  return next
}

const applyChunkTranslations = (
  chunks: AppContentMeta['chunks'],
  values: (string | null)[] | null | undefined
): AppContentMeta['chunks'] => {
  if (!values || values.length !== chunks.length) {
    return chunks
  }
  return chunks.map((chunk, index) => ({
    ...chunk,
    translation: normalizeOptionalText(values[index]),
  }))
}

const hasLexicalDetails = (translation: string | null | undefined, patch: AppContentMetaPatch) => {
  return (
    (translation !== undefined && translation !== null) ||
    (patch.phonetic !== undefined && patch.phonetic !== null) ||
    (patch.upos !== undefined && patch.upos !== null) ||
    (patch.senses !== undefined && patch.senses !== null) ||
    (patch.language !== undefined && patch.language !== null) ||
    (patch.inflections !== undefined && patch.inflections !== null) ||
    (patch.collocations !== undefined && patch.collocations !== null) ||
    (patch.examples !== undefined && patch.examples !== null)
  )
}

const createAppLexicalContent = async (
  ownerId: string | null,
  kind: 'word' | 'phrase',
  data: CreateAppContentRequestData
): Promise<AppContentResponseData> => {
  const text = data.text.trim()
  if (!text || Array.from(text).length > 100) {
    throw badRequestError('单词长度需在 1 到 100 个字符之间。')
  }
  const collectionIds = normalizeCollectionIds(data.collection_ids)
  await ensureContentCollections(ownerId, collectionIds)

  const patch = getMetaPatch(data)
  let translation = normalizeOptionalText(data.translation)
  const details = hasLexicalDetails(data.translation, patch)
  const textHash = appTextHash(text)
  const now = nowDate()
  await assertNoDuplicateInCollections(kind, collectionIds, textHash, text)

  const meta = emptyAppMeta()
  meta.language =
    patch.language !== undefined && patch.language !== null
      ? (normalizeOptionalText(patch.language) ?? 'en')
      : 'en'
  if (patch.phonetic !== undefined && patch.phonetic !== null) {
    meta.phonetic = normalizeOptionalText(patch.phonetic)
  }
  if (patch.upos !== undefined && patch.upos !== null) {
    meta.upos = normalizeUpos(patch.upos)
  }
  if (patch.senses !== undefined && patch.senses !== null) {
    meta.senses = normalizeWordSenses(patch.senses)
  }
  if (!translation && meta.senses.length > 0) {
    translation = meta.senses.map((sense) => sense.translation).join('；')
  }
  if (patch.generated_at !== undefined && patch.generated_at !== null) {
    meta.generated_at = toIsoString(patch.generated_at)
  } else if (details) {
    meta.generated_at = toIsoString(now)
  }
  meta.inflections = [...(patch.inflections ?? [])]
  meta.collocations = [...(patch.collocations ?? [])]
  meta.examples = [...(patch.examples ?? [])]
  meta.chunks = cloneChunks(patch.chunks ?? [])
  meta.units = [...(patch.units ?? [])]

  return insertCreatedContent({
    ownerId,
    visibility: ownerId ? (data.visibility ?? 'private') : 'public',
    kind,
    text,
    lemma: text.toLowerCase(),
    textHash,
    translation,
    meta,
    collectionIds,
    now,
  })
}

const createAppSentenceContent = async (
  ownerId: string | null,
  data: CreateAppContentRequestData
): Promise<AppContentResponseData> => {
  const text = normalizeAppWhitespace(data.text)
  if (!text || Array.from(text).length > 500) {
    throw badRequestError('句子长度需在 1 到 500 个字符之间。')
  }
  const collectionIds = normalizeCollectionIds(data.collection_ids)
  await ensureContentCollections(ownerId, collectionIds)

  const textHash = appTextHash(text)
  await assertNoDuplicateInCollections('sentence', collectionIds, textHash, text)

  const patch = getMetaPatch(data)
  const chunks = applyChunkTranslations(cloneChunks(patch.chunks ?? []), data.chunk_translations)
  const meta = emptyAppMeta()
  meta.chunks = chunks
  meta.units = [...(patch.units ?? [])]
  const now = nowDate()

  return insertCreatedContent({
    ownerId,
    visibility: ownerId ? (data.visibility ?? 'private') : 'public',
    kind: 'sentence',
    text,
    lemma: null,
    textHash,
    translation: normalizeOptionalText(data.translation),
    meta,
    collectionIds,
    now,
  })
}

export const createPublicAppContent = async (
  data: CreateAppContentRequestData
): Promise<AppContentResponseData> => {
  if (data.kind === 'sentence') {
    return createAppSentenceContent(null, data)
  }
  return createAppLexicalContent(null, data.kind, data)
}

export const createAppContent = async (
  userId: string,
  data: CreateAppContentRequestData
): Promise<AppContentResponseData> => {
  if (data.kind === 'sentence') {
    return createAppSentenceContent(userId, data)
  }
  return createAppLexicalContent(userId, data.kind, data)
}

type PreparedContentUpdate = {
  text: string
  lemma: string | null
  textHash: string
  translation: string | null
  meta: AppContentMeta
  textChanged: boolean
}

const prepareSentenceUpdate = async (
  existing: ContentRow,
  data: UpdateAppContentRequestData,
  nextText: string,
  targetCollectionIds: string[],
  collectionsChanged: boolean,
  excludeId: string
): Promise<PreparedContentUpdate> => {
  const textChanged = nextText !== existing.text
  const nextTextHash = textChanged ? appTextHash(nextText) : existing.textHash

  if (textChanged || collectionsChanged) {
    await assertNoDuplicateInCollections(
      'sentence',
      targetCollectionIds,
      nextTextHash,
      nextText,
      excludeId
    )
  }

  let nextTranslation = existing.translation
  if (data.translation !== undefined) {
    nextTranslation = normalizeOptionalText(data.translation)
  } else if (textChanged) {
    nextTranslation = null
  }

  const patch = getMetaPatch(data)
  const nextMeta = normalizeAppMeta(existing.meta)
  if (patch.chunks !== undefined) {
    nextMeta.chunks = cloneChunks(patch.chunks ?? [])
  }
  if (patch.units !== undefined) {
    nextMeta.units = [...(patch.units ?? [])]
  }
  if (data.chunk_translations !== undefined) {
    nextMeta.chunks = applyChunkTranslations(nextMeta.chunks, data.chunk_translations)
  }

  return {
    text: nextText,
    lemma: existing.lemma,
    textHash: nextTextHash,
    translation: nextTranslation,
    meta: nextMeta,
    textChanged,
  }
}

const prepareLexicalUpdate = async (
  existing: ContentRow,
  data: UpdateAppContentRequestData,
  nextText: string,
  targetCollectionIds: string[],
  collectionsChanged: boolean,
  excludeId: string
): Promise<PreparedContentUpdate> => {
  const textChanged = nextText !== existing.text
  const nextTextHash = textChanged ? appTextHash(nextText) : existing.textHash

  if (textChanged || collectionsChanged) {
    await assertNoDuplicateInCollections(
      normalizeKind(existing.kind),
      targetCollectionIds,
      nextTextHash,
      nextText,
      excludeId
    )
  }

  const patch = getMetaPatch(data)
  const nextMeta = applyMetaPatch(normalizeAppMeta(existing.meta), patch)
  const nextTranslation =
    data.translation !== undefined ? normalizeOptionalText(data.translation) : existing.translation
  const nextLemma = textChanged ? nextText.toLowerCase() : existing.lemma
  return {
    text: nextText,
    lemma: nextLemma,
    textHash: nextTextHash,
    translation: nextTranslation,
    meta: nextMeta,
    textChanged,
  }
}

const resolveUpdatedText = (existing: ContentRow, data: UpdateAppContentRequestData): string => {
  let nextText = existing.text
  if (data.text === undefined) {
    return nextText
  }
  if (existing.kind === 'sentence') {
    nextText = normalizeAppWhitespace(data.text)
    if (!nextText || Array.from(nextText).length > 500) {
      throw badRequestError('句子长度需在 1 到 500 个字符之间。')
    }
  } else {
    nextText = data.text.trim()
    if (!nextText || Array.from(nextText).length > 100) {
      throw badRequestError('单词长度需在 1 到 100 个字符之间。')
    }
  }
  return nextText
}

const updateOwnedAppContent = async (
  userId: string,
  existing: ContentRow,
  data: UpdateAppContentRequestData,
  nextText: string,
  nextCollectionIds: string[] | null
): Promise<AppContentResponseData> => {
  const targetCollectionIds = nextCollectionIds ?? (await loadContentCollectionIds(existing.id))
  const collectionsChanged = nextCollectionIds !== null
  const prepared =
    existing.kind === 'sentence'
      ? await prepareSentenceUpdate(
          existing,
          data,
          nextText,
          targetCollectionIds,
          collectionsChanged,
          existing.id
        )
      : await prepareLexicalUpdate(
          existing,
          data,
          nextText,
          targetCollectionIds,
          collectionsChanged,
          existing.id
        )
  return persistUpdatedContent({
    userId,
    contentId: existing.id,
    ...prepared,
    visibility: (data.visibility ?? existing.visibility) as 'private' | 'public',
    nextCollectionIds,
    now: nowDate(),
  })
}

const cloneReferencedContentForUpdate = async (
  userId: string,
  source: ContentRow,
  data: UpdateAppContentRequestData,
  nextText: string,
  targetCollectionIds: string[],
  targetReferenceCollectionIds: string[]
): Promise<AppContentResponseData> => {
  const prepared =
    source.kind === 'sentence'
      ? await prepareSentenceUpdate(source, data, nextText, targetCollectionIds, true, source.id)
      : await prepareLexicalUpdate(source, data, nextText, targetCollectionIds, true, source.id)
  const cloneId = createId('dct')
  const now = nowDate()
  const visibility = data.visibility ?? 'private'

  await db.transaction(async (tx) => {
    await tx.insert(dbSchema.appContents).values({
      id: cloneId,
      ownerId: userId,
      visibility,
      kind: source.kind,
      text: prepared.text,
      lemma: prepared.lemma,
      textHash: prepared.textHash,
      translation: prepared.translation,
      meta: prepared.meta,
      createdAt: now,
      updatedAt: now,
    })
    if (targetCollectionIds.length > 0) {
      await tx.insert(dbSchema.appCollectionContents).values(
        targetCollectionIds.map((collectionId) => ({
          collectionId,
          contentId: cloneId,
          textHash: prepared.textHash,
          createdAt: now,
        }))
      )
    }
    for (const collectionId of targetReferenceCollectionIds) {
      await tx
        .insert(dbSchema.appCollectionContentOverrides)
        .values({
          collectionId,
          sourceContentId: source.id,
          contentId: cloneId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            dbSchema.appCollectionContentOverrides.collectionId,
            dbSchema.appCollectionContentOverrides.sourceContentId,
          ],
          set: {
            contentId: cloneId,
            updatedAt: now,
          },
        })
    }
    const movedUserContents = await tx
      .update(dbSchema.appUserContents)
      .set({
        contentId: cloneId,
        updatedAt: now,
      })
      .where(
        and(
          eq(dbSchema.appUserContents.userId, userId),
          eq(dbSchema.appUserContents.contentId, source.id)
        )
      )
      .returning({ contentId: dbSchema.appUserContents.contentId })
    if (movedUserContents.length === 0) {
      await tx
        .insert(dbSchema.appUserContents)
        .values({
          userId,
          contentId: cloneId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
    }
    await tx
      .update(dbSchema.appContentCards)
      .set({
        contentId: cloneId,
        updatedAt: now,
      })
      .where(
        and(
          eq(dbSchema.appContentCards.userId, userId),
          eq(dbSchema.appContentCards.contentId, source.id)
        )
      )
    await tx
      .update(dbSchema.appContentReviews)
      .set({ contentId: cloneId })
      .where(
        and(
          eq(dbSchema.appContentReviews.userId, userId),
          eq(dbSchema.appContentReviews.contentId, source.id)
        )
      )
  })

  return requireContent(userId, cloneId, '内容修改失败。')
}

export const updateAppContent = async (
  userId: string,
  contentId: string,
  data: UpdateAppContentRequestData
): Promise<AppContentResponseData> => {
  const existing = await findContentRow(userId, contentId)
  if (existing) {
    let nextCollectionIds: string[] | null = null
    if (data.collection_ids !== undefined) {
      nextCollectionIds = normalizeCollectionIds(data.collection_ids)
      await ensureCollectionsOwned(userId, nextCollectionIds)
    }
    const nextText = resolveUpdatedText(existing, data)
    return updateOwnedAppContent(userId, existing, data, nextText, nextCollectionIds)
  }

  const source = await findContentRowById(contentId)
  if (!source) {
    throw notFoundError('内容不存在。')
  }
  const requestedCollectionIds =
    data.collection_ids !== undefined ? normalizeCollectionIds(data.collection_ids) : null
  const requestedOwnedIds = requestedCollectionIds
    ? await loadOwnedCollectionIds(userId, requestedCollectionIds)
    : null
  const targetReferenceCollectionIds = await findOwnedReferenceCollectionIdsForSource(
    userId,
    contentId,
    requestedOwnedIds ?? undefined
  )
  if (targetReferenceCollectionIds.length === 0) {
    throw notFoundError('内容不存在。')
  }
  const nextText = resolveUpdatedText(source, data)
  const targetCollectionIds = requestedOwnedIds ?? targetReferenceCollectionIds
  return cloneReferencedContentForUpdate(
    userId,
    source,
    data,
    nextText,
    targetCollectionIds,
    targetReferenceCollectionIds
  )
}

export const deleteAppContent = async (userId: string, contentId: string) => {
  const [deleted] = await db
    .delete(dbSchema.appContents)
    .where(and(eq(dbSchema.appContents.ownerId, userId), eq(dbSchema.appContents.id, contentId)))
    .returning({ id: dbSchema.appContents.id, uid: dbSchema.appContents.uid })
  if (deleted) {
    if (deleted.uid) {
      await recordSyncTombstone(userId, 'content', deleted.uid)
    }
    return
  }

  const targetReferenceCollectionIds = await findOwnedReferenceCollectionIdsForSource(
    userId,
    contentId
  )
  if (targetReferenceCollectionIds.length === 0) {
    throw notFoundError('内容不存在。')
  }
  const now = nowDate()
  await db.transaction(async (tx) => {
    for (const collectionId of targetReferenceCollectionIds) {
      await tx
        .insert(dbSchema.appCollectionContentOverrides)
        .values({
          collectionId,
          sourceContentId: contentId,
          contentId: null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            dbSchema.appCollectionContentOverrides.collectionId,
            dbSchema.appCollectionContentOverrides.sourceContentId,
          ],
          set: {
            contentId: null,
            updatedAt: now,
          },
        })
    }
  })
}

export const recordAppContentPractice = async (
  userId: string,
  contentId: string,
  data: RecordAppContentPracticeRequestData
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw notFoundError('内容不存在。')
  }

  const existing = await findUserContentRow(userId, contentId)
  let bestAccuracy = existing?.bestAccuracy ?? null
  if (data.accuracy !== undefined && data.accuracy !== null) {
    const accuracy = Math.min(1, Math.max(0, data.accuracy))
    bestAccuracy = bestAccuracy === null ? accuracy : Math.max(bestAccuracy, accuracy)
  }
  const now = nowDate()
  await db
    .insert(dbSchema.appUserContents)
    .values({
      userId,
      contentId,
      practiceCount: 1,
      lastPracticedAt: now,
      bestAccuracy,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [dbSchema.appUserContents.userId, dbSchema.appUserContents.contentId],
      set: {
        practiceCount: sql`${dbSchema.appUserContents.practiceCount} + 1`,
        lastPracticedAt: now,
        bestAccuracy,
        updatedAt: now,
      },
    })

  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw notFoundError('内容不存在。')
  }
  return content
}
