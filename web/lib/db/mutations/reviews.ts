import { and, eq } from 'drizzle-orm'
import db from '..'
import * as dbSchema from '../schema'
import {
  appCardStateValue,
  type CreateAppReviewRequestData,
  type AppCardRequestData,
  type AppContentResponseData,
} from '@/lib/schemas/app'
import { notFoundError } from '@/lib/error/response'
import { queryAppContent } from '../queries/contents'
import { createEmptyCard, fsrs, State, type Card, type Grade } from 'ts-fsrs'
import dayjs from '@/lib/dayjs'
import { nowDate, toIsoString } from '@/lib/utils/date'

const toCardValues = (data: AppCardRequestData, defaultDue: Date) => ({
  cardJson: data.card_json ?? {},
  due: data.due ?? defaultDue,
  state: appCardStateValue(data.state),
  reps: data.reps,
  lapses: data.lapses,
  lastReview: data.last_review ?? null,
})

export const addAppContentCard = async (
  userId: string,
  contentId: string
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw notFoundError('内容不存在。')
  }

  const now = nowDate()
  const [card] = await db
    .select({ contentId: dbSchema.appContentCards.contentId })
    .from(dbSchema.appContentCards)
    .where(
      and(
        eq(dbSchema.appContentCards.userId, userId),
        eq(dbSchema.appContentCards.contentId, contentId)
      )
    )
    .limit(1)
  await db
    .insert(dbSchema.appUserContents)
    .values({ userId, contentId, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [dbSchema.appUserContents.userId, dbSchema.appUserContents.contentId],
      set: { updatedAt: now },
    })
  if (!card) {
    const due = toIsoString(now)
    await db.insert(dbSchema.appContentCards).values({
      userId,
      contentId,
      cardJson: {
        card_id: dayjs(now).valueOf(),
        state: 1,
        step: 0,
        stability: null,
        difficulty: null,
        due,
        last_review: null,
      },
      due: now,
      state: 1,
      reps: 0,
      lapses: 0,
      lastReview: null,
      createdAt: now,
      updatedAt: now,
    })
  }

  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw notFoundError('内容不存在。')
  }
  return content
}

export const upsertAppContentCard = async (
  userId: string,
  contentId: string,
  data: AppCardRequestData
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw notFoundError('内容不存在。')
  }

  const now = nowDate()
  const cardValues = toCardValues(data, now)
  await db
    .insert(dbSchema.appUserContents)
    .values({ userId, contentId, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [dbSchema.appUserContents.userId, dbSchema.appUserContents.contentId],
      set: { updatedAt: now },
    })
  await db
    .insert(dbSchema.appContentCards)
    .values({
      userId,
      contentId,
      ...cardValues,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [dbSchema.appContentCards.userId, dbSchema.appContentCards.contentId],
      set: {
        ...cardValues,
        updatedAt: now,
      },
    })

  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw notFoundError('内容不存在。')
  }
  return content
}

export const deleteAppContentCard = async (userId: string, contentId: string) => {
  await db.transaction(async (tx) => {
    await tx
      .delete(dbSchema.appContentCards)
      .where(
        and(
          eq(dbSchema.appContentCards.userId, userId),
          eq(dbSchema.appContentCards.contentId, contentId)
        )
      )
    await tx
      .update(dbSchema.appUserContents)
      .set({ updatedAt: nowDate() })
      .where(
        and(
          eq(dbSchema.appUserContents.userId, userId),
          eq(dbSchema.appUserContents.contentId, contentId)
        )
      )
  })
}

const reviewScheduler = fsrs({ enable_fuzz: true })

