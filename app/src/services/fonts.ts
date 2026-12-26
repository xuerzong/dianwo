import { invoke } from '@tauri-apps/api/core'
import type { SystemFont, SystemFonts } from '@/types'

const FALLBACK_FONTS = [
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
  userInstalled: false,
})

const fallbackFonts = (): SystemFonts => ({
  all: FALLBACK_FONTS.map(fallbackFont).sort((a, b) => a.name.localeCompare(b.name)),
})

const normalise = (fonts: SystemFonts): SystemFonts => {
  const byName = new Map<string, SystemFont>()
  // Also accept the previous flat string[] payload while a dev backend restarts.
  const entries = fonts.all as Array<SystemFont | string>

  for (const item of [fallbackFont('Inter'), ...entries]) {
    const font = typeof item === 'string' ? fallbackFont(item) : item
    if (!font?.name || font.name.startsWith('.')) {
      continue
    }
    byName.set(font.name, {
      name: font.name,
      aliases: font.aliases.length > 0 ? font.aliases : [font.name],
      userInstalled: Boolean(font.userInstalled),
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

const loadedFontAliases = new Map<string, Promise<string | null>>()
let fontAliasSeq = 0

export const loadUserFontAlias = (font: SystemFont): Promise<string | null> => {
  const cached = loadedFontAliases.get(font.name)
  if (cached) {
    return cached
  }
  const promise = (async () => {
    if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
      return null
    }
    try {
      const bytes = await invoke<ArrayBuffer>('read_system_font', { family: font.name })
      const alias = `DianwoUserFont${(fontAliasSeq += 1)}`
      const face = new FontFace(alias, bytes)
      await face.load()
      document.fonts.add(face)
      return alias
    } catch {
      return null
    }
  })()
  loadedFontAliases.set(font.name, promise)
  return promise
}

export const buildFontStack = (
  name: string,
  aliases: string[] = [],
  alias?: string | null
): string => {
  const families = Array.from(
    new Set([alias, name, ...aliases].filter((value): value is string => Boolean(value)))
  )
  return families.map(quote).join(', ')
}

export const resolveFontStack = async (name: string): Promise<string> => {
  const fonts = await getSystemFonts()
  const font = fonts.all.find((entry) => entry.name === name)
  if (!font) {
    return buildFontStack(name)
  }
  const alias = font.userInstalled ? await loadUserFontAlias(font) : null
  return buildFontStack(name, font.aliases, alias)
}
