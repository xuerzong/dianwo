import { randomInt } from 'node:crypto'
import { customAlphabet } from 'nanoid'
import { ulid } from 'ulid'

export const SHARE_ID_LENGTH = 16
export const LEGACY_SHARE_ID_LENGTH = 8

const SHARE_ID_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const createShareIdToken = customAlphabet(SHARE_ID_ALPHABET, SHARE_ID_LENGTH)

export const createId = (prefix: string) => {
  return `${prefix}_${ulid()}`
}

export const createShareId = (): string => {
  return createShareIdToken()
}

const SHARE_ID_PATTERN = new RegExp(
  `^[A-Za-z0-9]{${LEGACY_SHARE_ID_LENGTH}}$|^[A-Za-z0-9]{${SHARE_ID_LENGTH}}$`
)

export const isShareId = (value: string): boolean => {
  return SHARE_ID_PATTERN.test(value)
}

const inviteAlphabet = '23456789abcdefghijkmnopqrstuvwxyz'

export const generateInviteCode = (length = 6): string => {
  let value = ''
  for (let index = 0; index < length; index += 1) {
    value += inviteAlphabet[randomInt(0, inviteAlphabet.length)]
  }
  return value.toUpperCase()
}

export const generateAccessToken = (): string => {
  return `dwa_${generateInviteCode(32)}`
}
