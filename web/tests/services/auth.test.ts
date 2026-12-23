import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  bindPhone,
  changeEmail,
  createAccessToken,
  deleteAccessToken,
  fetchAccessTokens,
  fetchAuthProviders,
  fetchCurrentUser,
  fetchSessionToken,
  sendChangeEmailOtp,
  sendEmailOtp,
  sendPhoneOtp,
  signInWithEmailOtp,
  signInWithGithub,
  signInWithPassword,
  signInWithPhoneOtp,
  signOut,
  updateProfile,
} from '@/services/auth'

afterEach(() => {
  vi.unstubAllGlobals()
})

const jsonResponse = (body: unknown, status = 200) => {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('auth client service', () => {
  it('signs in with email or phone based on the account', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/sign-in/email')) {
        return jsonResponse({
          token: 'tok',
          user: { id: 'u1', name: 'Ada', email: 'ada@example.com' },
        })
      }
      return jsonResponse({
        token: 'tok',
        user: { id: 'u2', name: 'Bob', email: '13800138000@phone.local', phoneNumber: '13800138000' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(signInWithPassword('ada@example.com', 'secret')).resolves.toMatchObject({
      token: 'tok',
      user: { id: 'u1', email: 'ada@example.com' },
    })
    await expect(signInWithPassword('13800138000', 'secret')).resolves.toMatchObject({
      user: { id: 'u2', email: null, phoneNumber: '13800138000' },
    })
  })

  it('returns null for an unauthenticated current user', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: '未登录' }, 401))
    )
    await expect(fetchCurrentUser()).resolves.toBeNull()
  })

  it('throws the server message when a request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: '验证码发送失败' }, 400))
    )
    await expect(sendEmailOtp('ada@example.com')).rejects.toThrow('验证码发送失败')
  })

  it('posts logout to the local auth API', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    await signOut()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/logout',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('covers remaining auth client methods and error branches', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/providers')) {
        return jsonResponse({ github: true })
      }
      if (url.includes('/session-token')) {
        return jsonResponse({ token: 'sess' })
      }
      if (url.includes('/me')) {
        return jsonResponse({
          id: 'u1',
          name: 'Ada',
          email: 'ada@example.com',
          phoneNumber: null,
          avatar: null,
        })
      }
      if (url.includes('/tokens/')) {
        return jsonResponse({ ok: true })
      }
      if (url.endsWith('/tokens') || url.includes('/tokens?')) {
        return jsonResponse({
          tokens: [
            {
              id: 'tok-1',
              name: 'unit',
              token: 'dwa_1',
              createdAt: '2026-12-21T00:00:00.000Z',
              lastUsedAt: null,
            },
          ],
          token: {
            id: 'tok-2',
            name: 'Access Token',
            token: 'dwa_2',
            createdAt: '2026-12-21T00:00:00.000Z',
            lastUsedAt: null,
          },
        })
      }
      if (url.includes('/profile')) {
        return jsonResponse({
          id: 'u1',
          name: 'Ada',
          email: 'ada@example.com',
          phoneNumber: null,
          avatar: null,
        })
      }
      if (url.includes('/phone-number/verify')) {
        return jsonResponse({
          user: {
            id: 'u1',
            name: 'Ada',
            email: 'ada@example.com',
            phoneNumber: '13800138000',
            avatar: null,
          },
          token: 'tok',
        })
      }
      if (url.includes('/sign-in/social')) {
        return jsonResponse({ url: 'https://github.com/login' })
      }
      return jsonResponse({ ok: true, token: 'tok', user: { id: 'u1', name: 'Ada', email: 'ada@example.com' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('window', { location: { origin: 'http://localhost:9898', href: '' } })

    await expect(sendPhoneOtp('13800138000')).resolves.toBeUndefined()
    await expect(signInWithEmailOtp('ada@example.com', '123456')).resolves.toMatchObject({
      user: { id: 'u1' },
    })
    await expect(signInWithPhoneOtp('13800138000', '123456')).resolves.toMatchObject({
      user: { id: 'u1' },
    })
    await expect(fetchCurrentUser()).resolves.toMatchObject({ id: 'u1' })
    await expect(updateProfile({ name: 'Ada' })).resolves.toMatchObject({ name: 'Ada' })
    await expect(sendChangeEmailOtp('new@example.com')).resolves.toBeUndefined()
    await expect(changeEmail('new@example.com', '123456')).resolves.toMatchObject({ id: 'u1' })
    await expect(bindPhone('13800138000', '123456')).resolves.toMatchObject({
      phoneNumber: '13800138000',
    })
    await expect(fetchAccessTokens()).resolves.toHaveLength(1)
    await expect(createAccessToken()).resolves.toMatchObject({ id: 'tok-2' })
    await expect(createAccessToken('unit')).resolves.toMatchObject({ id: 'tok-2' })
    await expect(deleteAccessToken('tok-1')).resolves.toBeUndefined()
    await expect(fetchSessionToken()).resolves.toBe('sess')
    await expect(fetchAuthProviders()).resolves.toEqual({ github: true })
    await signInWithGithub('/')

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      })
    )
    await expect(sendPhoneOtp('13800138000')).rejects.toThrow('网络请求失败')

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 200 }))
    )
    await expect(fetchSessionToken()).resolves.toBeNull()

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: '失败' }, 500))
    )
    await expect(fetchCurrentUser()).rejects.toThrow('失败')
    await expect(fetchSessionToken()).resolves.toBeNull()
  })
})
