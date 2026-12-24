import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import { badRequestError } from '@/lib/error/response'
import { createId } from '@/lib/id'
import type {
  SyncCollectionInput,
  SyncCollectionOutput,
  SyncContentInput,
  SyncContentOutput,
  SyncRequestData,
  SyncResponseData,
} from '@/lib/schemas/sync'
import {
  appTextHash,
  normalizeAppMeta,
  normalizeAppWhitespace,
  normalizeOptionalText,
} from '@/lib/utils/app'
import { nowDate, toIsoString } from '@/lib/utils/date'

const parseSyncDate = (value: string, label: string): Date => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    throw badRequestError(`${label} 时间格式无效。`)
  }
  return date
}

const findOwnedCollectionByUid = async (userId: string, uid: string) => {
  const [row] = await db
    .select({
      id: dbSchema.appCollections.id,
      updatedAt: dbSchema.appCollections.updatedAt,
    })
    .from(dbSchema.appCollections)
    .innerJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.userId, userId),
        eq(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
    .where(eq(dbSchema.appCollections.uid, uid))
    .limit(1)
  return row ?? null
}

const findOwnedCollectionByName = async (userId: string, name: string) => {
  const [row] = await db
    .select({
      id: dbSchema.appCollections.id,
      updatedAt: dbSchema.appCollections.updatedAt,
    })
    .from(dbSchema.appCollections)
    .innerJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.userId, userId),
        eq(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
    .where(sql`lower(${dbSchema.appCollections.name}) = lower(${name})`)
    .limit(1)
  return row ?? null
}

export const recordSyncTombstone = async (
  userId: string,
  entityType: 'collection' | 'content',
  entityId: string,
  deletedAt: Date = nowDate()
) => {
  if (!entityId) {
    return
  }
  await db
    .insert(dbSchema.appSyncTombstones)
    .values({
      userId,
      entityType,
      entityId,
      deletedAt,
    })
    .onConflictDoUpdate({
      target: [
        dbSchema.appSyncTombstones.userId,
        dbSchema.appSyncTombstones.entityType,
        dbSchema.appSyncTombstones.entityId,
      ],
      set: {
        deletedAt,
      },
    })
}

export const recordSyncTombstones = async (
  entries: Array<{
    userId: string
    entityType: 'collection' | 'content'
    entityId: string
    deletedAt?: Date
  }>
) => {
  for (const entry of entries) {
    await recordSyncTombstone(entry.userId, entry.entityType, entry.entityId, entry.deletedAt)
  }
}

const applyCollectionInput = async (userId: string, input: SyncCollectionInput) => {
  const createdAt = parseSyncDate(input.created_at, 'created_at')
  const updatedAt = parseSyncDate(input.updated_at, 'updated_at')
  const existing = await findOwnedCollectionByUid(userId, input.uid)

  if (input.deleted) {
    if (existing) {
      if (updatedAt.getTime() < existing.updatedAt.getTime()) {
        return
      }
      await db
        .delete(dbSchema.appCollections)
        .where(eq(dbSchema.appCollections.id, existing.id))
    }
    await recordSyncTombstone(userId, 'collection', input.uid, updatedAt)
    return
  }

  if (!input.name) {
    throw badRequestError('集合名称不能为空。')
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(input.color)) {
    throw badRequestError('颜色格式无效，应为 #RRGGBB。')
  }

  if (existing) {
    if (updatedAt.getTime() < existing.updatedAt.getTime()) {
      return
    }
    await db
      .update(dbSchema.appCollections)
      .set({
        name: input.name,
        color: input.color,
        updatedAt,
      })
      .where(eq(dbSchema.appCollections.id, existing.id))
    return
  }

  const sameName = await findOwnedCollectionByName(userId, input.name)
  if (sameName) {
    if (updatedAt.getTime() < sameName.updatedAt.getTime()) {
      return
    }
    await db
      .update(dbSchema.appCollections)
      .set({
        uid: input.uid,
        name: input.name,
        color: input.color,
        createdAt,
        updatedAt,
      })
      .where(eq(dbSchema.appCollections.id, sameName.id))
    return
  }

  const collectionId = createId('dcol')
  await db.insert(dbSchema.appCollections).values({
    id: collectionId,
    uid: input.uid,
    name: input.name,
    color: input.color,
    visibility: 'private',
    createdAt,
    updatedAt,
  })
  await db.insert(dbSchema.appCollectionsToUsers).values({
    collectionId,
    userId,
    role: 'owner',
    createdAt,
  })
}

