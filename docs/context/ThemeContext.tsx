'use client'

import type React from 'react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  isThemeMode,
  readThemeCookie,
  resolveTheme,
  writeThemeCookie,
  type ThemeMode,
} from '@/lib/theme'

interface ThemeContextValue {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
}

const THEME_SYNC_INTERVAL_MS = 1000

const ThemeContext = createContext<ThemeContextValue | null>(null)

const readLocalTheme = (): ThemeMode | null => {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemeMode(stored) ? stored : null
  } catch {
    return null
  }
}

const writeLocalTheme = (theme: ThemeMode): void => {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Ignore storage access errors and apply the theme for this session only.
  }
}

const readStoredTheme = (): ThemeMode => {
  const cookieTheme = readThemeCookie()
  if (cookieTheme) {
    writeLocalTheme(cookieTheme)
    return cookieTheme
  }
  const localTheme = readLocalTheme()
  if (localTheme) {
    writeThemeCookie(localTheme)
    return localTheme
  }
  return DEFAULT_THEME
}

export const ThemeProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(DEFAULT_THEME)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    setThemeState(readStoredTheme())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) {
      return
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = () => {
      const resolved = resolveTheme(theme, media.matches)
      const root = document.documentElement
      root.classList.toggle('dark', resolved === 'dark')
      root.dataset.theme = theme
      root.style.colorScheme = resolved
    }

    applyTheme()
    if (theme !== 'system') {
      return
    }
    media.addEventListener('change', applyTheme)
    return () => {
      media.removeEventListener('change', applyTheme)
    }
  }, [hydrated, theme])

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) {
        return
      }
      setThemeState(isThemeMode(event.newValue) ? event.newValue : DEFAULT_THEME)
    }
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  useEffect(() => {
    const syncFromCookie = () => {
      const cookieTheme = readThemeCookie()
      if (!cookieTheme) {
        return
      }
      if (readLocalTheme() !== cookieTheme) {
        writeLocalTheme(cookieTheme)
      }
      setThemeState((current) => {
        return current === cookieTheme ? current : cookieTheme
      })
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromCookie()
      }
    }
    window.addEventListener('focus', syncFromCookie)
    document.addEventListener('visibilitychange', handleVisibility)
    const timer = window.setInterval(syncFromCookie, THEME_SYNC_INTERVAL_MS)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', syncFromCookie)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next)
    writeThemeCookie(next)
    writeLocalTheme(next)
  }, [])

  const value = useMemo<ThemeContextValue>(() => {
    return { theme, setTheme }
  }, [setTheme, theme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = (): ThemeContextValue => {
  const value = useContext(ThemeContext)
  if (!value) {
    throw new Error('useTheme must be used inside <ThemeProvider>')
  }
  return value
}
