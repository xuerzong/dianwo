import {
  and,
  asc,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  notExists,
  or,
  sql,
  type SQLWrapper,
} from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import {
  appStateFromCardState,
  type AppCardState,
  type AppContentCollectionResponseData,
  type AppContentKind,
  type ListAppContentsRequestData,
  type AppContentMeta,
  type AppContentResponseData,
  type AppScope,
  type AppVisibility,
} from '@/lib/schemas/app'
import { normalizeAppMeta, toIso } from '@/lib/utils/app'
import { collectionAccessCondition, publiclyVisibleCollectionCondition } from './collections'
import { effectiveCollectionContentIdsSql } from './effective'

export const contentSelect = {
  id: dbSchema.appContents.id,
  ownerId: dbSchema.appContents.ownerId,
  visibility: dbSchema.appContents.visibility,
  kind: dbSchema.appContents.kind,
  text: dbSchema.appContents.text,
  lemma: dbSchema.appContents.lemma,
  textHash: dbSchema.appContents.textHash,
  translation: dbSchema.appContents.translation,
  practiceCount: dbSchema.appUserContents.practiceCount,
  lastPracticedAt: dbSchema.appUserContents.lastPracticedAt,
  bestAccuracy: dbSchema.appUserContents.bestAccuracy,
  meta: dbSchema.appContents.meta,
  cardState: dbSchema.appContentCards.state,
  cardDue: dbSchema.appContentCards.due,
  cardReps: dbSchema.appContentCards.reps,
  cardLapses: dbSchema.appContentCards.lapses,
  cardLastReview: dbSchema.appContentCards.lastReview,
  createdAt: dbSchema.appContents.createdAt,
  updatedAt: dbSchema.appContents.updatedAt,
}

export type ContentRow = {
  id: string
  ownerId: string | null
  visibility: string
  kind: string
  text: string
  lemma: string | null
  textHash: string
  translation: string | null
  practiceCount: number | null
  lastPracticedAt: Date | null
  bestAccuracy: number | null
  meta: AppContentMeta
  cardState: number | null
  cardDue: Date | null
  cardReps: number | null
  cardLapses: number | null
  cardLastReview: Date | null
  createdAt: Date
  updatedAt: Date
}

export const normalizeKind = (kind: string): AppContentKind => {
  if (kind === 'sentence' || kind === 'phrase') {
    return kind
  }
  return 'word'
}

export const mapContent = (
  row: ContentRow,
  collections: AppContentCollectionResponseData[],
  userId: string | null,
  ownedCollectionIds: Set<string> = new Set()
): AppContentResponseData => ({
  id: row.id,
  owner_id: row.ownerId,
  visibility: (row.visibility === 'public' ? 'public' : 'private') as AppVisibility,
  editable:
    userId !== null &&
    (row.ownerId === userId ||
      collections.some((collection) => ownedCollectionIds.has(collection.id))),
  kind: normalizeKind(row.kind),
  collections,
  text: row.text,
  lemma: row.lemma,
  text_hash: row.textHash,
  translation: row.translation,
  practice_count: Number(row.practiceCount ?? 0),
  last_practiced_at: toIso(row.lastPracticedAt),
  best_accuracy: row.bestAccuracy,
  meta: normalizeAppMeta(row.meta),
  card:
    row.cardState !== null && row.cardDue !== null
      ? {
          state: appStateFromCardState(row.cardState) as AppCardState,
          due: toIso(row.cardDue) ?? '',
          reps: row.cardReps ?? 0,
          lapses: row.cardLapses ?? 0,
          last_review: toIso(row.cardLastReview),
        }
      : null,
  created_at: toIso(row.createdAt) ?? '',
  updated_at: toIso(row.updatedAt) ?? '',
})

export const contentBaseQuery = (userId: string | null) =>
  db
    .select(contentSelect)
    .from(dbSchema.appContents)
    .leftJoin(
      dbSchema.appUserContents,
      and(
        eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
        userId ? eq(dbSchema.appUserContents.userId, userId) : sql`false`
      )
    )
    .leftJoin(
      dbSchema.appContentCards,
      and(
        eq(dbSchema.appContentCards.contentId, dbSchema.appContents.id),
        userId ? eq(dbSchema.appContentCards.userId, userId) : sql`false`
      )
    )

