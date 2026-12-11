import { invoke } from '@tauri-apps/api/core'
import type { SystemFonts } from '@/types'

const FALLBACK_FONTS = [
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

const fallbackFonts = (): SystemFonts => ({
  all: Array.from(new Set(FALLBACK_FONTS)).sort((a, b) => a.localeCompare(b)),
})

const normalise = (fonts: SystemFonts): SystemFonts => ({
  all: Array.from(new Set(['Lato', ...fonts.all])).sort((a, b) => a.localeCompare(b)),
})

export const getSystemFonts = async (): Promise<SystemFonts> => {
  try {
    const fonts = await invoke<SystemFonts>('list_system_fonts')
    if (!fonts.all.length) return fallbackFonts()
    return normalise(fonts)
  } catch {
    return fallbackFonts()
  }
}
