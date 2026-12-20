import { randomInt } from 'node:crypto'
import db from '@/lib/server/db'
import * as dbSchema from '@/lib/server/db/schema'
import { queryUserById, queryUserByUnionId } from '@/lib/server/db/queries/user'
import type { EnglishH5AuthUser } from '@/lib/server/english-h5'
import { createId } from '@/lib/server/id'

const alphabet = '23456789abcdefghijkmnopqrstuvwxyz'

const generateInviteCode = (length = 6): string => {
  let value = ''
  for (let index = 0; index < length; index += 1) {
    value += alphabet[randomInt(0, alphabet.length)]
  }
  return value.toUpperCase()
}

export const ensureLocalUser = async (externalUser: EnglishH5AuthUser) => {
  const existing = await queryUserByUnionId(externalUser.id)
  if (existing) {
    return existing
  }
  const [created] = await db
    .insert(dbSchema.users)
    .values({
      id: createId('u'),
      unionId: externalUser.id,
      inviteCode: generateInviteCode(),
    })
    .onConflictDoNothing({ target: dbSchema.users.unionId })
    .returning({ id: dbSchema.users.id })
  if (created?.id) {
    return queryUserById(created.id)
  }
  return queryUserByUnionId(externalUser.id)
}
