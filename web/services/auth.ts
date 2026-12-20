export interface AuthUser {
  id: string
  name: string
  email: string | null
  phoneNumber: string | null
  avatar: string | null
}

export interface PasswordSignInResult {
  token: string
  user: AuthUser
}

export interface AccessToken {
  id: string
  name: string
  token: string
  createdAt: string
  lastUsedAt: string | null
}

export interface UpdateProfileInput {
  name: string
}

const readErrorMessage = async (response: Response): Promise<string> => {
  const text = await response.text().catch(() => '')
  if (!text) {
    return `请求失败（HTTP ${response.status}）`
  }
  try {
    const data = JSON.parse(text) as { message?: unknown }
    if (typeof data.message === 'string' && data.message.trim()) {
      return data.message.trim()
    }
  } catch {
    // Fall through to raw text.
  }
  return text.slice(0, 300)
}

const normalizeUser = (value: unknown): AuthUser => {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return {
    id: typeof record.id === 'string' ? record.id : '',
    name: typeof record.name === 'string' ? record.name : '',
    email: typeof record.email === 'string' ? record.email : null,
    phoneNumber: typeof record.phoneNumber === 'string' ? record.phoneNumber : null,
    avatar: typeof record.avatar === 'string' && record.avatar.trim() ? record.avatar : null,
  }
}

const postAuthJson = async (path: string, body: Record<string, unknown>): Promise<unknown> => {
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }
  const text = await response.text()
  if (!text) {
    return null
  }
  return JSON.parse(text) as unknown
}

const normalizeSignInResult = (data: unknown): PasswordSignInResult => {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return {
    token: typeof record.token === 'string' ? record.token : '',
    user: normalizeUser(record.user),
  }
}

const normalizeAccessToken = (value: unknown): AccessToken => {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return {
    id: typeof record.id === 'string' ? record.id : '',
    name: typeof record.name === 'string' ? record.name : '',
    token: typeof record.token === 'string' ? record.token : '',
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : '',
    lastUsedAt: typeof record.lastUsedAt === 'string' ? record.lastUsedAt : null,
  }
}

const requestAuthJson = async (
  path: string,
  options: {
    method?: string
    body?: Record<string, unknown>
  } = {}
): Promise<unknown> => {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }
  const text = await response.text()
  if (!text) {
    return null
  }
  return JSON.parse(text) as unknown
}

export const signInWithPassword = async (
  account: string,
  password: string
): Promise<PasswordSignInResult> => {
  const data = await postAuthJson('/api/v1/auth/sign-in-password', { account, password })
  return normalizeSignInResult(data)
}

export const sendEmailOtp = async (email: string): Promise<void> => {
  await postAuthJson('/api/v1/auth/send-email-otp', { email })
}

export const sendPhoneOtp = async (phoneNumber: string): Promise<void> => {
  await postAuthJson('/api/v1/auth/send-phone-otp', { phoneNumber })
}

export const signInWithEmailOtp = async (
  email: string,
  code: string
): Promise<PasswordSignInResult> => {
  const data = await postAuthJson('/api/v1/auth/sign-in-email', { email, code })
  return normalizeSignInResult(data)
}

export const signInWithPhoneOtp = async (
  phoneNumber: string,
  code: string
): Promise<PasswordSignInResult> => {
  const data = await postAuthJson('/api/v1/auth/sign-in-phone', { phoneNumber, code })
  return normalizeSignInResult(data)
}

export const fetchCurrentUser = async (): Promise<AuthUser | null> => {
  const response = await fetch('/api/v1/auth/me', {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  if (response.status === 401) {
    return null
  }
  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }
  const data = await response.json()
  return normalizeUser(data)
}

export const signOut = async (): Promise<void> => {
  const response = await fetch('/api/v1/auth/logout', {
    method: 'POST',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }
}

export const updateProfile = async (input: UpdateProfileInput): Promise<AuthUser> => {
  const data = await requestAuthJson('/api/v1/auth/profile', {
    method: 'PATCH',
    body: { name: input.name },
  })
  return normalizeUser(data)
}

export const bindEmail = async (email: string, code: string): Promise<AuthUser> => {
  const data = await requestAuthJson('/api/v1/auth/bind-email', {
    method: 'POST',
    body: { email, code },
  })
  return normalizeUser(data)
}

export const bindPhone = async (phoneNumber: string, code: string): Promise<AuthUser> => {
  const data = await requestAuthJson('/api/v1/auth/bind-phone', {
    method: 'POST',
    body: { phoneNumber, code },
  })
  return normalizeUser(data)
}

export const fetchAccessTokens = async (): Promise<AccessToken[]> => {
  const data = await requestAuthJson('/api/v1/auth/tokens')
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const tokens = Array.isArray(record.tokens) ? record.tokens : []
  return tokens.map(normalizeAccessToken)
}

export const createAccessToken = async (name?: string): Promise<AccessToken> => {
  const body = name?.trim() ? { name: name.trim() } : {}
  const data = await requestAuthJson('/api/v1/auth/tokens', {
    method: 'POST',
    body,
  })
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return normalizeAccessToken(record.token)
}

export const deleteAccessToken = async (tokenId: string): Promise<void> => {
  await requestAuthJson(`/api/v1/auth/tokens/${encodeURIComponent(tokenId)}`, {
    method: 'DELETE',
  })
}
