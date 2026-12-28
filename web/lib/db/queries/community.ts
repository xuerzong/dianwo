import { and, asc, count, desc, eq, exists, ilike, inArray, isNotNull, or, sql } from 'drizzle-orm'
import { unstable_cache } from 'next/cache'
import db from '..'
import * as dbSchema from '../schema'
import type { AppCollectionResponseData, AppContentResponseData } from '@/lib/schemas/app'
import type {
  PageResponseData,
  ListCommunityContentsRequestData,
  ListCommunityRequestData,
} from '@/lib/schemas/community'
import { collectionBaseQuery, mapCollection, queryAppCollection } from './collections'
import {
  contentBaseQuery,
  contentIdsInCollection,
  contentIdsInCollectionsQuery,
  mapContents,
  publicCollectionIdsQuery,
} from './contents'

const publicContentCondition = () => {
  const publicContentIds = contentIdsInCollectionsQuery(publicCollectionIdsQuery())
  return or(
    eq(dbSchema.appContents.visibility, 'public'),
    inArray(dbSchema.appContents.id, publicContentIds)
  )
}

const contentKindCondition = (opts: ListCommunityContentsRequestData) => {
  if (opts.kinds && opts.kinds.length > 0) {
    return inArray(dbSchema.appContents.kind, opts.kinds)
  }
  if (opts.kind) {
    return eq(dbSchema.appContents.kind, opts.kind)
  }
  return undefined
}

const contentQueryCondition = (query?: string) => {
  if (!query) {
    return undefined
  }
  const pattern = `%${query}%`
  return or(
    ilike(sql`coalesce(${dbSchema.appContents.lemma}, '')`, pattern),
    ilike(dbSchema.appContents.text, pattern),
    ilike(sql`coalesce(${dbSchema.appContents.translation}, '')`, pattern)
  )
}

const buildCommunityContentCondition = (opts: ListCommunityContentsRequestData) => {
  return and(
    publicContentCondition(),
    opts.collection_id
      ? inArray(dbSchema.appContents.id, contentIdsInCollection(opts.collection_id))
      : undefined,
    contentKindCondition(opts),
    contentQueryCondition(opts.query)
  )
}

const COMMUNITY_COLLECTIONS_CACHE_TAG = 'community-collections'
const COMMUNITY_COLLECTIONS_REVALIDATE_SECONDS = 300

const loadCommunityCollections = async (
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

const loadCachedCommunityCollections = unstable_cache(
  async (
    userId: string | null,
    query: string,
    limit: number,
    offset: number
  ): Promise<PageResponseData<AppCollectionResponseData>> => {
    return loadCommunityCollections(userId, {
      query: query || undefined,
      limit,
      offset,
    })
  },
  [COMMUNITY_COLLECTIONS_CACHE_TAG],
  {
    revalidate: COMMUNITY_COLLECTIONS_REVALIDATE_SECONDS,
    tags: [COMMUNITY_COLLECTIONS_CACHE_TAG],
  }
)

export const queryCommunityCollections = async (
  userId: string | null,
  opts: ListCommunityRequestData
): Promise<PageResponseData<AppCollectionResponseData>> => {
  return loadCachedCommunityCollections(userId, opts.query ?? '', opts.limit, opts.offset)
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
      condition = and(
        inArray(dbSchema.appContents.id, contentIdsInCollection(opts.collection_id)),
        contentKindCondition(opts),
        contentQueryCondition(opts.query)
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

  const items = await mapContents(userId, rows, { publicOnlyCollections: true })
  return {
    items,
    total: Number(countRow?.count ?? 0),
    limit: opts.limit,
    offset: opts.offset,
  }
}
