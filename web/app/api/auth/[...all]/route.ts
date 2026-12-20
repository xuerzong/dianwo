import { toNextJsHandler } from 'better-auth/next-js'
import { NextRequest } from 'next/server'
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

export const GET = (request: NextRequest) => {
  return handlers.GET(withApiAuthPath(request))
}

export const POST = (request: NextRequest) => {
  return handlers.POST(withApiAuthPath(request))
}
