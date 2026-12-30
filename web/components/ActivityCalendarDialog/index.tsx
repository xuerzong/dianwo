'use client'

import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { FaFire } from 'react-icons/fa6'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Spinner,
} from '@dianwo.co/ui'
import dayjs from '@/lib/dayjs'
import { fetchActivityForYear } from '@/services/stats'
import styles from './index.module.less'

interface ActivityCalendarDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

const formatDateKey = (value: dayjs.ConfigType): string => {
  return dayjs(value).format('YYYY-MM-DD')
}

export const ActivityCalendarDialog: React.FC<ActivityCalendarDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const [cursor, setCursor] = useState(() => {
    const today = dayjs()
    return { year: today.year(), month: today.month() }
  })

  useEffect(() => {
    if (!open) {
      return
    }
    const today = dayjs()
    setCursor({ year: today.year(), month: today.month() })
  }, [open])

  const activityQuery = useQuery({
    queryKey: ['stats', 'activity', cursor.year],
    queryFn: () => fetchActivityForYear(cursor.year),
    enabled: open,
  })

  const counts = useMemo(() => {
    return new Map((activityQuery.data ?? []).map((day) => [day.date, day.count]))
  }, [activityQuery.data])

  const todayKey = formatDateKey(dayjs())
  const monthStart = dayjs().year(cursor.year).month(cursor.month).date(1)
  const daysInMonth = monthStart.daysInMonth()
  const firstWeekday = (monthStart.day() + 6) % 7

  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ]

  const moveMonth = (delta: number) => {
    setCursor(({ year, month }) => {
      const next = dayjs().year(year).month(month).date(1).add(delta, 'month')
      return { year: next.year(), month: next.month() }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>复习日历</DialogTitle>
          <DialogClose aria-label="关闭" />
        </DialogHeader>

        <div className={styles.MonthBar}>
          <button
            type="button"
            className={styles.MonthButton}
            aria-label="上个月"
            onClick={() => moveMonth(-1)}
          >
            <ChevronLeft />
          </button>
          <span className={styles.MonthLabel}>{monthStart.format('YYYY-MM')}</span>
          <button
            type="button"
            className={styles.MonthButton}
            aria-label="下个月"
            onClick={() => moveMonth(1)}
          >
            <ChevronRight />
          </button>
        </div>

        <div className={styles.Weekdays}>
          {WEEKDAY_LABELS.map((label) => {
            return <span key={label}>{label}</span>
          })}
        </div>

        {activityQuery.isPending ? (
          <div className={styles.Loading}>
            <Spinner className={styles.Spinner} />
          </div>
        ) : (
          <div className={styles.Grid}>
            {cells.map((day, index) => {
              if (day === null) {
                return <span key={`empty-${index}`} className={styles.EmptyCell} />
              }
              const key = formatDateKey(dayjs().year(cursor.year).month(cursor.month).date(day))
              const count = counts.get(key) ?? 0
              const dateLabel = dayjs(key).format('YYYY-MM-DD')
              const className = [styles.Day]
              if (count > 0) {
                className.push(styles.DayActive)
              }
              if (key === todayKey) {
                className.push(styles.DayToday)
              }
              return (
                <span
                  key={key}
                  className={className.join(' ')}
                  title={count > 0 ? `${dateLabel} · ${count} 次复习` : dateLabel}
                >
                  <span>{day}</span>
                  {count > 0 && <FaFire className={styles.Fire} />}
                </span>
              )
            })}
          </div>
        )}

        {activityQuery.isError && (
          <div className={styles.ErrorRow}>
            <p className={styles.Error}>加载复习记录失败</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => activityQuery.refetch()}
            >
              重试
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
