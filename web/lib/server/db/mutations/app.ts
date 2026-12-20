import { ResponseError } from '@/lib/error/response'
import { and, asc, count, eq, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import {
  appCardStateValue,
  type CreateAppCollectionRequestData,
  type CreateAppContentRequestData,
  type CreateAppReviewRequestData,
  type AppCollectionMemberResponseData,
  type AppCardRequestData,
  type AppCollectionResponseData,
  type AppContentKind,
  type AppContentMeta,
  type AppContentMetaPatch,
  type AppContentResponseData,
  type AppWordCollocation,
  type AppWordExample,
  type AppWordInflection,
  type RecordAppContentPracticeRequestData,
  type ShareAppCollectionRequestData,
  type UpdateAppCollectionRequestData,
  type UpdateAppContentRequestData,
} from '@/lib/schemas/app'
import {
  appBadRequest,
  appConflict,
  appDuplicateInCollection,
  appNotFound,
  appTextHash,
  emptyAppMeta,
  normalizeAppMeta,
  normalizeUpos,
  normalizeWordSenses,
  normalizeAppWhitespace,
  normalizeOptionalText,
} from '@/lib/server/utils/app'
import { queryAppCollection, queryAppContent } from '../queries/app'
import { queryUserByAccount, queryUserById } from '../queries/user'
import { addDays, getDayStart, getDayString } from '../../utils/date'
import { createId, createShareId } from '@/lib/server/id'
import { createEmptyCard, fsrs, State, type Card, type Grade } from 'ts-fsrs'

const MAX_USER_COLLECTIONS = 10000
const MAX_DAILY_USER_COLLECTIONS = 100
const FORK_CONTENT_BATCH_SIZE = 500

type ContentRow = typeof dbSchema.appContents.$inferSelect

const findCollectionWithOwner = async (collectionId: string) => {
  const [row] = await db
    .select({
      id: dbSchema.appCollections.id,
      name: dbSchema.appCollections.name,
      color: dbSchema.appCollections.color,
      visibility: dbSchema.appCollections.visibility,
      shareId: dbSchema.appCollections.shareId,
      ownerId: dbSchema.appCollectionsToUsers.userId,
    })
    .from(dbSchema.appCollections)
    .innerJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
    .where(eq(dbSchema.appCollections.id, collectionId))
    .limit(1)
  return row ?? null
}

const findOwnedCollection = async (userId: string, collectionId: string) => {
  const collection = await findCollectionWithOwner(collectionId)
  if (!collection || collection.ownerId !== userId) {
    return null
  }
  return collection
}

const normalizeCollectionIds = (ids: (string | null | undefined)[] | null | undefined) => {
  const result: string[] = []
  for (const id of ids ?? []) {
    if (id && !result.includes(id)) {
      result.push(id)
    }
  }
  return result
}

const ensureCollectionsOwned = async (userId: string, collectionIds: string[]) => {
  for (const collectionId of collectionIds) {
    const collection = await findOwnedCollection(userId, collectionId)
    if (!collection) {
      throw appNotFound('集合不存在。')
    }
  }
}

const ensurePublicCollections = async (collectionIds: string[]) => {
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
    throw appNotFound('集合不存在或不是公共集合。')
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

export const createPublicAppCollection = async (
  data: CreateAppCollectionRequestData
): Promise<AppCollectionResponseData> => {
  const [duplicate] = await db
    .select({ id: dbSchema.appCollections.id })
    .from(dbSchema.appCollections)
    .where(
      and(
        eq(dbSchema.appCollections.visibility, 'public'),
        sql`lower(${dbSchema.appCollections.name}) = lower(${data.name})`
      )
    )
    .limit(1)
  if (duplicate) {
    throw appConflict(`公共集合「${data.name}」已存在。`)
  }

  const [inserted] = await db
    .insert(dbSchema.appCollections)
    .values({
      name: data.name,
      color: data.color ?? '#3d8bff',
      visibility: 'public',
    })
    .returning({ id: dbSchema.appCollections.id })

  const collection = await queryAppCollection(null, inserted.id)
  if (!collection) {
    throw appNotFound('集合创建失败。')
  }
  return collection
}

const assertCanCreateCollection = async (userId: string) => {
  const ownerCondition = and(
    eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
    eq(dbSchema.appCollectionsToUsers.userId, userId),
    eq(dbSchema.appCollectionsToUsers.role, 'owner')
  )
  const today = getDayString()
  const dayStart = getDayStart(today)
  const nextDayStart = getDayStart(addDays(today, 1))
  const [[totalRow], [todayRow]] = await Promise.all([
    db
      .select({ count: count() })
      .from(dbSchema.appCollections)
      .innerJoin(dbSchema.appCollectionsToUsers, ownerCondition),
    db
      .select({ count: count() })
      .from(dbSchema.appCollections)
      .innerJoin(dbSchema.appCollectionsToUsers, ownerCondition)
      .where(
        and(
          gte(dbSchema.appCollections.createdAt, dayStart),
          lt(dbSchema.appCollections.createdAt, nextDayStart)
        )
      ),
  ])
  if (Number(totalRow?.count ?? 0) >= MAX_USER_COLLECTIONS) {
    throw appBadRequest(`每个用户最多只能创建 ${MAX_USER_COLLECTIONS} 个集合。`)
  }
  if (Number(todayRow?.count ?? 0) >= MAX_DAILY_USER_COLLECTIONS) {
    throw appBadRequest(`每天最多只能创建 ${MAX_DAILY_USER_COLLECTIONS} 个集合。`)
  }
}

const loadOwnedCollectionNames = async (userId: string): Promise<Set<string>> => {
  const rows = await db
    .select({ name: dbSchema.appCollections.name })
    .from(dbSchema.appCollections)
    .innerJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.userId, userId),
        eq(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
  return new Set(rows.map((row) => row.name.toLowerCase()))
}

const buildForkCollectionName = (sourceName: string, existingNames: Set<string>): string => {
  if (!existingNames.has(sourceName.toLowerCase())) {
    return sourceName
  }
  let index = 1
  while (true) {
    const suffix = index === 1 ? '（副本）' : `（副本 ${index}）`
    const maxBaseLength = Math.max(0, 50 - suffix.length)
    const prefix = Array.from(sourceName).slice(0, maxBaseLength).join('')
    const candidate = `${prefix}${suffix}`
    if (!existingNames.has(candidate.toLowerCase())) {
      return candidate
    }
    index += 1
  }
}

export const createAppCollection = async (
  userId: string,
  data: CreateAppCollectionRequestData
): Promise<AppCollectionResponseData> => {
  await assertCanCreateCollection(userId)

  const [duplicate] = await db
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
    .where(sql`lower(${dbSchema.appCollections.name}) = lower(${data.name})`)
    .limit(1)
  if (duplicate) {
    throw appConflict(`集合「${data.name}」已存在。`)
  }

  const [inserted] = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(dbSchema.appCollections)
      .values({
        name: data.name,
        color: data.color ?? '#3d8bff',
        visibility: 'public',
      })
      .returning({ id: dbSchema.appCollections.id })
    await tx.insert(dbSchema.appCollectionsToUsers).values({
      collectionId: created.id,
      userId,
      role: 'owner',
    })
    return [created]
  })

  const collection = await queryAppCollection(userId, inserted.id)
  if (!collection) {
    throw appNotFound('集合创建失败。')
  }
  return collection
}

