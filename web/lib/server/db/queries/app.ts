import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import {
  appStateFromCardState,
  type AppActivityDayResponseData,
  type AppCardState,
  type ListAppCollectionsRequestData,
  type AppCollectionMemberResponseData,
  type AppCollectionResponseData,
  type AppContentCollectionResponseData,
  type AppContentKind,
  type ListAppContentsRequestData,
  type AppContentMeta,
  type AppContentResponseData,
  type AppContentReviewResponseData,
  type AppContentStatsResponseData,
  type AppDashboardResponseData,
  type AppReviewQueueRequestData,
  type AppScope,
  type AppVisibility,
} from '@/lib/schemas/app'
import type {
  PageResponseData,
  ListCommunityContentsRequestData,
  ListCommunityRequestData,
} from '@/lib/schemas/community'
import { isShareId } from '@/lib/server/id'
import { appNotFound, normalizeAppMeta, toIso } from '@/lib/server/utils/app'
import { addDays, getDayString } from '@/lib/server/utils/date'

const collectionSelect = {
  id: dbSchema.appCollections.id,
  name: dbSchema.appCollections.name,
  color: dbSchema.appCollections.color,
  visibility: dbSchema.appCollections.visibility,
  shareId: dbSchema.appCollections.shareId,
  memberRole: dbSchema.appCollectionsToUsers.role,
  ownerId: sql<string>`coalesce((
    select owner.user_id from app_collections_to_users owner
    where owner.collection_id = ${dbSchema.appCollections.id}
      and owner.role = 'owner'
    limit 1
  ), '')`,
  forkedFromCollectionId: dbSchema.appCollections.forkedFromCollectionId,
  forkedFromOwnerId: sql<string>`coalesce((
    select owner.user_id from app_collections source
    join app_collections_to_users owner
      on owner.collection_id = source.id
      and owner.role = 'owner'
    where source.id = ${dbSchema.appCollections.forkedFromCollectionId}
    limit 1
  ), '')`,
  forkedFromOwnerName: sql<string>`coalesce((
    select account.name from app_collections source
    join app_collections_to_users owner
      on owner.collection_id = source.id
      and owner.role = 'owner'
    join users account on account.id = owner.user_id
    where source.id = ${dbSchema.appCollections.forkedFromCollectionId}
    limit 1
  ), '')`,
  createdAt: dbSchema.appCollections.createdAt,
  updatedAt: dbSchema.appCollections.updatedAt,
  sentenceCount: sql<number>`(
    select count(*) from app_collection_contents cc
    join app_contents content on content.id = cc.content_id
    where cc.collection_id = ${dbSchema.appCollections.id}
      and content.kind = 'sentence'
  )`.mapWith(Number),
  wordCount: sql<number>`(
    select count(*) from app_collection_contents cc
    join app_contents content on content.id = cc.content_id
    where cc.collection_id = ${dbSchema.appCollections.id}
      and content.kind in ('word', 'phrase')
  )`.mapWith(Number),
  addCount: sql<number>`(
    select count(*) from app_collections fork
    where fork.forked_from_collection_id = ${dbSchema.appCollections.id}
  )`.mapWith(Number),
}

type CollectionRow = {
  id: string
  name: string
  color: string
  visibility: string
  shareId: string | null
  memberRole: string | null
  ownerId: string
  forkedFromCollectionId: string | null
  forkedFromOwnerId: string
  forkedFromOwnerName: string
  createdAt: Date
  updatedAt: Date
  sentenceCount: number
  wordCount: number
  addCount: number
}

const mapCollection = (row: CollectionRow, userId: string | null): AppCollectionResponseData => {
  const isOwner = userId !== null && row.ownerId === userId
  const role = isOwner ? 'owner' : row.memberRole ? 'member' : 'public'
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    owner_id: row.ownerId,
    visibility: (row.visibility === 'public' ? 'public' : 'private') as AppVisibility,
    role,
    editable: isOwner,
    sentence_count: Number(row.sentenceCount ?? 0),
    word_count: Number(row.wordCount ?? 0),
    add_count: Number(row.addCount ?? 0),
    forked_from_collection_id: row.forkedFromCollectionId,
    forked_from_owner_id: row.forkedFromOwnerId || null,
    forked_from_owner_name: row.forkedFromOwnerName || null,
    share_id: row.shareId,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  }
}

