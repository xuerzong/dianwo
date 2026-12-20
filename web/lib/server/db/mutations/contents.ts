import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm'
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
} from '@/lib/server/utils/app'
import { queryAppContent } from '../queries/contents'
import { findOwnedCollection } from './collections'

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
  userId: string | null,
  kind: AppContentKind,
  collectionId: string,
  textHash: string,
  excludeId?: string
): Promise<{ contentId: string } | null> => {
  const [row] = await db
    .select({ contentId: dbSchema.appCollectionContents.contentId })
    .from(dbSchema.appCollectionContents)
    .innerJoin(
      dbSchema.appContents,
      eq(dbSchema.appContents.id, dbSchema.appCollectionContents.contentId)
    )
    .where(
      and(
        userId
          ? eq(dbSchema.appContents.ownerId, userId)
          : eq(dbSchema.appContents.visibility, 'public'),
        eq(dbSchema.appContents.kind, kind),
        eq(dbSchema.appCollectionContents.collectionId, collectionId),
        eq(dbSchema.appCollectionContents.textHash, textHash),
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

const getMetaPatch = (data: AppMetaInput): AppContentMetaPatch => {
  const patch: AppContentMetaPatch = { ...(data.meta ?? {}) }
  if (data.phonetic !== undefined) {
    patch.phonetic = data.phonetic
  }
  if (data.upos !== undefined) {
    patch.upos = data.upos
  }
  if (data.senses !== undefined) {
    patch.senses = data.senses
  }
  if (data.language !== undefined) {
    patch.language = data.language
  }
  if (data.generated_at !== undefined) {
    patch.generated_at = data.generated_at
  }
  if (data.inflections !== undefined) {
    patch.inflections = data.inflections
  }
  if (data.collocations !== undefined) {
    patch.collocations = data.collocations
  }
  if (data.examples !== undefined) {
    patch.examples = data.examples
  }
  if (data.chunks !== undefined) {
    patch.chunks = data.chunks
  }
  if (data.units !== undefined) {
    patch.units = data.units
  }
  return patch
}

const cloneChunks = (chunks: AppContentMeta['chunks']) => {
  return chunks.map((chunk) => ({ ...chunk }))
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
    next.generated_at = patch.generated_at ? patch.generated_at.toISOString() : null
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
  if (ownerId) {
    await ensureCollectionsOwned(ownerId, collectionIds)
  } else {
    await ensurePublicCollections(collectionIds)
  }

  const patch = getMetaPatch(data)
  let translation = normalizeOptionalText(data.translation)
  const details = hasLexicalDetails(data.translation, patch)
  const textHash = appTextHash(text)
  const now = new Date()
  for (const collectionId of collectionIds) {
    const duplicate = await findContentInCollection(ownerId, kind, collectionId, textHash)
    if (duplicate) {
      throw duplicateInCollectionError(kind, text)
    }
  }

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
    meta.generated_at = patch.generated_at.toISOString()
  } else if (details) {
    meta.generated_at = now.toISOString()
  }
  meta.inflections = [...(patch.inflections ?? [])]
  meta.collocations = [...(patch.collocations ?? [])]
  meta.examples = [...(patch.examples ?? [])]
  meta.chunks = cloneChunks(patch.chunks ?? [])
  meta.units = [...(patch.units ?? [])]

  const [inserted] = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(dbSchema.appContents)
      .values({
        ownerId,
        visibility: ownerId ? (data.visibility ?? 'private') : 'public',
        kind,
        text,
        lemma: text.toLowerCase(),
        textHash,
        translation,
        meta,
      })
      .returning({ id: dbSchema.appContents.id })
    if (ownerId) {
      await tx.insert(dbSchema.appUserContents).values({
        userId: ownerId,
        contentId: created.id,
        createdAt: now,
        updatedAt: now,
      })
    }
    if (collectionIds.length > 0) {
      await tx.insert(dbSchema.appCollectionContents).values(
        collectionIds.map((collectionId) => ({
          collectionId,
          contentId: created.id,
          textHash,
          createdAt: now,
        }))
      )
    }
    return [created]
  })

  const content = await queryAppContent(ownerId, inserted.id)
  if (!content) {
    throw notFoundError('内容创建失败。')
  }
  return content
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
  if (ownerId) {
    await ensureCollectionsOwned(ownerId, collectionIds)
  } else {
    await ensurePublicCollections(collectionIds)
  }

  const textHash = appTextHash(text)
  for (const collectionId of collectionIds) {
    const duplicate = await findContentInCollection(ownerId, 'sentence', collectionId, textHash)
    if (duplicate) {
      throw duplicateInCollectionError('sentence', text)
    }
  }

  const patch = getMetaPatch(data)
  const chunks = applyChunkTranslations(cloneChunks(patch.chunks ?? []), data.chunk_translations)
  const meta = emptyAppMeta()
  meta.chunks = chunks
  meta.units = [...(patch.units ?? [])]
  const now = new Date()

  const [inserted] = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(dbSchema.appContents)
      .values({
        ownerId,
        visibility: ownerId ? (data.visibility ?? 'private') : 'public',
        kind: 'sentence',
        text,
        lemma: null,
        textHash,
        translation: normalizeOptionalText(data.translation),
        meta,
      })
      .returning({ id: dbSchema.appContents.id })
    if (ownerId) {
      await tx.insert(dbSchema.appUserContents).values({
        userId: ownerId,
        contentId: created.id,
        createdAt: now,
        updatedAt: now,
      })
    }
    if (collectionIds.length > 0) {
      await tx.insert(dbSchema.appCollectionContents).values(
        collectionIds.map((collectionId) => ({
          collectionId,
          contentId: created.id,
          textHash,
          createdAt: now,
        }))
      )
    }
    return [created]
  })

  const content = await queryAppContent(ownerId, inserted.id)
  if (!content) {
    throw notFoundError('内容创建失败。')
  }
  return content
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

