export type ThemeMode = 'light' | 'dark' | 'system'

export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'dianwo.web.theme'

export const DEFAULT_THEME: ThemeMode = 'system'

export const isThemeMode = (value: unknown): value is ThemeMode => {
  return value === 'light' || value === 'dark' || value === 'system'
}

export const resolveTheme = (mode: ThemeMode, prefersDark: boolean): ResolvedTheme => {
  return mode === 'dark' || (mode === 'system' && prefersDark) ? 'dark' : 'light'
}

export const themeInitScript = `(() => {
  try {
    const key = ${JSON.stringify(THEME_STORAGE_KEY)}
    const stored = window.localStorage.getItem(key)
    const theme = stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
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
