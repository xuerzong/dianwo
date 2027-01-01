import type React from 'react'
import { DEFAULT_ANALYTICS_SCRIPT_URL, DEFAULT_ANALYTICS_WEBSITE_ID } from '@dianwo.co/constants'
import { Figtree, Inter, JetBrains_Mono, Noto_Sans } from 'next/font/google'
import Script from 'next/script'
import { RootProvider } from 'fumadocs-ui/provider/next'
import Providers from '@/app/providers'
import '@/app/global.css'
import s from './index.module.less'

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

const DocsChrome: React.FC<React.PropsWithChildren> = ({ children }) => {
  return (
    <div
      className={`${s.Chrome} ${figtree.variable} ${inter.variable} ${jetbrainsMono.variable} ${notoSans.variable}`}
    >
      <Script
        defer
        src={DEFAULT_ANALYTICS_SCRIPT_URL}
        data-website-id={DEFAULT_ANALYTICS_WEBSITE_ID}
        strategy="afterInteractive"
      />
      <Providers>
        <RootProvider theme={{ storageKey: 'dianwo.web.theme' }}>{children}</RootProvider>
      </Providers>
    </div>
  )
}

export default DocsChrome
