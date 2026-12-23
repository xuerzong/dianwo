import type { Metadata } from 'next'
import Layout from '@/layouts/RootLayout'
import { cdnUrl } from '@/lib/cdn'
import './globals.css'

export const metadata: Metadata = {
  title: 'Dianwo 英语 — 拆开句子，逐段开口练',
  description: '本地运行的英语句子拆块练习桌面应用，自动按语法拆句，用本地语音逐段朗读。',
  icons: {
    icon: cdnUrl('/favicon.svg'),
  },
}

export default Layout