export const loadContentCollections = async (
  userId: string | null,
  contentIds: string[],
  publicOnly = false
): Promise<Map<string, AppContentCollectionResponseData[]>> => {
  const publicCondition = publicOnly ? publiclyVisibleCollectionCondition() : undefined
  const grouped = new Map<string, AppContentCollectionResponseData[]>()
  if (contentIds.length === 0) {
    return grouped
  }

  const addCollection = (contentId: string, item: AppContentCollectionResponseData) => {
    const items = grouped.get(contentId) ?? []
    if (!items.some((collection) => collection.id === item.id)) {
      items.push(item)
    }
    grouped.set(contentId, items)
  }

  const directRows = await db
    .select({
      contentId: dbSchema.appCollectionContents.contentId,
      id: dbSchema.appCollections.id,
      name: dbSchema.appCollections.name,
      color: dbSchema.appCollections.color,
    })
    .from(dbSchema.appCollectionContents)
    .innerJoin(
      dbSchema.appCollections,
      eq(dbSchema.appCollections.id, dbSchema.appCollectionContents.collectionId)
    )
    .leftJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        userId ? eq(dbSchema.appCollectionsToUsers.userId, userId) : sql`false`
      )
    )
    .where(
      and(
        inArray(dbSchema.appCollectionContents.contentId, contentIds),
        collectionAccessCondition(userId),
        publicCondition
      )
    )

  const inheritedRows = await db
    .select({
      contentId: dbSchema.appCollectionContents.contentId,
      id: dbSchema.appCollections.id,
      name: dbSchema.appCollections.name,
      color: dbSchema.appCollections.color,
    })
    .from(dbSchema.appCollections)
    .innerJoin(
      dbSchema.appCollectionContents,
      and(
        eq(
          dbSchema.appCollectionContents.collectionId,
          dbSchema.appCollections.forkedFromCollectionId
        ),
        inArray(dbSchema.appCollectionContents.contentId, contentIds)
      )
    )
    .leftJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        userId ? eq(dbSchema.appCollectionsToUsers.userId, userId) : sql`false`
      )
    )
    .where(
      and(
        eq(dbSchema.appCollections.forkMode, 'reference'),
        collectionAccessCondition(userId),
        publicCondition,
        notExists(
          db
            .select({ one: sql`1` })
            .from(dbSchema.appCollectionContentOverrides)
            .where(
              and(
                eq(dbSchema.appCollectionContentOverrides.collectionId, dbSchema.appCollections.id),
                eq(
                  dbSchema.appCollectionContentOverrides.sourceContentId,
                  dbSchema.appCollectionContents.contentId
                )
              )
            )
        )
      )
    )

  const overrideRows = await db
    .select({
      contentId: dbSchema.appCollectionContentOverrides.contentId,
      id: dbSchema.appCollections.id,
      name: dbSchema.appCollections.name,
      color: dbSchema.appCollections.color,
    })
    .from(dbSchema.appCollectionContentOverrides)
    .innerJoin(
      dbSchema.appCollections,
      eq(dbSchema.appCollections.id, dbSchema.appCollectionContentOverrides.collectionId)
    )
    .leftJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        userId ? eq(dbSchema.appCollectionsToUsers.userId, userId) : sql`false`
      )
    )
    .where(
      and(
        inArray(dbSchema.appCollectionContentOverrides.contentId, contentIds),
        eq(dbSchema.appCollections.forkMode, 'reference'),
        collectionAccessCondition(userId),
        publicCondition,
        exists(
          db
            .select({ one: sql`1` })
            .from(dbSchema.appCollectionContents)
            .where(
              and(
                eq(
                  dbSchema.appCollectionContents.collectionId,
                  dbSchema.appCollections.forkedFromCollectionId
                ),
                eq(
                  dbSchema.appCollectionContents.contentId,
                  dbSchema.appCollectionContentOverrides.sourceContentId
                )
              )
            )
        )
      )
    )

  for (const rows of [directRows, inheritedRows, overrideRows]) {
    for (const row of rows) {
      if (!row.contentId) {
        continue
      }
      addCollection(row.contentId, { id: row.id, name: row.name, color: row.color })
    }
  }

  for (const items of grouped.values()) {
    items.sort(
      (a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.id.localeCompare(b.id)
    )
  }

  return grouped
}

