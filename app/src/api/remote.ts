import type { AuthSession, AuthUser } from '@/types'
import { translate } from '@/services/i18n'
import { ApiError } from './error'

const AUTH_STORAGE_KEY = 'dianwo.auth.v1'

export const DEFAULT_REMOTE_BASE_URL = (() => {
  const configured = import.meta.env.VITE_REMOTE_API_BASE_URL
  if (typeof configured === 'string' && configured.trim()) {
    return configured.trim().replace(/\/+$/, '')
  }
  return import.meta.env.DEV ? 'http://localhost:9898' : 'https://app.dianwo.cc'
})()

export const normalizeRemoteBaseUrl = (value: string): string => {
  const trimmed = value.trim().replace(/\/+$/, '')
  return trimmed || DEFAULT_REMOTE_BASE_URL
}

export const getRemoteBaseUrl = (): string => {
  return DEFAULT_REMOTE_BASE_URL
}

let sessionLoaded = false
let session: AuthSession | null = null
const listeners = new Set<() => void>()

const emitAuthChange = () => {
  listeners.forEach((listener) => listener())
}

const isAuthUser = (value: unknown): value is AuthUser => {
  if (!value || typeof value !== 'object') {
    return false
  }
  const user = value as Partial<AuthUser>
  return typeof user.id === 'string' && typeof user.name === 'string'
}

const loadAuthSession = (): AuthSession | null => {
  if (sessionLoaded) {
    return session
  }
  sessionLoaded = true
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) {
      session = null
      return session
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (typeof parsed.token !== 'string' || !parsed.token || !isAuthUser(parsed.user)) {
      session = null
      return session
    }
    session = {
      token: parsed.token,
      user: {
        id: parsed.user.id,
        name: parsed.user.name,
        phoneNumber: typeof parsed.user.phoneNumber === 'string' ? parsed.user.phoneNumber : null,
      },
    }
  } catch {
    session = null
  }
  return session
}

export const getAuthSession = (): AuthSession | null => {
  return loadAuthSession()
}

export const subscribeAuthSession = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const setAuthSession = (next: AuthSession): void => {
  session = next
  sessionLoaded = true
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage failures; the in-memory session still works for this run.
  }
  emitAuthChange()
}

export const clearAuthSession = (): void => {
  session = null
  sessionLoaded = true
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
  } catch {
    // Ignore storage failures.
  }
  emitAuthChange()
}

export const isRemoteMode = (): boolean => {
  return Boolean(getAuthSession()?.token)
}

type QueryValue = string | number | boolean | null | undefined

interface RemoteRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  query?: Record<string, QueryValue>
  body?: unknown
  auth?: boolean
  token?: string | null
}

const buildUrl = (path: string, query?: Record<string, QueryValue>): string => {
  const url = new URL(`${getRemoteBaseUrl()}/api/v1${path}`)
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') {
        return
      }
      url.searchParams.set(key, String(value))
    })
  }
  return url.toString()
}

const readErrorPayload = async (
  response: Response
): Promise<{ code?: string; message?: string }> => {
  const text = await response.text().catch(() => '')
  if (!text) {
    return {}
  }
  try {
    const data = JSON.parse(text) as { code?: unknown; message?: unknown; detail?: unknown }
    return {
      code: typeof data.code === 'string' ? data.code : undefined,
      message:
        typeof data.message === 'string'
          ? data.message
          : typeof data.detail === 'string'
            ? data.detail
            : undefined,
    }
  } catch {
    return { message: text.slice(0, 300) }
  }
}

export const remoteRequest = async <T>(
  path: string,
  options: RemoteRequestOptions = {}
): Promise<T> => {
  const currentToken = getAuthSession()?.token ?? null
  const token =
    options.token !== undefined ? options.token : options.auth === false ? null : currentToken
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  let body: string | undefined
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body,
    })
  } catch {
    throw new ApiError(translate('error.remoteNetwork'), 0, 'network_error')
  }

  if (!response.ok) {
    const payload = await readErrorPayload(response)
    if (
      response.status === 401 &&
      options.auth !== false &&
      options.token === undefined &&
      currentToken
    ) {
      clearAuthSession()
    }
    throw new ApiError(
      payload.message || translate('error.http', { status: response.status }),
      response.status,
      payload.code
    )
  }

  if (response.status === 204) {
    return undefined as T
  }
  const text = await response.text()
  if (!text) {
    return undefined as T
  }
  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiError(translate('error.remoteFormat'), response.status)
  }
}

const normalizeUser = (user: Partial<AuthUser>): AuthUser => {
  return {
    id: typeof user.id === 'string' ? user.id : '',
    name: typeof user.name === 'string' ? user.name : '',
    phoneNumber: typeof user.phoneNumber === 'string' ? user.phoneNumber : null,
  }
}

export const remoteAuth = {
  me: async (token?: string): Promise<AuthUser> => {
    const user = await remoteRequest<Partial<AuthUser>>('/auth/me', {
      token: token ?? undefined,
    })
    return normalizeUser(user)
  },
}
