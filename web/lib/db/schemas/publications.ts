import { bigint, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core'
import { nowDate } from '@/lib/utils/date'
import { appCollections } from './collections'

export const appCollectionPublications = pgTable('app_collection_publications', {
  collectionId: varchar('collection_id')
    .primaryKey()
    .references(() => appCollections.id, { onDelete: 'cascade' }),
  revision: bigint('revision', { mode: 'number' }).notNull().default(0),
  dpkgKey: varchar('dpkg_key', { length: 512 }).notNull().default(''),
  manifestKey: varchar('manifest_key', { length: 512 }).notNull().default(''),
  uploadTarget: varchar('upload_target', { length: 512 }).notNull().default(''),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdateFn(() => nowDate()),
})
