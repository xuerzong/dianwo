import type { ComponentType, SVGProps } from 'react'
import { getCdnUrl } from '@/lib/cdn'
import type {
  KeyboardColors,
  KeyboardSwitchType,
  KeyboardThemeName,
  KeyboardThemeSelection,
} from '@/lib/keyboard-types'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronUp,
  Command,
  CornerDownLeft,
  Delete,
  Globe,
  Option,
} from 'lucide-react'

export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>

export type { KeyboardColors, KeyboardThemeName, KeyboardThemeSelection }

export type SwitchType = KeyboardSwitchType

export interface KeyVariant {
  bg: string
  text: string
}

export interface KeyboardTheme {
  label: string
  case: {
    top: string
    bottom: string
    frontTop: string
    frontBottom: string
    chamfer: string
    plate: string
    shadowRgb: string
    led: string
  }
  variants: {
    accent: KeyVariant
    dark: KeyVariant
    light: KeyVariant
  }
}

export type KeyLegend =
  | { kind: 'char'; main: string; shift?: string }
  | { kind: 'mod'; text?: string; icon?: IconComponent }
  | { kind: 'corner'; text: string; icon: IconComponent; side: 'left' | 'right' }
  | { kind: 'blank' }

export interface KeySpec {
  code: string
  label: string
  legend: KeyLegend
  width: number
  homing?: boolean
}

export type KeyRowItem = KeySpec | { gap: number } | { knob: number }

export const KEY_UNIT = 56
export const KEY_HEIGHT = 56
export const KEY_GAP = 1.6
export const KEY_RADIUS = 6
export const KEY_FACE = { side: 6.2, top: 3.4, bottom: 10.2, radius: 8 }
export const KEY_PRESS_SCALE = 0.965

export const CASE = { well: 4, frame: 15, radius: 15, lip: 5 }
export const LAYOUT_WIDTH = 896
export const TOP_ROW_GAP = 0
export const LAYOUT_HEIGHT = KEY_HEIGHT * 6 + TOP_ROW_GAP
export const INNER_WIDTH = LAYOUT_WIDTH + CASE.well * 2
export const INNER_HEIGHT = LAYOUT_HEIGHT + CASE.well * 2
export const CASE_WIDTH = INNER_WIDTH + CASE.frame * 2
export const CASE_TOP_HEIGHT = INNER_HEIGHT + CASE.frame * 2
export const CASE_HEIGHT = CASE_TOP_HEIGHT + CASE.lip
export const VIEWBOX_PADDING = { x: 18, top: 34, bottom: 34 }

export const WENSITY_SOUND_URL = getCdnUrl('/audios/switches.flac')

export const THEMES: Record<KeyboardThemeName, KeyboardTheme> = {
  purple: {
    label: 'Purple',
    case: {
      top: '#F6F6F8',
      bottom: '#E4E4EA',
      frontTop: '#D6D6DE',
      frontBottom: '#B9B9C4',
      chamfer: 'rgba(255,255,255,0.95)',
      plate: '#DCDDE4',
      shadowRgb: '30, 22, 64',
      led: '#8B5CF6',
    },
    variants: {
      accent: { bg: '#6A3AE2', text: 'rgba(255,255,255,0.94)' },
      dark: { bg: '#6A3AE2', text: 'rgba(255,255,255,0.94)' },
      light: { bg: '#F4F3F8', text: 'rgba(28,28,38,0.82)' },
    },
  },
  wensity: {
    label: 'Wensity Red',
    case: {
      top: '#F6F6F8',
      bottom: '#E4E4EA',
      frontTop: '#D6D6DE',
      frontBottom: '#B9B9C4',
      chamfer: 'rgba(255,255,255,0.95)',
      plate: '#DCDDE4',
      shadowRgb: '64, 14, 14',
      led: '#FF453A',
    },
    variants: {
      accent: { bg: '#CD1C18', text: 'rgba(255,255,255,0.94)' },
      dark: { bg: '#CD1C18', text: 'rgba(255,255,255,0.94)' },
      light: { bg: '#F4F3F8', text: 'rgba(28,28,38,0.82)' },
    },
  },
  ocean: {
    label: 'Ocean',
    case: {
      top: '#F6F6F8',
      bottom: '#E4E4EA',
      frontTop: '#D6D6DE',
      frontBottom: '#B9B9C4',
      chamfer: 'rgba(255,255,255,0.95)',
      plate: '#DCDDE4',
      shadowRgb: '14, 24, 66',
      led: '#3B82F6',
    },
    variants: {
      accent: { bg: '#1D4ED8', text: 'rgba(255,255,255,0.94)' },
      dark: { bg: '#1D4ED8', text: 'rgba(255,255,255,0.94)' },
      light: { bg: '#F4F3F8', text: 'rgba(28,28,38,0.82)' },
    },
  },
  moss: {
    label: 'Moss',
    case: {
      top: '#F6F6F8',
      bottom: '#E4E4EA',
      frontTop: '#D6D6DE',
      frontBottom: '#B9B9C4',
      chamfer: 'rgba(255,255,255,0.95)',
      plate: '#DCDDE4',
      shadowRgb: '14, 44, 30',
      led: '#22C55E',
    },
    variants: {
      accent: { bg: '#197045', text: 'rgba(255,255,255,0.94)' },
      dark: { bg: '#197045', text: 'rgba(255,255,255,0.94)' },
      light: { bg: '#F4F3F8', text: 'rgba(28,28,38,0.82)' },
    },
  },
  graphite: {
    label: 'Graphite',
    case: {
      top: '#3A3A42',
      bottom: '#2C2C33',
      frontTop: '#24242A',
      frontBottom: '#141418',
      chamfer: 'rgba(255,255,255,0.22)',
      plate: '#0E0E11',
      shadowRgb: '0, 0, 0',
      led: '#FF6A3D',
    },
    variants: {
      accent: { bg: '#B83D18', text: 'rgba(255,255,255,0.95)' },
      dark: { bg: '#2E2E36', text: 'rgba(255,255,255,0.74)' },
      light: { bg: '#4A4A55', text: 'rgba(255,255,255,0.92)' },
    },
  },
}