const officialCollectionCondition = () => {
  return sql`not exists (
    select 1 from app_collections_to_users owner
    where owner.collection_id = ${dbSchema.appCollections.id}
      and owner.role = 'owner'
  )`
}

const publiclyVisibleCollectionCondition = () => {
  return and(
    eq(dbSchema.appCollections.visibility, 'public'),
    or(officialCollectionCondition(), isNotNull(dbSchema.appCollections.shareId))
  )
}

const collectionAccessCondition = (userId: string | null) => {
  if (!userId) {
    return publiclyVisibleCollectionCondition()
  }
  return or(
    eq(dbSchema.appCollectionsToUsers.userId, userId),
    publiclyVisibleCollectionCondition()
  )
}

const collectionBaseQuery = (userId: string | null) =>
  db
    .select(collectionSelect)
    .from(dbSchema.appCollections)
    .leftJoin(
      dbSchema.appCollectionsToUsers,
      and(
        eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
        userId ? eq(dbSchema.appCollectionsToUsers.userId, userId) : sql`false`
      )
    )

const contentSelect = {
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

type ContentRow = {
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

const normalizeKind = (kind: string): AppContentKind => {
  if (kind === 'sentence' || kind === 'phrase') {
    return kind
  }
  return 'word'
}

const mapContent = (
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

const contentBaseQuery = (userId: string | null) =>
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

const loadContentCollections = async (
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

const mapContents = async (
  userId: string | null,
  rows: ContentRow[]
): Promise<AppContentResponseData[]> => {
  const collections = await loadContentCollections(
    userId,
    rows.map((row) => row.id)
  )
  return rows.map((row) => mapContent(row, collections.get(row.id) ?? [], userId))
}

const reviewSelect = {
  rating: dbSchema.appContentReviews.rating,
  reviewedAt: dbSchema.appContentReviews.reviewedAt,
}

const mapReview = (row: { rating: number; reviewedAt: Date }): AppContentReviewResponseData => ({
  rating: row.rating,
  reviewed_at: row.reviewedAt.toISOString(),
})

export const queryAppCollections = async (
  userId: string,
  opts: ListAppCollectionsRequestData = { scope: 'all' }
): Promise<AppCollectionResponseData[]> => {
  const scopeCondition =
    opts.scope === 'mine'
      ? eq(dbSchema.appCollectionsToUsers.userId, userId)
      : opts.scope === 'public'
        ? eq(dbSchema.appCollections.visibility, 'public')
        : collectionAccessCondition(userId)

  const rows = await collectionBaseQuery(userId)
    .where(and(collectionAccessCondition(userId), scopeCondition))
    .orderBy(sql`lower(${dbSchema.appCollections.name}) asc`)

  return rows.map((row) => mapCollection(row, userId))
}

export const queryPublicAppCollections = async (): Promise<AppCollectionResponseData[]> => {
  const rows = await collectionBaseQuery(null)
    .where(publiclyVisibleCollectionCondition())
    .orderBy(sql`lower(${dbSchema.appCollections.name}) asc`)

  return rows.map((row) => mapCollection(row, null))
}

export const queryAppCollection = async (
  userId: string | null,
  collectionId: string
): Promise<AppCollectionResponseData | null> => {
  const [row] = await collectionBaseQuery(userId)
    .where(and(eq(dbSchema.appCollections.id, collectionId), collectionAccessCondition(userId)))
    .limit(1)

  return row ? mapCollection(row, userId) : null
}

export const queryAppCollectionByShareId = async (
  userId: string | null,
  shareId: string
): Promise<AppCollectionResponseData | null> => {
  const normalized = shareId.trim()
  if (!isShareId(normalized)) {
    return null
  }
  const [row] = await collectionBaseQuery(userId)
    .where(eq(dbSchema.appCollections.shareId, normalized))
    .limit(1)

  return row ? mapCollection(row, userId) : null
}

export const queryAppCollectionMembers = async (
  userId: string,
  collectionId: string
): Promise<AppCollectionMemberResponseData[] | null> => {
  const collection = await queryAppCollection(userId, collectionId)
  if (!collection) {
    return null
  }

  const rows = await db
    .select({
      userId: dbSchema.appCollectionsToUsers.userId,
      name: dbSchema.users.name,
      role: dbSchema.appCollectionsToUsers.role,
      createdAt: dbSchema.appCollectionsToUsers.createdAt,
    })
    .from(dbSchema.appCollectionsToUsers)
    .leftJoin(dbSchema.users, eq(dbSchema.users.id, dbSchema.appCollectionsToUsers.userId))
    .where(eq(dbSchema.appCollectionsToUsers.collectionId, collectionId))
    .orderBy(
      sql`case when ${dbSchema.appCollectionsToUsers.role} = 'owner' then 0 else 1 end asc`,
      asc(dbSchema.appCollectionsToUsers.createdAt),
      asc(dbSchema.appCollectionsToUsers.userId)
    )

  return rows.map((row) => ({
    user_id: row.userId,
    name: row.name ?? null,
    role: row.userId === collection.owner_id ? 'owner' : 'member',
    created_at: row.createdAt.toISOString(),
  }))
}

const accessibleCollectionIdsQuery = (userId: string) =>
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

const userCollectionIdsQuery = (userId: string) =>
  db
    .select({ collectionId: dbSchema.appCollectionsToUsers.collectionId })
    .from(dbSchema.appCollectionsToUsers)
    .where(eq(dbSchema.appCollectionsToUsers.userId, userId))

const publicCollectionIdsQuery = () =>
  db
    .select({ collectionId: dbSchema.appCollections.id })
    .from(dbSchema.appCollections)
    .where(publiclyVisibleCollectionCondition())

const contentIdsInCollectionsQuery = (
  collectionIds:
    | ReturnType<typeof accessibleCollectionIdsQuery>
    | ReturnType<typeof userCollectionIdsQuery>
    | ReturnType<typeof publicCollectionIdsQuery>
) =>
  db
    .select({ contentId: dbSchema.appCollectionContents.contentId })
    .from(dbSchema.appCollectionContents)
    .where(inArray(dbSchema.appCollectionContents.collectionId, collectionIds))

const accessibleContentCondition = (userId: string | null) => {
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

const scopeContentCondition = (userId: string, scope: AppScope) => {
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

const contentIdsInCollection = (collectionId: string) =>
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

export const queryAppContentReviews = async (
  userId: string,
  contentId: string,
  limit = 20
): Promise<AppContentReviewResponseData[]> => {
  const rows = await db
    .select(reviewSelect)
    .from(dbSchema.appContentReviews)
    .where(
      and(
        eq(dbSchema.appContentReviews.userId, userId),
        eq(dbSchema.appContentReviews.contentId, contentId)
      )
    )
    .orderBy(desc(dbSchema.appContentReviews.reviewedAt), desc(dbSchema.appContentReviews.id))
    .limit(limit)

  return rows.map(mapReview)
}

const toDayExpression = (column: unknown) =>
  sql<string>`to_char(${column} at time zone 'Asia/Shanghai', 'YYYY-MM-DD')`

export const queryAppActivityRange = async (
  userId: string,
  startDay: string,
  endDay: string
): Promise<AppActivityDayResponseData[]> => {
  const day = toDayExpression(dbSchema.appContentReviews.reviewedAt)
  const rows = await db
    .select({ date: day, count: count() })
    .from(dbSchema.appContentReviews)
    .where(
      and(
        eq(dbSchema.appContentReviews.userId, userId),
        sql`${day} >= ${startDay}`,
        sql`${day} <= ${endDay}`
      )
    )
    .groupBy(day)
    .orderBy(asc(day))

  return rows.map((row) => ({ date: row.date, count: Number(row.count ?? 0) }))
}

export const queryAppActivityForYear = async (
  userId: string,
  year?: number
): Promise<AppActivityDayResponseData[]> => {
  const targetYear = year ?? Number(getDayString().slice(0, 4))
  return queryAppActivityRange(userId, `${targetYear}-01-01`, `${targetYear}-12-31`)
}

export const queryAppContentStats = async (
  userId: string,
  kind?: AppContentKind
): Promise<AppContentStatsResponseData> => {
  const now = new Date()
  const [row] = await db
    .select({
      total: count(),
      unadded:
        sql<number>`coalesce(sum(case when ${dbSchema.appContentCards.contentId} is null then 1 else 0 end), 0)`.mapWith(
          Number
        ),
      due: sql<number>`coalesce(sum(case when ${dbSchema.appContentCards.due} <= ${now} then 1 else 0 end), 0)`.mapWith(
        Number
      ),
      learning:
        sql<number>`coalesce(sum(case when ${dbSchema.appContentCards.state} = 1 then 1 else 0 end), 0)`.mapWith(
          Number
        ),
      review:
        sql<number>`coalesce(sum(case when ${dbSchema.appContentCards.state} in (2, 3) then 1 else 0 end), 0)`.mapWith(
          Number
        ),
    })
    .from(dbSchema.appContents)
    .innerJoin(
      dbSchema.appUserContents,
      and(
        eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
        eq(dbSchema.appUserContents.userId, userId)
      )
    )
    .leftJoin(
      dbSchema.appContentCards,
      and(
        eq(dbSchema.appContentCards.contentId, dbSchema.appContents.id),
        eq(dbSchema.appContentCards.userId, userId)
      )
    )
    .where(
      and(
        eq(dbSchema.appUserContents.userId, userId),
        kind ? eq(dbSchema.appContents.kind, kind) : undefined
      )
    )

  return {
    total: Number(row?.total ?? 0),
    unadded: Number(row?.unadded ?? 0),
    due: Number(row?.due ?? 0),
    learning: Number(row?.learning ?? 0),
    review: Number(row?.review ?? 0),
  }
}

const countFrom = async (query: Promise<{ count: number }[]>) => {
  const [row] = await query
  return Number(row?.count ?? 0)
}

export const queryAppDashboardStats = async (
  userId: string,
  days: number
): Promise<AppDashboardResponseData> => {
  const now = new Date()
  const today = getDayString()
  const startDay = addDays(today, -(days - 1))
  const lexicalKinds = ['word', 'phrase']

  const [words, sentences, collections, dueWords, dueSentences, newWords, newSentences, activity] =
    await Promise.all([
      countFrom(
        db
          .select({ count: count() })
          .from(dbSchema.appContents)
          .innerJoin(
            dbSchema.appUserContents,
            and(
              eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
              eq(dbSchema.appUserContents.userId, userId)
            )
          )
          .where(
            and(
              eq(dbSchema.appUserContents.userId, userId),
              inArray(dbSchema.appContents.kind, lexicalKinds)
            )
          )
      ),
      countFrom(
        db
          .select({ count: count() })
          .from(dbSchema.appContents)
          .innerJoin(
            dbSchema.appUserContents,
            and(
              eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
              eq(dbSchema.appUserContents.userId, userId)
            )
          )
          .where(
            and(
              eq(dbSchema.appUserContents.userId, userId),
              eq(dbSchema.appContents.kind, 'sentence')
            )
          )
      ),
      countFrom(
        db
          .select({ count: count() })
          .from(dbSchema.appCollections)
          .innerJoin(
            dbSchema.appCollectionsToUsers,
            and(
              eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
              eq(dbSchema.appCollectionsToUsers.userId, userId),
              eq(dbSchema.appCollectionsToUsers.role, 'owner')
            )
          )
      ),
      countFrom(
        db
          .select({ count: count() })
          .from(dbSchema.appContents)
          .innerJoin(
            dbSchema.appUserContents,
            and(
              eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
              eq(dbSchema.appUserContents.userId, userId)
            )
          )
          .innerJoin(
            dbSchema.appContentCards,
            and(
              eq(dbSchema.appContentCards.contentId, dbSchema.appContents.id),
              eq(dbSchema.appContentCards.userId, userId)
            )
          )
          .where(
            and(
              eq(dbSchema.appUserContents.userId, userId),
              inArray(dbSchema.appContents.kind, lexicalKinds),
              lte(dbSchema.appContentCards.due, now)
            )
          )
      ),
      countFrom(
        db
          .select({ count: count() })
          .from(dbSchema.appContents)
          .innerJoin(
            dbSchema.appUserContents,
            and(
              eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
              eq(dbSchema.appUserContents.userId, userId)
            )
          )
          .innerJoin(
            dbSchema.appContentCards,
            and(
              eq(dbSchema.appContentCards.contentId, dbSchema.appContents.id),
              eq(dbSchema.appContentCards.userId, userId)
            )
          )
          .where(
            and(
              eq(dbSchema.appUserContents.userId, userId),
              eq(dbSchema.appContents.kind, 'sentence'),
              lte(dbSchema.appContentCards.due, now)
            )
          )
      ),
      countFrom(
        db
          .select({ count: count() })
          .from(dbSchema.appContents)
          .innerJoin(
            dbSchema.appUserContents,
            and(
              eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
              eq(dbSchema.appUserContents.userId, userId)
            )
          )
          .leftJoin(
            dbSchema.appContentCards,
            and(
              eq(dbSchema.appContentCards.contentId, dbSchema.appContents.id),
              eq(dbSchema.appContentCards.userId, userId)
            )
          )
          .where(
            and(
              eq(dbSchema.appUserContents.userId, userId),
              inArray(dbSchema.appContents.kind, lexicalKinds),
              isNull(dbSchema.appContentCards.contentId)
            )
          )
      ),
      countFrom(
        db
          .select({ count: count() })
          .from(dbSchema.appContents)
          .innerJoin(
            dbSchema.appUserContents,
            and(
              eq(dbSchema.appUserContents.contentId, dbSchema.appContents.id),
              eq(dbSchema.appUserContents.userId, userId)
            )
          )
          .leftJoin(
            dbSchema.appContentCards,
            and(
              eq(dbSchema.appContentCards.contentId, dbSchema.appContents.id),
              eq(dbSchema.appContentCards.userId, userId)
            )
          )
          .where(
            and(
              eq(dbSchema.appUserContents.userId, userId),
              eq(dbSchema.appContents.kind, 'sentence'),
              isNull(dbSchema.appContentCards.contentId)
            )
          )
      ),
      queryAppActivityRange(userId, startDay, today),
    ])

  const reviewsToday = activity.find((item) => item.date === today)?.count ?? 0

  return {
    words,
    sentences,
    collections,
    due_words: dueWords,
    due_sentences: dueSentences,
    new_words: newWords,
    new_sentences: newSentences,
    reviews_today: reviewsToday,
    activity,
  }
}

export const queryAppReviewQueue = async (
  userId: string,
  opts: AppReviewQueueRequestData
): Promise<AppContentResponseData[]> => {
  if (opts.collection_id) {
    const collection = await queryAppCollection(userId, opts.collection_id)
    if (!collection) {
      throw appNotFound('集合不存在。')
    }
  }

  const now = new Date()
  const limit = opts.limit
  const collectionId = opts.collection_id

  const [dueRows, newRows] = await Promise.all([
    contentBaseQuery(userId)
      .where(
        and(
          eq(dbSchema.appUserContents.userId, userId),
          sql`${dbSchema.appContentCards.due} is not null`,
          lte(dbSchema.appContentCards.due, now),
          collectionId
            ? inArray(dbSchema.appContents.id, contentIdsInCollection(collectionId))
            : undefined
        )
      )
      .orderBy(asc(dbSchema.appContentCards.due), asc(dbSchema.appContents.id))
      .limit(limit),
    contentBaseQuery(userId)
      .where(
        and(
          eq(dbSchema.appUserContents.userId, userId),
          isNull(dbSchema.appContentCards.due),
          collectionId
            ? inArray(dbSchema.appContents.id, contentIdsInCollection(collectionId))
            : undefined
        )
      )
      .orderBy(asc(dbSchema.appContents.createdAt), asc(dbSchema.appContents.id))
      .limit(limit),
  ])

  const items = await mapContents(userId, dueRows)
  const remaining = limit - items.length
  if (remaining <= 0) {
    return items
  }
  const newItems = await mapContents(userId, newRows.slice(0, remaining))
  items.push(...newItems)
  return items
}

const publicContentCondition = () => {
  const publicContentIds = contentIdsInCollectionsQuery(publicCollectionIdsQuery())
  return or(
    eq(dbSchema.appContents.visibility, 'public'),
    inArray(dbSchema.appContents.id, publicContentIds)
  )
}

const buildCommunityContentCondition = (opts: ListCommunityContentsRequestData) => {
  const pattern = opts.query ? `%${opts.query}%` : undefined
  const kindCondition =
    opts.kinds && opts.kinds.length > 0
      ? inArray(dbSchema.appContents.kind, opts.kinds)
      : opts.kind
        ? eq(dbSchema.appContents.kind, opts.kind)
        : undefined
  return and(
    publicContentCondition(),
    opts.collection_id
      ? inArray(dbSchema.appContents.id, contentIdsInCollection(opts.collection_id))
      : undefined,
    kindCondition,
    pattern
      ? or(
          ilike(sql`coalesce(${dbSchema.appContents.lemma}, '')`, pattern),
          ilike(dbSchema.appContents.text, pattern),
          ilike(sql`coalesce(${dbSchema.appContents.translation}, '')`, pattern)
        )
      : undefined
  )
}

export const queryHasJoinedCollection = async (
  userId: string,
  sourceCollectionId: string
): Promise<boolean> => {
  const [row] = await db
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
    .where(eq(dbSchema.appCollections.forkedFromCollectionId, sourceCollectionId))
    .limit(1)
  return Boolean(row)
}

export const queryCommunityCollections = async (
  userId: string | null,
  opts: ListCommunityRequestData
): Promise<PageResponseData<AppCollectionResponseData>> => {
  const pattern = opts.query ? `%${opts.query}%` : undefined
  const condition = and(
    eq(dbSchema.appCollections.visibility, 'public'),
    sql`not exists (
      select 1 from app_collections_to_users owner
      where owner.collection_id = ${dbSchema.appCollections.id}
        and owner.role = 'owner'
    )`,
    pattern ? ilike(dbSchema.appCollections.name, pattern) : undefined
  )

  const [rows, [countRow]] = await Promise.all([
    collectionBaseQuery(userId)
      .where(condition)
      .orderBy(desc(dbSchema.appCollections.updatedAt), asc(dbSchema.appCollections.id))
      .limit(opts.limit)
      .offset(opts.offset),
    db.select({ count: count() }).from(dbSchema.appCollections).where(condition),
  ])

  return {
    items: rows.map((row) => mapCollection(row, userId)),
    total: Number(countRow?.count ?? 0),
    limit: opts.limit,
    offset: opts.offset,
  }
}

export const queryUserCollections = async (
  userId: string,
  opts: ListCommunityRequestData,
  includePrivate = false
): Promise<PageResponseData<AppCollectionResponseData>> => {
  const pattern = opts.query ? `%${opts.query}%` : undefined
  const condition = and(
    includePrivate ? undefined : eq(dbSchema.appCollections.visibility, 'public'),
    includePrivate ? undefined : isNotNull(dbSchema.appCollections.shareId),
    exists(
      db
        .select({ one: sql`1` })
        .from(dbSchema.appCollectionsToUsers)
        .where(
          and(
            eq(dbSchema.appCollectionsToUsers.collectionId, dbSchema.appCollections.id),
            eq(dbSchema.appCollectionsToUsers.userId, userId)
          )
        )
    ),
    pattern ? ilike(dbSchema.appCollections.name, pattern) : undefined
  )

  const [rows, [countRow]] = await Promise.all([
    collectionBaseQuery(null)
      .where(condition)
      .orderBy(desc(dbSchema.appCollections.updatedAt), asc(dbSchema.appCollections.id))
      .limit(opts.limit)
      .offset(opts.offset),
    db.select({ count: count() }).from(dbSchema.appCollections).where(condition),
  ])

  return {
    items: rows.map((row) => mapCollection(row, null)),
    total: Number(countRow?.count ?? 0),
    limit: opts.limit,
    offset: opts.offset,
  }
}

export const queryCommunityContents = async (
  userId: string | null,
  opts: ListCommunityContentsRequestData
): Promise<PageResponseData<AppContentResponseData>> => {
  let condition = buildCommunityContentCondition(opts)
  if (opts.collection_id) {
    const collection = await queryAppCollection(userId, opts.collection_id)
    if (collection) {
      const pattern = opts.query ? `%${opts.query}%` : undefined
      const kindCondition =
        opts.kinds && opts.kinds.length > 0
          ? inArray(dbSchema.appContents.kind, opts.kinds)
          : opts.kind
            ? eq(dbSchema.appContents.kind, opts.kind)
            : undefined
      condition = and(
        inArray(dbSchema.appContents.id, contentIdsInCollection(opts.collection_id)),
        kindCondition,
        pattern
          ? or(
              ilike(sql`coalesce(${dbSchema.appContents.lemma}, '')`, pattern),
              ilike(dbSchema.appContents.text, pattern),
              ilike(sql`coalesce(${dbSchema.appContents.translation}, '')`, pattern)
            )
          : undefined
      )
    }
  }

  const [rows, [countRow]] = await Promise.all([
    contentBaseQuery(userId)
      .where(condition)
      .orderBy(desc(dbSchema.appContents.createdAt), desc(dbSchema.appContents.id))
      .limit(opts.limit)
      .offset(opts.offset),
    db.select({ count: count() }).from(dbSchema.appContents).where(condition),
  ])

  const items = await mapContents(userId, rows)
  return {
    items,
    total: Number(countRow?.count ?? 0),
    limit: opts.limit,
    offset: opts.offset,
  }
}
