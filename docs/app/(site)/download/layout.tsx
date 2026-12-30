import type React from 'react'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '下载 Dianwo 英语',
  description:
    '下载 Dianwo 英语桌面应用，开源、由 AI 驱动，支持 macOS（Apple Silicon）与 Windows x64。',
}

const Layout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return <>{children}</>
}

export default Layout
