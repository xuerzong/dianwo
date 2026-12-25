import type React from 'react'
import { Inter, JetBrains_Mono, Noto_Sans } from 'next/font/google'
import Script from 'next/script'
import NextTopLoader from 'nextjs-toploader'
import { getColorCssVars, themeColors } from '@dianwo.co/constants'
import { themeInitScript } from '@/lib/theme'
import Providers from '@/app/providers'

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

interface LayoutProps {
  children: React.ReactNode
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <html
      lang="zh-CN"
      className={`${inter.variable} ${jetbrainsMono.variable} ${notoSans.variable}`}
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
        <NextTopLoader
          color="rgb(var(--color-primary-600))"
          height={4}
          showSpinner={false}
          shadow={false}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}

export default Layout
