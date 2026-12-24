import type { NextRequest } from 'next/server'

export const getClientIp = (request: NextRequest): string => {
  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) {
    return realIp
  }
  const forwarded = request.headers
    .get('x-forwarded-for')
    ?.split(',')[0]
    ?.trim()
  return forwarded || 'unknown'
}
