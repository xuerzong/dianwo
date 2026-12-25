import { cache } from 'react'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth/server'
import type { SessionUser } from './types'

export const getCurrentSession = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({
    headers: await headers(),
  })
  if (!session) {
    return null
  }
  const user = session.user as typeof session.user & {
    phoneNumber?: string | null
  }
  return {
    id: user.id,
    name: user.name ?? null,
    email: user.email ?? null,
    phoneNumber: user.phoneNumber ?? null,
  }
})
