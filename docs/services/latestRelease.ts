import {
  DEFAULT_RELEASE_API_URL,
  DEFAULT_RELEASE_CDN_URL,
  DEFAULT_REPOSITORY_URL,
} from '@dianwo.co/constants'

export interface LatestReleasePlatform {
  signature: string
  url: string
}

export interface LatestReleaseAsset {
  name: string
  size: number
  url: string
}

export interface LatestReleaseAssetRow extends LatestReleaseAsset {
  platform: string
  arch: string
  detail?: string
  order: number
}

export interface LatestRelease {
  version: string
  notes?: string
  pub_date?: string
  platforms: Record<string, LatestReleasePlatform>
  assets: LatestReleaseAsset[]
}

export const repositoryUrl = DEFAULT_REPOSITORY_URL
export const releasesUrl = `${repositoryUrl}/releases/latest`
export const releaseCdnBaseUrl = DEFAULT_RELEASE_CDN_URL

export const getCdnAssetUrl = (name: string): string => {
  return `${releaseCdnBaseUrl}/${encodeURIComponent(name)}`
}

const latestReleaseJsonUrl = `${repositoryUrl}/releases/latest/download/latest.json`
const latestReleaseApiUrl = DEFAULT_RELEASE_API_URL
const latestReleaseProxyUrl = '/api/latest-release'

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null
}

export const formatReleaseVersion = (version: string): string => {
  return version.startsWith('v') ? version : `v${version}`
}

export const getReleaseUrl = (
  release: LatestRelease | undefined,
  platform: 'darwin-aarch64' | 'windows-x86_64' | 'android-arm64' | 'chrome-extension'
): string => {
  if (release) {
    if (platform === 'darwin-aarch64') {
      const installer = release.assets.find((asset) => {
        return asset.name.toLowerCase().endsWith('.dmg')
      })
      if (installer) {
        return installer.url
      }
    } else if (platform === 'windows-x86_64') {
      const installer = release.assets.find((asset) => {
        const name = asset.name.toLowerCase()
        return name.endsWith('.exe') || name.endsWith('.msi')
      })
      if (installer) {
        return installer.url
      }
    } else if (platform === 'android-arm64') {
      const installer = release.assets.find((asset) => {
        return asset.name.toLowerCase().endsWith('.apk')
      })
      if (installer) {
        return installer.url
      }
    } else {
      const installer = release.assets.find((asset) => {
        return asset.name.toLowerCase().endsWith('.zip')
      })
      if (installer) {
        return installer.url
      }
    }
    const platformUrl = release.platforms[platform]?.url
    if (platformUrl) {
      return platformUrl
    }
  }
  return releasesUrl
}

const parseReleaseAssets = (value: unknown): LatestReleaseAsset[] => {
  if (!Array.isArray(value)) {
    return []
  }
  const assets: LatestReleaseAsset[] = []
  value.forEach((item) => {
    if (!isRecord(item)) {
      return
    }
    if (
      typeof item.name !== 'string' ||
      typeof item.size !== 'number' ||
      typeof item.url !== 'string'
    ) {
      return
    }
    assets.push({
      name: item.name,
      size: item.size,
      url: item.url,
    })
  })
  return assets
}

const parseLatestRelease = (data: unknown): LatestRelease => {
  if (!isRecord(data)) {
    throw new Error('版本信息格式不正确')
  }
  if (typeof data.version !== 'string' || !isRecord(data.platforms)) {
    throw new Error('版本信息缺少必要字段')
  }
  return {
    version: data.version,
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    pub_date: typeof data.pub_date === 'string' ? data.pub_date : undefined,
    platforms: data.platforms as Record<string, LatestReleasePlatform>,
    assets: parseReleaseAssets(data.assets),
  }
}

