import { ResponseError, badRequestError, conflictError, notFoundError } from '@/lib/error/response'
import { and, asc, count, eq, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import type {
  CreateAppCollectionRequestData,
  AppCollectionMemberResponseData,
  AppCollectionResponseData,
  ShareAppCollectionRequestData,
  UpdateAppCollectionRequestData,
} from '@/lib/schemas/app'
import { queryAppCollection } from '../queries/collections'
import { queryUserByAccount, queryUserById } from '../queries/user'
import { addDays, getDayStart, getDayString, nowDate, toIsoString } from '../../utils/date'
import { createId, createShareId } from '@/lib/id'

const MAX_USER_COLLECTIONS = 10000
const MAX_DAILY_USER_COLLECTIONS = 100
const FORK_CONTENT_BATCH_SIZE = 500

export const findCollectionWithOwner = async (collectionId: string) => {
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

export const findOwnedCollection = async (userId: string, collectionId: string) => {
  const collection = await findCollectionWithOwner(collectionId)
  if (!collection || collection.ownerId !== userId) {
    return null
  }
  return collection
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
    throw conflictError(`公共集合「${data.name}」已存在。`)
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
    throw notFoundError('集合创建失败。')
  }
  return collection
}

export const assertCanCreateCollection = async (userId: string) => {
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
    throw badRequestError(`每个用户最多只能创建 ${MAX_USER_COLLECTIONS} 个集合。`)
  }
  if (Number(todayRow?.count ?? 0) >= MAX_DAILY_USER_COLLECTIONS) {
    throw badRequestError(`每天最多只能创建 ${MAX_DAILY_USER_COLLECTIONS} 个集合。`)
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
    throw conflictError(`集合「${data.name}」已存在。`)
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
    throw notFoundError('集合创建失败。')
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
    throw notFoundError('集合不存在。')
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
      throw conflictError(`集合「${data.name}」已存在。`)
    }
  }

  await db
    .update(dbSchema.appCollections)
    .set({
      name: data.name ?? existing.name,
      color: data.color ?? existing.color,
      visibility: data.visibility ?? existing.visibility,
      updatedAt: nowDate(),
    })
    .where(eq(dbSchema.appCollections.id, collectionId))

  const collection = await queryAppCollection(userId, collectionId)
  if (!collection) {
    throw notFoundError('集合不存在。')
  }
  return collection
}

const isUniqueViolation = (error: unknown): boolean => {
  let current: unknown = error
  while (current && typeof current === 'object') {
    if ('code' in current && current.code === '23505') {
      return true
    }
    current = 'cause' in current ? current.cause : undefined
  }
  return false
}

const persistShareId = async (
  collectionId: string,
  visibility: 'public' | 'private',
  onlyIfEmpty: boolean
): Promise<string | null> => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const shareId = createShareId()
    try {
      const [updated] = await db
        .update(dbSchema.appCollections)
        .set({
          shareId,
          visibility,
          updatedAt: nowDate(),
        })
        .where(
          and(
            eq(dbSchema.appCollections.id, collectionId),
            onlyIfEmpty ? isNull(dbSchema.appCollections.shareId) : undefined
          )
        )
        .returning({ shareId: dbSchema.appCollections.shareId })
      if (updated?.shareId) {
        return updated.shareId
      }
      return null
    } catch (error) {
      if (error instanceof ResponseError) {
        throw error
      }
      if (!isUniqueViolation(error)) {
        throw error
      }
      if (attempt === 7) {
        throw conflictError('分享链接生成失败，请稍后重试。')
      }
    }
  }
  throw conflictError('分享链接生成失败，请稍后重试。')
}

const readOwnedCollection = async (userId: string, collectionId: string) => {
  const collection = await queryAppCollection(userId, collectionId)
  if (!collection) {
    throw notFoundError('集合不存在。')
  }
  return collection
}

