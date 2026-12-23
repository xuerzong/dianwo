import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '@/lib/auth/password'

describe('password helpers', () => {
  it('hashes and verifies a password', async () => {
    const hashed = await hashPassword('secret-pass')
    expect(hashed.startsWith('scrypt:')).toBe(true)
    await expect(verifyPassword('secret-pass', hashed)).resolves.toBe(true)
    await expect(verifyPassword('other-pass', hashed)).resolves.toBe(false)
  })

  it('rejects malformed stored hashes', async () => {
    await expect(verifyPassword('secret-pass', 'plain')).resolves.toBe(false)
    await expect(verifyPassword('secret-pass', 'scrypt:salt:zz')).resolves.toBe(false)
  })
})
