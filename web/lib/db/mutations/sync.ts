import { and, asc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import { badRequestError } from '@/lib/error/response'
import { createId } from '@/lib/id'
import type {
  SyncCollectionInput,
  SyncCollectionOutput,
  SyncContentInput,
  SyncContentOutput,
  SyncProgressInput,
  SyncReferenceForkInput,
  SyncReferenceInput,
  SyncReferenceOutput,
  SyncRequestData,
  SyncResponseData,
  SyncReviewInput,
} from '@/lib/schemas/sync'
import { queryAppCollection } from '../queries/collections'
import { contentIdsInCollection, queryAppContent } from '../queries/contents'
import {
  appTextHash,
  normalizeAppMeta,
  normalizeAppWhitespace,
  normalizeOptionalText,
  toIso,
} from '@/lib/utils/app'
import { nowDate, toIsoString } from '@/lib/utils/date'

const parseSyncDate = (value: string, label: string): Date => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    throw badRequestError(`${label} 时间格式无效。`)
  }
  return date
}

const parseOptionalSyncDate = (value: string | null | undefined, label: string): Date | null => {
  if (!value) {
    return null
  }
  return parseSyncDate(value, label)
}

const resolveSyncContent = async (userId: string, contentUid: string) => {
  const [row] = await db
    .select({ id: dbSchema.appContents.id })
    .from(dbSchema.appContents)
    .where(eq(dbSchema.appContents.uid, contentUid))
    .limit(1)
  if (!row) {
    return null
  }
  return queryAppContent(userId, row.id)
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

const resolveForkSource = async (input: SyncCollectionInput) => {
  if (input.fork_mode !== 'reference' || !input.source_collection_id) {
    return null
  }
  const source = await queryAppCollection(null, input.source_collection_id)
  if (!source || source.owner_id || source.visibility !== 'public') {
    throw badRequestError('只能引用官方公共集合。')
  }
  return source
}

const applyCollectionInput = async (userId: string, input: SyncCollectionInput) => {
  const createdAt = parseSyncDate(input.created_at, 'created_at')
  const updatedAt = parseSyncDate(input.updated_at, 'updated_at')
  const existing = await findOwnedCollectionByUid(userId, input.uid)
  const forkSource = await resolveForkSource(input)
  const forkFields = forkSource
    ? {
        forkMode: 'reference',
        forkedFromCollectionId: forkSource.id,
        visibility: 'private' as const,
      }
    : {}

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
        ...forkFields,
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
        ...forkFields,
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
    forkMode: forkSource ? 'reference' : 'copy',
    forkedFromCollectionId: forkSource?.id ?? null,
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
        updatedAt: createdAt,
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

const applyProgressInput = async (userId: string, input: SyncProgressInput) => {
  const content = await resolveSyncContent(userId, input.content_uid)
  if (!content) {
    return
  }
  const updatedAt = parseSyncDate(input.updated_at, 'updated_at')
  const [existing] = await db
    .select({ updatedAt: dbSchema.appUserContents.updatedAt })
    .from(dbSchema.appUserContents)
    .where(
      and(
        eq(dbSchema.appUserContents.userId, userId),
        eq(dbSchema.appUserContents.contentId, content.id)
      )
    )
    .limit(1)
  if (existing && existing.updatedAt.getTime() > updatedAt.getTime()) {
    return
  }
  const lastPracticedAt = parseOptionalSyncDate(input.last_practiced_at, 'last_practiced_at')
  const card = input.card ?? null
  await db.transaction(async (tx) => {
    await tx
      .insert(dbSchema.appUserContents)
      .values({
        userId,
        contentId: content.id,
        practiceCount: input.practice_count,
        lastPracticedAt,
        bestAccuracy: input.best_accuracy ?? null,
        createdAt: updatedAt,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [dbSchema.appUserContents.userId, dbSchema.appUserContents.contentId],
        set: {
          practiceCount: input.practice_count,
          lastPracticedAt,
          bestAccuracy: input.best_accuracy ?? null,
          updatedAt,
        },
      })
    if (card) {
      const cardValues = {
        cardJson: card.card_json ?? {},
        due: parseSyncDate(card.due, 'card.due'),
        state: card.state,
        reps: card.reps,
        lapses: card.lapses,
        lastReview: parseOptionalSyncDate(card.last_review, 'card.last_review'),
        updatedAt,
      }
      await tx
        .insert(dbSchema.appContentCards)
        .values({
          userId,
          contentId: content.id,
          ...cardValues,
          createdAt: updatedAt,
        })
        .onConflictDoUpdate({
          target: [dbSchema.appContentCards.userId, dbSchema.appContentCards.contentId],
          set: cardValues,
        })
    } else {
      await tx
        .delete(dbSchema.appContentCards)
        .where(
          and(
            eq(dbSchema.appContentCards.userId, userId),
            eq(dbSchema.appContentCards.contentId, content.id)
          )
        )
    }
  })
}

const applyReviewInput = async (userId: string, input: SyncReviewInput) => {
  const content = await resolveSyncContent(userId, input.content_uid)
  if (!content) {
    return
  }
  const reviewedAt = parseSyncDate(input.reviewed_at, 'reviewed_at')
  await db
    .insert(dbSchema.appContentReviews)
    .values({
      uid: input.uid,
      userId,
      contentId: content.id,
      rating: input.rating,
      reviewJson: input.review_json ?? {},
      reviewedAt,
    })
    .onConflictDoNothing()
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
    const overrideLinkRows = await db
      .select({
        contentId: dbSchema.appCollectionContentOverrides.contentId,
        collectionUid: dbSchema.appCollections.uid,
      })
      .from(dbSchema.appCollectionContentOverrides)
      .innerJoin(
        dbSchema.appCollections,
        eq(dbSchema.appCollections.id, dbSchema.appCollectionContentOverrides.collectionId)
      )
      .where(
        and(
          inArray(dbSchema.appCollectionContentOverrides.contentId, contentIds),
          isNotNull(dbSchema.appCollectionContentOverrides.contentId)
        )
      )
    for (const row of overrideLinkRows) {
      if (!row.contentId) {
        continue
      }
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

  const progressRows = await db
    .select({
      contentUid: dbSchema.appContents.uid,
      practiceCount: dbSchema.appUserContents.practiceCount,
      lastPracticedAt: dbSchema.appUserContents.lastPracticedAt,
      bestAccuracy: dbSchema.appUserContents.bestAccuracy,
      updatedAt: dbSchema.appUserContents.updatedAt,
      syncRevision: dbSchema.appUserContents.syncRevision,
      cardJson: dbSchema.appContentCards.cardJson,
      cardDue: dbSchema.appContentCards.due,
      cardState: dbSchema.appContentCards.state,
      cardReps: dbSchema.appContentCards.reps,
      cardLapses: dbSchema.appContentCards.lapses,
      cardLastReview: dbSchema.appContentCards.lastReview,
    })
    .from(dbSchema.appUserContents)
    .innerJoin(
      dbSchema.appContents,
      eq(dbSchema.appContents.id, dbSchema.appUserContents.contentId)
    )
    .leftJoin(
      dbSchema.appContentCards,
      and(
        eq(dbSchema.appContentCards.userId, userId),
        eq(dbSchema.appContentCards.contentId, dbSchema.appUserContents.contentId)
      )
    )
    .where(
      and(
        eq(dbSchema.appUserContents.userId, userId),
        gt(dbSchema.appUserContents.syncRevision, cursor)
      )
    )
    .orderBy(asc(dbSchema.appUserContents.syncRevision))

  const reviewRows = await db
    .select({
      uid: dbSchema.appContentReviews.uid,
      contentUid: dbSchema.appContents.uid,
      rating: dbSchema.appContentReviews.rating,
      reviewJson: dbSchema.appContentReviews.reviewJson,
      reviewedAt: dbSchema.appContentReviews.reviewedAt,
      syncRevision: dbSchema.appContentReviews.syncRevision,
    })
    .from(dbSchema.appContentReviews)
    .innerJoin(
      dbSchema.appContents,
      eq(dbSchema.appContents.id, dbSchema.appContentReviews.contentId)
    )
    .where(
      and(
        eq(dbSchema.appContentReviews.userId, userId),
        gt(dbSchema.appContentReviews.syncRevision, cursor)
      )
    )
    .orderBy(asc(dbSchema.appContentReviews.syncRevision))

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

  const progress = []
  for (const row of progressRows) {
    bumpCursor(row.syncRevision)
    const hasCard =
      row.cardState !== null && row.cardDue !== null
    progress.push({
      content_uid: row.contentUid,
      practice_count: Number(row.practiceCount ?? 0),
      last_practiced_at: toIso(row.lastPracticedAt),
      best_accuracy: row.bestAccuracy ?? null,
      card: hasCard
        ? {
            card_json: row.cardJson ?? {},
            due: toIso(row.cardDue) ?? '',
            state: Number(row.cardState),
            reps: Number(row.cardReps ?? 0),
            lapses: Number(row.cardLapses ?? 0),
            last_review: toIso(row.cardLastReview),
          }
        : null,
      updated_at: toIsoString(row.updatedAt) ?? '',
    })
  }
  const reviews = []
  for (const row of reviewRows) {
    bumpCursor(row.syncRevision)
    reviews.push({
      uid: row.uid,
      content_uid: row.contentUid,
      rating: Number(row.rating),
      review_json: row.reviewJson ?? {},
      reviewed_at: toIsoString(row.reviewedAt) ?? '',
    })
  }

  return {
    cursor: nextCursor,
    changes: { collections, contents, progress, reviews },
    references: [],
  }
}

const pullSyncReferences = async (
  references: SyncReferenceInput[] | undefined
): Promise<SyncReferenceOutput[]> => {
  if (!references || references.length === 0) {
    return []
  }
  const results: SyncReferenceOutput[] = []
  for (const reference of references) {
    const collection = await queryAppCollection(null, reference.collection_id)
    if (!collection || collection.owner_id || collection.visibility !== 'public') {
      continue
    }
    const effectiveIds = contentIdsInCollection(collection.id)
    const activeRows = await db
      .select({
        uid: dbSchema.appContents.uid,
        syncRevision: dbSchema.appContents.syncRevision,
      })
      .from(dbSchema.appContents)
      .where(inArray(dbSchema.appContents.id, effectiveIds))
    let revision = Number(reference.revision ?? 0)
    for (const row of activeRows) {
      revision = Math.max(revision, Number(row.syncRevision ?? 0))
    }
    const changedRows = await db
      .select({
        uid: dbSchema.appContents.uid,
        kind: dbSchema.appContents.kind,
        text: dbSchema.appContents.text,
        translation: dbSchema.appContents.translation,
        meta: dbSchema.appContents.meta,
        createdAt: dbSchema.appContents.createdAt,
        updatedAt: dbSchema.appContents.updatedAt,
      })
      .from(dbSchema.appContents)
      .where(
        and(
          inArray(dbSchema.appContents.id, effectiveIds),
          gt(dbSchema.appContents.syncRevision, Number(reference.revision ?? 0))
        )
      )
      .orderBy(asc(dbSchema.appContents.syncRevision))
    results.push({
      collection_id: collection.id,
      name: collection.name,
      color: collection.color,
      revision,
      active_uids: activeRows.map((row) => row.uid).filter(Boolean),
      contents: changedRows.map((row) => ({
        uid: row.uid,
        kind: row.kind === 'sentence' ? 'sentence' : row.kind === 'phrase' ? 'phrase' : 'word',
        text: row.text,
        translation: row.translation,
        meta: normalizeAppMeta(row.meta),
        collection_uids: [],
        created_at: toIsoString(row.createdAt),
        updated_at: toIsoString(row.updatedAt),
        deleted: false,
      })),
    })
  }
  return results
}

const applyReferenceForks = async (
  userId: string,
  forks: SyncReferenceForkInput[] | undefined
) => {
  if (!forks || forks.length === 0) {
    return
  }
  for (const fork of forks) {
    const [collection] = await db
      .select({
        id: dbSchema.appCollections.id,
        forkMode: dbSchema.appCollections.forkMode,
        forkedFromCollectionId: dbSchema.appCollections.forkedFromCollectionId,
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
      .where(eq(dbSchema.appCollections.uid, fork.collection_uid))
      .limit(1)
    if (
      !collection ||
      collection.forkMode !== 'reference' ||
      !collection.forkedFromCollectionId
    ) {
      continue
    }
    const sourceCollectionId = collection.forkedFromCollectionId
    await db
      .delete(dbSchema.appCollectionContentOverrides)
      .where(eq(dbSchema.appCollectionContentOverrides.collectionId, collection.id))

    for (const override of fork.overrides) {
      const [source] = await db
        .select({ id: dbSchema.appContents.id })
        .from(dbSchema.appContents)
        .where(
          and(
            eq(dbSchema.appContents.uid, override.source_content_uid),
            inArray(dbSchema.appContents.id, contentIdsInCollection(sourceCollectionId))
          )
        )
        .limit(1)
      if (!source) {
        continue
      }
      let contentId: string | null = null
      if (override.content) {
        const content = { ...override.content, collection_uids: [] }
        await applyContentInput(userId, content)
        const [row] = await db
          .select({ id: dbSchema.appContents.id })
          .from(dbSchema.appContents)
          .where(
            and(
              eq(dbSchema.appContents.ownerId, userId),
              eq(dbSchema.appContents.uid, content.uid)
            )
          )
          .limit(1)
        contentId = row?.id ?? null
      }
      const now = nowDate()
      await db
        .insert(dbSchema.appCollectionContentOverrides)
        .values({
          collectionId: collection.id,
          sourceContentId: source.id,
          contentId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            dbSchema.appCollectionContentOverrides.collectionId,
            dbSchema.appCollectionContentOverrides.sourceContentId,
          ],
          set: {
            contentId,
            updatedAt: now,
          },
        })
    }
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
  for (const progress of input.changes.progress ?? []) {
    await applyProgressInput(userId, progress)
  }
  for (const review of input.changes.reviews ?? []) {
    await applyReviewInput(userId, review)
  }
  await applyReferenceForks(userId, input.reference_forks)
  const pulled = await pullSyncChanges(userId, input.cursor)
  const references = await pullSyncReferences(input.references)
  return { ...pulled, references }
}