export const createAppCollectionShare = async (
  userId: string,
  collectionId: string
): Promise<AppCollectionResponseData> => {
  const existing = await findOwnedCollection(userId, collectionId)
  if (!existing) {
    throw notFoundError('集合不存在。')
  }
  if (existing.shareId) {
    if (existing.visibility !== 'public') {
      await db
        .update(dbSchema.appCollections)
        .set({
          visibility: 'public',
          updatedAt: nowDate(),
        })
        .where(eq(dbSchema.appCollections.id, collectionId))
    }
    return readOwnedCollection(userId, collectionId)
  }

  const shareId = await persistShareId(collectionId, 'public', true)
  if (!shareId) {
    return readOwnedCollection(userId, collectionId)
  }
  return readOwnedCollection(userId, collectionId)
}

export const resetAppCollectionShare = async (
  userId: string,
  collectionId: string
): Promise<AppCollectionResponseData> => {
  const existing = await findOwnedCollection(userId, collectionId)
  if (!existing) {
    throw notFoundError('集合不存在。')
  }
  if (!existing.shareId) {
    throw badRequestError('还没有分享链接。')
  }

  const visibility = existing.visibility === 'public' ? 'public' : 'private'
  const shareId = await persistShareId(collectionId, visibility, false)
  if (!shareId) {
    throw notFoundError('集合不存在。')
  }
  return readOwnedCollection(userId, collectionId)
}

export const closeAppCollectionShare = async (
  userId: string,
  collectionId: string
): Promise<AppCollectionResponseData> => {
  const existing = await findOwnedCollection(userId, collectionId)
  if (!existing) {
    throw notFoundError('集合不存在。')
  }

  if (existing.visibility !== 'private') {
    await db
      .update(dbSchema.appCollections)
      .set({
        visibility: 'private',
        updatedAt: nowDate(),
      })
      .where(eq(dbSchema.appCollections.id, collectionId))
  }

  const collection = await queryAppCollection(userId, collectionId)
  if (!collection) {
    throw notFoundError('集合不存在。')
  }
  return collection
}

export const deleteAppCollection = async (userId: string, collectionId: string) => {
  const existing = await findOwnedCollection(userId, collectionId)
  if (!existing) {
    throw notFoundError('集合不存在。')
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
      throw notFoundError('集合不存在。')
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
    throw notFoundError('集合不存在。')
  }
  if (source.ownerId) {
    if (!source.shareId || source.visibility !== 'public') {
      throw new ResponseError('只有已分享的集合可以加入。', 403)
    }
  } else if (source.visibility !== 'public') {
    throw new ResponseError('只有公开集合可以加入。', 403)
  }
  if (source.ownerId === userId) {
    throw badRequestError('不能加入自己的集合。')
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
  const now = nowDate()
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
    throw notFoundError('集合加入失败。')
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
    throw notFoundError('集合不存在。')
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
    createdAt: nowDate(),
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
    throw notFoundError('集合不存在。')
  }
  if (collection.ownerId !== userId) {
    throw new ResponseError('只有集合创建者可以分享。', 403)
  }

  const target = data.user_id
    ? await queryUserById(data.user_id)
    : await queryUserByAccount(data.account ?? '')
  if (!target) {
    throw notFoundError('用户不存在。')
  }
  if (target.id === userId) {
    throw badRequestError('不能分享给自己。')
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
    throw conflictError('集合已分享给该用户。')
  }

  const now = nowDate()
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
    created_at: toIsoString(now),
  }
}

export const unshareAppCollection = async (
  userId: string,
  collectionId: string,
  targetUserId: string
) => {
  const collection = await findCollectionWithOwner(collectionId)
  if (!collection) {
    throw notFoundError('集合不存在。')
  }
  if (collection.ownerId !== userId) {
    throw new ResponseError('只有集合创建者可以管理分享。', 403)
  }
  if (targetUserId === collection.ownerId) {
    throw badRequestError('不能移除集合创建者。')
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
    throw notFoundError('分享记录不存在。')
  }
}
