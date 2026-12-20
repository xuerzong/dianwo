import { randomInt } from 'node:crypto'
import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { createId } from '@/lib/server/id'

const inviteAlphabet = '23456789abcdefghijkmnopqrstuvwxyz'

const generateInviteCode = (length = 6): string => {
  let value = ''
  for (let index = 0; index < length; index += 1) {
    value += inviteAlphabet[randomInt(0, inviteAlphabet.length)]
  }
  return value.toUpperCase()
}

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
