import {
  bigint,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { createId } from '@/lib/id'
import { nowDate } from '@/lib/utils/date'
import type { AppContentMeta } from '@/lib/schemas/app'
import { users } from './users'
import { appCollections, appVisibilityEnum } from './collections'

export const appContents = pgTable(
  'app_contents',
  {
    id: varchar('id')
      .primaryKey()
      .$defaultFn(() => createId('dct')),
    uid: varchar('uid', { length: 64 })
      .notNull()
      .default(sql`gen_random_uuid()::text`),
    ownerId: varchar('owner_id').references(() => users.id, { onDelete: 'set null' }),
    visibility: appVisibilityEnum('visibility').notNull().default('private'),
    kind: varchar('kind', { length: 16 }).notNull(),
    text: text('text').notNull(),
    lemma: varchar('lemma', { length: 200 }),
    textHash: varchar('text_hash', { length: 32 }).notNull(),
    translation: text('translation'),
    meta: jsonb('meta').$type<AppContentMeta>().notNull().default({
      language: null,
      phonetic: null,
      upos: null,
      senses: [],
      generated_at: null,
      inflections: [],
      collocations: [],
      examples: [],
      chunks: [],
      units: [],
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => nowDate()),
    syncRevision: bigint('sync_revision', { mode: 'number' }).notNull().default(0),
  },
  (t) => [
    uniqueIndex('app_contents_uid_uidx').on(t.uid),
    index('app_contents_owner_idx').on(t.ownerId),
    index('app_contents_owner_kind_idx').on(t.ownerId, t.kind),
    index('app_contents_text_hash_idx').on(t.textHash),
    index('app_contents_owner_created_at_idx').on(t.ownerId, t.createdAt),
    index('app_contents_visibility_kind_created_at_idx').on(t.visibility, t.kind, t.createdAt),
  ]
)

export const appUserContents = pgTable(
  'app_user_contents',
  {
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    contentId: varchar('content_id')
      .notNull()
      .references(() => appContents.id, { onDelete: 'cascade' }),
    practiceCount: integer('practice_count').notNull().default(0),
    lastPracticedAt: timestamp('last_practiced_at', { withTimezone: true }),
    bestAccuracy: doublePrecision('best_accuracy'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => nowDate()),
    syncRevision: bigint('sync_revision', { mode: 'number' }).notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.contentId] }),
    index('app_user_contents_content_idx').on(t.contentId),
    index('app_user_contents_user_created_at_idx').on(t.userId, t.createdAt),
  ]
)

export const appCollectionContents = pgTable(
  'app_collection_contents',
  {
    collectionId: varchar('collection_id')
      .notNull()
      .references(() => appCollections.id, { onDelete: 'cascade' }),
    contentId: varchar('content_id')
      .notNull()
      .references(() => appContents.id, { onDelete: 'cascade' }),
    textHash: varchar('text_hash', { length: 32 }).notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.collectionId, t.contentId] }),
    index('app_collection_contents_content_idx').on(t.contentId),
    index('app_collection_contents_text_hash_idx').on(t.textHash),
  ]
)

export const appCollectionContentOverrides = pgTable(
  'app_collection_content_overrides',
  {
    collectionId: varchar('collection_id')
      .notNull()
      .references(() => appCollections.id, { onDelete: 'cascade' }),
    sourceContentId: varchar('source_content_id')
      .notNull()
      .references(() => appContents.id, { onDelete: 'cascade' }),
    contentId: varchar('content_id').references(() => appContents.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => nowDate()),
  },
  (t) => [
    primaryKey({ columns: [t.collectionId, t.sourceContentId] }),
    index('app_collection_content_overrides_content_idx').on(t.contentId),
    index('app_collection_content_overrides_source_idx').on(t.sourceContentId),
  ]
)