export const updateAppCollection = async (
  userId: string,
  collectionId: string,
  data: UpdateAppCollectionRequestData
): Promise<AppCollectionResponseData> => {
  const existing = await findOwnedCollection(userId, collectionId)
  if (!existing) {
    throw appNotFound('集合不存在。')
  }

  if (data.name !== undefined && data.name !== existing.name) {
    const [duplicate] = await db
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
      .where(
        and(
          sql`lower(${dbSchema.appCollections.name}) = lower(${data.name})`,
          ne(dbSchema.appCollections.id, collectionId)
        )
      )
      .limit(1)
    if (duplicate) {
      throw appConflict(`集合「${data.name}」已存在。`)
    }
  }

  await db
    .update(dbSchema.appCollections)
    .set({
      name: data.name ?? existing.name,
      color: data.color ?? existing.color,
      visibility: 'public',
      updatedAt: new Date(),
    })
    .where(eq(dbSchema.appCollections.id, collectionId))

  const collection = await queryAppCollection(userId, collectionId)
  if (!collection) {
    throw appNotFound('集合不存在。')
  }
  return collection
}

const allocateShareId = async (): Promise<string> => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const shareId = createShareId()
    const [existing] = await db
      .select({ id: dbSchema.appCollections.id })
      .from(dbSchema.appCollections)
      .where(eq(dbSchema.appCollections.shareId, shareId))
      .limit(1)
    if (!existing) {
      return shareId
    }
  }
  throw appConflict('分享链接生成失败，请稍后重试。')
}

