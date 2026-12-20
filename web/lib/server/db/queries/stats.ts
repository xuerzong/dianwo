import { and, asc, count, eq, inArray, isNull, lte, sql } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import type {
  AppActivityDayResponseData,
  AppContentKind,
  AppContentStatsResponseData,
  AppDashboardResponseData,
} from '@/lib/schemas/app'
import { addDays, getDayString } from '@/lib/server/utils/date'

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
