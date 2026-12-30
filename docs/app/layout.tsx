import type React from 'react'
import type { Metadata } from 'next'
import { Figtree, Inter, JetBrains_Mono, Noto_Sans } from 'next/font/google'
import Script from 'next/script'
import { RootProvider } from 'fumadocs-ui/provider/next'
import { getColorCssVars, themeColors } from '@dianwo.co/constants'
import { themeInitScript } from '@/lib/theme'
import Providers from '@/app/providers'
import './global.css'

const figtree = Figtree({
  subsets: ['latin'],
  variable: '--font-figtree',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

const notoSans = Noto_Sans({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-phonetic',
  display: 'swap',
})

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
    <html
      lang="zh-CN"
      className={`${figtree.variable} ${inter.variable} ${jetbrainsMono.variable} ${notoSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <style
          id="theme-colors"
          dangerouslySetInnerHTML={{ __html: getColorCssVars(themeColors) }}
        />
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <Script
          defer
          src="https://cloud.umami.is/script.js"
          data-website-id="30256d56-a513-49e0-b5ed-f5a3768fd56e"
          strategy="afterInteractive"
        />
        <Providers>
          <RootProvider theme={{ storageKey: 'dianwo.web.theme' }}>{children}</RootProvider>
        </Providers>
      </body>
    </html>
  )
}

export default Layout