export const createAppCollectionShare = async (
  userId: string,
  collectionId: string
): Promise<AppCollectionResponseData> => {
  const existing = await findOwnedCollection(userId, collectionId)
  if (!existing) {
    throw appNotFound('集合不存在。')
  }
  if (existing.shareId) {
    const collection = await queryAppCollection(userId, collectionId)
    if (!collection) {
      throw appNotFound('集合不存在。')
    }
    return collection
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const shareId = await allocateShareId()
    try {
      const [updated] = await db
        .update(dbSchema.appCollections)
        .set({
          shareId,
          visibility: 'public',
          updatedAt: new Date(),
        })
        .where(
          and(eq(dbSchema.appCollections.id, collectionId), isNull(dbSchema.appCollections.shareId))
        )
        .returning({ shareId: dbSchema.appCollections.shareId })
      if (updated?.shareId) {
        break
      }
      const current = await queryAppCollection(userId, collectionId)
      if (!current) {
        throw appNotFound('集合不存在。')
      }
      return current
    } catch (error) {
      if (error instanceof ResponseError) {
        throw error
      }
      if (attempt === 7) {
        throw appConflict('分享链接生成失败，请稍后重试。')
      }
    }
  }

  const collection = await queryAppCollection(userId, collectionId)
  if (!collection?.share_id) {
    throw appConflict('分享链接生成失败，请稍后重试。')
  }
  return collection
}

export const deleteAppCollection = async (userId: string, collectionId: string) => {
  const existing = await findOwnedCollection(userId, collectionId)
  if (!existing) {
    throw appNotFound('集合不存在。')
  }
  await db.transaction(async (tx) => {
    const links = await tx
      .select({ contentId: dbSchema.appCollectionContents.contentId })
      .from(dbSchema.appCollectionContents)
      .where(eq(dbSchema.appCollectionContents.collectionId, collectionId))
    const contentIds = Array.from(new Set(links.map((link) => link.contentId)))
    if (contentIds.length > 0) {
      const otherLinks = await tx
        .select({ contentId: dbSchema.appCollectionContents.contentId })
        .from(dbSchema.appCollectionContents)
        .where(
          and(
            inArray(dbSchema.appCollectionContents.contentId, contentIds),
            ne(dbSchema.appCollectionContents.collectionId, collectionId)
          )
        )
      const keptIds = new Set(otherLinks.map((link) => link.contentId))
      const orphanIds = contentIds.filter((contentId) => !keptIds.has(contentId))
      if (orphanIds.length > 0) {
        await tx
          .delete(dbSchema.appContents)
          .where(
            and(
              inArray(dbSchema.appContents.id, orphanIds),
              eq(dbSchema.appContents.ownerId, userId),
              eq(dbSchema.appContents.visibility, 'private')
            )
          )
      }
    }
    const [deleted] = await tx
      .delete(dbSchema.appCollections)
      .where(eq(dbSchema.appCollections.id, collectionId))
      .returning({ id: dbSchema.appCollections.id })
    if (!deleted) {
      throw appNotFound('集合不存在。')
    }
  })
}

