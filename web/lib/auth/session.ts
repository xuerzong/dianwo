import { cookies, headers } from 'next/headers'
import { verifyEnglishH5Token } from '@/lib/server/english-h5'
import { ensureLocalUser } from '@/lib/server/services/user'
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

  const externalUser = await verifyEnglishH5Token(token)
  if (!externalUser) {
    return null
  }

  const localUser = await ensureLocalUser(externalUser)
  if (!localUser) {
    return null
  }

  return {
    id: localUser.id,
    name: externalUser.name || null,
    email: externalUser.email,
    phoneNumber: externalUser.phoneNumber,
  }
}
