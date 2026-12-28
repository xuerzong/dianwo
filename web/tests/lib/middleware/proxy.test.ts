import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { proxy } from '@/lib/middleware/proxy'

const createRequest = (origin: string, path: string): NextRequest => {
  const url = new URL(path, origin)
  return new NextRequest(url, {
    headers: {
      host: url.host,
      'x-forwarded-host': url.host,
      'x-forwarded-proto': url.protocol.replace(':', ''),
    },
  })
}

describe('proxy base/dash host routing', () => {
  const originalBaseUrl = process.env.BASE_URL
  const originalDashUrl = process.env.DASH_BASE_URL

  beforeEach(() => {
    process.env.BASE_URL = 'https://dianwo.cc'
    process.env.DASH_BASE_URL = 'https://app.dianwo.cc'
  })

  afterEach(() => {
    if (originalBaseUrl === undefined) {
      delete process.env.BASE_URL
    } else {
      process.env.BASE_URL = originalBaseUrl
    }
    if (originalDashUrl === undefined) {
      delete process.env.DASH_BASE_URL
    } else {
      process.env.DASH_BASE_URL = originalDashUrl
    }
  })

  it('redirects dash host home to the base host', () => {
    const response = proxy(createRequest('https://app.dianwo.cc', '/'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('https://dianwo.cc/')
  })

  it('redirects dash host download page to the base host with query', () => {
    const response = proxy(createRequest('https://app.dianwo.cc', '/download?from=nav'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('https://dianwo.cc/download?from=nav')
  })

  it('redirects dash host resources pages to the base host', () => {
    const response = proxy(createRequest('https://app.dianwo.cc', '/resources/abc/settings?tab=1'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'https://dianwo.cc/resources/abc/settings?tab=1'
    )
  })

  it('serves resources pages on the base host', () => {
    const response = proxy(createRequest('https://dianwo.cc', '/resources/abc?q=test'))
    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://dianwo.cc/dash/resources/abc?q=test'
    )
  })

  it('keeps other dash app routes on the dash host', () => {
    const response = proxy(createRequest('https://app.dianwo.cc', '/users/user-1'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://app.dianwo.cc/dash/users/user-1'
    )
  })

  it('does not redirect the download page on the base host', () => {
    const response = proxy(createRequest('https://dianwo.cc', '/download'))
    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })
})
