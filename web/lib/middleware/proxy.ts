import { NextResponse, type NextRequest } from 'next/server'

const readOrigin = (value: string | undefined, fallback: string): string => {
  const raw = value?.trim()
  if (!raw) {
    return fallback
  }
  try {
    return new URL(raw).origin
  } catch {
    return fallback
  }
}

const readRequestOrigin = (request: NextRequest): string => {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || request.headers.get('host')?.trim()
  if (!host) {
    return request.nextUrl.origin
  }
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const protocol = forwardedProto || request.nextUrl.protocol.replace(':', '')
  return `${protocol}://${host}`
}

const stripDashPrefix = (pathname: string): string => {
  if (pathname === '/dash') {
    return '/'
  }
  if (pathname.startsWith('/dash/')) {
    return pathname.slice('/dash'.length) || '/'
  }
  return pathname
}

const redirectTo = (url: URL): NextResponse => {
  return new NextResponse(null, {
    status: 307,
    headers: {
      Location: url.toString(),
    },
  })
}

const isApiPath = (pathname: string): boolean => {
  return pathname === '/api' || pathname.startsWith('/api/')
}

const isLoginPath = (pathname: string): boolean => {
  return pathname === '/login' || pathname.startsWith('/login/')
}

const isSharePath = (pathname: string): boolean => {
  return pathname === '/share' || pathname.startsWith('/share/')
}

const isResourcesPath = (pathname: string): boolean => {
  return pathname === '/resources' || pathname.startsWith('/resources/')
}

const applyApiCorsHeaders = (response: NextResponse): NextResponse => {
  response.headers.set('Access-Control-Allow-Origin', '*')
  response.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
  response.headers.set(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, Accept, x-api-key, x-user-id, x-access-token'
  )
  response.headers.set('Access-Control-Max-Age', '86400')
  return response
}

const rewriteApiPath = (request: NextRequest, pathname: string): NextResponse => {
  if (request.method === 'OPTIONS') {
    return applyApiCorsHeaders(new NextResponse(null, { status: 204 }))
  }

  const url = request.nextUrl.clone()
  url.pathname = pathname === '/' ? '/api' : `/api${pathname}`
  return applyApiCorsHeaders(NextResponse.rewrite(url))
}

export const proxy = (request: NextRequest): NextResponse => {
  const requestOrigin = readRequestOrigin(request)
  const dashOrigin = readOrigin(process.env.DASH_BASE_URL, requestOrigin)
  const apiOrigin = readOrigin(process.env.API_BASE_URL, dashOrigin)
  const { pathname, search } = request.nextUrl
  const isDedicatedApiHost = requestOrigin === apiOrigin && apiOrigin !== dashOrigin

  if (pathname === '/dash' || pathname.startsWith('/dash/')) {
    const target = new URL(`${stripDashPrefix(pathname)}${search}`, `${dashOrigin}/`)
    return redirectTo(target)
  }

  if (isDedicatedApiHost && !isApiPath(pathname) && !isLoginPath(pathname)) {
    return rewriteApiPath(request, pathname)
  }

  if (isApiPath(pathname)) {
    return NextResponse.next()
  }

  if (
    requestOrigin === dashOrigin &&
    !isLoginPath(pathname) &&
    !isSharePath(pathname) &&
    !isResourcesPath(pathname) &&
    !pathname.startsWith('/dash')
  ) {
    const url = request.nextUrl.clone()
    url.pathname = pathname === '/' ? '/dash' : `/dash${pathname}`
    return NextResponse.rewrite(url)
  }

  return NextResponse.next()
}