const fetchLatestJson = async (url: string, accept: string): Promise<LatestRelease> => {
  const response = await fetch(url, {
    headers: {
      Accept: accept,
      'User-Agent': 'dianwo-web',
    },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) {
    throw new Error(`读取版本信息失败：${response.status}`)
  }
  return parseLatestRelease(await response.json())
}

interface GitHubReleaseData {
  assets: LatestReleaseAsset[]
  latestJsonAssetUrl: string | null
}

const fetchGitHubReleaseData = async (): Promise<GitHubReleaseData> => {
  const response = await fetch(latestReleaseApiUrl, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dianwo-web',
    },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) {
    throw new Error(`读取发布文件失败：${response.status}`)
  }
  const data: unknown = await response.json()
  if (!isRecord(data) || !Array.isArray(data.assets)) {
    return { assets: [], latestJsonAssetUrl: null }
  }
  const assets: LatestReleaseAsset[] = []
  let latestJsonAssetUrl: string | null = null
  data.assets.forEach((item) => {
    if (!isRecord(item)) {
      return
    }
    if (item.name === 'latest.json' && typeof item.url === 'string') {
      latestJsonAssetUrl = item.url
    }
    if (
      typeof item.name !== 'string' ||
      typeof item.size !== 'number' ||
      typeof item.browser_download_url !== 'string'
    ) {
      return
    }
    assets.push({
      name: item.name,
      size: item.size,
      url: item.browser_download_url,
    })
  })
  return { assets, latestJsonAssetUrl }
}

export const fetchLatestReleaseFromGitHub = async (): Promise<LatestRelease> => {
  const [manifestResult, releaseResult] = await Promise.allSettled([
    fetchLatestJson(latestReleaseJsonUrl, 'application/json'),
    fetchGitHubReleaseData(),
  ])
  const releaseData = releaseResult.status === 'fulfilled' ? releaseResult.value : null
  let manifest: LatestRelease
  if (manifestResult.status === 'fulfilled') {
    manifest = manifestResult.value
  } else if (releaseData?.latestJsonAssetUrl) {
    manifest = await fetchLatestJson(releaseData.latestJsonAssetUrl, 'application/octet-stream')
  } else {
    throw manifestResult.reason
  }
  return {
    ...manifest,
    assets: (releaseData?.assets ?? []).map((asset) => {
      return {
        ...asset,
        url: getCdnAssetUrl(asset.name),
      }
    }),
  }
}

export const fetchLatestRelease = async (): Promise<LatestRelease> => {
  const response = await fetch(latestReleaseProxyUrl, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`读取版本信息失败：${response.status}`)
  }
  return parseLatestRelease(await response.json())
}

const getAssetMeta = (
  name: string
): Pick<LatestReleaseAssetRow, 'platform' | 'arch' | 'detail' | 'order'> => {
  const lowerName = name.toLowerCase()
  if (lowerName.endsWith('.dmg')) {
    return { platform: 'macOS', arch: 'Apple Silicon', order: 0 }
  }
  if (lowerName.endsWith('.app.tar.gz')) {
    return { platform: 'macOS', arch: 'Apple Silicon', detail: '自动更新包', order: 1 }
  }
  if (lowerName.endsWith('.exe') || lowerName.endsWith('.msi')) {
    return { platform: 'Windows', arch: 'x64', order: 2 }
  }
  if (lowerName.endsWith('.zip')) {
    return { platform: 'Chrome', arch: '扩展', detail: '解压后加载', order: 3 }
  }
  if (lowerName.endsWith('.apk')) {
    return { platform: 'Android', arch: 'arm64', order: 4 }
  }
  if (lowerName.endsWith('.aab')) {
    return { platform: 'Android', arch: 'arm64', detail: 'App Bundle', order: 5 }
  }
  if (lowerName.endsWith('.appimage')) {
    return { platform: 'Linux', arch: 'x64', order: 6 }
  }
  return { platform: '其他', arch: '', order: 99 }
}

export const getDownloadableAssets = (assets: LatestReleaseAsset[]): LatestReleaseAssetRow[] => {
  return assets
    .filter((asset) => {
      const lowerName = asset.name.toLowerCase()
      if (lowerName === 'latest.json') {
        return false
      }
      if (lowerName.endsWith('.sig') || lowerName.endsWith('.sha256')) {
        return false
      }
      return true
    })
    .map((asset) => {
      return {
        ...asset,
        ...getAssetMeta(asset.name),
      }
    })
    .sort((a, b) => {
      if (a.order !== b.order) {
        return a.order - b.order
      }
      return a.name.localeCompare(b.name)
    })
}
