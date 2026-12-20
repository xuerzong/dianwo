export interface EnglishH5AuthUser {
  id: string
  name: string
  email: string | null
  phoneNumber: string | null
  avatar: string | null
}

export interface EnglishH5PublicUser {
  id: string
  name: string
  avatar: string | null
  createdAt: string | null
}

const DEFAULT_API_BASE_URL = 'http://localhost:9899'

export const getEnglishH5ApiBaseUrl = (): string => {
  const configured = process.env.ENGLISH_H5_API_BASE_URL?.trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  return DEFAULT_API_BASE_URL
}

export interface EnglishH5ProxyResult {
  status: number
  contentType: string
  text: string
}

export const requestEnglishH5Auth = async (
  path: string,
  search: string,
  init: {
    method: string
    headers: Headers
    body?: string
  }
): Promise<EnglishH5ProxyResult> => {
  const target = new URL(`${getEnglishH5ApiBaseUrl()}/api/v1/auth/${path}`)
  target.search = search
  const upstream = await fetch(target, {
    method: init.method,
    headers: init.headers,
    body: init.body,
    redirect: 'manual',
    cache: 'no-store',
  })
  return {
    status: upstream.status,
    contentType: upstream.headers.get('content-type') ?? 'application/json',
    text: await upstream.text(),
  }
}

const readString = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

const normalizeAuthUser = (data: unknown): EnglishH5AuthUser | null => {
  if (!data || typeof data !== 'object') {
    return null
  }
  const record = data as Record<string, unknown>
  const id = readString(record.id)
  if (!id) {
    return null
  }
  return {
    id,
    name: readString(record.name) ?? '',
    email: readString(record.email),
    phoneNumber: readString(record.phoneNumber),
    avatar: readString(record.avatar),
  }
}

export const verifyEnglishH5Token = async (token: string): Promise<EnglishH5AuthUser | null> => {
  if (!token.trim()) {
    return null
  }
  let response: Response
  try {
    response = await fetch(`${getEnglishH5ApiBaseUrl()}/api/v1/auth/me`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    })
  } catch {
    return null
  }
  if (!response.ok) {
    return null
  }
  try {
    return normalizeAuthUser(await response.json())
  } catch {
    return null
  }
}

export const verifyEnglishH5AccessToken = async (
  userId: string,
  accessToken: string
): Promise<EnglishH5AuthUser | null> => {
  if (!userId.trim() || !accessToken.trim()) {
    return null
  }
  let response: Response
  try {
    response = await fetch(`${getEnglishH5ApiBaseUrl()}/api/v1/auth/verify-access-token`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userId, accessToken }),
      cache: 'no-store',
    })
  } catch {
    return null
  }
  if (!response.ok) {
    return null
  }
  try {
    return normalizeAuthUser(await response.json())
  } catch {
    return null
  }
}

export const fetchEnglishH5User = async (userId: string): Promise<EnglishH5PublicUser | null> => {
  if (!userId.trim()) {
    return null
  }
  let response: Response
  try {
    response = await fetch(
      `${getEnglishH5ApiBaseUrl()}/api/v1/users/${encodeURIComponent(userId)}`,
      {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }
    )
  } catch {
    return null
  }
  if (!response.ok) {
    return null
  }
  try {
    const data = (await response.json()) as Record<string, unknown>
    const id = readString(data.id)
    if (!id) {
      return null
    }
    return {
      id,
      name: readString(data.name) ?? '用户',
      avatar: readString(data.avatar),
      createdAt: readString(data.createdAt),
    }
  } catch {
    return null
  }
}
