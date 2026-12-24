import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const rateLimitMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/cache/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/cache/rate-limit')>()
  return {
    ...actual,
    rateLimit: rateLimitMock,
  }
})

import { enforceAuthRateLimit } from '@/lib/auth/rate-limit'

const createRequest = (
  path: string,
  options: { method?: string; body?: Record<string, unknown>; ip?: string } = {}
) => {
  const method = options.method ?? 'POST'
  return new NextRequest(`http://localhost:9898${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': options.ip ?? '203.0.113.10',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
}

afterEach(() => {
  rateLimitMock.mockReset()
})

describe('auth rate limit', () => {
  it('limits password sign-in per IP', async () => {
    rateLimitMock.mockResolvedValue({
      success: false,
      limit: 10,
      remaining: 0,
      reset: Math.floor(Date.now() / 1000) + 60,
    })

    const response = await enforceAuthRateLimit(
      createRequest('/api/auth/sign-in/email', {
        body: { email: 'ada@example.com', password: 'secret' },
      })
    )

    expect(rateLimitMock).toHaveBeenCalledWith('signin-password:203.0.113.10', 10, undefined)
    expect(response?.status).toBe(429)
    await expect(response?.json()).resolves.toEqual({
      code: 'TOO_MANY_REQUESTS',
      message: expect.stringContaining('请求频繁'),
    })
  })

  it('limits email OTP by IP and email address', async () => {
    rateLimitMock.mockResolvedValue({
      success: true,
      limit: 5,
      remaining: 4,
      reset: 0,
    })

    const response = await enforceAuthRateLimit(
      createRequest('/api/auth/email-otp/send-verification-otp', {
        body: { email: 'Ada@Example.com', type: 'sign-in' },
      })
    )

    expect(response).toBeNull()
    expect(rateLimitMock).toHaveBeenNthCalledWith(1, 'send-email-otp:203.0.113.10', 5, undefined)
    expect(rateLimitMock).toHaveBeenNthCalledWith(
      2,
      'send-email-otp:email:ada@example.com',
      1,
      undefined
    )
  })

  it('limits phone OTP by IP and phone number', async () => {
    rateLimitMock.mockResolvedValue({
      success: true,
      limit: 5,
      remaining: 4,
      reset: 0,
    })

    const response = await enforceAuthRateLimit(
      createRequest('/api/auth/phone-number/send-otp', {
        body: { phoneNumber: '13800138000' },
      })
    )

    expect(response).toBeNull()
    expect(rateLimitMock).toHaveBeenNthCalledWith(1, 'send-phone-otp:203.0.113.10', 5, undefined)
    expect(rateLimitMock).toHaveBeenNthCalledWith(
      2,
      'send-phone-otp:phone:13800138000',
      1,
      undefined
    )
  })

  it('limits local auth mutations and falls back to a default limit', async () => {
    rateLimitMock.mockResolvedValue({
      success: true,
      limit: 10,
      remaining: 9,
      reset: 0,
    })

    await enforceAuthRateLimit(createRequest('/api/v1/auth/tokens', { body: {} }))
    expect(rateLimitMock).toHaveBeenCalledWith('create-access-token:203.0.113.10', 10, undefined)

    rateLimitMock.mockClear()
    await enforceAuthRateLimit(createRequest('/api/v1/auth/me', { method: 'GET' }))
    expect(rateLimitMock).toHaveBeenCalledWith(
      'auth:local:GET:me:203.0.113.10',
      60,
      undefined
    )
  })
})
