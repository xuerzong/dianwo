import { getRedisClient } from './client'

export interface RateLimitResult {
  success: boolean
  limit: number
  remaining: number
  reset: number
}

/**
 * Fixed-window rate limiter backed by Redis (ioredis).
 * Uses a simple INCR + EXPIRE approach for efficiency.
 *
 * @param identifier - unique key (e.g. access token id)
 * @param limit      - max requests allowed in the window
 * @param window     - window duration in seconds (default 60)
 */
export const getRateLimitMessage = (reset: number) => {
  const minutes = Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60_000))
  return `请求频繁，请${minutes}分钟后稍后再试`
}

export const rateLimit = async (
  identifier: string,
  limit: number,
  window = 60
): Promise<RateLimitResult> => {
  const redis = getRedisClient()
  if (!redis) {
    return { success: true, limit, remaining: limit - 1, reset: 0 }
  }

  const now = Math.floor(Date.now() / 1000)
  const windowStart = now - (now % window)
  const key = `dianwo:ratelimit:${identifier}:${windowStart}`

  try {
    const current = await redis.incr(key)
    if (current === 1) {
      await redis.expire(key, window)
    }

    const remaining = Math.max(0, limit - current)
    const reset = windowStart + window

    return {
      success: current <= limit,
      limit,
      remaining,
      reset,
    }
  } catch (error) {
    console.error('[rate-limit] redis error', error)
    return { success: true, limit, remaining: limit - 1, reset: 0 }
  }
}
