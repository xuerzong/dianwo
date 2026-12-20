import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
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
import { normalizeAppMeta, toIso } from '@/lib/server/utils/app'
import {
  collectionAccessCondition,
  publiclyVisibleCollectionCondition,
} from './collections'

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
  userId: string | null
): AppContentResponseData => ({
  id: row.id,
  owner_id: row.ownerId,
  visibility: (row.visibility === 'public' ? 'public' : 'private') as AppVisibility,
  editable: userId !== null && row.ownerId === userId,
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
          due: row.cardDue.toISOString(),
          reps: row.cardReps ?? 0,
          lapses: row.cardLapses ?? 0,
          last_review: toIso(row.cardLastReview),
        }
      : null,
  created_at: row.createdAt.toISOString(),
  updated_at: row.updatedAt.toISOString(),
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
  contentIds: string[]
): Promise<Map<string, AppContentCollectionResponseData[]>> => {
  const grouped = new Map<string, AppContentCollectionResponseData[]>()
  if (contentIds.length === 0) {
    return grouped
  }
  const rows = await db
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
        collectionAccessCondition(userId)
      )
    )
    .orderBy(sql`lower(${dbSchema.appCollections.name}) asc`, asc(dbSchema.appCollections.id))

  for (const row of rows) {
    const items = grouped.get(row.contentId) ?? []
    items.push({ id: row.id, name: row.name, color: row.color })
    grouped.set(row.contentId, items)
  }
  return grouped
}

export const mapContents = async (
  userId: string | null,
  rows: ContentRow[]
): Promise<AppContentResponseData[]> => {
  const collections = await loadContentCollections(
    userId,
    rows.map((row) => row.id)
  )
  return rows.map((row) => mapContent(row, collections.get(row.id) ?? [], userId))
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

export const contentIdsInCollectionsQuery = (
  collectionIds:
    | ReturnType<typeof accessibleCollectionIdsQuery>
    | ReturnType<typeof userCollectionIdsQuery>
    | ReturnType<typeof publicCollectionIdsQuery>
) =>
  db
    .select({ contentId: dbSchema.appCollectionContents.contentId })
    .from(dbSchema.appCollectionContents)
    .where(inArray(dbSchema.appCollectionContents.collectionId, collectionIds))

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

export const contentIdsInCollection = (collectionId: string) =>
  db
    .select({ contentId: dbSchema.appCollectionContents.contentId })
    .from(dbSchema.appCollectionContents)
    .where(eq(dbSchema.appCollectionContents.collectionId, collectionId))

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
