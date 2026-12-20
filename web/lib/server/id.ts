import { randomInt } from 'node:crypto'
import { customAlphabet } from 'nanoid'
import { ulid } from 'ulid'

export const SHARE_ID_LENGTH = 8

const SHARE_ID_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const createShareIdToken = customAlphabet(SHARE_ID_ALPHABET, SHARE_ID_LENGTH)

export const createId = (prefix: string) => {
  return `${prefix}_${ulid()}`
}

export const createShareId = (): string => {
  return createShareIdToken()
}

export const isShareId = (value: string): boolean => {
  return /^[A-Za-z0-9]{8}$/.test(value)
}

const inviteAlphabet = '23456789abcdefghijkmnopqrstuvwxyz'

export const generateInviteCode = (length = 6): string => {
  let value = ''
  for (let index = 0; index < length; index += 1) {
    value += inviteAlphabet[randomInt(0, inviteAlphabet.length)]
  }
  return value.toUpperCase()
}
