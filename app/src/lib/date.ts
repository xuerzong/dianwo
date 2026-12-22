import dayjs from '@/lib/dayjs'

export const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

/** Local calendar date key in YYYY-MM-DD format. */
export const dateKey = (value?: dayjs.ConfigType): string => dayjs(value).format('YYYY-MM-DD')
