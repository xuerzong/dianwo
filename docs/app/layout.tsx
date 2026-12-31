import type React from 'react'
import type { Metadata } from 'next'
import { getColorCssVars, themeColors } from '@dianwo.co/constants'
import { themeInitScript } from '@/lib/theme'

export const metadata: Metadata = {
  title: {
    default: 'Dianwo 英语 — Dianwo一下，英语轻松拿下',
    template: '%s | Dianwo 英语',
  },
  description: 'Dianwo 英语是一款开源的、由 AI 驱动的英语学习软件，拆开句子，逐段开口练。',
  icons: {
    icon: '/favicon.svg',
  },
}

const Layout: React.FC<LayoutProps<'/'>> = ({ children }) => {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <style
          id="theme-colors"
          dangerouslySetInnerHTML={{ __html: getColorCssVars(themeColors) }}
        />
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}

export default Layout
