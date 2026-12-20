import type { Metadata } from 'next'
import type React from 'react'
import { CommunityLayout } from '@/components/CommunityLayout'

export const metadata: Metadata = {
  title: '资源 — Dianwo 英语',
  description: '浏览公开的英语单词、短语、句子和集合。',
}

const ResourcesLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  return <CommunityLayout>{children}</CommunityLayout>
}

export default ResourcesLayout