const themeToColors = (theme: KeyboardTheme): KeyboardColors => ({
  case: theme.case.top,
  accent: theme.variants.accent.bg,
  modifier: theme.variants.dark.bg,
  keycap: theme.variants.light.bg,
  led: theme.case.led,
})

export const PRESET_KEYBOARD_COLORS: Record<KeyboardThemeName, KeyboardColors> = {
  purple: themeToColors(THEMES.purple),
  wensity: themeToColors(THEMES.wensity),
  ocean: themeToColors(THEMES.ocean),
  moss: themeToColors(THEMES.moss),
  graphite: themeToColors(THEMES.graphite),
}

export const DEFAULT_KEYBOARD_COLORS: KeyboardColors = PRESET_KEYBOARD_COLORS.ocean

export const MODIFIER_CODES = new Set([
  'Backspace',
  'PageUp',
  'Tab',
  'PageDown',
  'CapsLock',
  'Enter',
  'Home',
  'ShiftLeft',
  'ShiftRight',
  'End',
  'Fn',
  'ControlLeft',
  'AltLeft',
  'MetaLeft',
  'MetaRight',
  'AltRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
])

export const SHIFT_CODES = new Set([
  'AltLeft',
  'AltRight',
  'ControlLeft',
  'ControlRight',
  'MetaLeft',
  'MetaRight',
  'ShiftLeft',
  'ShiftRight',
])

export const getKeyVariantName = (code: string): keyof KeyboardTheme['variants'] => {
  if (code === 'Escape') {
    return 'accent'
  }
  if (MODIFIER_CODES.has(code)) {
    return 'dark'
  }
  return 'light'
}

const charKey = (code: string, main: string, shift?: string, label?: string): KeySpec => ({
  code,
  label: label ?? main,
  legend: { kind: 'char', main, shift },
  width: 1,
})

const modKey = (
  code: string,
  width: number,
  label: string,
  legend: Omit<Extract<KeyLegend, { kind: 'mod' }>, 'kind'>
): KeySpec => ({
  code,
  label,
  legend: { kind: 'mod', ...legend },
  width,
})

const cornerKey = (
  code: string,
  width: number,
  label: string,
  text: string,
  icon: IconComponent,
  side: 'left' | 'right'
): KeySpec => ({
  code,
  label,
  legend: { kind: 'corner', text, icon, side },
  width,
})

