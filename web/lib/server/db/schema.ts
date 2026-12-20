import { randomInt } from 'node:crypto'
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { createId } from '@/lib/server/id'
import type { AppContentMeta } from '@/lib/schemas/app'

const inviteAlphabet = '23456789abcdefghijkmnopqrstuvwxyz'

const generateInviteCode = (length = 6): string => {
  let value = ''
  for (let index = 0; index < length; index += 1) {
    value += inviteAlphabet[randomInt(0, inviteAlphabet.length)]
  }
  return value.toUpperCase()
}

export const appVisibilityEnum = pgEnum('app_visibility', ['private', 'public'])

export const users = pgTable(
  'users',
  {
    id: varchar('id')
      .primaryKey()
      .$defaultFn(() => createId('u')),
    unionId: varchar('union_id'),
    name: varchar('name').notNull(),
    phoneNumber: varchar('phone_number'),
    email: varchar('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    phoneNumberVerified: boolean('phone_number_verified').notNull().default(false),
    accessToken: varchar('access_token'),
    inviteCode: varchar('invite_code')
      .notNull()
      .$defaultFn(() => generateInviteCode()),
    inviterId: varchar('inviter_id').references((): AnyPgColumn => users.id),
    proExpiresAt: timestamp('pro_expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('users_union_id_uidx').on(t.unionId),
    uniqueIndex('users_phone_uidx').on(t.phoneNumber),
    uniqueIndex('users_email_uidx').on(t.email),
    uniqueIndex('users_access_token_uidx').on(t.accessToken),
  ]
)

export const appCollections = pgTable(
  'app_collections',
  {
    id: varchar('id')
      .primaryKey()
      .$defaultFn(() => createId('dcol')),
    name: varchar('name', { length: 100 }).notNull(),
    color: varchar('color', { length: 32 }).notNull().default('#3d8bff'),
    visibility: appVisibilityEnum('visibility').notNull().default('public'),
    shareId: varchar('share_id', { length: 8 }),
    forkedFromCollectionId: varchar('forked_from_collection_id').references(
      (): AnyPgColumn => appCollections.id,
      { onDelete: 'set null' }
    ),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
  },
  (t) => [
    index('app_collections_name_idx').on(sql`lower(${t.name})`),
    index('app_collections_visibility_updated_at_idx').on(t.visibility, t.updatedAt),
    uniqueIndex('app_collections_share_id_uidx').on(t.shareId),
    index('app_collections_forked_from_idx').on(t.forkedFromCollectionId),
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

export const appContents = pgTable(
  'app_contents',
  {
    id: varchar('id')
      .primaryKey()
      .$defaultFn(() => createId('dct')),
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
      .$onUpdateFn(() => new Date()),
  },
  (t) => [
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
      .$onUpdateFn(() => new Date()),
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
      .$onUpdateFn(() => new Date()),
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
  },
  (t) => [
    index('app_content_reviews_content_reviewed_idx').on(t.contentId, t.reviewedAt),
    index('app_content_reviews_user_reviewed_idx').on(t.userId, t.reviewedAt),
  ]
)

export const sessions = pgTable(
  'session',
  {
    id: varchar('id').primaryKey(),
    token: text('token').notNull(),
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('sessions_token_uidx').on(t.token), index('sessions_user_idx').on(t.userId)]
)

export const accounts = pgTable(
  'account',
  {
    id: varchar('id').primaryKey(),
    accountId: varchar('account_id').notNull(),
    providerId: varchar('provider_id').notNull(),
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('accounts_user_idx').on(t.userId),
    uniqueIndex('accounts_provider_account_uidx').on(t.providerId, t.accountId),
  ]
)

export const verifications = pgTable(
  'verification',
  {
    id: varchar('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('verifications_identifier_idx').on(t.identifier),
    index('verifications_expires_at_idx').on(t.expiresAt),
  ]
)

export const userAccessTokens = pgTable(
  'user_access_tokens',
  {
    id: varchar('id')
      .primaryKey()
      .$defaultFn(() => createId('uat')),
    userId: varchar('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull().default('Access Token'),
    token: varchar('token').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [
    index('user_access_tokens_user_idx').on(t.userId),
    uniqueIndex('user_access_tokens_token_uidx').on(t.token),
  ]
)
