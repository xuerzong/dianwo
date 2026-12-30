import type { Metadata } from 'next'
import type React from 'react'
import { redirect } from 'next/navigation'
import { AppearanceSettingsView } from '@/components/AppearanceSettingsView'
import { getCurrentSession } from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '设置 — Dianwo 英语',
  description: '管理应用的外观和显示模式。',
}

const Page: React.FC = async () => {
  const session = await getCurrentSession()
  if (!session) {
    redirect('/login')
  }

  return <AppearanceSettingsView />
}

export default Page