export const KEY_ROWS: KeyRowItem[][] = [
  [modKey('Escape', 0.95, 'Escape', { text: 'esc' }), { gap: 14.1 }, { knob: 0.95 }],
  [
    charKey('Backquote', '`', '~', 'Backtick'),
    charKey('Digit1', '1', '!'),
    charKey('Digit2', '2', '@'),
    charKey('Digit3', '3', '#'),
    charKey('Digit4', '4', '$'),
    charKey('Digit5', '5', '%'),
    charKey('Digit6', '6', '^'),
    charKey('Digit7', '7', '&'),
    charKey('Digit8', '8', '*'),
    charKey('Digit9', '9', '('),
    charKey('Digit0', '0', ')'),
    charKey('Minus', '-', '_', 'Minus'),
    charKey('Equal', '=', '+', 'Equals'),
    modKey('Backspace', 2, 'Backspace', { icon: Delete, text: 'backspace' }),
    modKey('PageUp', 1, 'Page up', { text: 'pgup' }),
  ],
  [
    modKey('Tab', 1.5, 'Tab', { text: 'tab' }),
    charKey('KeyQ', 'Q'),
    charKey('KeyW', 'W'),
    charKey('KeyE', 'E'),
    charKey('KeyR', 'R'),
    charKey('KeyT', 'T'),
    charKey('KeyY', 'Y'),
    charKey('KeyU', 'U'),
    charKey('KeyI', 'I'),
    charKey('KeyO', 'O'),
    charKey('KeyP', 'P'),
    charKey('BracketLeft', '[', '{', 'Left bracket'),
    charKey('BracketRight', ']', '}', 'Right bracket'),
    { ...charKey('Backslash', '\\', '|', 'Backslash'), width: 1.5 },
    modKey('PageDown', 1, 'Page down', { text: 'pgdn' }),
  ],
  [
    modKey('CapsLock', 1.75, 'Caps lock', { text: 'caps lock' }),
    charKey('KeyA', 'A'),
    charKey('KeyS', 'S'),
    charKey('KeyD', 'D'),
    { ...charKey('KeyF', 'F'), homing: true },
    charKey('KeyG', 'G'),
    charKey('KeyH', 'H'),
    { ...charKey('KeyJ', 'J'), homing: true },
    charKey('KeyK', 'K'),
    charKey('KeyL', 'L'),
    charKey('Semicolon', ';', ':', 'Semicolon'),
    charKey('Quote', "'", '"', 'Quote'),
    modKey('Enter', 2.25, 'Return', { icon: CornerDownLeft, text: 'return' }),
    modKey('Home', 1, 'Home', { text: 'home' }),
  ],
  [
    modKey('ShiftLeft', 2.25, 'Left shift', { text: 'shift' }),
    charKey('KeyZ', 'Z'),
    charKey('KeyX', 'X'),
    charKey('KeyC', 'C'),
    charKey('KeyV', 'V'),
    charKey('KeyB', 'B'),
    charKey('KeyN', 'N'),
    charKey('KeyM', 'M'),
    charKey('Comma', ',', '<', 'Comma'),
    charKey('Period', '.', '>', 'Period'),
    charKey('Slash', '/', '?', 'Slash'),
    modKey('ShiftRight', 1.75, 'Right shift', { text: 'shift' }),
    modKey('ArrowUp', 1, 'Arrow up', { icon: ArrowUp }),
    modKey('End', 1, 'End', { text: 'end' }),
  ],
  [
    cornerKey('Fn', 1, 'Function', 'fn', Globe, 'left'),
    cornerKey('ControlLeft', 1, 'Control', 'control', ChevronUp, 'left'),
    cornerKey('AltLeft', 1, 'Left option', 'option', Option, 'left'),
    cornerKey('MetaLeft', 1.25, 'Left command', 'command', Command, 'left'),
    {
      code: 'Space',
      label: 'Space',
      legend: { kind: 'blank' },
      width: 6.25,
    },
    cornerKey('MetaRight', 1.25, 'Right command', 'command', Command, 'right'),
    cornerKey('AltRight', 1, 'Right option', 'option', Option, 'right'),
    { gap: 0.25 },
    modKey('ArrowLeft', 1, 'Arrow left', { icon: ArrowLeft }),
    modKey('ArrowDown', 1, 'Arrow down', { icon: ArrowDown }),
    modKey('ArrowRight', 1, 'Arrow right', { icon: ArrowRight }),
  ],
]

export interface PlacedKey {
  spec: KeySpec
  row: number
  x: number
  y: number
  w: number
}

export interface KeyGeometry {
  ox: number
  oy: number
  ow: number
  oh: number
  fx: number
  fy: number
  fw: number
  fh: number
}

export const KNOB_RECT = { x: 0, y: 0, w: 0 }

const placedKeys: PlacedKey[] = []

for (const [rowIndex, row] of KEY_ROWS.entries()) {
  let x = CASE.frame + CASE.well
  const y = CASE.frame + CASE.well + rowIndex * KEY_HEIGHT + (rowIndex > 0 ? TOP_ROW_GAP : 0)

  for (const item of row) {
    if ('gap' in item) {
      x += item.gap * KEY_UNIT
      continue
    }

    if ('knob' in item) {
      KNOB_RECT.x = x
      KNOB_RECT.y = y
      KNOB_RECT.w = item.knob * KEY_UNIT
      x += item.knob * KEY_UNIT
      continue
    }

    placedKeys.push({
      spec: item,
      row: rowIndex,
      x,
      y,
      w: item.width * KEY_UNIT,
    })
    x += item.width * KEY_UNIT
  }
}

