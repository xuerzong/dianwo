import type React from 'react'
import NumberFlow from '@number-flow/react'
import { CheckIcon, ChevronRight, MinusIcon } from 'lucide-react'
import { FaBook, FaFire, FaFolder } from 'react-icons/fa6'
import { Button } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { cx } from '../../components/lib/cx'
import s from './index.module.less'

export interface DashboardHomeActivityDay {
  date: string
  count: number
}

export interface DashboardHomeStats {
  collections: number
  reviewsToday: number
  dueWords: number
  dueSentences: number
  newWords: number
  newSentences: number
  activity: DashboardHomeActivityDay[]
}

export interface DashboardHomeProps {
  stats: DashboardHomeStats | null
  loading?: boolean
  error?: string | null
  onOpenCollections?: () => void
  onOpenReview?: () => void
  onOpenCalendar?: () => void
  flush?: boolean
}

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

const dateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

const startOfIsoWeek = (date: Date): Date => {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const weekday = result.getDay()
  const diff = (weekday + 6) % 7
  result.setDate(result.getDate() - diff)
  return result
}

const buildWeekActivity = (
  activity: DashboardHomeActivityDay[]
): {
  days: Array<{ key: string; label: string; count: number; future: boolean }>
  streak: number
} => {
  const counts = new Map(activity.map((day) => [day.date, day.count]))
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const monday = startOfIsoWeek(today)

  const days = WEEKDAY_LABELS.map((label, index) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index)
    const key = dateKey(date)
    return {
      key,
      label,
      count: counts.get(key) ?? 0,
      future: date.getTime() > today.getTime(),
    }
  })

  let streak = 0
  const cursor = new Date(today)
  if ((counts.get(dateKey(cursor)) ?? 0) === 0) {
    cursor.setDate(cursor.getDate() - 1)
  }
  while ((counts.get(dateKey(cursor)) ?? 0) > 0) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  return { days, streak }
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  stats,
  loading,
  error = null,
  onOpenCollections,
  onOpenReview,
  onOpenCalendar,
  flush = false,
}) => {
  const isLoading = loading ?? (stats === null && error === null)
  const week = buildWeekActivity(stats?.activity ?? [])
  const dueTotal = (stats?.dueWords ?? 0) + (stats?.dueSentences ?? 0)
  const newTotal = (stats?.newWords ?? 0) + (stats?.newSentences ?? 0)

  const cards = [
    {
      key: 'collections',
      label: '集合',
      value: stats?.collections ?? 0,
      icon: <FaFolder />,
      onClick: onOpenCollections,
      color: 'green',
    },
    {
      key: 'reviews',
      label: '今日复习',
      value: stats?.reviewsToday ?? 0,
      icon: <FaBook />,
      hint: `待复习 ${dueTotal} · 新学 ${newTotal}`,
      onClick: onOpenReview,
      color: 'orange',
    },
  ]

  const pageClassName = flush ? cx(s.Page, s.Flush) : s.Page

  if (isLoading) {
    return (
      <div className={pageClassName}>
        <div className={s.Loading}>
          <Spinner className={s.Spin} />
        </div>
      </div>
    )
  }

  return (
    <div className={pageClassName}>
      {error && <p className={s.Error}>{error}</p>}

      <section className={s.Stats}>
        {cards.map((card) => {
          return (
            <button
              key={card.key}
              type="button"
              className={s.StatCard}
              data-color={card.color}
              onClick={card.onClick}
            >
              <span className={s.StatIcon}>{card.icon}</span>
              <div className={s.StatContent}>
                <NumberFlow className={s.StatValue} value={card.value} animated={true} willChange />
                <div className={s.StatCaption}>
                  <span className={s.StatLabel}>{card.label}</span>
                  {card.hint && <span className={s.StatHint}>{card.hint}</span>}
                </div>
              </div>
            </button>
          )
        })}
      </section>

      <section className={s.WinningStreak}>
        <div className={s.WinningStreakHeader}>
          <div className={s.WinningStreakTitleRow}>
            <FaFire color="rgb(var(--color-orange-500))" className={s.WinningStreakIcon} />
            <span className={s.WinningStreakTitle}>
              <NumberFlow value={week.streak} animated={true} willChange />
              <span>天连胜</span>
            </span>
          </div>
          <button
            type="button"
            className={s.WinningStreakArrow}
            aria-label="学习日历"
            onClick={onOpenCalendar}
          >
            <ChevronRight />
          </button>
        </div>

        <div className={s.WinningStreakDates}>
          {week.days.map((day) => {
            const status = day.future ? 'pending' : day.count > 0 ? 'success' : 'none'
            return (
              <div key={day.key} className={s.WinningStreakDate}>
                <span>{day.label}</span>
                <div data-status={status} className={s.WinningStreakDateStatus}>
                  <CheckIcon
                    className={cx(
                      s.WinningStreakDateStatusIcon,
                      s.WinningStreakDateStatusCheckIcon
                    )}
                    strokeWidth={4}
                  />
                  <MinusIcon
                    className={cx(
                      s.WinningStreakDateStatusIcon,
                      s.WinningStreakDateStatusMinusIcon
                    )}
                    strokeWidth={4}
                  />
                </div>
              </div>
            )
          })}
        </div>

        <Button size="lg" block className={s.WinningStreakActionButton} onClick={onOpenReview}>
          开始学习
        </Button>
      </section>
    </div>
  )
}
