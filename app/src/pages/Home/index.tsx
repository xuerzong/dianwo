import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import { ActivityCalendarDialog } from '@/components/ActivityCalendarDialog'
import { ReviewModeDialog } from '@/components/ReviewModeDialog'
import { DashboardHome } from '@dianwo.co/ui/views'
import { useSyncRefresh } from '@/hooks/useSyncRefresh'
import { useTranslate } from '@/services/i18n'
import type { DashboardStats } from '@/types'

const HomePage: React.FC = () => {
  const t = useTranslate()
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)

  const load = useCallback(async () => {
    try {
      setStats(await api.statsOverview())
      setError(null)
    } catch (nextError) {
      setError(
        t('home.loadFailed', {
          message: nextError instanceof Error ? nextError.message : t('common.unknown'),
        })
      )
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  useSyncRefresh(load)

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
