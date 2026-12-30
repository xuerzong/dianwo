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
    default: 'Dianwo 英语 — 拆开句子，逐段开口练',
    template: '%s | Dianwo 英语',
  },
  description: '本地运行的英语句子拆块练习桌面应用，自动按语法拆句，用本地语音逐段朗读。',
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
