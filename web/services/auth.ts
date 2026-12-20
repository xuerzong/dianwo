import type {
  AccessTokenResponseData,
  AuthProvidersResponseData,
  AuthUserResponseData,
  PasswordSignInResponseData,
  UpdateProfileRequestData,
} from '@/lib/schemas'
import {
  AccessTokenListResponseData,
  AuthProvidersResponseData as AuthProvidersResponseDataSchema,
  AuthUserResponseData as AuthUserResponseDataSchema,
  ChangeEmailFormData,
  CreateAccessTokenFormData,
  CreateAccessTokenResponseData,
  Email,
  EmailOtpFormData,
  PasswordLoginFormData,
  PasswordSignInResponseData as PasswordSignInResponseDataSchema,
  PhoneNumber,
  PhoneOtpFormData,
  SessionTokenResponseData,
  UpdateProfileRequestData as UpdateProfileRequestDataSchema,
  parseSchema,
} from '@/lib/schemas'

export type AuthUser = AuthUserResponseData
export type PasswordSignInResult = PasswordSignInResponseData
export type AccessToken = AccessTokenResponseData
export type UpdateProfileInput = UpdateProfileRequestData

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
  return parseSchema(AuthUserResponseDataSchema, value)
}

const normalizeSignInResult = (data: unknown): PasswordSignInResult => {
  return parseSchema(PasswordSignInResponseDataSchema, data)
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
  const parsed = parseSchema(PasswordLoginFormData, { account, password })
  const isEmail = parsed.account.includes('@')
  const data = isEmail
    ? await requestBetterAuth('/sign-in/email', {
        method: 'POST',
        body: { email: parsed.account, password: parsed.password },
      })
    : await requestBetterAuth('/sign-in/phone-number', {
        method: 'POST',
        body: { phoneNumber: parsed.account, password: parsed.password },
      })
  return normalizeSignInResult(data)
}

export const sendEmailOtp = async (email: string): Promise<void> => {
  const parsed = parseSchema(Email, email)
  await requestBetterAuth('/email-otp/send-verification-otp', {
    method: 'POST',
    body: { email: parsed, type: 'sign-in' },
  })
}

export const sendPhoneOtp = async (phoneNumber: string): Promise<void> => {
  const parsed = parseSchema(PhoneNumber, phoneNumber)
  await requestBetterAuth('/phone-number/send-otp', {
    method: 'POST',
    body: { phoneNumber: parsed },
  })
}

export const signInWithEmailOtp = async (
  email: string,
  code: string
): Promise<PasswordSignInResult> => {
  const parsed = parseSchema(EmailOtpFormData, { email, code })
  const data = await requestBetterAuth('/sign-in/email-otp', {
    method: 'POST',
    body: {
      email: parsed.email,
      otp: parsed.code,
      name: parsed.email.split('@')[0] || '用户',
    },
  })
  return normalizeSignInResult(data)
}

export const signInWithPhoneOtp = async (
  phoneNumber: string,
  code: string
): Promise<PasswordSignInResult> => {
  const parsed = parseSchema(PhoneOtpFormData, { phoneNumber, code })
  const data = await requestBetterAuth('/phone-number/verify', {
    method: 'POST',
    body: { phoneNumber: parsed.phoneNumber, code: parsed.code },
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
  const parsed = parseSchema(UpdateProfileRequestDataSchema, input)
  const data = await requestLocalAuth('/profile', {
    method: 'PATCH',
    body: { name: parsed.name },
  })
  return normalizeUser(data)
}

export const bindEmail = async (email: string, code: string): Promise<AuthUser> => {
  const updated = await changeEmail(email, code)
  return updated
}

export const sendChangeEmailOtp = async (newEmail: string): Promise<void> => {
  const parsed = parseSchema(Email, newEmail)
  await requestBetterAuth('/email-otp/request-email-change', {
    method: 'POST',
    body: { newEmail: parsed },
  })
}

export const changeEmail = async (newEmail: string, code: string): Promise<AuthUser> => {
  const parsed = parseSchema(ChangeEmailFormData, { email: newEmail, code })
  await requestBetterAuth('/email-otp/change-email', {
    method: 'POST',
    body: { newEmail: parsed.email, otp: parsed.code },
  })
  const user = await fetchCurrentUser()
  if (!user) {
    throw new Error('邮箱已更新，请刷新页面后重试。')
  }
  return user
}

export const bindPhone = async (phoneNumber: string, code: string): Promise<AuthUser> => {
  const parsed = parseSchema(PhoneOtpFormData, { phoneNumber, code })
  const data = await requestBetterAuth('/phone-number/verify', {
    method: 'POST',
    body: {
      phoneNumber: parsed.phoneNumber,
      code: parsed.code,
      updatePhoneNumber: true,
    },
  })
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  return normalizeUser(record.user)
}

export const fetchAccessTokens = async (): Promise<AccessToken[]> => {
  const data = await requestLocalAuth('/tokens')
  return parseSchema(AccessTokenListResponseData, data).tokens
}

export const createAccessToken = async (name?: string): Promise<AccessToken> => {
  const parsed = parseSchema(CreateAccessTokenFormData, { name })
  const body = parsed.name ? { name: parsed.name } : {}
  const data = await requestLocalAuth('/tokens', {
    method: 'POST',
    body,
  })
  return parseSchema(CreateAccessTokenResponseData, data).token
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
    const data = parseSchema(SessionTokenResponseData, await response.json())
    return data.token ? data.token : null
  } catch {
    return null
  }
}

export type AuthProviders = AuthProvidersResponseData

export const fetchAuthProviders = async (): Promise<AuthProviders> => {
  const data = parseSchema(AuthProvidersResponseDataSchema, await requestLocalAuth('/providers'))
  return { github: data.github === true }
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
