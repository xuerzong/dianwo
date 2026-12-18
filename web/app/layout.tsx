import type { Metadata } from 'next'
import type React from 'react'
import { Figtree, JetBrains_Mono } from 'next/font/google'
import Script from 'next/script'
import { getColorCssVars, themeColors } from '@dianwo/constants'
import { themeInitScript } from '@/lib/theme'
import Providers from './providers'
import './globals.css'

const figtree = Figtree({
  subsets: ['latin'],
  variable: '--font-figtree',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Dianwo 英语 — 拆开句子，逐段开口练',
  description: '本地运行的英语句子拆块练习桌面应用，自动按语法拆句，用本地语音逐段朗读。',
  icons: {
    icon: '/favicon.svg',
  },
}

interface RootLayoutProps {
  children: React.ReactNode
}

const RootLayout: React.FC<RootLayoutProps> = ({ children }) => {
  return (
    <html
      lang="zh-CN"
      className={`${figtree.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <style
          id="theme-colors"
          dangerouslySetInnerHTML={{ __html: getColorCssVars(themeColors) }}
        />
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <Script
          defer
          src="https://cloud.umami.is/script.js"
          data-website-id="30256d56-a513-49e0-b5ed-f5a3768fd56e"
          strategy="afterInteractive"
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}

export default RootLayout
