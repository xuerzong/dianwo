import { cache } from 'react'
import { and, asc, eq, isNotNull, or, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import type {
  ListAppCollectionsRequestData,
  AppCollectionMemberResponseData,
  AppCollectionResponseData,
  AppVisibility,
} from '@/lib/schemas/app'
import { isShareId } from '@/lib/id'
import { toIso } from '@/lib/utils/app'
import { effectiveCollectionContentIdsSql } from './effective'

export const collectionSelect = {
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
    select count(*) from app_contents content
    where content.kind = 'sentence'
      and content.id in (${effectiveCollectionContentIdsSql(sql`${dbSchema.appCollections.id}`)})
  )`.mapWith(Number),
  wordCount: sql<number>`(
    select count(*) from app_contents content
    where content.kind in ('word', 'phrase')
      and content.id in (${effectiveCollectionContentIdsSql(sql`${dbSchema.appCollections.id}`)})
  )`.mapWith(Number),
  addCount: sql<number>`(
    select count(*) from app_collections fork
    where fork.forked_from_collection_id = ${dbSchema.appCollections.id}
  )`.mapWith(Number),
}

export type CollectionRow = {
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

export const mapCollection = (
  row: CollectionRow,
  userId: string | null
): AppCollectionResponseData => {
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
    created_at: toIso(row.createdAt) ?? '',
    updated_at: toIso(row.updatedAt) ?? '',
  }
}

export const officialCollectionCondition = () => {
  return sql`not exists (
    select 1 from app_collections_to_users owner
    where owner.collection_id = ${dbSchema.appCollections.id}
      and owner.role = 'owner'
  )`
}

export const publiclyVisibleCollectionCondition = () => {
  return and(
    eq(dbSchema.appCollections.visibility, 'public'),
    or(officialCollectionCondition(), isNotNull(dbSchema.appCollections.shareId))
  )
}

export const collectionAccessCondition = (userId: string | null) => {
  if (!userId) {
    return publiclyVisibleCollectionCondition()
  }
  return or(eq(dbSchema.appCollectionsToUsers.userId, userId), publiclyVisibleCollectionCondition())
}

export const collectionBaseQuery = (userId: string | null) =>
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

export interface PublicCollectionPublishStatus {
  id: string
  name: string
  color: string
  revision: number
}

export const queryPublicCollectionPublishStatus = async (): Promise<
  PublicCollectionPublishStatus[]
> => {
  const effectiveIds = effectiveCollectionContentIdsSql(dbSchema.appCollections.id)
  const rows = await db
    .select({
      id: dbSchema.appCollections.id,
      name: dbSchema.appCollections.name,
      color: dbSchema.appCollections.color,
      collectionRevision: dbSchema.appCollections.syncRevision,
      contentRevision: sql<number>`coalesce((
        select max(content.sync_revision)
        from app_contents content
        where content.id in (${effectiveIds})
      ), 0)`.mapWith(Number),
    })
    .from(dbSchema.appCollections)
    .where(and(eq(dbSchema.appCollections.visibility, 'public'), officialCollectionCondition()))
    .orderBy(sql`lower(${dbSchema.appCollections.name}) asc`)
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
    revision: Math.max(Number(row.collectionRevision ?? 0), Number(row.contentRevision ?? 0)),
  }))
}

export const queryUserCollectionIds = async (userId: string): Promise<Set<string>> => {
  const rows = await db
    .select({ collectionId: dbSchema.appCollectionsToUsers.collectionId })
    .from(dbSchema.appCollectionsToUsers)
    .where(eq(dbSchema.appCollectionsToUsers.userId, userId))
  return new Set(rows.map((row) => row.collectionId))
}

export const queryAppCollection = cache(
  async (
    userId: string | null,
    collectionId: string
  ): Promise<AppCollectionResponseData | null> => {
    const [row] = await collectionBaseQuery(userId)
      .where(and(eq(dbSchema.appCollections.id, collectionId), collectionAccessCondition(userId)))
      .limit(1)

    return row ? mapCollection(row, userId) : null
  }
)

export const queryAppCollectionByShareId = cache(
  async (userId: string | null, shareId: string): Promise<AppCollectionResponseData | null> => {
    const normalized = shareId.trim()
    if (!isShareId(normalized)) {
      return null
    }
    const [row] = await collectionBaseQuery(userId)
      .where(
        and(
          eq(dbSchema.appCollections.shareId, normalized),
          eq(dbSchema.appCollections.visibility, 'public')
        )
      )
      .limit(1)

    return row ? mapCollection(row, userId) : null
  }
)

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
    created_at: toIso(row.createdAt) ?? '',
  }))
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
