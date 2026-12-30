import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { APP_URL } from '@/lib/site'

export const dynamic = 'force-dynamic'

interface RemoteUser {
  id?: unknown
  name?: unknown
  avatar?: unknown
}

export const GET = async () => {
  const cookieHeader = (await cookies()).toString()
  if (!cookieHeader) {
    return NextResponse.json({ user: null })
  }
  try {
    const response = await fetch(`${APP_URL}/api/v1/auth/me`, {
      headers: {
        Accept: 'application/json',
        cookie: cookieHeader,
      },
      cache: 'no-store',
    })
    if (!response.ok) {
      return NextResponse.json({ user: null })
    }
    const data = (await response.json()) as RemoteUser
    if (typeof data.id !== 'string' || !data.id) {
      return NextResponse.json({ user: null })
    }
    return NextResponse.json({
      user: {
        id: data.id,
        name: typeof data.name === 'string' && data.name ? data.name : '用户',
        avatar: typeof data.avatar === 'string' && data.avatar ? data.avatar : null,
      },
    })
  } catch {
    return NextResponse.json({ user: null })
  }
}
