import { eq } from 'drizzle-orm'
import db from '../index'
import * as dbSchema from '../schema'

export const queryUserById = async (userId: string) => {
  const [user] = await db
    .select()
    .from(dbSchema.users)
    .where(eq(dbSchema.users.id, userId))
    .limit(1)
  return user ?? null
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
