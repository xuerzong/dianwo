import { NextResponse, type NextRequest } from 'next/server'
import { requestEnglishH5Auth, type EnglishH5ProxyResult } from '@/lib/server/english-h5'

const SSO_TOKEN_KEY = '__dianwo_token'
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60
const LOGIN_PATHS = new Set(['sign-in-password', 'sign-in-email', 'sign-in-phone'])

interface AuthRouteContext {
  params: Promise<{
    path: string[]
  }>
}

const createCookieOptions = (maxAge = COOKIE_MAX_AGE) => {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  }
}

const getRequestToken = (request: NextRequest): string | null => {
  const authorization = request.headers.get('authorization')
  if (authorization?.startsWith('Bearer ')) {
    const token = authorization.slice('Bearer '.length).trim()
    if (token) {
      return token
    }
  }
  return request.cookies.get(SSO_TOKEN_KEY)?.value?.trim() || null
}

const handleAuthProxy = async (request: NextRequest, context: AuthRouteContext) => {
  const { path } = await context.params
  const subPath = path.join('/')

  if (subPath === 'logout') {
    const response = NextResponse.json({ ok: true })
    response.cookies.set(SSO_TOKEN_KEY, '', createCookieOptions(0))
    return response
  }

  const headers = new Headers()
  headers.set('accept', request.headers.get('accept') ?? 'application/json')
  const contentType = request.headers.get('content-type')
  if (contentType) {
    headers.set('content-type', contentType)
  }
  const token = getRequestToken(request)
  if (token) {
    headers.set('authorization', `Bearer ${token}`)
  }

  const method = request.method.toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const body = hasBody ? await request.text() : undefined

  let upstream: EnglishH5ProxyResult
  try {
    upstream = await requestEnglishH5Auth(subPath, request.nextUrl.search, {
      method,
      headers,
      body,
    })
  } catch {
    return NextResponse.json(
      {
        code: 'BAD_GATEWAY',
        message: '无法连接登录服务，请稍后重试。',
      },
      { status: 502 }
    )
  }

  const text = upstream.text
  const response = new NextResponse(text, {
    status: upstream.status,
    headers: {
      'content-type': upstream.contentType,
    },
  })

  if (
    upstream.status >= 200 &&
    upstream.status < 300 &&
    method === 'POST' &&
    LOGIN_PATHS.has(subPath)
  ) {
    try {
      const data = JSON.parse(text) as { token?: unknown }
      if (typeof data.token === 'string' && data.token) {
        response.cookies.set(SSO_TOKEN_KEY, data.token, createCookieOptions())
      }
    } catch {
      // Ignore invalid JSON; the upstream response is returned as-is.
    }
  }

  return response
}

export const GET = handleAuthProxy
export const POST = handleAuthProxy
export const PUT = handleAuthProxy
export const PATCH = handleAuthProxy
export const DELETE = handleAuthProxy
