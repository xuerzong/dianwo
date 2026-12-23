import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)
const KEY_LENGTH = 64

export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16).toString('hex')
  const derived = (await scrypt(password, salt, KEY_LENGTH)) as Buffer
  return `scrypt:${salt}:${derived.toString('hex')}`
}

export const verifyPassword = async (password: string, stored: string): Promise<boolean> => {
  const parts = stored.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false
  }
  const [, salt, hash] = parts
  if (!salt || !hash) {
    return false
  }
  const expected = Buffer.from(hash, 'hex')
  if (expected.length !== KEY_LENGTH) {
    return false
  }
  const derived = (await scrypt(password, salt, KEY_LENGTH)) as Buffer
  return timingSafeEqual(derived, expected)
}