export const mapContents = async (
  userId: string | null,
  rows: ContentRow[],
  options?: { publicOnlyCollections?: boolean }
): Promise<AppContentResponseData[]> => {
  const collections = await loadContentCollections(
    userId,
    rows.map((row) => row.id),
    options?.publicOnlyCollections ?? false
  )
  const ownedCollectionIds = new Set<string>()
  if (userId) {
    const collectionIds = Array.from(
      new Set(
        Array.from(collections.values()).flatMap((items) =>
          items.map((collection) => collection.id)
        )
      )
    )
    if (collectionIds.length > 0) {
      const ownedRows = await db
        .select({ collectionId: dbSchema.appCollectionsToUsers.collectionId })
        .from(dbSchema.appCollectionsToUsers)
        .where(
          and(
            eq(dbSchema.appCollectionsToUsers.userId, userId),
            eq(dbSchema.appCollectionsToUsers.role, 'owner'),
            inArray(dbSchema.appCollectionsToUsers.collectionId, collectionIds)
          )
        )
      for (const row of ownedRows) {
        ownedCollectionIds.add(row.collectionId)
      }
    }
  }
  return rows.map((row) =>
    mapContent(row, collections.get(row.id) ?? [], userId, ownedCollectionIds)
  )
}

export const accessibleCollectionIdsQuery = (userId: string) =>
  db
    .select({ collectionId: dbSchema.appCollections.id })
    .from(dbSchema.appCollections)
    .leftJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        eq(dbSchema.appCollectionsToUsers.userId, userId)
      )
    )
    .where(collectionAccessCondition(userId))

export const userCollectionIdsQuery = (userId: string) =>
  db
    .select({ collectionId: dbSchema.appCollectionsToUsers.collectionId })
    .from(dbSchema.appCollectionsToUsers)
    .where(eq(dbSchema.appCollectionsToUsers.userId, userId))

export const publicCollectionIdsQuery = () =>
  db
    .select({ collectionId: dbSchema.appCollections.id })
    .from(dbSchema.appCollections)
    .where(publiclyVisibleCollectionCondition())

export const contentIdsInCollectionsQuery = (collectionIds: SQLWrapper) => {
  return effectiveCollectionContentIdsSql(collectionIds)
}

export const accessibleContentCondition = (userId: string | null) => {
  if (!userId) {
    return eq(dbSchema.appContents.visibility, 'public')
  }
  const accessibleContentIds = contentIdsInCollectionsQuery(accessibleCollectionIdsQuery(userId))
  return or(
    eq(dbSchema.appContents.ownerId, userId),
    eq(dbSchema.appContents.visibility, 'public'),
    inArray(dbSchema.appContents.id, accessibleContentIds)
  )
}

export const scopeContentCondition = (userId: string, scope: AppScope) => {
  if (scope === 'mine') {
    const userContentIds = contentIdsInCollectionsQuery(userCollectionIdsQuery(userId))
    return or(
      eq(dbSchema.appContents.ownerId, userId),
      inArray(dbSchema.appContents.id, userContentIds)
    )
  }
  if (scope === 'public') {
    const publicContentIds = contentIdsInCollectionsQuery(publicCollectionIdsQuery())
    return or(
      eq(dbSchema.appContents.visibility, 'public'),
      inArray(dbSchema.appContents.id, publicContentIds)
    )
  }
  return accessibleContentCondition(userId)
}

export const contentIdsInCollection = (collectionId: string) => {
  return effectiveCollectionContentIdsSql(sql`select ${collectionId}::varchar`)
}

export interface CollectionExportContent {
  uid: string
  kind: AppContentKind
  text: string
  translation: string | null
  meta: AppContentMeta
}

export interface CollectionExportData {
  revision: number
  contents: CollectionExportContent[]
}

