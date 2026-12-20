import { timingSafeEqual } from 'node:crypto'
import { auth } from '@/lib/auth/server'
import { queryUserById, queryUserByUnionId } from '@/lib/server/db/queries/user'
import { queryUserAccessToken } from '@/lib/server/db/queries/user'
import { ResponseError, UnauthorizedResponseError } from '@/lib/error/response'

export type McpAuthContext =
  | {
      kind: 'user'
      userId: string
    }
  | {
      kind: 'super'
    }

const getBearerToken = (request: Request): string | null => {
  const authorization = request.headers.get('authorization')
  if (authorization?.startsWith('Bearer ')) {
    const token = authorization.slice('Bearer '.length).trim()
    if (token) {
      return token
    }
  }
  const apiKey = request.headers.get('x-api-key')
  if (apiKey?.trim()) {
    return apiKey.trim()
  }
  return null
}

const safeEqual = (left: string, right: string) => {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  if (leftBuffer.length !== rightBuffer.length) {
    return false
  }
  return timingSafeEqual(leftBuffer, rightBuffer)
}

const getHeaderValue = (request: Request, name: string): string | null => {
  const value = request.headers.get(name)
  return value?.trim() ? value.trim() : null
}

const getQueryValue = (request: Request, name: string): string | null => {
  const value = new URL(request.url).searchParams.get(name)
  return value?.trim() ? value.trim() : null
}

const resolveSuperToken = (token: string): McpAuthContext | null => {
  const configuredToken = process.env.SUPER_TOKEN?.trim()
  if (!configuredToken || !safeEqual(token, configuredToken)) {
    return null
  }
  return { kind: 'super' }
}

const resolveAccessTokenUser = async (
  request: Request
): Promise<McpAuthContext | null | undefined> => {
  const userId = getHeaderValue(request, 'x-user-id') ?? getQueryValue(request, 'userId')
  const directAccessToken =
    getHeaderValue(request, 'x-access-token') ?? getQueryValue(request, 'accessToken')
  if (!userId && !directAccessToken) {
    return undefined
  }
  const accessToken = directAccessToken ?? getBearerToken(request)
  if (!userId || !accessToken) {
    return null
  }
  const user = (await queryUserById(userId)) ?? (await queryUserByUnionId(userId))
  if (!user) {
    return null
  }
  const matchedToken = await queryUserAccessToken(user.id, accessToken)
  const legacyMatch = Boolean(user.accessToken && safeEqual(accessToken, user.accessToken))
  if (!matchedToken && !legacyMatch) {
    return null
  }
  return { kind: 'user', userId: user.id }
}

const resolveApiKeyUser = async (token: string): Promise<McpAuthContext | null> => {
  const configuredKey = process.env.MCP_API_KEY?.trim()
  if (!configuredKey || !safeEqual(token, configuredKey)) {
    return null
  }
  const userId = process.env.MCP_USER_ID?.trim()
  if (!userId) {
    throw new ResponseError(
      '服务端已配置 MCP_API_KEY，但缺少 MCP_USER_ID，无法确定 API Key 对应的用户。',
      500
    )
  }
  const user = (await queryUserById(userId)) ?? (await queryUserByUnionId(userId))
  if (!user) {
    throw new UnauthorizedResponseError('MCP_USER_ID 对应的用户不存在。')
  }
  return { kind: 'user', userId: user.id }
}

const resolveSessionUser = async (token: string): Promise<McpAuthContext | null> => {
  const headers = new Headers({
    authorization: `Bearer ${token}`,
  })
  const session = await auth.api.getSession({ headers })
  if (!session) {
    return null
  }
  return { kind: 'user', userId: session.user.id }
}

export const authenticateMcpRequest = async (request: Request): Promise<McpAuthContext | null> => {
  const accessTokenContext = await resolveAccessTokenUser(request)
  if (accessTokenContext !== undefined) {
    return accessTokenContext
  }
  const token = getBearerToken(request)
  if (!token) {
    return null
  }
  const superContext = resolveSuperToken(token)
  if (superContext) {
    return superContext
  }
  const apiKeyContext = await resolveApiKeyUser(token)
  if (apiKeyContext) {
    return apiKeyContext
  }
  return resolveSessionUser(token)
}
