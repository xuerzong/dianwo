import type { AppActivityDayResponseData } from '@/lib/schemas'
import {
  AppActivityDayResponseData as AppActivityDayResponseDataSchema,
  apiEnvelope,
} from '@/lib/schemas'
import { readJsonPayload } from '@/lib/client-http'

export const fetchActivityForYear = async (year: number): Promise<AppActivityDayResponseData[]> => {
  const response = await fetch(`/api/v1/stats/activity?year=${encodeURIComponent(String(year))}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  const payload = await readJsonPayload(response)
  const parsed = apiEnvelope(AppActivityDayResponseDataSchema.array()).safeParse(payload)
  if (!response.ok || !parsed.success || parsed.data.code !== 0 || !parsed.data.data) {
    const message =
      parsed.success && parsed.data.message
        ? parsed.data.message
        : `请求失败（HTTP ${response.status}）`
    throw new Error(message)
  }
  return parsed.data.data
}
