import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { isIosDevice, isMobile, isTauri } from '@/utils'

export const SETTINGS_WINDOW_LABEL = 'settings'

export const isSettingsWindow = (): boolean => {
  if (!isTauri() || isMobile()) {
    return false
  }
  try {
    return getCurrentWindow().label === SETTINGS_WINDOW_LABEL
  } catch {
    return false
  }
}

type WindowColor = [number, number, number, number]

const WINDOW_BACKGROUNDS: Record<'light' | 'dark', WindowColor> = {
  light: [250, 250, 250, 255],
  dark: [0, 0, 0, 255],
}

const resolveThemeBackground = (): [number, number, number, number] | null => {
  const probe = document.createElement('div')
  probe.style.display = 'none'
  probe.style.backgroundColor = 'var(--background-color)'
  document.body.appendChild(probe)
  const color = window.getComputedStyle(probe).backgroundColor
  probe.remove()
  const match = color.match(/rgba?\(([^)]+)\)/)
  if (!match) {
    return null
  }
  const parts = match[1].split(/[\s,]+/).map((value) => {
    return Number.parseFloat(value)
  })
  if (parts.length < 3 || parts.slice(0, 3).some((value) => Number.isNaN(value))) {
    return null
  }
  const alpha = parts.length > 3 && !Number.isNaN(parts[3]) ? Math.round(parts[3] * 255) : 255
  return [Math.round(parts[0]), Math.round(parts[1]), Math.round(parts[2]), alpha]
}

export const applyDesktopWindowTheme = async (dark: boolean): Promise<void> => {
  if (!isTauri()) {
    return
  }
  if (isIosDevice()) {
    try {
      await invoke('set_native_app_theme', {
        dark,
        background: resolveThemeBackground(),
      })
    } catch {
      // Ignore unsupported native appearance APIs.
    }
    return
  }
  if (isMobile()) {
    return
  }

  const theme = dark ? 'dark' : 'light'
  const window = getCurrentWindow()

  try {
    await window.setTheme(theme)
    await window.setBackgroundColor(WINDOW_BACKGROUNDS[theme])
  } catch {
    // Ignore unsupported window appearance APIs.
  }
}
