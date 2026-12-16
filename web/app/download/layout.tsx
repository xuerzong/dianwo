import type { Metadata } from 'next'
import type React from 'react'

export const metadata: Metadata = {
  title: '下载 Dianwo 英语',
  description: '下载 Dianwo 英语桌面应用，支持 macOS（Apple Silicon）与 Windows x64。',
}

const DownloadLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return <>{children}</>
}

export default DownloadLayout
