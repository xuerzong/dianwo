import { Redis } from 'ioredis'

let redisClient: Redis | null = null

export const getRedisClient = (): Redis | null => {
  const redisUrl = process.env.REDIS_URL?.trim()
  if (!redisUrl) {
    return null
  }
  if (!redisClient) {
    redisClient = new Redis(redisUrl)
    redisClient.on('error', (error) => {
      console.error('[redis] connection error', error)
    })
  }
  return redisClient
}
