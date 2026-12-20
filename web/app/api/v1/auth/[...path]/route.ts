import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/lib/auth/server'
import {
  CreateAccessTokenRequestData,
  UpdateProfileRequestData,
  VerifyAccessTokenRequestData,
  readSchemaMessage,
} from '@/lib/schemas'
import db from '@/lib/server/db'
import * as dbSchema from '@/lib/server/db/schema'
import {
  queryUserAccessToken,
  queryUserAccessTokens,
  queryUserById,
  queryUserByUnionId,
} from '@/lib/server/db/queries/user'

const MAX_USER_ACCESS_TOKENS = 100
const TOKEN_PREFIX = 'dwa_'

const jsonError = (message: string, status: number, code = 'BAD_REQUEST') => {
  return NextResponse.json({ code, message }, { status })
}

const generateAccessToken = () => {
  return `${TOKEN_PREFIX}${randomBytes(24).toString('base64url')}`
}

interface BetterAuthUser {
  id: string
  name: string
  email: string
  phoneNumber?: string | null
  image?: string | null
}

const serializeUser = (user: BetterAuthUser) => {
  const isPhonePlaceholder = user.email?.endsWith('@phone.local')
  return {
    id: user.id,
    name: user.name || '用户',
    email: isPhonePlaceholder ? null : (user.email ?? null),
    phoneNumber: user.phoneNumber ?? null,
    avatar: typeof user.image === 'string' && user.image.trim() ? user.image : null,
  }
}

const serializeToken = (token: typeof dbSchema.userAccessTokens.$inferSelect) => {
  return {
    id: token.id,
    name: token.name,
    token: token.token,
    createdAt: token.createdAt.toISOString(),
    lastUsedAt: token.lastUsedAt ? token.lastUsedAt.toISOString() : null,
  }
}

const getSessionForRequest = async (request: NextRequest) => {
  return auth.api.getSession({ headers: request.headers })
}

const readJson = async (request: NextRequest): Promise<Record<string, unknown>> => {
  const text = await request.text()
  if (!text) {
    return {}
  }
  try {
    const parsed = JSON.parse(text) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // Handled by caller.
  }
  return {}
}

