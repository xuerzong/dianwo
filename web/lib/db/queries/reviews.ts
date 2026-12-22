import { and, asc, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import type {
  AppContentResponseData,
  AppContentReviewResponseData,
  AppReviewQueueRequestData,
} from '@/lib/schemas/app'
import { notFoundError } from '@/lib/error/response'
import { toIso } from '@/lib/utils/app'
import { nowDate } from '@/lib/utils/date'
import { queryAppCollection } from './collections'
import {
  accessibleContentCondition,
  contentBaseQuery,
  contentIdsInCollection,
  mapContents,
} from './contents'

const reviewSelect = {
  rating: dbSchema.appContentReviews.rating,
  reviewedAt: dbSchema.appContentReviews.reviewedAt,
}

const mapReview = (row: { rating: number; reviewedAt: Date }): AppContentReviewResponseData => ({
  rating: row.rating,
  reviewed_at: toIso(row.reviewedAt) ?? '',
})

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

export const queryAppReviewQueue = async (
  userId: string,
  opts: AppReviewQueueRequestData
): Promise<AppContentResponseData[]> => {
  if (opts.collection_id) {
    const collection = await queryAppCollection(userId, opts.collection_id)
    if (!collection) {
      throw notFoundError('集合不存在。')
    }
  }

  const now = nowDate()
  const limit = opts.limit
  const collectionId = opts.collection_id

  const [dueRows, newRows] = await Promise.all([
    contentBaseQuery(userId)
      .where(
        and(
          accessibleContentCondition(userId),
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
          accessibleContentCondition(userId),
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