const cardNumber = (value: unknown): number | undefined => {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

const scheduleReviewCard = (
  cardJson: Record<string, unknown>,
  reviewedAt: Date,
  rating: number,
  state: number,
  reps: number,
  lapses: number,
  lastReview: Date | null,
  due: Date
) => {
  const base = createEmptyCard(reviewedAt)
  const card: Card = {
    ...base,
    due,
    stability: cardNumber(cardJson.stability) ?? 0,
    difficulty: cardNumber(cardJson.difficulty) ?? 0,
    learning_steps: cardNumber(cardJson.step) ?? 0,
    reps,
    lapses,
    state: state >= 1 && state <= 3 ? (state as State) : State.Learning,
    last_review: lastReview ?? undefined,
  }
  const { card: nextCard } = reviewScheduler.next(card, reviewedAt, rating as Grade)
  const cardId = cardNumber(cardJson.card_id) ?? dayjs(reviewedAt).valueOf()
  const lastReviewValue = nextCard.last_review ?? reviewedAt
  return {
    cardJson: {
      card_id: cardId,
      state: nextCard.state,
      step: nextCard.learning_steps,
      stability: nextCard.stability,
      difficulty: nextCard.difficulty,
      due: toIsoString(nextCard.due),
      last_review: toIsoString(lastReviewValue),
    },
    due: nextCard.due,
    state: nextCard.state,
    reps: nextCard.reps,
    lapses: nextCard.lapses,
    lastReview: lastReviewValue,
  }
}

export const createAppContentReview = async (
  userId: string,
  contentId: string,
  data: CreateAppReviewRequestData
): Promise<AppContentResponseData> => {
  const accessible = await queryAppContent(userId, contentId)
  if (!accessible) {
    throw notFoundError('内容不存在。')
  }
  const reviewedAt = data.reviewed_at ?? nowDate()

  await db.transaction(async (tx) => {
    const [existingCard] = await tx
      .select({
        contentId: dbSchema.appContentCards.contentId,
        cardJson: dbSchema.appContentCards.cardJson,
        due: dbSchema.appContentCards.due,
        state: dbSchema.appContentCards.state,
        reps: dbSchema.appContentCards.reps,
        lapses: dbSchema.appContentCards.lapses,
        lastReview: dbSchema.appContentCards.lastReview,
      })
      .from(dbSchema.appContentCards)
      .where(
        and(
          eq(dbSchema.appContentCards.userId, userId),
          eq(dbSchema.appContentCards.contentId, contentId)
        )
      )
      .limit(1)

    const existingCardJson = existingCard?.cardJson ?? {}
    const reviewJson = data.review_json ?? {
      card_id: cardNumber(existingCardJson.card_id) ?? dayjs(reviewedAt).valueOf(),
      rating: data.rating,
      review_datetime: toIsoString(reviewedAt),
      review_duration: null,
    }

    const now = nowDate()
    await tx
      .insert(dbSchema.appUserContents)
      .values({ userId, contentId, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: [dbSchema.appUserContents.userId, dbSchema.appUserContents.contentId],
        set: { updatedAt: now },
      })
    await tx.insert(dbSchema.appContentReviews).values({
      userId,
      contentId,
      rating: data.rating,
      reviewJson,
      reviewedAt,
    })

    if (data.card) {
      const cardValues = {
        ...toCardValues(data.card, reviewedAt),
        lastReview: data.card.last_review === undefined ? reviewedAt : data.card.last_review,
      }
      await tx
        .insert(dbSchema.appContentCards)
        .values({
          userId,
          contentId,
          ...cardValues,
          createdAt: existingCard ? undefined : now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [dbSchema.appContentCards.userId, dbSchema.appContentCards.contentId],
          set: {
            ...cardValues,
            updatedAt: now,
          },
        })
      return
    }

    const scheduled = scheduleReviewCard(
      existingCardJson,
      reviewedAt,
      data.rating,
      existingCard ? existingCard.state : State.Learning,
      existingCard?.reps ?? 0,
      existingCard?.lapses ?? 0,
      existingCard?.lastReview ?? null,
      existingCard?.due ?? reviewedAt
    )
    await tx
      .insert(dbSchema.appContentCards)
      .values({
        userId,
        contentId,
        cardJson: scheduled.cardJson,
        due: scheduled.due,
        state: scheduled.state,
        reps: scheduled.reps,
        lapses: scheduled.lapses,
        lastReview: scheduled.lastReview,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [dbSchema.appContentCards.userId, dbSchema.appContentCards.contentId],
        set: {
          cardJson: scheduled.cardJson,
          due: scheduled.due,
          state: scheduled.state,
          reps: scheduled.reps,
          lapses: scheduled.lapses,
          lastReview: scheduled.lastReview,
          updatedAt: now,
        },
      })
  })

  const content = await queryAppContent(userId, contentId)
  if (!content) {
    throw notFoundError('内容不存在。')
  }
  return content
}
