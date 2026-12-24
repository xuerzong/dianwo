import {
  bigint,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  timestamp,
  uniqueIndex,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { createId } from '@/lib/id'
import { nowDate } from '@/lib/utils/date'
import { users } from './users'

export const appVisibilityEnum = pgEnum('app_visibility', ['private', 'public'])

export const appCollections = pgTable(
  'app_collections',
  {
    id: varchar('id')
      .primaryKey()
      .$defaultFn(() => createId('dcol')),
    uid: varchar('uid', { length: 64 })
      .notNull()
      .default(sql`gen_random_uuid()::text`),
    name: varchar('name', { length: 100 }).notNull(),
    color: varchar('color', { length: 32 }).notNull().default('#3d8bff'),
    visibility: appVisibilityEnum('visibility').notNull().default('public'),
    shareId: varchar('share_id', { length: 16 }),
    forkMode: varchar('fork_mode', { length: 16 }).notNull().default('copy'),
    forkedFromCollectionId: varchar('forked_from_collection_id').references(
      (): AnyPgColumn => appCollections.id,
      { onDelete: 'set null' }
    ),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => nowDate()),
    syncRevision: bigint('sync_revision', { mode: 'number' }).notNull().default(0),
  },
  (t) => [
    index('app_collections_name_idx').on(sql`lower(${t.name})`),
    uniqueIndex('app_collections_uid_uidx').on(t.uid),
    index('app_collections_visibility_updated_at_idx').on(t.visibility, t.updatedAt),
    uniqueIndex('app_collections_share_id_uidx').on(t.shareId),
    index('app_collections_forked_from_idx').on(t.forkedFromCollectionId),
    index('app_collections_fork_mode_idx').on(t.forkMode),
  ]
)

export const appCollectionsToUsers = pgTable(
  'app_collections_to_users',
  {
    collectionId: varchar('collection_id')
      .notNull()
      .references(() => appCollections.id, { onDelete: 'cascade' }),
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 16 }).notNull().default('member'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.collectionId, t.userId] }),
    index('app_collections_to_users_user_idx').on(t.userId),
    index('app_collections_to_users_collection_idx').on(t.collectionId),
  ]
)
