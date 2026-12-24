import { bigint, index, pgTable, primaryKey, timestamp, varchar } from 'drizzle-orm/pg-core'
import { users } from './users'

export const appSyncTombstones = pgTable(
  'app_sync_tombstones',
  {
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: varchar('entity_type', { length: 16 }).notNull(),
    entityId: varchar('entity_id', { length: 64 }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }).notNull().defaultNow(),
    syncRevision: bigint('sync_revision', { mode: 'number' }).notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.entityType, t.entityId] }),
    index('app_sync_tombstones_user_revision_idx').on(t.userId, t.syncRevision),
  ]
)