export const PLACED_KEYS = placedKeys

export const getKeyGeometry = (placed: PlacedKey): KeyGeometry => {
  const ox = placed.x + KEY_GAP
  const oy = placed.y + KEY_GAP
  const ow = placed.w - KEY_GAP * 2
  const oh = KEY_HEIGHT - KEY_GAP * 2

  return {
    ox,
    oy,
    ow,
    oh,
    fx: ox + KEY_FACE.side,
    fy: oy + KEY_FACE.top,
    fw: ow - KEY_FACE.side * 2,
    fh: oh - KEY_FACE.top - KEY_FACE.bottom,
  }
}

export const KEY_META: Record<string, { x: number; size: 'unit' | 'wide' | 'space' }> = {}

for (const placed of PLACED_KEYS) {
  KEY_META[placed.spec.code] = {
    x: (placed.x + placed.w / 2 - CASE.frame - CASE.well) / LAYOUT_WIDTH,
    size: placed.spec.code === 'Space' ? 'space' : placed.spec.width >= 2 ? 'wide' : 'unit',
  }
}

KEY_META.ControlRight = { x: 0.8, size: 'unit' }

export const CONTROL_X = (KNOB_RECT.x + KNOB_RECT.w / 2 - CASE.frame - CASE.well) / LAYOUT_WIDTH

export const CAPS_LOCK_STATE = '@caps'
export const ACTIVITY_STATE = '@activity'

export const VOLUME_STEPS = 20
export const KNOB_DEGREES = 270

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))

export const hexToRgb = (hex: string): [number, number, number] => {
  const value = hex.replace('#', '')
  const normalized = value.length === 3 ? [...value].map((char) => char + char).join('') : value

  return [0, 2, 4].map((index) => Number.parseInt(normalized.slice(index, index + 2), 16)) as [
    number,
    number,
    number,
  ]
}

export const shade = (hex: string, amount: number) => {
  const target = amount >= 0 ? 255 : 0
  const ratio = Math.abs(amount)
  const [red, green, blue] = hexToRgb(hex).map((channel) =>
    Math.round(channel + (target - channel) * ratio)
  )

  return `rgb(${red}, ${green}, ${blue})`
}

export const luminance = (hex: string) => {
  const [red, green, blue] = hexToRgb(hex)
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255
}

const toHexChannel = (value: number) => Math.round(value).toString(16).padStart(2, '0')

export const shadeHex = (hex: string, amount: number) => {
  const target = amount >= 0 ? 255 : 0
  const ratio = Math.abs(amount)
  const channels = hexToRgb(hex).map((channel) => channel + (target - channel) * ratio)

  return `#${channels.map(toHexChannel).join('')}`
}

export const contrastText = (hex: string) =>
  luminance(hex) > 0.55 ? 'rgba(28,28,38,0.82)' : 'rgba(255,255,255,0.94)'

export const createKeyboardTheme = (colors: KeyboardColors, label = 'Custom'): KeyboardTheme => {
  const darkCase = luminance(colors.case) < 0.4

  return {
    label,
    case: {
      top: colors.case,
      bottom: shadeHex(colors.case, darkCase ? -0.14 : -0.08),
      frontTop: shadeHex(colors.case, darkCase ? -0.32 : -0.18),
      frontBottom: shadeHex(colors.case, darkCase ? -0.52 : -0.32),
      chamfer: darkCase ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.95)',
      plate: shadeHex(colors.case, darkCase ? -0.58 : -0.12),
      shadowRgb: hexToRgb(colors.case).join(', '),
      led: colors.led,
    },
    variants: {
      accent: { bg: colors.accent, text: contrastText(colors.accent) },
      dark: { bg: colors.modifier, text: contrastText(colors.modifier) },
      light: { bg: colors.keycap, text: contrastText(colors.keycap) },
    },
  }
}

const punctuationKeys: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
}

const namedKeys: Record<string, string> = {
  Space: ' ',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Tab: 'Tab',
  Escape: 'Escape',
  Delete: 'Delete',
  CapsLock: 'CapsLock',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Control',
  ControlRight: 'Control',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  MetaLeft: 'Meta',
  MetaRight: 'Meta',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
}