const handleTokens = async (request: NextRequest) => {
  const session = await getSessionForRequest(request)
  if (!session) {
    return jsonError('未登录', 401, 'UNAUTHORIZED')
  }
  const userId = session.user.id
  if (request.method === 'GET') {
    const user = await queryUserById(userId)
    if (!user) {
      return jsonError('用户不存在', 404, 'NOT_FOUND')
    }
    if (user.accessToken) {
      const existing = await queryUserAccessToken(user.id, user.accessToken)
      if (!existing) {
        await db
          .insert(dbSchema.userAccessTokens)
          .values({
            userId: user.id,
            name: '默认令牌',
            token: user.accessToken,
          })
          .onConflictDoNothing()
      }
    }
    const tokens = await queryUserAccessTokens(user.id)
    return NextResponse.json({ tokens: tokens.map(serializeToken) })
  }

  if (request.method === 'POST') {
    const existingTokens = await queryUserAccessTokens(userId)
    if (existingTokens.length >= MAX_USER_ACCESS_TOKENS) {
      return jsonError(`每个用户最多只能创建 ${MAX_USER_ACCESS_TOKENS} 个令牌。`, 400)
    }
    const body = await readJson(request)
    const parsed = CreateAccessTokenRequestData.safeParse(body)
    if (!parsed.success) {
      return jsonError(readSchemaMessage(parsed.error), 400)
    }
    const token = generateAccessToken()
    const [created] = await db
      .insert(dbSchema.userAccessTokens)
      .values({
        userId,
        name: parsed.data.name || 'Access Token',
        token,
      })
      .returning()
    if (!created) {
      return jsonError('创建令牌失败，请稍后重试', 500, 'INTERNAL_SERVER_ERROR')
    }
    return NextResponse.json({ token: serializeToken(created) })
  }

  return NextResponse.json(
    { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
    { status: 405 }
  )
}

const handleAccessToken = async (request: NextRequest) => {
  const session = await getSessionForRequest(request)
  if (!session) {
    return jsonError('未登录', 401, 'UNAUTHORIZED')
  }
  const user = await queryUserById(session.user.id)
  if (!user) {
    return jsonError('未登录', 401, 'UNAUTHORIZED')
  }
  if (request.method === 'GET') {
    const tokens = await queryUserAccessTokens(user.id)
    return NextResponse.json({
      userId: user.id,
      accessToken: tokens[0]?.token ?? user.accessToken ?? null,
    })
  }
  if (request.method === 'POST') {
    const existingTokens = await queryUserAccessTokens(user.id)
    if (existingTokens.length >= MAX_USER_ACCESS_TOKENS) {
      return jsonError(`每个用户最多只能创建 ${MAX_USER_ACCESS_TOKENS} 个令牌。`, 400)
    }
    const accessToken = generateAccessToken()
    await db
      .update(dbSchema.users)
      .set({ accessToken, updatedAt: new Date() })
      .where(eq(dbSchema.users.id, user.id))
    await db
      .insert(dbSchema.userAccessTokens)
      .values({
        userId: user.id,
        name: '默认令牌',
        token: accessToken,
      })
      .onConflictDoNothing()
    return NextResponse.json({ userId: user.id, accessToken })
  }
  return NextResponse.json(
    { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
    { status: 405 }
  )
}

const handleVerifyAccessToken = async (request: NextRequest) => {
  const body = await readJson(request)
  const parsed = VerifyAccessTokenRequestData.safeParse(body)
  if (!parsed.success) {
    return jsonError(readSchemaMessage(parsed.error), 400)
  }
  const userId = parsed.data.userId
  const accessToken = parsed.data.accessToken
  const user = (await queryUserById(userId)) ?? (await queryUserByUnionId(userId))
  if (!user) {
    return jsonError('Access Token 无效', 401, 'UNAUTHORIZED')
  }
  const matchedToken = await queryUserAccessToken(user.id, accessToken)
  const legacyMatch = Boolean(user.accessToken && user.accessToken === accessToken)
  if (!matchedToken && !legacyMatch) {
    return jsonError('Access Token 无效', 401, 'UNAUTHORIZED')
  }
  return NextResponse.json(serializeUser(user))
}

const handleProfile = async (request: NextRequest) => {
  const session = await getSessionForRequest(request)
  if (!session) {
    return jsonError('未登录', 401, 'UNAUTHORIZED')
  }
  if (request.method !== 'PATCH') {
    return NextResponse.json(
      { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
      { status: 405 }
    )
  }
  const body = await readJson(request)
  const parsed = UpdateProfileRequestData.safeParse(body)
  if (!parsed.success) {
    return jsonError(readSchemaMessage(parsed.error), 400)
  }
  const name = parsed.data.name
  await db
    .update(dbSchema.users)
    .set({ name, updatedAt: new Date() })
    .where(eq(dbSchema.users.id, session.user.id))
  const updated = await queryUserById(session.user.id)
  if (!updated) {
    return jsonError('用户不存在', 404, 'NOT_FOUND')
  }
  return NextResponse.json(serializeUser(updated))
}

const handleLogout = async (request: NextRequest) => {
  const url = new URL('/api/auth/sign-out', request.url)
  const headers = new Headers(request.headers)
  if (!headers.get('origin')) {
    headers.set('origin', url.origin)
  }
  const forwarded = new Request(url, {
    method: 'POST',
    headers,
    body: '{}',
  })
  const response = await auth.handler(forwarded)
  const nextResponse = new NextResponse(response.body, {
    status: response.status,
    headers: response.headers,
  })
  return nextResponse
}

const handleRequest = async (request: NextRequest) => {
  const url = new URL(request.url)
  const segments = url.pathname
    .replace(/^\/api\/v1\/auth\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment))
  const [first, second] = segments

  if (first === 'me' && request.method === 'GET') {
    const session = await getSessionForRequest(request)
    if (!session) {
      return jsonError('未登录', 401, 'UNAUTHORIZED')
    }
    return NextResponse.json(serializeUser(session.user as BetterAuthUser))
  }

  if (first === 'providers' && request.method === 'GET') {
    return NextResponse.json({
      github: Boolean(
        process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
      ),
    })
  }

  if (first === 'session-token' && request.method === 'GET') {
    const session = await getSessionForRequest(request)
    if (!session) {
      return jsonError('未登录', 401, 'UNAUTHORIZED')
    }
    return NextResponse.json({ token: session.session.token })
  }

  if (first === 'logout') {
    return handleLogout(request)
  }

  if (first === 'profile') {
    return handleProfile(request)
  }

  if (first === 'tokens') {
    if (second) {
      if (request.method !== 'DELETE') {
        return NextResponse.json(
          { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
          { status: 405 }
        )
      }
      const session = await getSessionForRequest(request)
      if (!session) {
        return jsonError('未登录', 401, 'UNAUTHORIZED')
      }
      const [deleted] = await db
        .delete(dbSchema.userAccessTokens)
        .where(
          and(
            eq(dbSchema.userAccessTokens.id, second),
            eq(dbSchema.userAccessTokens.userId, session.user.id)
          )
        )
        .returning()
      if (!deleted) {
        return jsonError('令牌不存在', 404, 'NOT_FOUND')
      }
      const user = await queryUserById(session.user.id)
      if (user?.accessToken === deleted.token) {
        await db
          .update(dbSchema.users)
          .set({ accessToken: null, updatedAt: new Date() })
          .where(eq(dbSchema.users.id, user.id))
      }
      return NextResponse.json({ ok: true })
    }
    return handleTokens(request)
  }

  if (first === 'access-token') {
    return handleAccessToken(request)
  }

  if (first === 'verify-access-token' && request.method === 'POST') {
    return handleVerifyAccessToken(request)
  }

  return jsonError('接口不存在', 404, 'NOT_FOUND')
}

export const GET = handleRequest
export const POST = handleRequest
export const PATCH = handleRequest
export const PUT = handleRequest
export const DELETE = handleRequest