export const forkPublicAppCollection = async (
  userId: string,
  collectionId: string
): Promise<AppCollectionResponseData> => {
  const [source] = await db
    .select({
      id: dbSchema.appCollections.id,
      name: dbSchema.appCollections.name,
      color: dbSchema.appCollections.color,
      visibility: dbSchema.appCollections.visibility,
      shareId: dbSchema.appCollections.shareId,
      ownerId: dbSchema.appCollectionsToUsers.userId,
    })
    .from(dbSchema.appCollections)
    .leftJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
    .where(eq(dbSchema.appCollections.id, collectionId))
    .limit(1)
  if (!source) {
    throw appNotFound('集合不存在。')
  }
  if (source.ownerId) {
    if (!source.shareId) {
      throw new ResponseError('只有已分享的集合可以加入。', 403)
    }
  } else if (source.visibility !== 'public') {
    throw new ResponseError('只有公开集合可以加入。', 403)
  }
  if (source.ownerId === userId) {
    throw appBadRequest('不能加入自己的集合。')
  }

  const [existing] = await db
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
    .where(eq(dbSchema.appCollections.forkedFromCollectionId, collectionId))
    .limit(1)
  if (existing) {
    const existingCollection = await queryAppCollection(userId, existing.id)
    if (existingCollection) {
      return existingCollection
    }
  }

  await assertCanCreateCollection(userId)

  const [ownedNames, sourceContents] = await Promise.all([
    loadOwnedCollectionNames(userId),
    db
      .select({
        kind: dbSchema.appContents.kind,
        text: dbSchema.appContents.text,
        lemma: dbSchema.appContents.lemma,
        textHash: dbSchema.appContents.textHash,
        translation: dbSchema.appContents.translation,
        meta: dbSchema.appContents.meta,
        linkTextHash: dbSchema.appCollectionContents.textHash,
      })
      .from(dbSchema.appCollectionContents)
      .innerJoin(
        dbSchema.appContents,
        eq(dbSchema.appContents.id, dbSchema.appCollectionContents.contentId)
      )
      .where(eq(dbSchema.appCollectionContents.collectionId, collectionId))
      .orderBy(asc(dbSchema.appCollectionContents.createdAt), asc(dbSchema.appContents.id)),
  ])

  const forkName = buildForkCollectionName(source.name, ownedNames)
  const forkCollectionId = createId('dcol')
  const now = new Date()
  const copiedContents = sourceContents.map((row) => ({
    id: createId('dct'),
    ownerId: userId,
    visibility: 'private' as const,
    kind: row.kind,
    text: row.text,
    lemma: row.lemma,
    textHash: row.textHash,
    translation: row.translation,
    meta: row.meta,
    createdAt: now,
    updatedAt: now,
  }))

  await db.transaction(async (tx) => {
    await tx.insert(dbSchema.appCollections).values({
      id: forkCollectionId,
      name: forkName,
      color: source.color,
      visibility: source.visibility,
      forkedFromCollectionId: collectionId,
      createdAt: now,
      updatedAt: now,
    })
    await tx.insert(dbSchema.appCollectionsToUsers).values({
      collectionId: forkCollectionId,
      userId,
      role: 'owner',
      createdAt: now,
    })
    await tx
      .delete(dbSchema.appCollectionsToUsers)
      .where(
        and(
          eq(dbSchema.appCollectionsToUsers.collectionId, collectionId),
          eq(dbSchema.appCollectionsToUsers.userId, userId),
          ne(dbSchema.appCollectionsToUsers.role, 'owner')
        )
      )
    for (let index = 0; index < copiedContents.length; index += FORK_CONTENT_BATCH_SIZE) {
      const batch = copiedContents.slice(index, index + FORK_CONTENT_BATCH_SIZE)
      const sourceBatch = sourceContents.slice(index, index + FORK_CONTENT_BATCH_SIZE)
      await tx.insert(dbSchema.appContents).values(batch)
      await tx.insert(dbSchema.appUserContents).values(
        batch.map((content) => ({
          userId,
          contentId: content.id,
          createdAt: now,
          updatedAt: now,
        }))
      )
      await tx.insert(dbSchema.appCollectionContents).values(
        batch.map((content, batchIndex) => ({
          collectionId: forkCollectionId,
          contentId: content.id,
          textHash: sourceBatch[batchIndex]?.linkTextHash || content.textHash,
          createdAt: now,
        }))
      )
    }
  })

  const collection = await queryAppCollection(userId, forkCollectionId)
  if (!collection) {
    throw appNotFound('集合加入失败。')
  }
  return collection
}

