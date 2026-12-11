import { invoke } from '@tauri-apps/api/core'
import type { SystemFonts } from '@/types'

const FALLBACK_ENGLISH = [
  'Lato',
  'Inter',
  'SF Pro Display',
  'SF Pro Text',
  'Helvetica Neue',
  'Avenir Next',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Menlo',
  'Courier New',
]

const FALLBACK_CHINESE = [
  'PingFang SC',
  'PingFang TC',
  'Hiragino Sans GB',
  'Songti SC',
  'Kaiti SC',
  'Heiti SC',
  'Microsoft YaHei',
  'SimSun',
  'SimHei',
  'Noto Sans CJK SC',
  'Source Han Sans SC',
]

const fallbackFonts = (): SystemFonts => {
  const all = Array.from(
    new Set([...FALLBACK_ENGLISH, ...FALLBACK_CHINESE]),
  ).sort((a, b) => a.localeCompare(b))
  return {
    all,
    english: FALLBACK_ENGLISH,
    chinese: FALLBACK_CHINESE,
  }
}

const normalise = (fonts: SystemFonts): SystemFonts => {
  const english = Array.from(new Set(['Lato', ...fonts.english])).sort((a, b) =>
    a.localeCompare(b),
  )
  const chinese = Array.from(new Set(fonts.chinese)).sort((a, b) =>
    a.localeCompare(b),
  )
  const all = Array.from(new Set([...english, ...chinese])).sort((a, b) =>
    a.localeCompare(b),
  )
  return { all, english, chinese }
}

export const getSystemFonts = async (): Promise<SystemFonts> => {
  try {
    const fonts = await invoke<SystemFonts>('list_system_fonts')
    if (!fonts.english.length && !fonts.chinese.length) return fallbackFonts()
    return normalise(fonts)
  } catch {
    return fallbackFonts()
  }
}
