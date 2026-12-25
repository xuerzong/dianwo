import { cache } from 'react'
import { desc, eq, sql } from 'drizzle-orm'
import db from '../index'
import * as dbSchema from '../schema'

export const queryUserById = cache(async (userId: string) => {
  const [user] = await db
    .select()
    .from(dbSchema.users)
    .where(eq(dbSchema.users.id, userId))
    .limit(1)
  return user ?? null
})

export const queryUserByUnionId = async (unionId: string) => {
  const normalized = unionId.trim()
  if (!normalized) {
    return null
  }
  const [user] = await db
    .select()
    .from(dbSchema.users)
    .where(eq(dbSchema.users.unionId, normalized))
    .limit(1)
  return user ?? null
}

export const queryUserByIdOrUnionId = async (userId: string) => {
  return (await queryUserById(userId)) ?? (await queryUserByUnionId(userId))
}

export const queryUserByPhoneNumber = async (phoneNumber: string) => {
  const [user] = await db
    .select()
    .from(dbSchema.users)
    .where(eq(dbSchema.users.phoneNumber, phoneNumber))
    .limit(1)
  return user ?? null
}

export const queryUserByEmail = async (email: string) => {
  const [user] = await db
    .select()
    .from(dbSchema.users)
    .where(eq(dbSchema.users.email, email.trim().toLowerCase()))
    .limit(1)
  return user ?? null
}

export const queryUserByAccount = async (account: string) => {
  const normalized = account.trim()
  if (normalized.includes('@')) {
    return queryUserByEmail(normalized)
  }
  return queryUserByPhoneNumber(normalized)
}

export const queryUserByInviteCode = async (inviteCode: string) => {
  const normalized = inviteCode.trim()
  if (!normalized) {
    return null
  }
  const [user] = await db
    .select()
    .from(dbSchema.users)
    .where(eq(dbSchema.users.inviteCode, normalized))
    .limit(1)
  return user ?? null
}

export const queryUserAccessTokens = async (userId: string) => {
  return db
    .select()
    .from(dbSchema.userAccessTokens)
    .where(eq(dbSchema.userAccessTokens.userId, userId))
    .orderBy(desc(dbSchema.userAccessTokens.createdAt))
}

export const queryUserAccessToken = async (userId: string, token: string) => {
  const [row] = await db
    .select()
    .from(dbSchema.userAccessTokens)
    .where(
      sql`${dbSchema.userAccessTokens.userId} = ${userId} and ${dbSchema.userAccessTokens.token} = ${token}`
    )
    .limit(1)
  return row ?? null
}
