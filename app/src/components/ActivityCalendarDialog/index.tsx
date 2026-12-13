import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Dialog } from 'radix-ui'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { FaFire } from 'react-icons/fa6'
import { api } from '@/api/client'
import { Button } from '@/components/base/Button'
import { WEEKDAY_LABELS, dateKey } from '@/lib/date'
import { useDialogZIndex } from '@/hooks/useDialogZIndex'
import { useTranslate } from '@/services/i18n'
import { cx } from '@/utils'
import s from './index.module.less'

interface ActivityCalendarDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const ActivityCalendarDialog: React.FC<ActivityCalendarDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const t = useTranslate()
  const zIndex = useDialogZIndex(open)
  const [cursor, setCursor] = useState(() => {
    const today = new Date()
    return { year: today.getFullYear(), month: today.getMonth() }
  })

  useEffect(() => {
    if (!open) return
    const today = new Date()
    setCursor({ year: today.getFullYear(), month: today.getMonth() })
  }, [open])

  const activityQuery = useQuery({
    queryKey: ['activity', cursor.year],
    queryFn: () => api.activity(cursor.year),
    enabled: open,
  })

  const counts = useMemo(
    () => new Map((activityQuery.data ?? []).map((day) => [day.date, day.count])),
    [activityQuery.data]
  )

  const today = new Date()
  const todayKey = dateKey(today)
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate()
  const firstWeekday = (new Date(cursor.year, cursor.month, 1).getDay() + 6) % 7

  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ]

  const moveMonth = (delta: number) => {
    setCursor(({ year, month }) => {
      const next = new Date(year, month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Overlay} style={{ zIndex }} />
        <Dialog.Content
          className={s.Dialog}
          style={{ zIndex: zIndex + 1 }}
          aria-describedby={undefined}
        >
          <div className={s.Head}>
            <Dialog.Title className={s.Title}>{t('calendar.title')}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" className={s.Close} aria-label={t('common.close')}>
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>

          <div className={s.MonthBar}>
            <button
              type="button"
              className={s.MonthButton}
              aria-label={t('calendar.prevMonth')}
              onClick={() => moveMonth(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span className={s.MonthLabel}>
              {t('calendar.month', {
                year: cursor.year,
                month: cursor.month + 1,
              })}
            </span>
            <button
              type="button"
              className={s.MonthButton}
              aria-label={t('calendar.nextMonth')}
              onClick={() => moveMonth(1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className={s.Weekdays}>
            {WEEKDAY_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className={s.Grid}>
            {cells.map((day, index) => {
              if (day === null) {
                return <span key={`empty-${index}`} className={s.EmptyCell} />
              }
              const key = dateKey(new Date(cursor.year, cursor.month, day))
              const count = counts.get(key) ?? 0
              return (
                <span
                  key={key}
                  className={cx(s.Day, count > 0 && s.DayActive, key === todayKey && s.DayToday)}
                  title={count > 0 ? t('calendar.dayTip', { date: key, count }) : key}
                >
                  <span>{day}</span>
                  {count > 0 && <FaFire className={s.Fire} />}
                </span>
              )
            })}
          </div>

          {activityQuery.isError && (
            <div className={s.ErrorRow}>
              <p className={s.Error}>{t('calendar.loadFailed')}</p>
              <Button variant="secondary" size="sm" onClick={() => void activityQuery.refetch()}>
                {t('common.retry')}
              </Button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
