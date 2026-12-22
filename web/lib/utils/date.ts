import dayjs, { APP_TIME_ZONE } from '@/lib/dayjs'

export const nowDate = (): Date => dayjs().toDate()

export const toIsoString = (value: dayjs.ConfigType): string => dayjs(value).toISOString()

export const getDayString = (date: dayjs.ConfigType = dayjs()) => {
  return dayjs(date).tz(APP_TIME_ZONE).format('YYYY-MM-DD')
}

export const getDayStart = (day = getDayString()) => {
  return dayjs.tz(`${day} 00:00:00`, 'YYYY-MM-DD HH:mm:ss', APP_TIME_ZONE).toDate()
}

export const addDays = (day: string, amount: number) => {
  return dayjs.tz(day, 'YYYY-MM-DD', APP_TIME_ZONE).add(amount, 'day').format('YYYY-MM-DD')
}

export const getWeekStart = (day = getDayString()) => {
  const weekday = dayjs.tz(day, 'YYYY-MM-DD', APP_TIME_ZONE).day()
  return addDays(day, -((weekday + 6) % 7))
}

export const getNextMonthStart = (day = getDayString()) => {
  return dayjs
    .tz(day, 'YYYY-MM-DD', APP_TIME_ZONE)
    .add(1, 'month')
    .startOf('month')
    .format('YYYY-MM-DD')
}
