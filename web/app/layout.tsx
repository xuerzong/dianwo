import type { Metadata } from 'next'
import type React from 'react'
import { Figtree } from 'next/font/google'
import Providers from './providers'
import './globals.css'

const figtree = Figtree({
  subsets: ['latin'],
  variable: '--font-figtree',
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
    <html lang="zh-CN" className={figtree.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}

export default RootLayout
