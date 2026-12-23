import type React from 'react'
import type { Metadata } from 'next'
import { Figtree, JetBrains_Mono } from 'next/font/google'
import { RootProvider } from 'fumadocs-ui/provider/next'
import { getColorCssVars, themeColors } from '@dianwo.co/constants'
import { appName } from '@/lib/shared'
import './global.css'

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
  title: {
    default: `${appName} 文档`,
    template: `%s | ${appName} 文档`,
  },
  description: 'Dianwo 英语文档',
  icons: {
    icon: '/favicon.svg',
  },
}

const Layout: React.FC<LayoutProps<'/'>> = ({ children }) => {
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
      </head>
      <body className="flex min-h-screen flex-col">
        <RootProvider theme={{ storageKey: 'dianwo.web.theme' }}>{children}</RootProvider>
      </body>
    </html>
  )
}

export default Layout
