import type React from 'react'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getCurrent, onOpenUrl } from '@tauri-apps/plugin-deep-link'
import { openUrl } from '@tauri-apps/plugin-opener'
import { toast } from 'sonner'
import { switchStorageAccount } from '@/api/client'
import {
  clearAuthSession,
  getAuthSession,
  getRemoteRequestBaseUrl,
  remoteAuth,
  setAuthSession,
  subscribeAuthSession,
} from '@/api/remote'
import { translate } from '@/services/i18n'
import type { AuthSession, AuthUser } from '@/types'
import { useEmbed } from '@/context/EmbedContext'
import { isTauri } from '@/utils'

interface AuthContextValue {
  session: AuthSession | null
  user: AuthUser | null
  isAuthenticated: boolean
  startLogin: () => Promise<void>
  loginWithToken: (token: string) => Promise<AuthUser>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const resetRoute = (embedded: boolean) => {
  if (embedded) {
    return
  }
  if (window.location.hash !== '#/') {
    window.location.hash = '#/'
  }
}

const parseDeepLinkToken = (rawUrl: string): string | null => {
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== 'dianwo:') {
      return null
    }
    const host = url.hostname || url.pathname.replace(/^\/+/, '').split('/')[0]
    if (host !== 'auth' && host !== 'login') {
      return null
    }
    const queryToken = url.searchParams.get('token')
    if (queryToken && queryToken.trim()) {
      return queryToken.trim()
    }
    const segments = url.pathname
      .split('/')
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment).trim())
      .filter(Boolean)
    if (segments.length === 0) {
      return null
    }
    if (segments[0] === host) {
      return segments[1] ?? null
    }
    return segments[0]
  } catch {
    return null
  }
}

const getLoginUrl = (): string => {
  const baseUrl = getRemoteRequestBaseUrl().replace(/\/+$/, '')
  return `${baseUrl}/login?desktop=1`
}

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { embedded } = useEmbed()
  const queryClient = useQueryClient()
  const [session, setSession] = useState<AuthSession | null>(() => getAuthSession())
  const processedTokensRef = useRef(new Set<string>())
  const lastStorageAccountRef = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    return subscribeAuthSession(() => {
      setSession(getAuthSession())
    })
  }, [])

  const meQuery = useQuery({
    queryKey: ['auth', 'me', session?.token ?? null],
    queryFn: () => remoteAuth.me(),
    enabled: Boolean(session?.token),
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

  useEffect(() => {
    if (!meQuery.data || !session?.token) {
      return
    }
    const current = getAuthSession()
    if (!current || current.token !== session.token) {
      return
    }
    const nextUser = meQuery.data
    const sameUser =
      current.user.id === nextUser.id &&
      current.user.name === nextUser.name &&
      current.user.phoneNumber === nextUser.phoneNumber &&
      current.user.email === nextUser.email &&
      current.user.avatar === nextUser.avatar
    if (!sameUser) {
      setAuthSession({ token: current.token, user: nextUser })
    }
  }, [meQuery.data, session?.token])

  const startLogin = useCallback(async () => {
    const loginUrl = getLoginUrl()
    if (isTauri()) {
      try {
        await invoke('open_login_window', { url: loginUrl })
        return
      } catch {
        try {
          await openUrl(loginUrl)
          return
        } catch {
          // Fall back to opening a browser window from the webview.
        }
      }
    }
    window.open(loginUrl, '_blank', 'noopener,noreferrer')
  }, [])

  const loginWithToken = useCallback(
    async (token: string): Promise<AuthUser> => {
      const user = await queryClient.fetchQuery({
        queryKey: ['auth', 'deep-link', token],
        queryFn: () => remoteAuth.me(token),
        staleTime: 0,
      })
      await switchStorageAccount(user.id)
      lastStorageAccountRef.current = user.id
      resetRoute(embedded)
      queryClient.clear()
      setAuthSession({ token, user })
      return user
    },
    [embedded, queryClient]
  )

  useEffect(() => {
    if (!isTauri()) {
      return
    }
    let disposed = false
    let unlistenDeepLink: (() => void) | undefined
    let unlistenAuthCallback: (() => void) | undefined

    const handleUrls = (urls: string[] | null | undefined) => {
      if (!urls || disposed) {
        return
      }
      urls.forEach((rawUrl) => {
        const token = parseDeepLinkToken(rawUrl)
        if (!token || processedTokensRef.current.has(token)) {
          return
        }
        processedTokensRef.current.add(token)
        loginWithToken(token)
          .then(() => {
            toast.success(translate('account.loginSuccess'))
          })
          .catch((error) => {
            processedTokensRef.current.delete(token)
            const message =
              error instanceof Error ? error.message : translate('common.unknown')
            toast.error(translate('account.loginFailed', { message }))
          })
      })
    }

    const setup = async () => {
      try {
        const dispose = await listen<string>('auth://callback', (event) => {
          handleUrls([event.payload])
        })
        if (disposed) {
          dispose()
        } else {
          unlistenAuthCallback = dispose
        }
      } catch {
        // Window-based login callbacks are unavailable in non-desktop runtimes.
      }

      try {
        const dispose = await onOpenUrl((urls) => {
          handleUrls(urls)
        })
        if (disposed) {
          dispose()
          return
        }
        unlistenDeepLink = dispose
        const current = await getCurrent()
        handleUrls(current)
      } catch {
        // The deep-link plugin is unavailable in non-desktop runtimes.
      }
    }

    setup()

    return () => {
      disposed = true
      unlistenDeepLink?.()
      unlistenAuthCallback?.()
    }
  }, [loginWithToken])

  const logout = useCallback(async () => {
    processedTokensRef.current.clear()
    await switchStorageAccount(null)
    lastStorageAccountRef.current = null
    resetRoute(embedded)
    queryClient.clear()
    clearAuthSession()
  }, [embedded, queryClient])

  useEffect(() => {
    const accountId = session?.user.id ?? null
    if (lastStorageAccountRef.current === accountId) {
      return
    }
    lastStorageAccountRef.current = accountId
    switchStorageAccount(accountId).catch((error) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(translate('account.storageSwitchFailed', { message }))
    })
  }, [session?.user.id])

  const value = useMemo<AuthContextValue>(() => {
    return {
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.token),
      startLogin,
      loginWithToken,
      logout,
    }
  }, [loginWithToken, logout, session, startLogin])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = (): AuthContextValue => {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return value
}
