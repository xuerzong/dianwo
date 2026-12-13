export const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

export const pad = (value: number): string => String(value).padStart(2, '0')

/** Local calendar date key in YYYY-MM-DD format. */
export const dateKey = (value: Date): string =>
  `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