export const getKeyValue = (code: string): string | null => {
  if (/^Key[A-Z]$/.test(code)) {
    return code.slice(3).toLowerCase()
  }
  if (/^Digit[0-9]$/.test(code)) {
    return code.slice(5)
  }
  if (/^F[0-9]{1,2}$/.test(code)) {
    return code
  }
  return punctuationKeys[code] ?? namedKeys[code] ?? null
}

export type SpriteSegment = [number, number]

export interface SwitchSprite {
  down: SpriteSegment[]
  up: SpriteSegment[]
  keys: Record<string, { down: SpriteSegment; up: SpriteSegment }>
}

export const SWITCH_SPRITES: Record<SwitchType, SwitchSprite> = {
  linear: {
    down: [
      [0, 113.74],
      [143.74, 101.77],
      [275.51, 105.76],
      [411.27, 113.74],
      [555.01, 109.75],
      [694.76, 99.77],
      [824.54, 113.74],
      [968.28, 111.75],
      [1110.02, 109.75],
      [1249.77, 111.75],
      [1391.52, 105.76],
      [1527.28, 135.69],
    ],
    up: [
      [1692.97, 53.88],
      [1776.85, 67.85],
      [1874.69, 75.83],
      [1980.52, 35.92],
      [2046.44, 45.9],
      [2122.34, 41.9],
      [2194.24, 73.83],
      [2298.07, 53.88],
      [2381.95, 45.9],
      [2457.85, 73.83],
      [2561.68, 51.88],
      [2643.56, 57.87],
    ],
    keys: {
      Space: { down: [2731.43, 163.63], up: [2925.06, 73.83] },
      Enter: { down: [3028.89, 87.8], up: [3146.69, 51.88] },
      Backspace: { down: [3228.57, 119.73], up: [3378.3, 39.91] },
      ShiftLeft: { down: [3448.21, 93.79], up: [3572, 51.88] },
      ShiftRight: { down: [3653.88, 123.72], up: [3807.6, 51.88] },
      Tab: { down: [3889.48, 115.74], up: [4035.22, 51.88] },
      CapsLock: { down: [4117.1, 127.71], up: [4274.81, 61.86] },
    },
  },
  tactile: {
    down: [
      [4366.67, 95.78],
      [4492.45, 81.81],
      [4604.26, 83.81],
      [4718.07, 79.82],
      [4827.89, 77.82],
      [4935.71, 69.84],
      [5035.56, 91.79],
      [5157.35, 107.76],
      [5295.1, 91.79],
      [5416.89, 81.81],
      [5528.71, 93.79],
      [5652.49, 95.78],
    ],
    up: [
      [5778.28, 35.92],
      [5844.2, 27.94],
      [5902.13, 25.94],
      [5958.07, 27.94],
      [6016.01, 27.94],
      [6073.95, 27.94],
      [6131.88, 43.9],
      [6205.78, 25.94],
      [6261.72, 27.94],
      [6319.66, 29.93],
      [6379.59, 25.94],
      [6435.53, 33.92],
    ],
    keys: {
      Space: { down: [6499.46, 91.79], up: [6621.25, 23.95] },
      Enter: { down: [6675.19, 75.83], up: [6781.02, 41.9] },
      Backspace: { down: [6852.93, 79.82], up: [6962.74, 47.89] },
      ShiftRight: { down: [7040.63, 79.82], up: [7150.45, 41.9] },
      Tab: { down: [7222.36, 95.78], up: [7348.14, 25.94] },
      CapsLock: { down: [7404.08, 99.77], up: [7533.85, 25.94] },
    },
  },
  clicky: {
    down: [
      [7589.8, 129.71],
      [7749.5, 121.72],
      [7901.22, 121.72],
      [8052.95, 121.72],
      [8204.67, 109.75],
      [8344.42, 111.75],
      [8486.17, 133.7],
      [8649.86, 113.74],
      [8793.61, 133.7],
      [8957.3, 99.77],
      [9087.07, 123.72],
      [9240.79, 109.75],
    ],
    up: [
      [9380.54, 43.9],
      [9454.44, 49.89],
      [9534.33, 57.87],
      [9622.2, 57.87],
      [9710.07, 73.83],
      [9813.9, 61.86],
      [9905.76, 45.9],
      [9981.66, 55.87],
      [10067.53, 33.92],
      [10131.45, 53.88],
      [10215.33, 43.9],
      [10289.23, 41.9],
    ],
    keys: {
      Space: { down: [10361.13, 139.68], up: [10530.82, 57.87] },
      Enter: { down: [10618.68, 97.78], up: [10746.46, 75.83] },
      Backspace: { down: [10852.29, 121.72], up: [11004.01, 67.85] },
      ShiftRight: { down: [11101.86, 97.78], up: [11229.64, 71.84] },
    },
  },
}
