import type { Metadata } from 'next'
import type React from 'react'
import { redirect } from 'next/navigation'
import { DashboardHomeView } from '@/components/DashboardHomeView'
import { getCurrentSession } from '@/lib/auth/session'
import { queryAppDashboardStats } from '@/lib/db/queries/app'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '主页 — Dianwo 英语',
  description: '查看你的学习进度和今日复习计划。',
}

const Page: React.FC = async () => {
  const session = await getCurrentSession()
  if (!session) {
    redirect('/login')
  }
  const data = await queryAppDashboardStats(session.id, 365)

  return (
    <DashboardHomeView
      stats={{
        collections: data.collections,
        reviewsToday: data.reviews_today,
        dueWords: data.due_words,
        dueSentences: data.due_sentences,
        newWords: data.new_words,
        newSentences: data.new_sentences,
        activity: data.activity,
      }}
    />
  )
}

export default Page
