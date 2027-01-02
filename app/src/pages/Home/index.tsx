import type React from 'react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import { ActivityCalendarDialog } from '@/components/ActivityCalendarDialog'
import { ReviewModeDialog } from '@/components/ReviewModeDialog'
import { DashboardHome } from '@dianwo.co/ui/views'
import { useTranslate } from '@/services/i18n'

const HomePage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [reviewOpen, setReviewOpen] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const statsQuery = useQuery({
    queryKey: ['stats'],
    queryFn: () => api.statsOverview(),
  })
  const stats = statsQuery.data ?? null
  const error = statsQuery.isError
    ? t('home.loadFailed', {
        message: statsQuery.error instanceof Error ? statsQuery.error.message : t('common.unknown'),
      })
    : null

  return (
    <>
      <DashboardHome
        stats={stats}
        error={error}
        onOpenCollections={() => navigate('/collections')}
        onOpenReview={() => setReviewOpen(true)}
        onOpenCalendar={() => setCalendarOpen(true)}
      />
      <ReviewModeDialog open={reviewOpen} onOpenChange={setReviewOpen} />
      <ActivityCalendarDialog open={calendarOpen} onOpenChange={setCalendarOpen} />
    </>
  )
}

export default HomePage
