export type ThemeMode = 'light' | 'dark' | 'system'

export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'dianwo.web.theme'

export const THEME_COOKIE_NAME = 'dianwo_theme'

export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export const DEFAULT_THEME: ThemeMode = 'system'

export const isThemeMode = (value: unknown): value is ThemeMode => {
  return value === 'light' || value === 'dark' || value === 'system'
}

export const resolveTheme = (mode: ThemeMode, prefersDark: boolean): ResolvedTheme => {
  return mode === 'dark' || (mode === 'system' && prefersDark) ? 'dark' : 'light'
}

export const resolveThemeCookieDomain = (hostname: string): string | undefined => {
  const normalized = hostname.trim().toLowerCase()
  if (!normalized || normalized === 'localhost' || normalized.endsWith('.localhost')) {
    return undefined
  }
  if (normalized.includes(':') || /^\d{1,3}(\.\d{1,3}){3}$/.test(normalized)) {
    return undefined
  }
  const parts = normalized.split('.').filter(Boolean)
  if (parts.length < 2) {
    return undefined
  }
  return `.${parts.slice(-2).join('.')}`
}

export const readThemeCookie = (): ThemeMode | null => {
  if (typeof document === 'undefined') {
    return null
  }
  const prefix = `${THEME_COOKIE_NAME}=`
  const entry = document.cookie.split('; ').find((item) => item.startsWith(prefix))
  if (!entry) {
    return null
  }
  let decoded = ''
  try {
    decoded = decodeURIComponent(entry.slice(prefix.length))
  } catch {
    return null
  }
  return isThemeMode(decoded) ? decoded : null
}

export const writeThemeCookie = (theme: ThemeMode): void => {
  if (typeof document === 'undefined') {
    return
  }
  const domain = resolveThemeCookieDomain(window.location.hostname)
  const parts = [
    `${THEME_COOKIE_NAME}=${encodeURIComponent(theme)}`,
    'Path=/',
    `Max-Age=${THEME_COOKIE_MAX_AGE}`,
    'SameSite=Lax',
  ]
  if (domain) {
    parts.push(`Domain=${domain}`)
  }
  if (window.location.protocol === 'https:') {
    parts.push('Secure')
  }
  document.cookie = parts.join('; ')
}

export const themeInitScript = `(() => {
  try {
    const key = ${JSON.stringify(THEME_STORAGE_KEY)}
    const cookieName = ${JSON.stringify(THEME_COOKIE_NAME)}
    const isValid = (value) => value === 'light' || value === 'dark' || value === 'system'
    let cookieTheme = null
    const prefix = cookieName + '='
    const cookieEntry = document.cookie.split('; ').find((item) => item.startsWith(prefix))
    if (cookieEntry) {
      try {
        const decoded = decodeURIComponent(cookieEntry.slice(prefix.length))
        if (isValid(decoded)) {
          cookieTheme = decoded
        }
      } catch {}
    }
    const stored = window.localStorage.getItem(key)
    const theme = cookieTheme || (isValid(stored) ? stored : 'system')
    if (cookieTheme && stored !== cookieTheme) {
      try {
        window.localStorage.setItem(key, cookieTheme)
      } catch {}
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const dark = theme === 'dark' || (theme === 'system' && media.matches)
    const root = document.documentElement
    root.classList.toggle('dark', dark)
    root.dataset.theme = theme
    root.style.colorScheme = dark ? 'dark' : 'light'
  } catch {
    // Ignore storage access errors and keep the default light theme.
  }
})()`
