import { cookies, headers } from 'next/headers'
import { queryUserById } from '@/lib/server/db/queries/user'
import { verifyToken } from '@/lib/server/jwt'
import type { SessionUser } from './types'

const SSO_TOKEN_KEY = '__dianwo_token'

const getRequestToken = async (): Promise<string | null> => {
  const headerStore = await headers()
  const authorization = headerStore.get('authorization')
  if (authorization?.startsWith('Bearer ')) {
    const token = authorization.slice('Bearer '.length).trim()
    if (token) {
      return token
    }
  }
  const cookieStore = await cookies()
  return cookieStore.get(SSO_TOKEN_KEY)?.value ?? null
}

export const getCurrentSession = async (): Promise<SessionUser | null> => {
  const token = await getRequestToken()
  if (!token) {
    return null
  }

  const payload = await verifyToken<{ id?: string }>(token)
  if (!payload?.id) {
    return null
  }

  const user = await queryUserById(payload.id)
  if (!user) {
    return null
  }

  return {
    id: user.id,
    name: user.name ?? null,
    email: user.email ?? null,
    phoneNumber: user.phoneNumber ?? null,
  }
}
