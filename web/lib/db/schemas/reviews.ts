import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { createId } from '@/lib/id'
import { nowDate } from '@/lib/utils/date'
import { users } from './users'
import { appContents } from './contents'

export const appContentCards = pgTable(
  'app_content_cards',
  {
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    contentId: varchar('content_id')
      .notNull()
      .references(() => appContents.id, { onDelete: 'cascade' }),
    cardJson: jsonb('card_json').$type<Record<string, unknown>>().notNull().default({}),
    due: timestamp('due', { withTimezone: true }).notNull(),
    state: smallint('state').notNull(),
    reps: integer('reps').notNull().default(0),
    lapses: integer('lapses').notNull().default(0),
    lastReview: timestamp('last_review', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => nowDate()),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.contentId] }),
    index('app_content_cards_content_idx').on(t.contentId),
    index('app_content_cards_due_idx').on(t.due),
    index('app_content_cards_user_due_idx').on(t.userId, t.due),
  ]
)

export const appContentReviews = pgTable(
  'app_content_reviews',
  {
    id: varchar('id')
      .primaryKey()
      .$defaultFn(() => createId('drev')),
    uid: varchar('uid', { length: 64 })
      .notNull()
      .default(sql`gen_random_uuid()::text`),
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    contentId: varchar('content_id')
      .notNull()
      .references(() => appContents.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    reviewJson: jsonb('review_json').$type<Record<string, unknown>>().notNull().default({}),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    syncRevision: bigint('sync_revision', { mode: 'number' }).notNull().default(0),
  },
  (t) => [
    uniqueIndex('app_content_reviews_uid_uidx').on(t.uid),
    index('app_content_reviews_content_reviewed_idx').on(t.contentId, t.reviewedAt),
    index('app_content_reviews_user_reviewed_idx').on(t.userId, t.reviewedAt),
  ]
)