export const queryCollectionCurrentRevision = async (collectionId: string): Promise<number> => {
  const [collectionRow] = await db
    .select({ syncRevision: dbSchema.appCollections.syncRevision })
    .from(dbSchema.appCollections)
    .where(eq(dbSchema.appCollections.id, collectionId))
    .limit(1)
  const [contentRow] = await db
    .select({
      revision: sql<number>`coalesce(max(${dbSchema.appContents.syncRevision}), 0)`.mapWith(Number),
    })
    .from(dbSchema.appContents)
    .where(inArray(dbSchema.appContents.id, contentIdsInCollection(collectionId)))
  return Math.max(Number(collectionRow?.syncRevision ?? 0), Number(contentRow?.revision ?? 0))
}

export const queryCollectionExportData = async (
  collectionId: string
): Promise<CollectionExportData> => {
  const [collectionRow] = await db
    .select({ syncRevision: dbSchema.appCollections.syncRevision })
    .from(dbSchema.appCollections)
    .where(eq(dbSchema.appCollections.id, collectionId))
    .limit(1)
  const rows = await db
    .select({
      uid: dbSchema.appContents.uid,
      kind: dbSchema.appContents.kind,
      text: dbSchema.appContents.text,
      translation: dbSchema.appContents.translation,
      meta: dbSchema.appContents.meta,
      syncRevision: dbSchema.appContents.syncRevision,
    })
    .from(dbSchema.appContents)
    .where(inArray(dbSchema.appContents.id, contentIdsInCollection(collectionId)))
    .orderBy(asc(dbSchema.appContents.createdAt), asc(dbSchema.appContents.id))
  let revision = Number(collectionRow?.syncRevision ?? 0)
  const contents = rows.map((row) => {
    revision = Math.max(revision, Number(row.syncRevision ?? 0))
    return {
      uid: row.uid,
      kind: normalizeKind(row.kind),
      text: row.text,
      translation: row.translation,
      meta: normalizeAppMeta(row.meta),
    }
  })
  return { revision, contents }
}

export const queryAppContents = async (
  userId: string,
  opts: ListAppContentsRequestData
): Promise<AppContentResponseData[]> => {
  const pattern = opts.query ? `%${opts.query.toLowerCase()}%` : undefined
  let orderBy
  if (opts.kind === 'sentence') {
    orderBy = [desc(dbSchema.appContents.createdAt), desc(dbSchema.appContents.id)]
  } else if (opts.kind) {
    orderBy = [
      sql`lower(coalesce(${dbSchema.appContents.lemma}, ${dbSchema.appContents.text})) asc`,
      asc(dbSchema.appContents.id),
    ]
  } else {
    orderBy = [
      sql`case when ${dbSchema.appContents.kind} = 'sentence' then 0 else 1 end asc`,
      sql`case when ${dbSchema.appContents.kind} = 'sentence' then ${dbSchema.appContents.createdAt} end desc`,
      sql`case when ${dbSchema.appContents.kind} = 'sentence' then ${dbSchema.appContents.id} end desc`,
      sql`case when ${dbSchema.appContents.kind} <> 'sentence' then lower(coalesce(${dbSchema.appContents.lemma}, ${dbSchema.appContents.text})) end asc`,
      asc(dbSchema.appContents.id),
    ]
  }

  const rows = await contentBaseQuery(userId)
    .where(
      and(
        scopeContentCondition(userId, opts.scope),
        opts.collection_id
          ? inArray(dbSchema.appContents.id, contentIdsInCollection(opts.collection_id))
          : undefined,
        opts.kind ? eq(dbSchema.appContents.kind, opts.kind) : undefined,
        pattern
          ? or(
              ilike(sql`coalesce(${dbSchema.appContents.lemma}, '')`, pattern),
              ilike(dbSchema.appContents.text, pattern),
              ilike(sql`coalesce(${dbSchema.appContents.translation}, '')`, pattern)
            )
          : undefined
      )
    )
    .orderBy(...orderBy)
    .limit(opts.limit)
    .offset(opts.offset)

  return mapContents(userId, rows)
}

export const queryAppContent = async (
  userId: string | null,
  contentId: string
): Promise<AppContentResponseData | null> => {
  const [row] = await contentBaseQuery(userId)
    .where(and(accessibleContentCondition(userId), eq(dbSchema.appContents.id, contentId)))
    .limit(1)

  if (!row) {
    return null
  }
  const [content] = await mapContents(userId, [row])
  return content ?? null
}