const resolveOwnedCollectionIdsByUid = async (
  userId: string,
  collectionUids: string[]
): Promise<string[]> => {
  if (collectionUids.length === 0) {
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
    .where(inArray(dbSchema.appCollections.uid, collectionUids))
  return Array.from(new Set(rows.map((row) => row.id)))
}

const applyContentInput = async (userId: string, input: SyncContentInput) => {
  const createdAt = parseSyncDate(input.created_at, 'created_at')
  const updatedAt = parseSyncDate(input.updated_at, 'updated_at')
  const [existing] = await db
    .select({
      id: dbSchema.appContents.id,
      updatedAt: dbSchema.appContents.updatedAt,
    })
    .from(dbSchema.appContents)
    .where(
      and(eq(dbSchema.appContents.uid, input.uid), eq(dbSchema.appContents.ownerId, userId))
    )
    .limit(1)

  if (input.deleted) {
    if (existing) {
      if (updatedAt.getTime() < existing.updatedAt.getTime()) {
        return
      }
      await db.delete(dbSchema.appContents).where(eq(dbSchema.appContents.id, existing.id))
    }
    await recordSyncTombstone(userId, 'content', input.uid, updatedAt)
    return
  }

  const kind = input.kind
  const text = kind === 'sentence' ? normalizeAppWhitespace(input.text) : input.text.trim()
  const maxLength = kind === 'sentence' ? 500 : 100
  if (!text || Array.from(text).length > maxLength) {
    throw badRequestError(
      kind === 'sentence' ? '句子长度需在 1 到 500 个字符之间。' : '单词长度需在 1 到 100 个字符之间。'
    )
  }
  const lemma = kind === 'sentence' ? null : text.toLowerCase()
  const textHash = appTextHash(text)
  const translation = normalizeOptionalText(input.translation)
  const meta = normalizeAppMeta(input.meta)

  if (existing && updatedAt.getTime() < existing.updatedAt.getTime()) {
    return
  }

  let contentId: string
  if (existing) {
    await db
      .update(dbSchema.appContents)
      .set({
        kind,
        text,
        lemma,
        textHash,
        translation,
        meta,
        updatedAt,
      })
      .where(eq(dbSchema.appContents.id, existing.id))
    contentId = existing.id
  } else {
    contentId = createId('dct')
    await db.insert(dbSchema.appContents).values({
      id: contentId,
      uid: input.uid,
      ownerId: userId,
      visibility: 'private',
      kind,
      text,
      lemma,
      textHash,
      translation,
      meta,
      createdAt,
      updatedAt,
    })
    await db
      .insert(dbSchema.appUserContents)
      .values({
        userId,
        contentId,
        createdAt,
        updatedAt,
      })
      .onConflictDoNothing()
  }

  const collectionIds = await resolveOwnedCollectionIdsByUid(userId, input.collection_uids)
  await db
    .delete(dbSchema.appCollectionContents)
    .where(eq(dbSchema.appCollectionContents.contentId, contentId))
  if (collectionIds.length > 0) {
    await db.insert(dbSchema.appCollectionContents).values(
      collectionIds.map((collectionId) => ({
        collectionId,
        contentId,
        textHash,
        createdAt,
      }))
    )
  }
}

const pullSyncChanges = async (userId: string, cursor: number): Promise<SyncResponseData> => {
  const collectionRows = await db
    .select({
      uid: dbSchema.appCollections.uid,
      name: dbSchema.appCollections.name,
      color: dbSchema.appCollections.color,
      createdAt: dbSchema.appCollections.createdAt,
      updatedAt: dbSchema.appCollections.updatedAt,
      syncRevision: dbSchema.appCollections.syncRevision,
    })
    .from(dbSchema.appCollections)
    .innerJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.userId, userId),
        eq(dbSchema.appCollectionsToUsers.role, 'owner')
      )
    )
    .where(gt(dbSchema.appCollections.syncRevision, cursor))
    .orderBy(asc(dbSchema.appCollections.syncRevision))

  const contentRows = await db
    .select({
      id: dbSchema.appContents.id,
      uid: dbSchema.appContents.uid,
      kind: dbSchema.appContents.kind,
      text: dbSchema.appContents.text,
      translation: dbSchema.appContents.translation,
      meta: dbSchema.appContents.meta,
      createdAt: dbSchema.appContents.createdAt,
      updatedAt: dbSchema.appContents.updatedAt,
      syncRevision: dbSchema.appContents.syncRevision,
    })
    .from(dbSchema.appContents)
    .where(
      and(eq(dbSchema.appContents.ownerId, userId), gt(dbSchema.appContents.syncRevision, cursor))
    )
    .orderBy(asc(dbSchema.appContents.syncRevision))

  const linksByContent = new Map<string, string[]>()
  const contentIds = contentRows.map((row) => row.id)
  if (contentIds.length > 0) {
    const linkRows = await db
      .select({
        contentId: dbSchema.appCollectionContents.contentId,
        collectionUid: dbSchema.appCollections.uid,
      })
      .from(dbSchema.appCollectionContents)
      .innerJoin(
        dbSchema.appCollections,
        eq(dbSchema.appCollections.id, dbSchema.appCollectionContents.collectionId)
      )
      .where(inArray(dbSchema.appCollectionContents.contentId, contentIds))
    for (const row of linkRows) {
      const list = linksByContent.get(row.contentId) ?? []
      if (!list.includes(row.collectionUid)) {
        list.push(row.collectionUid)
      }
      linksByContent.set(row.contentId, list)
    }
  }

  const tombstoneRows = await db
    .select({
      entityType: dbSchema.appSyncTombstones.entityType,
      entityId: dbSchema.appSyncTombstones.entityId,
      deletedAt: dbSchema.appSyncTombstones.deletedAt,
      syncRevision: dbSchema.appSyncTombstones.syncRevision,
    })
    .from(dbSchema.appSyncTombstones)
    .where(
      and(
        eq(dbSchema.appSyncTombstones.userId, userId),
        gt(dbSchema.appSyncTombstones.syncRevision, cursor)
      )
    )
    .orderBy(asc(dbSchema.appSyncTombstones.syncRevision))

  let nextCursor = cursor
  const bumpCursor = (revision: number) => {
    const value = Number(revision)
    if (value > nextCursor) {
      nextCursor = value
    }
  }

  const collections: SyncCollectionOutput[] = []
  for (const row of collectionRows) {
    bumpCursor(row.syncRevision)
    collections.push({
      uid: row.uid,
      name: row.name,
      color: row.color,
      created_at: toIsoString(row.createdAt),
      updated_at: toIsoString(row.updatedAt),
      deleted: false,
    })
  }
  const contents: SyncContentOutput[] = []
  for (const row of contentRows) {
    bumpCursor(row.syncRevision)
    contents.push({
      uid: row.uid,
      kind: row.kind === 'sentence' ? 'sentence' : row.kind === 'phrase' ? 'phrase' : 'word',
      text: row.text,
      translation: row.translation,
      meta: normalizeAppMeta(row.meta),
      collection_uids: linksByContent.get(row.id) ?? [],
      created_at: toIsoString(row.createdAt),
      updated_at: toIsoString(row.updatedAt),
      deleted: false,
    })
  }
  for (const row of tombstoneRows) {
    bumpCursor(row.syncRevision)
    const deletedAt = toIsoString(row.deletedAt)
    if (row.entityType === 'collection') {
      collections.push({
        uid: row.entityId,
        name: '',
        color: '#3d8bff',
        created_at: deletedAt,
        updated_at: deletedAt,
        deleted: true,
      })
    } else if (row.entityType === 'content') {
      contents.push({
        uid: row.entityId,
        kind: 'word',
        text: '',
        translation: null,
        meta: null,
        collection_uids: [],
        created_at: deletedAt,
        updated_at: deletedAt,
        deleted: true,
      })
    }
  }

  return {
    cursor: nextCursor,
    changes: { collections, contents },
  }
}

export const syncAppData = async (
  userId: string,
  input: SyncRequestData
): Promise<SyncResponseData> => {
  for (const collection of input.changes.collections) {
    await applyCollectionInput(userId, collection)
  }
  for (const content of input.changes.contents) {
    await applyContentInput(userId, content)
  }
  return pullSyncChanges(userId, input.cursor)
}
