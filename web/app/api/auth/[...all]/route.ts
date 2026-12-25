import { toNextJsHandler } from 'better-auth/next-js'
import { NextRequest } from 'next/server'
import { enforceAuthRateLimit } from '@/lib/auth/rate-limit'
import { auth } from '@/lib/auth/server'

const handlers = toNextJsHandler(auth)

const withApiAuthPath = (request: NextRequest): NextRequest => {
  const url = new URL(request.url)
  if (url.pathname.startsWith('/api/auth')) {
    return request
  }
  url.pathname = `/api${url.pathname}`
  return new NextRequest(url, request)
}

const handle = async (request: NextRequest, method: 'GET' | 'POST') => {
  const limited = await enforceAuthRateLimit(request)
  if (limited) {
    return limited
  }
  const nextRequest = withApiAuthPath(request)
  return method === 'GET' ? handlers.GET(nextRequest) : handlers.POST(nextRequest)
}

const handleGet = (request: NextRequest) => {
  return handle(request, 'GET')
}

const handlePost = (request: NextRequest) => {
  return handle(request, 'POST')
}

export const GET = handleGet
export const POST = handlePost