const updateAppSentenceContent = async (
  userId: string,
  existing: ContentRow,
  data: UpdateAppContentRequestData,
  nextText: string,
  nextCollectionIds: string[] | null
): Promise<AppContentResponseData> => {
  const textChanged = nextText !== existing.text
  const collectionsChanged = nextCollectionIds !== null
  const nextTextHash = textChanged ? appTextHash(nextText) : existing.textHash

  if (textChanged || collectionsChanged) {
    const targetCollectionIds = nextCollectionIds ?? (await loadContentCollectionIds(existing.id))
    for (const collectionId of targetCollectionIds) {
      const duplicate = await findContentInCollection(
        userId,
        'sentence',
        collectionId,
        nextTextHash,
        existing.id
      )
      if (duplicate) {
        throw duplicateInCollectionError('sentence', nextText)
      }
    }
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

  const now = new Date()
  await db.transaction(async (tx) => {
    await tx
      .update(dbSchema.appContents)
      .set({
        text: nextText,
        textHash: nextTextHash,
        translation: nextTranslation,
        meta: nextMeta,
        visibility: data.visibility ?? existing.visibility,
        updatedAt: now,
      })
      .where(
        and(eq(dbSchema.appContents.ownerId, userId), eq(dbSchema.appContents.id, existing.id))
      )
    if (textChanged) {
      await tx
        .update(dbSchema.appCollectionContents)
        .set({ textHash: nextTextHash })
        .where(eq(dbSchema.appCollectionContents.contentId, existing.id))
    }
    if (nextCollectionIds !== null) {
      await tx
        .delete(dbSchema.appCollectionContents)
        .where(eq(dbSchema.appCollectionContents.contentId, existing.id))
      if (nextCollectionIds.length > 0) {
        await tx.insert(dbSchema.appCollectionContents).values(
          nextCollectionIds.map((collectionId) => ({
            collectionId,
            contentId: existing.id,
            textHash: nextTextHash,
            createdAt: now,
          }))
        )
      }
    }
  })

  const content = await queryAppContent(userId, existing.id)
  if (!content) {
    throw notFoundError('内容不存在。')
  }
  return content
}

const updateAppLexicalContent = async (
  userId: string,
  existing: ContentRow,
  data: UpdateAppContentRequestData,
  nextText: string,
  nextCollectionIds: string[] | null
): Promise<AppContentResponseData> => {
  const textChanged = nextText !== existing.text
  const nextTextHash = textChanged ? appTextHash(nextText) : existing.textHash

  if (textChanged || nextCollectionIds !== null) {
    const targetCollectionIds = nextCollectionIds ?? (await loadContentCollectionIds(existing.id))
    for (const collectionId of targetCollectionIds) {
      const duplicate = await findContentInCollection(
        userId,
        normalizeKind(existing.kind),
        collectionId,
        nextTextHash,
        existing.id
      )
      if (duplicate) {
        throw duplicateInCollectionError(existing.kind, nextText)
      }
    }
  }

  const patch = getMetaPatch(data)
  const nextMeta = applyMetaPatch(normalizeAppMeta(existing.meta), patch)
  const nextTranslation =
    data.translation !== undefined ? normalizeOptionalText(data.translation) : existing.translation
  const nextLemma = textChanged ? nextText.toLowerCase() : existing.lemma
  const now = new Date()

  await db.transaction(async (tx) => {
    await tx
      .update(dbSchema.appContents)
      .set({
        text: nextText,
        lemma: nextLemma,
        textHash: nextTextHash,
        translation: nextTranslation,
        meta: nextMeta,
        visibility: data.visibility ?? existing.visibility,
        updatedAt: now,
      })
      .where(
        and(eq(dbSchema.appContents.ownerId, userId), eq(dbSchema.appContents.id, existing.id))
      )
    if (textChanged) {
      await tx
        .update(dbSchema.appCollectionContents)
        .set({ textHash: nextTextHash })
        .where(eq(dbSchema.appCollectionContents.contentId, existing.id))
    }
    if (nextCollectionIds !== null) {
      await tx
        .delete(dbSchema.appCollectionContents)
        .where(eq(dbSchema.appCollectionContents.contentId, existing.id))
      if (nextCollectionIds.length > 0) {
        await tx.insert(dbSchema.appCollectionContents).values(
          nextCollectionIds.map((collectionId) => ({
            collectionId,
            contentId: existing.id,
            textHash: nextTextHash,
            createdAt: now,
          }))
        )
      }
    }
  })

  const content = await queryAppContent(userId, existing.id)
  if (!content) {
    throw notFoundError('内容不存在。')
  }
  return content
}

export const updateAppContent = async (
  userId: string,
  contentId: string,
  data: UpdateAppContentRequestData
): Promise<AppContentResponseData> => {
  const existing = await findContentRow(userId, contentId)
  if (!existing) {
    throw notFoundError('内容不存在。')
  }

  let nextCollectionIds: string[] | null = null
  if (data.collection_ids !== undefined) {
    nextCollectionIds = normalizeCollectionIds(data.collection_ids)
    await ensureCollectionsOwned(userId, nextCollectionIds)
  }

  let nextText = existing.text
  if (data.text !== undefined) {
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
  }

  if (existing.kind === 'sentence') {
    return updateAppSentenceContent(userId, existing, data, nextText, nextCollectionIds)
  }
  return updateAppLexicalContent(userId, existing, data, nextText, nextCollectionIds)
}

export const deleteAppContent = async (userId: string, contentId: string) => {
  const [deleted] = await db
    .delete(dbSchema.appContents)
    .where(and(eq(dbSchema.appContents.ownerId, userId), eq(dbSchema.appContents.id, contentId)))
    .returning({ id: dbSchema.appContents.id })
  if (!deleted) {
    throw notFoundError('内容不存在。')
  }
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
  const now = new Date()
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
