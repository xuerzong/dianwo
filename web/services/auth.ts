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
  const rawEmail = typeof record.email === 'string' ? record.email : null
  const email = rawEmail?.endsWith('@phone.local') ? null : rawEmail
  const image = typeof record.image === 'string' ? record.image : null
  const avatar = typeof record.avatar === 'string' ? record.avatar : image
  return {
    id: typeof record.id === 'string' ? record.id : '',
    name: typeof record.name === 'string' ? record.name : '',
    email,
    phoneNumber: typeof record.phoneNumber === 'string' ? record.phoneNumber : null,
    avatar: avatar && avatar.trim() ? avatar : null,
  }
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

const requestJson = async (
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
  let response: Response
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    })
  } catch {
    throw new Error('网络请求失败，请检查网络连接。')
  }
  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }
  const text = await response.text()
  if (!text) {
    return null
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

const requestBetterAuth = (
  path: string,
  options?: { method?: string; body?: Record<string, unknown> }
) => {
  return requestJson(`/api/auth${path}`, options)
}

const requestLocalAuth = (
  path: string,
  options?: { method?: string; body?: Record<string, unknown> }
) => {
  return requestJson(`/api/v1/auth${path}`, options)
}

export const signInWithPassword = async (
  account: string,
  password: string
): Promise<PasswordSignInResult> => {
  const normalized = account.trim()
  const isEmail = normalized.includes('@')
  const data = isEmail
    ? await requestBetterAuth('/sign-in/email', {
        method: 'POST',
        body: { email: normalized, password },
      })
    : await requestBetterAuth('/sign-in/phone-number', {
        method: 'POST',
        body: { phoneNumber: normalized, password },
      })
  return normalizeSignInResult(data)
}

export const sendEmailOtp = async (email: string): Promise<void> => {
  await requestBetterAuth('/email-otp/send-verification-otp', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), type: 'sign-in' },
  })
}

export const sendPhoneOtp = async (phoneNumber: string): Promise<void> => {
  await requestBetterAuth('/phone-number/send-otp', {
    method: 'POST',
    body: { phoneNumber: phoneNumber.trim() },
  })
}

export const signInWithEmailOtp = async (
  email: string,
  code: string
): Promise<PasswordSignInResult> => {
  const normalized = email.trim().toLowerCase()
  const data = await requestBetterAuth('/sign-in/email-otp', {
    method: 'POST',
    body: {
      email: normalized,
      otp: code.trim(),
      name: normalized.split('@')[0] || '用户',
    },
  })
  return normalizeSignInResult(data)
}

export const signInWithPhoneOtp = async (
  phoneNumber: string,
  code: string
): Promise<PasswordSignInResult> => {
  const data = await requestBetterAuth('/phone-number/verify', {
    method: 'POST',
    body: { phoneNumber: phoneNumber.trim(), code: code.trim() },
  })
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
  await requestLocalAuth('/logout', { method: 'POST', body: {} })
}

export const updateProfile = async (input: UpdateProfileInput): Promise<AuthUser> => {
  const data = await requestLocalAuth('/profile', {
    method: 'PATCH',
    body: { name: input.name },
  })
  return normalizeUser(data)
}

export const bindEmail = async (email: string, code: string): Promise<AuthUser> => {
  const updated = await changeEmail(email, code)
  return updated
}

export const sendChangeEmailOtp = async (newEmail: string): Promise<void> => {
  await requestBetterAuth('/email-otp/request-email-change', {
    method: 'POST',
    body: { newEmail: newEmail.trim().toLowerCase() },
  })
}

export const changeEmail = async (newEmail: string, code: string): Promise<AuthUser> => {
  await requestBetterAuth('/email-otp/change-email', {
    method: 'POST',
    body: { newEmail: newEmail.trim().toLowerCase(), otp: code.trim() },
  })
  const user = await fetchCurrentUser()
  if (!user) {
    throw new Error('邮箱已更新，请刷新页面后重试。')
  }
  return user
}

export const bindPhone = async (phoneNumber: string, code: string): Promise<AuthUser> => {
  const data = await requestBetterAuth('/phone-number/verify', {
    method: 'POST',
    body: {
      phoneNumber: phoneNumber.trim(),
      code: code.trim(),
      updatePhoneNumber: true,
    },
  })
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return normalizeUser(record.user)
}

export const fetchAccessTokens = async (): Promise<AccessToken[]> => {
  const data = await requestLocalAuth('/tokens')
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const tokens = Array.isArray(record.tokens) ? record.tokens : []
  return tokens.map(normalizeAccessToken)
}

export const createAccessToken = async (name?: string): Promise<AccessToken> => {
  const body = name?.trim() ? { name: name.trim() } : {}
  const data = await requestLocalAuth('/tokens', {
    method: 'POST',
    body,
  })
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return normalizeAccessToken(record.token)
}

export const deleteAccessToken = async (tokenId: string): Promise<void> => {
  await requestLocalAuth(`/tokens/${encodeURIComponent(tokenId)}`, {
    method: 'DELETE',
  })
}

export const fetchSessionToken = async (): Promise<string | null> => {
  const response = await fetch('/api/v1/auth/session-token', {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  if (!response.ok) {
    return null
  }
  try {
    const data = (await response.json()) as { token?: unknown }
    return typeof data.token === 'string' && data.token ? data.token : null
  } catch {
    return null
  }
}

export interface AuthProviders {
  github: boolean
}

export const fetchAuthProviders = async (): Promise<AuthProviders> => {
  const data = await requestLocalAuth('/providers')
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return { github: record.github === true }
}

export const signInWithGithub = async (callbackURL: string): Promise<void> => {
  const data = await requestBetterAuth('/sign-in/social', {
    method: 'POST',
    body: {
      provider: 'github',
      callbackURL: new URL(callbackURL, window.location.origin).toString(),
    },
  })
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  if (typeof record.url === 'string' && record.url) {
    window.location.href = record.url
    return
  }
  throw new Error('无法获取 GitHub 登录地址，请检查服务端配置。')
}