export const joinPublicAppCollection = async (
  userId: string,
  collectionId: string
): Promise<{ collection_id: string; joined: boolean; already_joined: boolean }> => {
  const [collection] = await db
    .select({
      id: dbSchema.appCollections.id,
      visibility: dbSchema.appCollections.visibility,
    })
    .from(dbSchema.appCollections)
    .where(eq(dbSchema.appCollections.id, collectionId))
    .limit(1)
  if (!collection) {
    throw appNotFound('集合不存在。')
  }
  if (collection.visibility !== 'public') {
    throw new ResponseError('只有公开集合可以加入。', 403)
  }

  const [existing] = await db
    .select({ userId: dbSchema.appCollectionsToUsers.userId })
    .from(dbSchema.appCollectionsToUsers)
    .where(
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, collectionId),
        eq(dbSchema.appCollectionsToUsers.userId, userId)
      )
    )
    .limit(1)
  if (existing) {
    return {
      collection_id: collectionId,
      joined: true,
      already_joined: true,
    }
  }

  await db.insert(dbSchema.appCollectionsToUsers).values({
    collectionId,
    userId,
    role: 'member',
    createdAt: new Date(),
  })

  return {
    collection_id: collectionId,
    joined: true,
    already_joined: false,
  }
}

export const shareAppCollection = async (
  userId: string,
  collectionId: string,
  data: ShareAppCollectionRequestData
): Promise<AppCollectionMemberResponseData> => {
  const collection = await findCollectionWithOwner(collectionId)
  if (!collection) {
    throw appNotFound('集合不存在。')
  }
  if (collection.ownerId !== userId) {
    throw new ResponseError('只有集合创建者可以分享。', 403)
  }

  const target = data.user_id
    ? await queryUserById(data.user_id)
    : await queryUserByAccount(data.account ?? '')
  if (!target) {
    throw appNotFound('用户不存在。')
  }
  if (target.id === userId) {
    throw appBadRequest('不能分享给自己。')
  }

  const [existing] = await db
    .select({ userId: dbSchema.appCollectionsToUsers.userId })
    .from(dbSchema.appCollectionsToUsers)
    .where(
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, collectionId),
        eq(dbSchema.appCollectionsToUsers.userId, target.id)
      )
    )
    .limit(1)
  if (existing) {
    throw appConflict('集合已分享给该用户。')
  }

  const now = new Date()
  await db.insert(dbSchema.appCollectionsToUsers).values({
    collectionId,
    userId: target.id,
    role: 'member',
    createdAt: now,
  })

  return {
    user_id: target.id,
    name: target.name ?? null,
    role: 'member',
    created_at: now.toISOString(),
  }
}

export const unshareAppCollection = async (
  userId: string,
  collectionId: string,
  targetUserId: string
) => {
  const collection = await findCollectionWithOwner(collectionId)
  if (!collection) {
    throw appNotFound('集合不存在。')
  }
  if (collection.ownerId !== userId) {
    throw new ResponseError('只有集合创建者可以管理分享。', 403)
  }
  if (targetUserId === collection.ownerId) {
    throw appBadRequest('不能移除集合创建者。')
  }

  const [deleted] = await db
    .delete(dbSchema.appCollectionsToUsers)
    .where(
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, collectionId),
        eq(dbSchema.appCollectionsToUsers.userId, targetUserId),
        ne(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
    .returning({ userId: dbSchema.appCollectionsToUsers.userId })
  if (!deleted) {
    throw appNotFound('分享记录不存在。')
  }
}

const createAppLexicalContent = async (
  ownerId: string | null,
  kind: 'word' | 'phrase',
  data: CreateAppContentRequestData
): Promise<AppContentResponseData> => {
  const text = data.text.trim()
  if (!text || Array.from(text).length > 100) {
    throw appBadRequest('单词长度需在 1 到 100 个字符之间。')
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
      throw appDuplicateInCollection(kind, text)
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
    throw appNotFound('内容创建失败。')
  }
  return content
}

const createAppSentenceContent = async (
  ownerId: string | null,
  data: CreateAppContentRequestData
): Promise<AppContentResponseData> => {
  const text = normalizeAppWhitespace(data.text)
  if (!text || Array.from(text).length > 500) {
    throw appBadRequest('句子长度需在 1 到 500 个字符之间。')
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
      throw appDuplicateInCollection('sentence', text)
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
    throw appNotFound('内容创建失败。')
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
        throw appDuplicateInCollection('sentence', nextText)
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
    throw appNotFound('内容不存在。')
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
        throw appDuplicateInCollection(existing.kind, nextText)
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
    throw appNotFound('内容不存在。')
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
    throw appNotFound('内容不存在。')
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
        throw appBadRequest('句子长度需在 1 到 500 个字符之间。')
      }
    } else {
      nextText = data.text.trim()
      if (!nextText || Array.from(nextText).length > 100) {
        throw appBadRequest('单词长度需在 1 到 100 个字符之间。')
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
    throw appNotFound('内容不存在。')
  }
}

export const recordAppContentPractice = async (
  userId: string,
  contentId: string,
  data: RecordAppContentPracticeRequestData
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw appNotFound('内容不存在。')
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
    throw appNotFound('内容不存在。')
  }
  return content
}

