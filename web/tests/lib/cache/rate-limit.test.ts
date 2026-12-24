import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  client: null as null | {
    incr: ReturnType<typeof vi.fn>
    expire: ReturnType<typeof vi.fn>
  },
}))

vi.mock('@/lib/cache/client', () => ({
  getRedisClient: () => mocks.client,
}))

import { getRateLimitMessage, rateLimit } from '@/lib/cache/rate-limit'

const setupClient = () => {
  mocks.client = {
    incr: vi.fn(),
    expire: vi.fn(async () => 1),
  }
  return mocks.client
}

afterEach(() => {
  mocks.client = null
  vi.useRealTimers()
})

describe('rate limit', () => {
  it('allows requests without Redis', async () => {
    mocks.client = null
    await expect(rateLimit('send-email-otp:127.0.0.1', 5)).resolves.toEqual({
      success: true,
      limit: 5,
      remaining: 4,
      reset: 0,
    })
  })

  it('uses a fixed window counter in Redis', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:05.000Z'))
    const client = setupClient()
    client.incr.mockResolvedValueOnce(1).mockResolvedValueOnce(6)

    const first = await rateLimit('send-phone-otp:127.0.0.1', 5)
    const windowStart = Math.floor(Date.now() / 1000) - (Math.floor(Date.now() / 1000) % 60)
    expect(client.incr).toHaveBeenCalledWith(
      `dianwo:ratelimit:send-phone-otp:127.0.0.1:${windowStart}`
    )
    expect(client.expire).toHaveBeenCalledWith(
      `dianwo:ratelimit:send-phone-otp:127.0.0.1:${windowStart}`,
      60
    )
    expect(first).toEqual({
      success: true,
      limit: 5,
      remaining: 4,
      reset: windowStart + 60,
    })

    const second = await rateLimit('send-phone-otp:127.0.0.1', 5)
    expect(second).toEqual({
      success: false,
      limit: 5,
      remaining: 0,
      reset: windowStart + 60,
    })
    expect(client.expire).toHaveBeenCalledTimes(1)
  })

  it('supports a custom window duration', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:17.000Z'))
    const client = setupClient()
    client.incr.mockResolvedValue(2)

    const now = Math.floor(Date.now() / 1000)
    const windowStart = now - (now % 10)
    const result = await rateLimit('send-email-otp:email:ada@example.com', 1, 10)

    expect(client.incr).toHaveBeenCalledWith(
      `dianwo:ratelimit:send-email-otp:email:ada@example.com:${windowStart}`
    )
    expect(client.expire).not.toHaveBeenCalled()
    expect(result).toEqual({
      success: false,
      limit: 1,
      remaining: 0,
      reset: windowStart + 10,
    })
  })

  it('fails open when Redis errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const client = setupClient()
    client.incr.mockRejectedValue(new Error('redis down'))

    await expect(rateLimit('signin:127.0.0.1', 5)).resolves.toEqual({
      success: true,
      limit: 5,
      remaining: 4,
      reset: 0,
    })
    expect(errorSpy).toHaveBeenCalled()
  })

  it('formats the retry message in minutes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:05.000Z'))
    const reset = Math.floor(Date.now() / 1000) + 120
    expect(getRateLimitMessage(reset)).toBe('请求频繁，请2分钟后稍后再试')
    expect(getRateLimitMessage(Math.floor(Date.now() / 1000) + 10)).toBe(
      '请求频繁，请1分钟后稍后再试'
    )
  })
})
