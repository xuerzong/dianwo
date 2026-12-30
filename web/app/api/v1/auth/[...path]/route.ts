import { NextResponse, type NextRequest } from 'next/server'
import { and, desc, eq, gt, ne } from 'drizzle-orm'
import { auth } from '@/lib/auth/server'
import { enforceAuthRateLimit } from '@/lib/auth/rate-limit'
import { getAuthMethods } from '@/lib/auth/methods'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { readJsonRecord } from '@/lib/http'
import {
  CreateAccessTokenRequestData,
  UpdatePasswordRequestData,
  UpdateProfileRequestData,
  VerifyAccessTokenRequestData,
  readSchemaMessage,
} from '@/lib/schemas'
import db from '@/lib/db'
import * as dbSchema from '@/lib/db/schema'
import { createId, generateAccessToken } from '@/lib/id'
import {
  queryUserAccessToken,
  queryUserAccessTokens,
  queryUserById,
  queryUserByIdOrUnionId,
} from '@/lib/db/queries/user'
import { displayEmail } from '@/lib/utils/display'
import { nowDate, toIsoString } from '@/lib/utils/date'

const MAX_USER_ACCESS_TOKENS = 100

const jsonError = (message: string, status: number, code = 'BAD_REQUEST') => {
  return NextResponse.json({ code, message }, { status })
}

interface BetterAuthUser {
  id: string
  name: string
  email: string
  phoneNumber?: string | null
  image?: string | null
}

const serializeUser = (user: BetterAuthUser) => {
  return {
    id: user.id,
    name: user.name || '用户',
    email: displayEmail(user.email),
    phoneNumber: user.phoneNumber ?? null,
    avatar: typeof user.image === 'string' && user.image.trim() ? user.image : null,
  }
}