const toCardValues = (data: AppCardRequestData, defaultDue: Date) => ({
  cardJson: data.card_json ?? {},
  due: data.due ?? defaultDue,
  state: appCardStateValue(data.state),
  reps: data.reps,
  lapses: data.lapses,
  lastReview: data.last_review ?? null,
})

export const addAppContentCard = async (
  userId: string,
  contentId: string
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw appNotFound('内容不存在。')
  }

  const now = new Date()
  const [card] = await db
    .select({ contentId: dbSchema.appContentCards.contentId })
    .from(dbSchema.appContentCards)
    .where(
      and(
        eq(dbSchema.appContentCards.userId, userId),
        eq(dbSchema.appContentCards.contentId, contentId)
      )
    )
    .limit(1)
  await db
    .insert(dbSchema.appUserContents)
    .values({ userId, contentId, createdAt: now, updatedAt: now })
    .onConflictDoNothing()
  if (!card) {
    const due = now.toISOString()
    await db.insert(dbSchema.appContentCards).values({
      userId,
      contentId,
      cardJson: {
        card_id: now.getTime(),
        state: 1,
        step: 0,
        stability: null,
        difficulty: null,
        due,
        last_review: null,
      },
      due: now,
      state: 1,
      reps: 0,
      lapses: 0,
      lastReview: null,
      createdAt: now,
      updatedAt: now,
    })
  }

  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw appNotFound('内容不存在。')
  }
  return content
}

export const upsertAppContentCard = async (
  userId: string,
  contentId: string,
  data: AppCardRequestData
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw appNotFound('内容不存在。')
  }

  const now = new Date()
  const cardValues = toCardValues(data, now)
  await db
    .insert(dbSchema.appUserContents)
    .values({ userId, contentId, createdAt: now, updatedAt: now })
    .onConflictDoNothing()
  await db
    .insert(dbSchema.appContentCards)
    .values({
      userId,
      contentId,
      ...cardValues,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [dbSchema.appContentCards.userId, dbSchema.appContentCards.contentId],
      set: {
        ...cardValues,
        updatedAt: now,
      },
    })

  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw appNotFound('内容不存在。')
  }
  return content
}

export const deleteAppContentCard = async (userId: string, contentId: string) => {
  await db
    .delete(dbSchema.appContentCards)
    .where(
      and(
        eq(dbSchema.appContentCards.userId, userId),
        eq(dbSchema.appContentCards.contentId, contentId)
      )
    )
}

const reviewScheduler = fsrs({ enable_fuzz: true })

