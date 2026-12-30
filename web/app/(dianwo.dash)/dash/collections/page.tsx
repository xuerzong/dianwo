import type { Metadata } from 'next'
import type React from 'react'
import { redirect } from 'next/navigation'
import { DashboardCollectionsView } from '@/components/DashboardCollectionsView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppCollections } from '@/lib/db/queries/app'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '我的集合 — Dianwo 英语',
  description: '查看和管理你的英语学习集合。',
}

const Page: React.FC = async () => {
  const session = await getCurrentSession()
  if (!session) {
    redirect('/login')
  }
  const collections = await queryAppCollections(session.id, { scope: 'mine' })

  return <DashboardCollectionsView initialCollections={collections} />
}

export default Page
