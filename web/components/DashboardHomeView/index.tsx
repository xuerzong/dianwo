'use client'

import type React from 'react'
import { useState } from 'react'
import { useRouter } from 'nextjs-toploader/app'
import { toast } from '@dianwo.co/ui'
import { DashboardHome, type DashboardHomeStats } from '@dianwo.co/ui/views'
import { ActivityCalendarDialog } from '@/components/ActivityCalendarDialog'

interface DashboardHomeViewProps {
  stats: DashboardHomeStats
}

export const DashboardHomeView: React.FC<DashboardHomeViewProps> = ({ stats }) => {
  const router = useRouter()
  const [calendarOpen, setCalendarOpen] = useState(false)

  return (
    <>
      <DashboardHome
        stats={stats}
        flush
        onOpenCollections={() => router.push('/collections')}
        onOpenReview={() => {
          toast.info('请在桌面端开始复习')
        }}
        onOpenCalendar={() => setCalendarOpen(true)}
      />
      <ActivityCalendarDialog open={calendarOpen} onOpenChange={setCalendarOpen} />
    </>
  )
}
