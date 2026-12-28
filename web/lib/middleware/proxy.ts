import { NextResponse, type NextRequest } from 'next/server'

const MARKETING_PATHS = new Set(['/', '/download', '/login'])

const DASH_PATH_PREFIXES = ['/users', '/share']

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

const isDashAppPath = (pathname: string): boolean => {
  return DASH_PATH_PREFIXES.some((prefix) => {
    return pathname === prefix || pathname.startsWith(`${prefix}/`)
  })
}

const isMarketingPath = (pathname: string): boolean => {
  return (
    MARKETING_PATHS.has(pathname) ||
    pathname.startsWith('/download/') ||
    pathname.startsWith('/login/')
  )
}

const isResourcesPath = (pathname: string): boolean => {
  return pathname === '/resources' || pathname.startsWith('/resources/')
}

const isBaseSitePath = (pathname: string): boolean => {
  return (
    pathname === '/' ||
    pathname === '/download' ||
    pathname.startsWith('/download/') ||
    isResourcesPath(pathname)
  )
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
  const baseOrigin = readOrigin(process.env.BASE_URL, requestOrigin)
  const dashOrigin = readOrigin(process.env.DASH_BASE_URL, baseOrigin)
  const apiOrigin = readOrigin(process.env.API_BASE_URL, baseOrigin)
  const { pathname, search } = request.nextUrl
  const isDedicatedApiHost =
    requestOrigin === apiOrigin && apiOrigin !== baseOrigin && apiOrigin !== dashOrigin

  if (isDedicatedApiHost && !isApiPath(pathname)) {
    if (isLoginPath(pathname)) {
      return redirectTo(new URL(`${pathname}${search}`, `${baseOrigin}/`))
    }
    return rewriteApiPath(request, pathname)
  }

  if (isApiPath(pathname)) {
    return NextResponse.next()
  }

  if (pathname === '/dash' || pathname.startsWith('/dash/')) {
    const target = new URL(`${stripDashPrefix(pathname)}${search}`, `${dashOrigin}/`)
    return redirectTo(target)
  }

  if (requestOrigin === baseOrigin && baseOrigin !== dashOrigin && isDashAppPath(pathname)) {
    const target = new URL(`${pathname}${search}`, `${dashOrigin}/`)
    return redirectTo(target)
  }

  if (requestOrigin === dashOrigin && baseOrigin !== dashOrigin && isBaseSitePath(pathname)) {
    const target = new URL(`${pathname}${search}`, `${baseOrigin}/`)
    return redirectTo(target)
  }

  if (
    requestOrigin === baseOrigin &&
    baseOrigin !== dashOrigin &&
    isResourcesPath(pathname)
  ) {
    const url = request.nextUrl.clone()
    url.pathname = `/dash${pathname}`
    return NextResponse.rewrite(url)
  }

  const shouldRewriteDashPath =
    requestOrigin === dashOrigin || (baseOrigin === dashOrigin && requestOrigin === baseOrigin)

  if (shouldRewriteDashPath && !isMarketingPath(pathname) && !pathname.startsWith('/dash')) {
    const url = request.nextUrl.clone()
    url.pathname = `/dash${pathname}`
    return NextResponse.rewrite(url)
  }

  return NextResponse.next()
}
