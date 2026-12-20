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
