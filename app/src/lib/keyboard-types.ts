export const KEYBOARD_SWITCH_TYPES = ['linear', 'tactile', 'clicky'] as const

export type KeyboardSwitchType = (typeof KEYBOARD_SWITCH_TYPES)[number]

export const KEYBOARD_THEME_NAMES = ['purple', 'wensity', 'ocean', 'moss', 'graphite'] as const

export type KeyboardThemeName = (typeof KEYBOARD_THEME_NAMES)[number]

export type KeyboardThemeSelection = KeyboardThemeName | 'custom'

export const KEYBOARD_COLOR_KEYS = ['case', 'accent', 'modifier', 'keycap', 'led'] as const

export type KeyboardColorKey = (typeof KEYBOARD_COLOR_KEYS)[number]

export type KeyboardColors = Record<KeyboardColorKey, string>
