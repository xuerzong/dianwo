import type { Metadata } from 'next'
import type React from 'react'
import { NotFoundView } from '@/components/NotFoundView'
import SiteLayout from '@/layouts/SiteLayout'

export const metadata: Metadata = {
  title: '页面不存在 — Dianwo 英语',
  description: '你访问的页面不存在或链接已经失效。',
}

const NotFound: React.FC = () => {
  return (
    <SiteLayout>
      <NotFoundView />
    </SiteLayout>
  )
}

export default NotFound
