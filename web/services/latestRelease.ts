import { cdnUrl } from '@/lib/cdn'

export interface LatestReleasePlatform {
  signature: string
  url: string
}

export interface LatestRelease {
  version: string
  notes?: string
  pub_date?: string
  platforms: Record<string, LatestReleasePlatform>
}

const latestReleaseUrl = cdnUrl('/latest.json')

export const fetchLatestRelease = async (): Promise<LatestRelease> => {
  const response = await fetch(latestReleaseUrl, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`读取版本信息失败：${response.status}`)
  }
  const data: unknown = await response.json()
  if (!data || typeof data !== 'object') {
    throw new Error('版本信息格式不正确')
  }
  const release = data as Partial<LatestRelease>
  if (typeof release.version !== 'string' || !release.platforms) {
    throw new Error('版本信息缺少必要字段')
  }
  return {
    version: release.version,
    notes: typeof release.notes === 'string' ? release.notes : undefined,
    pub_date: typeof release.pub_date === 'string' ? release.pub_date : undefined,
    platforms: release.platforms,
  }
}
