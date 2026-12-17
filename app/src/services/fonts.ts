import { invoke } from '@tauri-apps/api/core'
import type { SystemFont, SystemFonts } from '@/types'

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

const fallbackFont = (name: string): SystemFont => ({
  name,
  aliases: [name],
})

const fallbackFonts = (): SystemFonts => ({
  all: FALLBACK_FONTS.map(fallbackFont).sort((a, b) => a.name.localeCompare(b.name)),
})

const normalise = (fonts: SystemFonts): SystemFonts => {
  const byName = new Map<string, SystemFont>()
  // Also accept the previous flat string[] payload while a dev backend restarts.
  const entries = fonts.all as Array<SystemFont | string>

  for (const item of [fallbackFont('Lato'), ...entries]) {
    const font = typeof item === 'string' ? fallbackFont(item) : item
    if (!font?.name || font.name.startsWith('.')) {
      continue
    }
    byName.set(font.name, {
      name: font.name,
      aliases: font.aliases.length > 0 ? font.aliases : [font.name],
    })
  }

  return {
    all: Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name)),
  }
}

let fontsPromise: Promise<SystemFonts> | null = null

const loadSystemFonts = async (): Promise<SystemFonts> => {
  const fonts = await invoke<SystemFonts>('list_system_fonts')
  if (!fonts.all.length) {
    return fallbackFonts()
  }
  return normalise(fonts)
}

export const getSystemFonts = (): Promise<SystemFonts> => {
  if (!fontsPromise) {
    fontsPromise = loadSystemFonts().catch(() => {
      fontsPromise = null
      return fallbackFonts()
    })
  }
  return fontsPromise
}

const quote = (value: string): string => JSON.stringify(value)

export const buildFontStack = (name: string, aliases: string[] = []): string => {
  const families = Array.from(new Set([name, ...aliases].filter(Boolean)))
  return families.map(quote).join(', ')
}

export const resolveFontStack = async (name: string): Promise<string> => {
  const fonts = await getSystemFonts()
  const font = fonts.all.find((entry) => entry.name === name)
  return buildFontStack(name, font?.aliases)
}