const cardNumber = (value: unknown): number | undefined => {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

const scheduleReviewCard = (
  cardJson: Record<string, unknown>,
  reviewedAt: Date,
  rating: number,
  state: number,
  reps: number,
  lapses: number,
  lastReview: Date | null,
  due: Date
) => {
  const base = createEmptyCard(reviewedAt)
  const card: Card = {
    ...base,
    due,
    stability: cardNumber(cardJson.stability) ?? 0,
    difficulty: cardNumber(cardJson.difficulty) ?? 0,
    learning_steps: cardNumber(cardJson.step) ?? 0,
    reps,
    lapses,
    state: state >= 1 && state <= 3 ? (state as State) : State.Learning,
    last_review: lastReview ?? undefined,
  }
  const { card: nextCard } = reviewScheduler.next(card, reviewedAt, rating as Grade)
  const cardId = cardNumber(cardJson.card_id) ?? reviewedAt.getTime()
  const lastReviewValue = nextCard.last_review ?? reviewedAt
  return {
    cardJson: {
      card_id: cardId,
      state: nextCard.state,
      step: nextCard.learning_steps,
      stability: nextCard.stability,
      difficulty: nextCard.difficulty,
      due: nextCard.due.toISOString(),
      last_review: lastReviewValue.toISOString(),
    },
    due: nextCard.due,
    state: nextCard.state,
    reps: nextCard.reps,
    lapses: nextCard.lapses,
    lastReview: lastReviewValue,
  }
}

export const createAppContentReview = async (
  userId: string,
  contentId: string,
  data: CreateAppReviewRequestData
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw appNotFound('内容不存在。')
  }
  const reviewedAt = data.reviewed_at ?? new Date()

  await db.transaction(async (tx) => {
    const [existingCard] = await tx
      .select({
        contentId: dbSchema.appContentCards.contentId,
        cardJson: dbSchema.appContentCards.cardJson,
        due: dbSchema.appContentCards.due,
        state: dbSchema.appContentCards.state,
        reps: dbSchema.appContentCards.reps,
        lapses: dbSchema.appContentCards.lapses,
        lastReview: dbSchema.appContentCards.lastReview,
      })
      .from(dbSchema.appContentCards)
      .where(
        and(
          eq(dbSchema.appContentCards.userId, userId),
          eq(dbSchema.appContentCards.contentId, contentId)
        )
      )
      .limit(1)

    const existingCardJson = existingCard?.cardJson ?? {}
    const reviewJson = data.review_json ?? {
      card_id: cardNumber(existingCardJson.card_id) ?? reviewedAt.getTime(),
      rating: data.rating,
      review_datetime: reviewedAt.toISOString(),
      review_duration: null,
    }

    const now = new Date()
    await tx
      .insert(dbSchema.appUserContents)
      .values({ userId, contentId, createdAt: now, updatedAt: now })
      .onConflictDoNothing()
    await tx.insert(dbSchema.appContentReviews).values({
      userId,
      contentId,
      rating: data.rating,
      reviewJson,
      reviewedAt,
    })

    if (data.card) {
      const cardValues = {
        ...toCardValues(data.card, reviewedAt),
        lastReview: data.card.last_review === undefined ? reviewedAt : data.card.last_review,
      }
      await tx
        .insert(dbSchema.appContentCards)
        .values({
          userId,
          contentId,
          ...cardValues,
          createdAt: existingCard ? undefined : now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [dbSchema.appContentCards.userId, dbSchema.appContentCards.contentId],
          set: {
            ...cardValues,
            updatedAt: now,
          },
        })
      return
    }

    const scheduled = scheduleReviewCard(
      existingCardJson,
      reviewedAt,
      data.rating,
      existingCard ? existingCard.state : State.Learning,
      existingCard?.reps ?? 0,
      existingCard?.lapses ?? 0,
      existingCard?.lastReview ?? null,
      existingCard?.due ?? reviewedAt
    )
    await tx
      .insert(dbSchema.appContentCards)
      .values({
        userId,
        contentId,
        cardJson: scheduled.cardJson,
        due: scheduled.due,
        state: scheduled.state,
        reps: scheduled.reps,
        lapses: scheduled.lapses,
        lastReview: scheduled.lastReview,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [dbSchema.appContentCards.userId, dbSchema.appContentCards.contentId],
        set: {
          cardJson: scheduled.cardJson,
          due: scheduled.due,
          state: scheduled.state,
          reps: scheduled.reps,
          lapses: scheduled.lapses,
          lastReview: scheduled.lastReview,
          updatedAt: now,
        },
      })
  })

  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw appNotFound('内容不存在。')
  }
  return content
}
