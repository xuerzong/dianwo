import type React from 'react'
import { Inter, JetBrains_Mono, Noto_Sans } from 'next/font/google'
import Script from 'next/script'
import NextTopLoader from 'nextjs-toploader'
import {
  DEFAULT_ANALYTICS_SCRIPT_URL,
  DEFAULT_ANALYTICS_WEBSITE_ID,
  getColorCssVars,
  themeColors,
} from '@dianwo.co/constants'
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
          src={DEFAULT_ANALYTICS_SCRIPT_URL}
          data-website-id={DEFAULT_ANALYTICS_WEBSITE_ID}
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