const methodNotAllowed = () => {
  return NextResponse.json(
    { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
    { status: 405 }
  )
}

const serializeToken = (token: typeof dbSchema.userAccessTokens.$inferSelect) => {
  return {
    id: token.id,
    name: token.name,
    token: token.token,
    createdAt: toIsoString(token.createdAt),
    lastUsedAt: token.lastUsedAt ? toIsoString(token.lastUsedAt) : null,
  }
}

const getSessionForRequest = async (request: NextRequest) => {
  return auth.api.getSession({ headers: request.headers })
}

const findCredentialAccount = async (userId: string) => {
  const [account] = await db
    .select()
    .from(dbSchema.accounts)
    .where(
      and(eq(dbSchema.accounts.userId, userId), eq(dbSchema.accounts.providerId, 'credential'))
    )
    .limit(1)
  return account ?? null
}

const handlePassword = async (request: NextRequest) => {
  const session = await getSessionForRequest(request)
  if (!session) {
    return jsonError('未登录', 401, 'UNAUTHORIZED')
  }
  const account = await findCredentialAccount(session.user.id)

  if (request.method === 'GET') {
    return NextResponse.json({ hasPassword: Boolean(account?.password) })
  }

  if (request.method !== 'PATCH') {
    return methodNotAllowed()
  }

  const parsed = UpdatePasswordRequestData.safeParse(await readJsonRecord(request))
  if (!parsed.success) {
    return jsonError(readSchemaMessage(parsed.error), 400)
  }

  if (account?.password) {
    const currentPassword = parsed.data.currentPassword ?? ''
    if (!currentPassword) {
      return jsonError('请输入当前密码。', 400)
    }
    const valid = await verifyPassword(currentPassword, account.password)
    if (!valid) {
      return jsonError('当前密码不正确。', 400)
    }
  }

  const password = await hashPassword(parsed.data.newPassword)
  if (account) {
    await db
      .update(dbSchema.accounts)
      .set({ password, updatedAt: nowDate() })
      .where(eq(dbSchema.accounts.id, account.id))
  } else {
    await db.insert(dbSchema.accounts).values({
      id: createId('acc'),
      userId: session.user.id,
      accountId: session.user.id,
      providerId: 'credential',
      password,
    })
  }

  return NextResponse.json({ hasPassword: true })
}

const handleSessions = async (request: NextRequest) => {
  const session = await getSessionForRequest(request)
  if (!session) {
    return jsonError('未登录', 401, 'UNAUTHORIZED')
  }
  if (request.method !== 'GET') {
    return methodNotAllowed()
  }

  const rows = await db
    .select()
    .from(dbSchema.sessions)
    .where(
      and(eq(dbSchema.sessions.userId, session.user.id), gt(dbSchema.sessions.expiresAt, nowDate()))
    )
    .orderBy(desc(dbSchema.sessions.updatedAt))

  return NextResponse.json({
    sessions: rows.map((row) => {
      return {
        id: row.id,
        current: row.id === session.session.id,
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
        createdAt: toIsoString(row.createdAt),
        updatedAt: toIsoString(row.updatedAt),
        expiresAt: toIsoString(row.expiresAt),
      }
    }),
  })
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
    const body = await readJsonRecord(request)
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

  return methodNotAllowed()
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
      .set({ accessToken, updatedAt: nowDate() })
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
  return methodNotAllowed()
}

const handleVerifyAccessToken = async (request: NextRequest) => {
  const body = await readJsonRecord(request)
  const parsed = VerifyAccessTokenRequestData.safeParse(body)
  if (!parsed.success) {
    return jsonError(readSchemaMessage(parsed.error), 400)
  }
  const userId = parsed.data.userId
  const accessToken = parsed.data.accessToken
  const user = await queryUserByIdOrUnionId(userId)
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
    return methodNotAllowed()
  }
  const body = await readJsonRecord(request)
  const parsed = UpdateProfileRequestData.safeParse(body)
  if (!parsed.success) {
    return jsonError(readSchemaMessage(parsed.error), 400)
  }
  const name = parsed.data.name
  await db
    .update(dbSchema.users)
    .set({ name, updatedAt: nowDate() })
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

interface AuthRouteProps {
  params: Promise<{
    path: string[]
  }>
}

const handleRequest = async (request: NextRequest, props: AuthRouteProps) => {
  const { path } = await props.params
  const segments = path.map((segment) => decodeURIComponent(segment))
  const [first, second] = segments

  if (first === 'me' && request.method === 'GET') {
    const session = await getSessionForRequest(request)
    if (!session) {
      return jsonError('未登录', 401, 'UNAUTHORIZED')
    }
    return NextResponse.json(serializeUser(session.user as BetterAuthUser))
  }

  if (first === 'methods' && request.method === 'GET') {
    return NextResponse.json(getAuthMethods())
  }

  if (first === 'providers' && request.method === 'GET') {
    return NextResponse.json({
      github: getAuthMethods().github,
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

  if (first === 'password') {
    return handlePassword(request)
  }

  if (first === 'sessions') {
    if (second === 'revoke-others') {
      if (request.method !== 'POST') {
        return methodNotAllowed()
      }
      const session = await getSessionForRequest(request)
      if (!session) {
        return jsonError('未登录', 401, 'UNAUTHORIZED')
      }
      await db
        .delete(dbSchema.sessions)
        .where(
          and(
            eq(dbSchema.sessions.userId, session.user.id),
            ne(dbSchema.sessions.token, session.session.token)
          )
        )
      return NextResponse.json({ ok: true })
    }

    if (second === 'revoke-all') {
      if (request.method !== 'POST') {
        return methodNotAllowed()
      }
      const session = await getSessionForRequest(request)
      if (!session) {
        return jsonError('未登录', 401, 'UNAUTHORIZED')
      }
      await db.delete(dbSchema.sessions).where(eq(dbSchema.sessions.userId, session.user.id))
      return NextResponse.json({ ok: true })
    }

    if (second) {
      if (request.method !== 'DELETE') {
        return methodNotAllowed()
      }
      const session = await getSessionForRequest(request)
      if (!session) {
        return jsonError('未登录', 401, 'UNAUTHORIZED')
      }
      const [deleted] = await db
        .delete(dbSchema.sessions)
        .where(and(eq(dbSchema.sessions.id, second), eq(dbSchema.sessions.userId, session.user.id)))
        .returning()
      if (!deleted) {
        return jsonError('会话不存在', 404, 'NOT_FOUND')
      }
      return NextResponse.json({
        ok: true,
        current: deleted.id === session.session.id,
      })
    }

    return handleSessions(request)
  }

  if (first === 'tokens') {
    if (second) {
      if (request.method !== 'DELETE') {
        return methodNotAllowed()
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
          .set({ accessToken: null, updatedAt: nowDate() })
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

const handle = async (request: NextRequest, props: AuthRouteProps) => {
  const limited = await enforceAuthRateLimit(request)
  if (limited) {
    return limited
  }
  return handleRequest(request, props)
}

export const GET = handle
export const POST = handle
export const PATCH = handle
export const PUT = handle
export const DELETE = handle
