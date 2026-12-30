import { describe, expect, it } from 'vitest'
import { resolveBetterAuthCookieDomain } from '@/lib/auth/cookie-domain'

describe('resolveBetterAuthCookieDomain', () => {
  it('derives the cookie domain from BETTER_AUTH_URL', () => {
    expect(resolveBetterAuthCookieDomain({ BETTER_AUTH_URL: 'https://dash.dianwo.cc' })).toBe(
      '.dash.dianwo.cc'
    )
  })

  it('prefers explicit cookie domain', () => {
    expect(
      resolveBetterAuthCookieDomain({
        BETTER_AUTH_URL: 'https://dash.dianwo.cc',
        BETTER_AUTH_COOKIE_DOMAIN: 'https://custom.example.com',
      })
    ).toBe('.custom.example.com')
    expect(
      resolveBetterAuthCookieDomain({
        BETTER_AUTH_COOKIE_DOMAIN: 'beta.dianwo.cc',
      })
    ).toBe('.beta.dianwo.cc')
  })

  it('does not enable cross-subdomain cookies for local hosts', () => {
    expect(
      resolveBetterAuthCookieDomain({ BETTER_AUTH_URL: 'http://localhost:9898' })
    ).toBeUndefined()
    expect(
      resolveBetterAuthCookieDomain({ BETTER_AUTH_URL: 'http://127.0.0.1:9898' })
    ).toBeUndefined()
    expect(resolveBetterAuthCookieDomain({})).toBeUndefined()
  })
})
