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

describe('proxy dash/api host routing', () => {
  const originalDashUrl = process.env.DASH_BASE_URL
  const originalApiUrl = process.env.API_BASE_URL

  beforeEach(() => {
    process.env.DASH_BASE_URL = 'https://dash.dianwo.cc'
    process.env.API_BASE_URL = 'https://api.dianwo.cc'
  })

  afterEach(() => {
    if (originalDashUrl === undefined) {
      delete process.env.DASH_BASE_URL
    } else {
      process.env.DASH_BASE_URL = originalDashUrl
    }
    if (originalApiUrl === undefined) {
      delete process.env.API_BASE_URL
    } else {
      process.env.API_BASE_URL = originalApiUrl
    }
  })

  it('rewrites dash host home to the dashboard home page', () => {
    const response = proxy(createRequest('https://dash.dianwo.cc', '/?from=login'))
    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://dash.dianwo.cc/dash?from=login'
    )
  })

  it('rewrites dash host page paths to /dash', () => {
    const response = proxy(createRequest('https://dash.dianwo.cc', '/collections/abc?q=test'))
    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://dash.dianwo.cc/dash/collections/abc?q=test'
    )
  })

  it('keeps login on the dash host without rewriting', () => {
    const response = proxy(createRequest('https://dash.dianwo.cc', '/login?desktop=1'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('redirects explicit /dash paths to the dash host', () => {
    const response = proxy(createRequest('https://api.dianwo.cc', '/dash/users/user-1?tab=1'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('https://dash.dianwo.cc/users/user-1?tab=1')
  })

  it('rewrites api host paths to /api', () => {
    const response = proxy(createRequest('https://api.dianwo.cc', '/v1/collections'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://api.dianwo.cc/api/v1/collections'
    )
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
  })

  it('keeps share pages outside the dash rewrite', () => {
    const response = proxy(createRequest('https://dash.dianwo.cc', '/share/abc123'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('keeps resources pages outside the dash rewrite', () => {
    const response = proxy(createRequest('https://dash.dianwo.cc', '/resources/abc?q=test'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('keeps login and api routes on the api host', () => {
    const loginResponse = proxy(createRequest('https://api.dianwo.cc', '/login?desktop=1'))
    expect(loginResponse.status).toBe(200)
    expect(loginResponse.headers.get('x-middleware-rewrite')).toBeNull()

    const apiResponse = proxy(createRequest('https://api.dianwo.cc', '/api/auth/session'))
    expect(apiResponse.status).toBe(200)
    expect(apiResponse.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('keeps api routes on the dash host', () => {
    const response = proxy(createRequest('https://dash.dianwo.cc', '/api/auth/session'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })
})
